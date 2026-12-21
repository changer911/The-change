import 'dotenv/config';
import express from 'express';
import crypto from 'node:crypto';
import fs from 'fs';
import http from 'node:http';
import path from 'path';
import { fileURLToPath } from 'url';
import { WebSocketServer, WebSocket } from 'ws';
import { createLiveDbStore } from './server/liveDbStore.ts';
import {
  FALLBACK_MARVEL_SHORTS,
  FALLBACK_MIXED_SHORTS,
  SHORTS_PRESETS,
  channelIdToShortsPlaylistId,
  extractYouTubeVideoId,
  isValidChannelId,
  isValidVideoId,
  makeShortVideo,
  parseIsoDurationSeconds,
  parseYouTubeAtomFeed,
  parseYouTubeShortsHtml,
  validateYouTubeHandle,
  type ShortVideo,
  type ShortsCategory,
} from './src/lib/youtubeShorts.ts';
import { isValidBearerTokenFormat } from './src/lib/security.ts';
import {
  createOwnerAuthStore,
  verifyTimingSafeString,
} from './src/lib/ownerAuthStore.ts';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const PORT = Number(process.env.PORT || 3000);
const IS_PROD = process.env.NODE_ENV === 'production';

const ALLOWED_OUTBOUND_HOSTS = new Set([
  'www.youtube.com',
  'youtube.com',
  'www.googleapis.com',
]);

const ownerAuthStore = createOwnerAuthStore({
  storeFilePath: path.resolve(__dirname, '.data', 'owner-auth.json'),
  getEnvPasscode: () => '',
});
const ownerAuthFailures = new Map<string, { count: number; resetAt: number }>();

function checkRateLimit(ip: string): boolean {
  const now = Date.now();
  const entry = ownerAuthFailures.get(ip);
  if (!entry || entry.resetAt <= now) {
    return true;
  }
  return entry.count < 15;
}

function recordAuthFailure(ip: string): void {
  const now = Date.now();
  const entry = ownerAuthFailures.get(ip);
  if (!entry || entry.resetAt <= now) {
    ownerAuthFailures.set(ip, { count: 1, resetAt: now + 60_000 });
  } else {
    entry.count += 1;
  }
}

function clearAuthFailures(ip: string): void {
  ownerAuthFailures.delete(ip);
}

const CHANNEL_CACHE_TTL_MS = 15 * 60 * 1000;
const STALE_CACHE_MAX_MS = 60 * 60 * 1000;
const channelFeedCache = new Map<
  string,
  { items: ShortVideo[]; channelName: string; expiresAt: number; staleUntil: number }
>();

function assertSafeOutboundUrl(rawUrl: string): URL {
  const parsed = new URL(rawUrl);
  if (parsed.protocol !== 'https:' || !ALLOWED_OUTBOUND_HOSTS.has(parsed.hostname)) {
    throw new Error('Blocked outbound host');
  }
  return parsed;
}

async function fetchWithTimeout(
  url: string,
  timeoutMs = 5500,
  extraHeaders?: Record<string, string>,
): Promise<Response> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    let currentUrl = assertSafeOutboundUrl(url).toString();
    for (let hop = 0; hop <= 2; hop++) {
      const res = await fetch(currentUrl, {
        signal: controller.signal,
        redirect: 'manual',
        headers: {
          'User-Agent': 'Mozilla/5.0 (compatible; TheChangeChat/1.0)',
          'Accept-Language': 'en-US,en;q=0.9',
          Accept: 'application/atom+xml, application/xml, text/html, application/json',
          ...(extraHeaders || {}),
        },
      });
      if (res.status >= 300 && res.status < 400) {
        const location = res.headers.get('location');
        if (!location || hop === 2) return res;
        const resolved = new URL(location, currentUrl).toString();
        currentUrl = assertSafeOutboundUrl(resolved).toString();
        continue;
      }
      return res;
    }
    throw new Error('Too many redirects');
  } finally {
    clearTimeout(timer);
  }
}

async function resolveChannelIdFromHandle(handle: string): Promise<string | null> {
  const safeHandle = validateYouTubeHandle(handle);
  if (!safeHandle) return null;

  const preset = SHORTS_PRESETS.find(
    (p) => p.handle.replace(/^@/, '').toLowerCase() === safeHandle.toLowerCase(),
  );
  if (preset) return preset.channelId;

  const res = await fetchWithTimeout(`https://www.youtube.com/@${encodeURIComponent(safeHandle)}`);
  if (!res.ok) return null;
  const html = await res.text();
  const match = html.match(/"externalId":"(UC[A-Za-z0-9_-]{10,40})"/);
  return match ? match[1] : null;
}

async function refreshShortsForChannel(
  channelId: string,
  category: ShortsCategory,
  categoryLabel: string,
): Promise<{
  items: ShortVideo[];
  channelName: string;
}> {
  const cacheKey = `${channelId}:${category}`;
  const now = Date.now();

  // Primary: channel /shorts HTML returns ~45-49 Shorts per channel
  try {
    const htmlRes = await fetchWithTimeout(
      `https://www.youtube.com/channel/${encodeURIComponent(channelId)}/shorts`,
    );
    if (htmlRes.ok) {
      const html = await htmlRes.text();
      const parsed = parseYouTubeShortsHtml(html, 'YouTube', category, categoryLabel);
      if (parsed.items.length > 0) {
        channelFeedCache.set(cacheKey, {
          items: parsed.items,
          channelName: parsed.channelName,
          expiresAt: now + CHANNEL_CACHE_TTL_MS,
          staleUntil: now + STALE_CACHE_MAX_MS,
        });
        return parsed;
      }
    }
  } catch {
    // Fall back to Atom XML feed below
  }

  // Fallback: UUSH Shorts playlist or channel Atom XML feed
  const shortsPlaylist = channelIdToShortsPlaylistId(channelId);
  const feedUrls = shortsPlaylist
    ? [
        `https://www.youtube.com/feeds/videos.xml?playlist_id=${encodeURIComponent(shortsPlaylist)}`,
        `https://www.youtube.com/feeds/videos.xml?channel_id=${encodeURIComponent(channelId)}`,
      ]
    : [`https://www.youtube.com/feeds/videos.xml?channel_id=${encodeURIComponent(channelId)}`];

  for (const feedUrl of feedUrls) {
    try {
      const res = await fetchWithTimeout(feedUrl);
      if (!res.ok) continue;
      const xml = await res.text();
      const authorMatch = xml.match(/<feed[\s\S]*?<author>\s*<name>([\s\S]*?)<\/name>/);
      const feedChannelName = authorMatch ? authorMatch[1].trim() : '';
      const resolvedLabel =
        categoryLabel === 'Creator' && feedChannelName ? feedChannelName : categoryLabel;
      const items = parseYouTubeAtomFeed(
        xml,
        feedChannelName || 'YouTube',
        category,
        resolvedLabel,
      );
      if (items.length > 0) {
        const channelName = items[0].author || feedChannelName || 'YouTube';
        channelFeedCache.set(cacheKey, {
          items,
          channelName,
          expiresAt: now + CHANNEL_CACHE_TTL_MS,
          staleUntil: now + STALE_CACHE_MAX_MS,
        });
        return { items, channelName };
      }
    } catch {
      // Try next feed URL
    }
  }

  return { items: [], channelName: 'YouTube' };
}

async function fetchShortsForChannel(
  channelId: string,
  category: ShortsCategory = 'custom',
  categoryLabel = 'Creator',
): Promise<{
  items: ShortVideo[];
  channelName: string;
}> {
  const cacheKey = `${channelId}:${category}`;
  const cached = channelFeedCache.get(cacheKey);
  const now = Date.now();
  if (cached) {
    if (cached.expiresAt > now) {
      return { items: cached.items, channelName: cached.channelName };
    }
    if (cached.staleUntil > now) {
      // Serve immediately and refresh in background
      void refreshShortsForChannel(channelId, category, categoryLabel);
      return { items: cached.items, channelName: cached.channelName };
    }
  }

  return refreshShortsForChannel(channelId, category, categoryLabel);
}

let activeMixedFetch: Promise<{ source: 'live' | 'fallback'; items: ShortVideo[] }> | null = null;
let cachedMixedResponse: { source: 'live' | 'fallback'; items: ShortVideo[]; expiresAt: number } | null = null;

async function fetchMixedShortsPool(): Promise<{
  source: 'live' | 'fallback';
  items: ShortVideo[];
}> {
  if (cachedMixedResponse && cachedMixedResponse.expiresAt > Date.now()) {
    return { source: cachedMixedResponse.source, items: cachedMixedResponse.items };
  }
  if (activeMixedFetch) return activeMixedFetch;

  activeMixedFetch = (async () => {
    const seen = new Set<string>();
    const combined: ShortVideo[] = [];
    const BATCH_SIZE = 13;

    for (let i = 0; i < SHORTS_PRESETS.length; i += BATCH_SIZE) {
      const chunk = SHORTS_PRESETS.slice(i, i + BATCH_SIZE);
      const settled = await Promise.allSettled(
        chunk.map((preset) =>
          fetchShortsForChannel(preset.channelId, preset.id, preset.label),
        ),
      );

      for (const result of settled) {
        if (result.status !== 'fulfilled') continue;
        for (const item of result.value.items) {
          if (!seen.has(item.videoId)) {
            seen.add(item.videoId);
            combined.push(item);
          }
        }
      }
    }

    if (combined.length > 0) {
      cachedMixedResponse = {
        source: 'live',
        items: combined,
        expiresAt: Date.now() + 5 * 60 * 1000,
      };
      return { source: 'live' as const, items: combined };
    }

    return { source: 'fallback' as const, items: FALLBACK_MIXED_SHORTS };
  })();

  try {
    return await activeMixedFetch;
  } finally {
    activeMixedFetch = null;
  }
}

async function fetchSingleShortMetadata(videoId: string): Promise<ShortVideo> {
  try {
    const target = `https://www.youtube.com/shorts/${encodeURIComponent(videoId)}`;
    const res = await fetchWithTimeout(
      `https://www.youtube.com/oembed?url=${encodeURIComponent(target)}&format=json`,
      4500,
    );
    if (res.ok) {
      const data = (await res.json()) as { title?: string; author_name?: string };
      return makeShortVideo(
        videoId,
        data.title || 'YouTube Short',
        data.author_name || 'YouTube Creator',
        '',
        'custom',
        data.author_name || 'Shared Clip',
      );
    }
  } catch {
    // Fallback to minimal Short card if oEmbed fails
  }
  return makeShortVideo(videoId, 'Shared YouTube Short', 'YouTube', '', 'custom', 'Shared Clip');
}

const claimedTokenSecret = crypto.randomBytes(32);

function issueOwnerToken(): string {
  const exp = Date.now() + 12 * 60 * 60 * 1000;
  const nonce = crypto.randomBytes(12).toString('hex');
  const payload = `${exp}.${nonce}`;
  const sig = crypto
    .createHmac('sha256', claimedTokenSecret)
    .update(payload)
    .digest('hex');
  return `${payload}.${sig}`;
}

function verifyOwnerToken(token: string): boolean {
  const parts = token.split('.');
  if (parts.length !== 3) return false;
  const [expStr, nonce, sig] = parts;
  const exp = Number(expStr);
  if (!Number.isFinite(exp) || exp <= Date.now() || !nonce || !sig) return false;
  const expectedSig = crypto
    .createHmac('sha256', claimedTokenSecret)
    .update(`${expStr}.${nonce}`)
    .digest('hex');
  return verifyTimingSafeString(sig, expectedSig);
}

async function createApp() {
  const app = express();
  app.disable('x-powered-by');
  app.set('trust proxy', 1);
  app.use((_req, res, next) => {
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
    res.setHeader('Permissions-Policy', 'camera=*, display-capture=*, geolocation=(), microphone=*');
    next();
  });
  const liveDbStore = createLiveDbStore({
    dataDir: path.resolve(__dirname, '.data'),
  });

  const getBearerToken = (req: express.Request): string | null => {
    const authHeader = req.headers.authorization || '';
    const match = authHeader.match(/^Bearer\s+(.+)$/i);
    return match ? match[1].trim() : null;
  };

  // Large JSON parser exclusively for authenticated media uploads (up to 5MB binary -> ~7MB base64 JSON)
  app.post('/api/live/upload', express.json({ limit: '8mb' }), (req, res) => {
    res.setHeader('Cache-Control', 'no-store');
    const origin = req.headers.origin;
    if (origin) {
      const appUrl = (process.env.APP_URL || '').replace(/\/+$/, '');
      const allowed =
        (appUrl && origin === appUrl) ||
        /^https?:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/.test(origin) ||
        /^https:\/\/[a-z0-9-]+(\.[a-z0-9-]+)*\.(run\.app|aistudio\.google\.com)$/.test(origin);
      if (!allowed) {
        res.status(403).json({ error: 'Forbidden origin' });
        return;
      }
    }
    const token = getBearerToken(req);
    const bucket = typeof req.body?.bucket === 'string' ? req.body.bucket : '';
    const filePath = typeof req.body?.path === 'string' ? req.body.path : '';
    const bytesBase64 = typeof req.body?.bytesBase64 === 'string' ? req.body.bytesBase64 : '';
    const mimeType = typeof req.body?.mimeType === 'string' ? req.body.mimeType : 'application/octet-stream';
    if (!bucket || !filePath || !bytesBase64) {
      res.status(400).json({ error: 'Missing upload fields.' });
      return;
    }
    const result = liveDbStore.saveUpload(token, bucket, filePath, bytesBase64, mimeType);
    if (!result.ok) {
      res.status(result.error === 'Not authenticated' ? 401 : 400).json({ error: result.error });
      return;
    }
    res.json({ data: { path: result.path, publicUrl: result.publicUrl }, error: null });
  });

  app.get('/api/live/media/:key', (req, res) => {
    const key = typeof req.params['key'] === 'string' ? req.params['key'] : '';
    const media = liveDbStore.getUploadedMedia(key);
    if (!media) {
      res.status(404).send('Not found');
      return;
    }
    if (media.mime === 'image/svg+xml' || media.mime === 'text/html') {
      res.status(415).send('Unsupported media type');
      return;
    }
    res.setHeader('Cache-Control', 'public, max-age=31536000, immutable');
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.type(media.mime).send(media.buffer);
  });

  app.use(express.json({ limit: '64kb' }));

  app.post('/api/live/auth/signup', (req, res) => {
    res.setHeader('Cache-Control', 'no-store');
    const username = typeof req.body?.username === 'string' ? req.body.username : '';
    const password = typeof req.body?.password === 'string' ? req.body.password : '';
    const result = liveDbStore.signUp(username, password);
    if ('error' in result && result.error) {
      res.status(400).json({ data: { user: null, session: null }, error: { message: result.error } });
      return;
    }
    res.json({ data: { user: result.user, session: result.session }, error: null });
  });

  app.post('/api/live/auth/signin', (req, res) => {
    res.setHeader('Cache-Control', 'no-store');
    const email = typeof req.body?.email === 'string' ? req.body.email : '';
    const password = typeof req.body?.password === 'string' ? req.body.password : '';
    const result = liveDbStore.signInWithPassword(email, password);
    if ('error' in result && result.error) {
      res.status(401).json({ data: { user: null, session: null }, error: { message: result.error } });
      return;
    }
    res.json({ data: { user: result.user, session: result.session }, error: null });
  });

  app.post('/api/live/auth/owner-signin', (req, res) => {
    res.setHeader('Cache-Control', 'no-store');
    const ownerToken = typeof req.body?.ownerToken === 'string' ? req.body.ownerToken : '';
    if (!ownerToken || !verifyOwnerToken(ownerToken)) {
      res.status(401).json({ error: 'Valid owner verification token required.' });
      return;
    }
    const result = liveDbStore.signInVerifiedOwner();
    if ('error' in result && result.error) {
      res.status(500).json({ error: result.error });
      return;
    }
    res.json({ session: result.session, user: result.user });
  });

  app.post('/api/live/auth/signin-by-id', (req, res) => {
    res.setHeader('Cache-Control', 'no-store');
    const loginId = typeof req.body?.loginId === 'string' ? req.body.loginId : '';
    const result = liveDbStore.signInById(loginId);
    if ('error' in result && result.error) {
      res.status(401).json({ error: result.error });
      return;
    }
    res.json({ session: result.session, user: result.user });
  });

  app.post('/api/live/auth/signout', (req, res) => {
    res.setHeader('Cache-Control', 'no-store');
    const token = getBearerToken(req);
    liveDbStore.signOut(token);
    res.json({ error: null });
  });

  app.get('/api/live/auth/session', (req, res) => {
    res.setHeader('Cache-Control', 'no-store');
    const token = getBearerToken(req);
    const { session } = liveDbStore.getSession(token);
    res.json({ data: { session }, error: null });
  });

  app.post('/api/live/auth/update-password', (req, res) => {
    res.setHeader('Cache-Control', 'no-store');
    const token = getBearerToken(req);
    const password = typeof req.body?.password === 'string' ? req.body.password : '';
    const result = liveDbStore.updateUserPassword(token, password);
    if ('error' in result && result.error) {
      res.status(400).json({ data: { user: null }, error: { message: result.error } });
      return;
    }
    res.json({ data: { user: result.user }, error: null });
  });

  app.post('/api/live/query', (req, res) => {
    res.setHeader('Cache-Control', 'no-store');
    const token = getBearerToken(req);
    const result = liveDbStore.executeQuery(token, req.body);
    res.json(result);
  });

  app.post('/api/live/rpc', (req, res) => {
    res.setHeader('Cache-Control', 'no-store');
    const token = getBearerToken(req);
    const fn = typeof req.body?.fn === 'string' ? req.body.fn : '';
    const params = req.body?.params && typeof req.body.params === 'object' ? req.body.params : {};
    const result = liveDbStore.executeRpc(token, fn, params);
    res.json(result);
  });

  app.get('/api/auth/owner-status', (_req, res) => {
    res.setHeader('Cache-Control', 'no-store');
    res.json(ownerAuthStore.getStatus());
  });

  app.post('/api/auth/owner-claim', (req, res) => {
    res.setHeader('Cache-Control', 'no-store');
    const password = typeof req.body?.password === 'string' ? req.body.password : '';
    const result = ownerAuthStore.claimPassword(password);
    if (!result.ok) {
      res.status(result.reason === 'already_configured' ? 409 : 400).json({ error: result.error });
      return;
    }
    res.json({ ok: true, ownerToken: issueOwnerToken() });
  });

  app.post('/api/auth/owner-verify', (req, res) => {
    res.setHeader('Cache-Control', 'no-store');
    const ip = req.ip || 'local';
    if (!checkRateLimit(ip)) {
      res.status(429).json({ error: 'Too many attempts. Please wait a minute and try again.' });
      return;
    }
    const password = typeof req.body?.password === 'string' ? req.body.password : '';
    if (!password || password.length > 128) {
      res.status(400).json({ error: 'Invalid login credentials' });
      return;
    }

    const result = ownerAuthStore.verifyPassword(password);
    if (!result.ok) {
      if (result.reason === 'unclaimed') {
        res.status(409).json({
          error: 'Owner password has not been set up yet.',
          needsClaim: true,
        });
        return;
      }
      recordAuthFailure(ip);
      res.status(401).json({ error: 'Invalid login credentials' });
      return;
    }
    clearAuthFailures(ip);
    res.json({ ok: true, ownerToken: issueOwnerToken() });
  });

  app.post('/api/auth/owner-change', (req, res) => {
    res.setHeader('Cache-Control', 'no-store');
    const authHeader = req.headers.authorization || '';
    const match = authHeader.match(/^Bearer\s+(.+)$/i);
    const token = match ? match[1].trim() : '';
    if (!token || !verifyOwnerToken(token)) {
      res.status(401).json({ error: 'Sign in as owner before changing the owner password.' });
      return;
    }
    const newPassword = typeof req.body?.newPassword === 'string' ? req.body.newPassword : '';
    const result = ownerAuthStore.changePassword(newPassword);
    if (!result.ok) {
      res.status(result.reason === 'env_managed' ? 403 : 400).json({ error: result.error });
      return;
    }
    res.json({ ok: true });
  });

  app.get('/api/shorts', async (req, res) => {
    const videoQuery = typeof req.query.video === 'string' ? req.query.video.trim() : '';
    const handleQuery = typeof req.query.handle === 'string' ? req.query.handle.trim() : '';
    const channelQuery = typeof req.query.channelId === 'string' ? req.query.channelId.trim() : '';
    const modeQuery = typeof req.query.mode === 'string' ? req.query.mode.trim() : '';

    if (
      videoQuery.length > 300 ||
      handleQuery.length > 300 ||
      channelQuery.length > 100 ||
      modeQuery.length > 40
    ) {
      res.status(400).json({ error: 'Query parameter is too long.' });
      return;
    }

    if (videoQuery) {
      const videoId = extractYouTubeVideoId(videoQuery);
      if (!videoId) {
        res.status(400).json({ error: 'Please enter a valid YouTube or Shorts link.' });
        return;
      }
      const [item, mixed] = await Promise.all([
        fetchSingleShortMetadata(videoId),
        fetchMixedShortsPool(),
      ]);
      const rest = mixed.items.filter((v) => v.videoId !== item.videoId);
      res.json({
        source: 'live',
        channelTitle: item.author,
        items: [item, ...rest],
      });
      return;
    }

    if (modeQuery === 'mixed' || (!channelQuery && !handleQuery)) {
      const mixed = await fetchMixedShortsPool();
      res.json({
        source: mixed.source,
        channelTitle: 'Mixed Personalized Shorts',
        items: mixed.items,
      });
      return;
    }

    let targetChannelId = SHORTS_PRESETS[0].channelId;
    let targetLabel = SHORTS_PRESETS[0].label;
    let targetCategory: ShortsCategory = SHORTS_PRESETS[0].id;

    if (channelQuery) {
      if (!isValidChannelId(channelQuery)) {
        res.status(400).json({ error: 'Invalid YouTube channel ID.' });
        return;
      }
      targetChannelId = channelQuery;
      const preset = SHORTS_PRESETS.find((p) => p.channelId === channelQuery);
      targetLabel = preset ? preset.label : 'YouTube Channel';
      targetCategory = preset ? preset.id : 'custom';
    } else if (handleQuery) {
      const maybeVideo = extractYouTubeVideoId(handleQuery);
      if (maybeVideo) {
        const [item, mixed] = await Promise.all([
          fetchSingleShortMetadata(maybeVideo),
          fetchMixedShortsPool(),
        ]);
        const rest = mixed.items.filter((v) => v.videoId !== item.videoId);
        res.json({
          source: 'live',
          channelTitle: item.author,
          items: [item, ...rest],
        });
        return;
      }

      const resolved = await resolveChannelIdFromHandle(handleQuery);
      if (!resolved) {
        res.status(404).json({
          error: 'Could not find that YouTube channel handle or Shorts link.',
        });
        return;
      }
      targetChannelId = resolved;
      const preset = SHORTS_PRESETS.find((p) => p.channelId === resolved);
      targetLabel = preset
        ? preset.label
        : handleQuery.startsWith('@')
          ? handleQuery
          : `@${handleQuery}`;
      targetCategory = preset ? preset.id : 'custom';
    }

    const { items, channelName } = await fetchShortsForChannel(
      targetChannelId,
      targetCategory,
      targetLabel,
    );
    if (items.length > 0) {
      res.json({
        source: 'live',
        channelId: targetChannelId,
        channelTitle: channelName || targetLabel,
        items,
      });
      return;
    }

    if (targetChannelId === SHORTS_PRESETS[0].channelId) {
      res.json({
        source: 'fallback',
        channelId: targetChannelId,
        channelTitle: 'Marvel Entertainment',
        items: FALLBACK_MARVEL_SHORTS,
      });
      return;
    }

    res.status(404).json({ error: 'No Shorts were found for that channel yet.' });
  });

  app.get('/api/shorts/account', async (req, res) => {
    res.setHeader('Cache-Control', 'no-store');
    const authHeader = req.headers.authorization || '';
    const tokenMatch = authHeader.match(/^Bearer\s+(.+)$/i);
    const accessToken = tokenMatch ? tokenMatch[1].trim() : '';
    if (!accessToken) {
      res.status(401).json({ error: 'Sign in with Google to load your personal YouTube feed.' });
      return;
    }
    if (!isValidBearerTokenFormat(accessToken)) {
      res.status(400).json({ error: 'Malformed authorization token.' });
      return;
    }

    const ytHeaders = { Authorization: `Bearer ${accessToken}` };

    try {
      const [meRes, subsRes, likesRes] = await Promise.all([
        fetchWithTimeout('https://www.googleapis.com/youtube/v3/channels?part=snippet&mine=true', 6000, ytHeaders),
        fetchWithTimeout('https://www.googleapis.com/youtube/v3/subscriptions?part=snippet&mine=true&maxResults=50&order=relevance', 6500, ytHeaders),
        fetchWithTimeout('https://www.googleapis.com/youtube/v3/videos?part=snippet,contentDetails&myRating=like&maxResults=40', 6500, ytHeaders),
      ]);

      if (meRes.status === 401 || subsRes.status === 401 || likesRes.status === 401) {
        res.status(401).json({ error: 'Your Google YouTube session expired. Please sign in again.' });
        return;
      }

      if (!subsRes.ok && !likesRes.ok) {
        const errPayload = await subsRes.text().catch(() => '');
        const apiDisabled = errPayload.includes('accessNotConfigured') || subsRes.status === 403;
        res.status(subsRes.status === 403 ? 403 : 502).json({
          error: apiDisabled
            ? 'Enable the YouTube Data API v3 in your Google Cloud project to load your personal feed.'
            : 'Could not read your YouTube feed right now.',
        });
        return;
      }

      let accountTitle = 'Your YouTube';
      if (meRes.ok) {
        const meJson = (await meRes.json()) as {
          items?: { snippet?: { title?: string } }[];
        };
        const title = meJson.items?.[0]?.snippet?.title?.trim();
        if (title) accountTitle = title;
      }

      const channelMeta = new Map<string, string>();

      if (subsRes.ok) {
        const subsJson = (await subsRes.json()) as {
          items?: {
            snippet?: {
              title?: string;
              resourceId?: { channelId?: string };
            };
          }[];
        };
        for (const sub of subsJson.items ?? []) {
          const cid = sub.snippet?.resourceId?.channelId?.trim() ?? '';
          if (isValidChannelId(cid) && !channelMeta.has(cid)) {
            channelMeta.set(cid, sub.snippet?.title?.trim() || 'Subscribed');
          }
        }
      }

      const likedShorts: ShortVideo[] = [];
      if (likesRes.ok) {
        const likesJson = (await likesRes.json()) as {
          items?: {
            id?: string;
            snippet?: {
              title?: string;
              channelTitle?: string;
              channelId?: string;
              publishedAt?: string;
              description?: string;
            };
            contentDetails?: { duration?: string };
          }[];
        };
        for (const vid of likesJson.items ?? []) {
          const vidId = vid.id?.trim() ?? '';
          const title = vid.snippet?.title?.trim() ?? '';
          const channelTitle = vid.snippet?.channelTitle?.trim() || 'YouTube';
          const cid = vid.snippet?.channelId?.trim() ?? '';
          const durationSec = vid.contentDetails?.duration
            ? parseIsoDurationSeconds(vid.contentDetails.duration)
            : null;
          const looksLikeShort =
            (durationSec !== null && durationSec <= 185) ||
            /#shorts?\b/i.test(`${title} ${vid.snippet?.description ?? ''}`);

          if (isValidVideoId(vidId) && looksLikeShort) {
            likedShorts.push(
              makeShortVideo(
                vidId,
                title || 'Liked Short',
                channelTitle,
                vid.snippet?.publishedAt || '',
                'account',
                'Liked on YouTube',
              ),
            );
          }
          if (isValidChannelId(cid) && !channelMeta.has(cid)) {
            channelMeta.set(cid, channelTitle);
          }
        }
      }

      const targetChannels = Array.from(channelMeta.entries()).slice(0, 22);
      const perChannelLists: ShortVideo[][] = [];

      const SUB_BATCH = 11;
      for (let i = 0; i < targetChannels.length; i += SUB_BATCH) {
        const chunk = targetChannels.slice(i, i + SUB_BATCH);
        const settled = await Promise.allSettled(
          chunk.map(([cid, label]) => fetchShortsForChannel(cid, 'account', label)),
        );
        for (const result of settled) {
          if (result.status === 'fulfilled' && result.value.items.length > 0) {
            perChannelLists.push(result.value.items);
          }
        }
      }

      // Interleave subscribed channels round-robin so every creator appears quickly
      const seen = new Set<string>();
      const accountItems: ShortVideo[] = [];

      for (const liked of likedShorts) {
        if (!seen.has(liked.videoId)) {
          seen.add(liked.videoId);
          accountItems.push(liked);
        }
      }

      let added = true;
      let cursor = 0;
      while (added) {
        added = false;
        for (const list of perChannelLists) {
          if (cursor < list.length) {
            const item = list[cursor];
            if (!seen.has(item.videoId)) {
              seen.add(item.videoId);
              accountItems.push(item);
            }
            added = true;
          }
        }
        cursor++;
      }

      res.json({
        source: 'youtube-account',
        accountTitle,
        subscriptionsCount: targetChannels.length,
        likedShortsCount: likedShorts.length,
        items: accountItems,
      });
    } catch {
      res.status(502).json({ error: 'Failed to reach YouTube to load your account feed.' });
    }
  });

  app.get('/api/health', (_req, res) => {
    res.json({ ok: true });
  });

  const server = http.createServer(app);

  if (!IS_PROD) {
    const viteReady = (async () => {
      const { createServer: createViteServer } = await import('vite');
      const vite = await createViteServer({
        server: {
          middlewareMode: true,
          // Share the app's HTTP server so HMR works through the single exposed port
          // instead of Vite's default standalone port (24678), which proxies can't reach.
          hmr: process.env.DISABLE_HMR === 'true' ? false : { server },
        },
        appType: 'spa',
      });
      return vite.middlewares;
    })();

    viteReady.catch((err) => {
      console.error('Failed to initialize Vite dev middleware:', err);
    });

    app.use((req, res, next) => {
      viteReady
        .then((middlewares) => middlewares(req, res, next))
        .catch(next);
    });
  } else {
    const distDir = path.resolve(__dirname, 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req, res) => {
      const indexFile = path.join(distDir, 'index.html');
      if (fs.existsSync(indexFile)) {
        res.sendFile(indexFile);
      } else {
        res.status(404).send('Build output not found.');
      }
    });
  }

  server.listen(PORT, '0.0.0.0', () => {
    console.log(`Server listening on http://0.0.0.0:${PORT}`);
    setTimeout(() => {
      void fetchMixedShortsPool();
    }, 5000);
  });

  // Real-time WebSocket hub for live cross-device sync (database changes, ephemeral broadcasts, presence)
  interface LiveWsClient {
    ws: WebSocket;
    userId: string | null;
    isAlive: boolean;
  }

  const wsClients = new Set<LiveWsClient>();
  // channelName -> Map<WebSocket, { presenceKey: string; meta: Record<string, unknown> }>
  const wsPresence = new Map<string, Map<WebSocket, { presenceKey: string; meta: Record<string, unknown> }>>();

  const buildPresenceState = (channel: string): Record<string, Record<string, unknown>[]> => {
    const channelMap = wsPresence.get(channel);
    const state: Record<string, Record<string, unknown>[]> = {};
    if (!channelMap) return state;
    for (const entry of channelMap.values()) {
      if (!state[entry.presenceKey]) state[entry.presenceKey] = [];
      state[entry.presenceKey].push(entry.meta);
    }
    return state;
  };

  const broadcastPresenceSync = (channel: string) => {
    const payload = JSON.stringify({
      type: 'presence_sync',
      channel,
      state: buildPresenceState(channel),
    });
    for (const client of wsClients) {
      if (client.ws.readyState === WebSocket.OPEN && client.userId) {
        client.ws.send(payload);
      }
    }
  };

  // noServer + manual routing: attaching with `path` would reject every other upgrade
  // (including Vite HMR) with a 400.
  const wss = new WebSocketServer({ noServer: true });

  server.on('upgrade', (req, socket, head) => {
    const pathname = (req.url || '').split('?')[0];
    if (pathname !== '/ws/live') return;
    wss.handleUpgrade(req, socket, head, (ws) => {
      wss.emit('connection', ws, req);
    });
  });

  wss.on('connection', (ws) => {
    const client: LiveWsClient = { ws, userId: null, isAlive: true };
    wsClients.add(client);

    ws.on('pong', () => {
      client.isAlive = true;
    });

    ws.on('message', (raw) => {
      let msg: Record<string, unknown> | null = null;
      try {
        const text = typeof raw === 'string' ? raw : raw.toString('utf8');
        if (text.length > 64 * 1024) return;
        msg = JSON.parse(text) as Record<string, unknown>;
      } catch {
        return;
      }
      if (!msg || typeof msg.type !== 'string') return;

      if (msg.type === 'auth') {
        const token = typeof msg.token === 'string' ? msg.token : null;
        client.userId = liveDbStore.getUserIdByToken(token);
        if (ws.readyState === WebSocket.OPEN) {
          ws.send(JSON.stringify({ type: 'auth_ok', userId: client.userId }));
        }
        return;
      }

      if (!client.userId) return;

      if (msg.type === 'broadcast') {
        const channel = typeof msg.channel === 'string' ? msg.channel.slice(0, 120) : '';
        const event = typeof msg.event === 'string' ? msg.event.slice(0, 80) : '';
        if (!channel || !event) return;
        const outbound = JSON.stringify({
          type: 'broadcast',
          channel,
          event,
          payload: msg.payload ?? {},
        });
        for (const other of wsClients) {
          if (other !== client && other.ws.readyState === WebSocket.OPEN && other.userId) {
            other.ws.send(outbound);
          }
        }
        return;
      }

      if (msg.type === 'presence_track') {
        const channel = typeof msg.channel === 'string' ? msg.channel.slice(0, 120) : '';
        const presenceKey =
          typeof msg.presenceKey === 'string' && msg.presenceKey.trim()
            ? msg.presenceKey.slice(0, 80)
            : client.userId;
        const meta =
          msg.meta && typeof msg.meta === 'object' && !Array.isArray(msg.meta)
            ? (msg.meta as Record<string, unknown>)
            : {};
        if (!channel) return;
        let chMap = wsPresence.get(channel);
        if (!chMap) {
          chMap = new Map();
          wsPresence.set(channel, chMap);
        }
        chMap.set(ws, { presenceKey, meta });
        broadcastPresenceSync(channel);
        return;
      }

      if (msg.type === 'presence_untrack') {
        const channel = typeof msg.channel === 'string' ? msg.channel.slice(0, 120) : '';
        if (!channel) return;
        const chMap = wsPresence.get(channel);
        if (chMap && chMap.delete(ws)) {
          if (chMap.size === 0) wsPresence.delete(channel);
          broadcastPresenceSync(channel);
        }
        return;
      }

      if (msg.type === 'presence_query') {
        const channel = typeof msg.channel === 'string' ? msg.channel.slice(0, 120) : '';
        if (!channel || ws.readyState !== WebSocket.OPEN) return;
        ws.send(
          JSON.stringify({
            type: 'presence_sync',
            channel,
            state: buildPresenceState(channel),
          }),
        );
      }
    });

    ws.on('close', () => {
      wsClients.delete(client);
      const changedChannels: string[] = [];
      for (const [chName, chMap] of wsPresence.entries()) {
        if (chMap.delete(ws)) {
          changedChannels.push(chName);
          if (chMap.size === 0) wsPresence.delete(chName);
        }
      }
      changedChannels.forEach(broadcastPresenceSync);
    });
  });

  liveDbStore.onPgChange((event) => {
    for (const client of wsClients) {
      if (client.ws.readyState !== WebSocket.OPEN || !client.userId) continue;
      const check = liveDbStore.canViewerReceivePgChange(client.userId, event);
      if (!check.allowed) continue;
      client.ws.send(
        JSON.stringify({
          type: 'pg_change',
          table: event.table,
          eventType: event.eventType,
          newRow: check.sanitizedNew,
          oldRow: check.sanitizedOld,
        }),
      );
    }
  });

  const heartbeatTimer = setInterval(() => {
    for (const client of wsClients) {
      if (!client.isAlive) {
        client.ws.terminate();
        wsClients.delete(client);
        continue;
      }
      client.isAlive = false;
      client.ws.ping();
    }
  }, 30_000);
  heartbeatTimer.unref?.();

  server.on('error', (err) => {
    console.error('Server listen error:', err);
    process.exit(1);
  });
}

createApp().catch((err) => {
  console.error('Failed to start server:', err);
  process.exit(1);
});
