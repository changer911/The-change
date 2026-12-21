export type ShortsCategory =
  | 'marvel'
  | 'gaming'
  | 'tech'
  | 'space'
  | 'cinema'
  | 'challenges'
  | 'science'
  | 'engineering'
  | 'sports'
  | 'food'
  | 'anime'
  | 'music'
  | 'comedy'
  | 'nature'
  | 'cars'
  | 'account'
  | 'custom';

export interface ShortVideo {
  videoId: string;
  title: string;
  author: string;
  publishedAt: string;
  thumbnailUrl: string;
  shortsUrl: string;
  category: ShortsCategory;
  categoryLabel: string;
}

export interface ShortsPresetChannel {
  id: Exclude<ShortsCategory, 'custom' | 'account'>;
  label: string;
  handle: string;
  channelId: string;
}

export const SHORTS_PRESETS: ShortsPresetChannel[] = [
  { id: 'marvel', label: 'Marvel', handle: '@marvel', channelId: 'UCvC4D8onUfXzvjTOM-dBfEA' },
  { id: 'gaming', label: 'Gaming', handle: '@IGN', channelId: 'UCKy1dAqELo0zrOtPkf0eTMw' },
  { id: 'gaming', label: 'Gaming', handle: '@PlayStation', channelId: 'UC-2Y8dQb0S6DtpxNgAKoJKA' },
  { id: 'gaming', label: 'Gaming', handle: '@NintendoAmerica', channelId: 'UCGIY_O-8vW4rfX98KlMkvRg' },
  { id: 'tech', label: 'Tech', handle: '@mkbhd', channelId: 'UCBJycsmduvYEL83R_U4JriQ' },
  { id: 'tech', label: 'Tech', handle: '@LinusTechTips', channelId: 'UCXuqSBlHAE6Xw-yeJA0Tunw' },
  { id: 'tech', label: 'Tech', handle: '@Mrwhosetheboss', channelId: 'UCMiJRAwDNSNzuYeN2uWa0pA' },
  { id: 'space', label: 'Space', handle: '@NASA', channelId: 'UCLA_DiR1FfKNvjuUpBHmylQ' },
  { id: 'cinema', label: 'Cinema', handle: '@UniversalPictures', channelId: 'UCq0OueAsdxH6b8nyAspwViw' },
  { id: 'cinema', label: 'Cinema', handle: '@dcofficial', channelId: 'UCiifkYAs_bq1pt_zbNAzYGg' },
  { id: 'challenges', label: 'Challenges', handle: '@MrBeast', channelId: 'UCX6OQ3DkcsbYNE6H8uQQuVA' },
  { id: 'challenges', label: 'Challenges', handle: '@dudeperfect', channelId: 'UCRijo3ddMTht_IHyNSNXpNQ' },
  { id: 'science', label: 'Science', handle: '@veritasium', channelId: 'UCHnyfMqiRRG1u-2MsSQLbXA' },
  { id: 'science', label: 'Science', handle: '@kurzgesagt', channelId: 'UCsXVk37bltHxD1rDPwtNM8Q' },
  { id: 'engineering', label: 'Engineering', handle: '@MarkRober', channelId: 'UCY1kMZp36IQSyNx_9h4mpCg' },
  { id: 'sports', label: 'Sports', handle: '@NBA', channelId: 'UCWJ2lWNubArHWmf3FIHbfcQ' },
  { id: 'sports', label: 'Sports', handle: '@redbull', channelId: 'UCblfuW_4rakIf2h6aqANefA' },
  { id: 'sports', label: 'Sports', handle: '@espn', channelId: 'UCiWLfSweyRNmLpgEHekhoAg' },
  { id: 'food', label: 'Food', handle: '@JoshuaWeissman', channelId: 'UChBEbMKI1eCcejTtmI32UEw' },
  { id: 'food', label: 'Food', handle: '@NickDiGiovanni', channelId: 'UCMyOj6fhvKFMjxUCp3b_3gA' },
  { id: 'anime', label: 'Anime', handle: '@crunchyroll', channelId: 'UC6pGDc4bFGD1_36IKv3FnYg' },
  { id: 'music', label: 'Music', handle: '@Spotify', channelId: 'UCRMqQWxCWE0VMvtUElm-rEA' },
  { id: 'music', label: 'Music', handle: '@Vevo', channelId: 'UC2pmfLm7iq6Ov1UwYrWYkZA' },
  { id: 'comedy', label: 'Comedy', handle: '@ZachKing', channelId: 'UCq8DICunczvLuJJq414110A' },
  { id: 'nature', label: 'Nature', handle: '@NatGeo', channelId: 'UCpVm7bg6pXKo1Pr6k5kxG9A' },
  { id: 'cars', label: 'Cars', handle: '@TopGear', channelId: 'UCjOl2AUblVmg2rA_cRgZkFg' },
];

const VIDEO_ID_REGEX = /^[A-Za-z0-9_-]{11}$/;
const CHANNEL_ID_REGEX = /^UC[A-Za-z0-9_-]{10,40}$/;
const HANDLE_REGEX = /^[A-Za-z0-9_.-]{2,60}$/;

const ALLOWED_YOUTUBE_HOSTS = new Set([
  'youtube.com',
  'www.youtube.com',
  'm.youtube.com',
  'youtube-nocookie.com',
  'www.youtube-nocookie.com',
  'youtu.be',
]);

export function isValidVideoId(id: string): boolean {
  return VIDEO_ID_REGEX.test(id.trim());
}

export function isValidChannelId(channelId: string): boolean {
  return CHANNEL_ID_REGEX.test(channelId.trim());
}

export function channelIdToShortsPlaylistId(channelId: string): string | null {
  const trimmed = channelId.trim();
  if (!isValidChannelId(trimmed)) return null;
  return `UUSH${trimmed.slice(2)}`;
}

export function validateYouTubeHandle(input: string): string | null {
  const trimmed = input.trim();
  if (!trimmed) return null;

  if (/^https?:\/\//i.test(trimmed)) {
    try {
      const parsed = new URL(trimmed);
      if (!ALLOWED_YOUTUBE_HOSTS.has(parsed.hostname.toLowerCase())) {
        return null;
      }
      const match = parsed.pathname.match(/^\/@([A-Za-z0-9_.-]{2,60})/);
      return match ? match[1] : null;
    } catch {
      return null;
    }
  }

  const stripped = trimmed.startsWith('@') ? trimmed.slice(1) : trimmed;
  return HANDLE_REGEX.test(stripped) ? stripped : null;
}

export function extractYouTubeVideoId(input: string): string | null {
  const trimmed = input.trim();
  if (!trimmed) return null;
  if (isValidVideoId(trimmed)) return trimmed;

  try {
    const withProtocol = /^https?:\/\//i.test(trimmed)
      ? trimmed
      : /^(?:www\.|m\.)?(?:youtube\.com|youtu\.be)\//i.test(trimmed)
        ? `https://${trimmed}`
        : null;
    if (!withProtocol) return null;

    const url = new URL(withProtocol);
    if (url.protocol !== 'https:' && url.protocol !== 'http:') return null;
    const host = url.hostname.toLowerCase();
    if (!ALLOWED_YOUTUBE_HOSTS.has(host)) return null;

    if (host === 'youtu.be') {
      const candidate = url.pathname.replace(/^\/+/, '').split('/')[0] ?? '';
      return isValidVideoId(candidate) ? candidate : null;
    }

    const segments = url.pathname.split('/').filter(Boolean);
    if (segments[0] === 'shorts' || segments[0] === 'embed' || segments[0] === 'live') {
      const candidate = segments[1] ?? '';
      return isValidVideoId(candidate) ? candidate : null;
    }

    if (segments[0] === 'watch' || url.pathname === '/') {
      const v = url.searchParams.get('v') ?? '';
      return isValidVideoId(v) ? v : null;
    }

    return null;
  } catch {
    return null;
  }
}

export function findYouTubeShortsUrlsInText(text: string): { url: string; videoId: string }[] {
  if (!text) return [];
  const urlMatches = text.match(/https?:\/\/[^\s<>"{}|\\^`[\]]+/gi) ?? [];
  const seen = new Set<string>();
  const results: { url: string; videoId: string }[] = [];

  for (const rawUrl of urlMatches) {
    const cleaned = rawUrl.replace(/[),.!?;:]+$/, '');
    const videoId = extractYouTubeVideoId(cleaned);
    if (videoId && !seen.has(videoId)) {
      seen.add(videoId);
      results.push({ url: cleaned, videoId });
    }
  }
  return results;
}

export function decodeXmlEntities(value: string): string {
  return value
    .replace(/&amp;/g, '&')
    .replace(/&quot;/g, '"')
    .replace(/&#39;|&apos;/g, "'")
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&#(\d+);/g, (_, num) => {
      const code = Number(num);
      return Number.isFinite(code) && code > 0 && code < 0x10ffff
        ? String.fromCodePoint(code)
        : '';
    });
}

export function buildYouTubeThumbnailUrl(videoId: string): string {
  return `https://i.ytimg.com/vi/${encodeURIComponent(videoId)}/hqdefault.jpg`;
}

export function buildYouTubeShortsWatchUrl(videoId: string): string {
  return `https://www.youtube.com/shorts/${encodeURIComponent(videoId)}`;
}

export function buildYouTubeEmbedUrl(
  videoId: string,
  options: { autoplay?: boolean; muted?: boolean } = {},
): string {
  const safeId = encodeURIComponent(videoId);
  const params = new URLSearchParams({
    autoplay: options.autoplay ? '1' : '0',
    mute: options.muted ? '1' : '0',
    loop: '1',
    playlist: videoId,
    playsinline: '1',
    rel: '0',
    modestbranding: '1',
  });
  return `https://www.youtube.com/embed/${safeId}?${params.toString()}`;
}

export function makeShortVideo(
  videoId: string,
  title: string,
  author: string,
  publishedAt = '',
  category: ShortsCategory = 'custom',
  categoryLabel = 'Creator',
): ShortVideo {
  return {
    videoId,
    title: title.trim() || 'YouTube Short',
    author: author.trim() || 'YouTube',
    publishedAt,
    thumbnailUrl: buildYouTubeThumbnailUrl(videoId),
    shortsUrl: buildYouTubeShortsWatchUrl(videoId),
    category,
    categoryLabel,
  };
}

export function parseYouTubeAtomFeed(
  xml: string,
  fallbackAuthor = 'YouTube',
  category: ShortsCategory = 'custom',
  categoryLabel = 'Creator',
): ShortVideo[] {
  if (!xml) return [];
  const entryRegex = /<entry>([\s\S]*?)<\/entry>/g;
  const items: ShortVideo[] = [];
  const seen = new Set<string>();
  let match: RegExpExecArray | null;

  while ((match = entryRegex.exec(xml)) !== null) {
    const entry = match[1];
    const idMatch = entry.match(/<yt:videoId>([^<]+)<\/yt:videoId>/);
    const videoId = idMatch ? idMatch[1].trim() : '';
    if (!isValidVideoId(videoId) || seen.has(videoId)) continue;
    seen.add(videoId);

    const titleMatch = entry.match(/<title>([\s\S]*?)<\/title>/);
    const authorMatch = entry.match(/<author>[\s\S]*?<name>([\s\S]*?)<\/name>[\s\S]*?<\/author>/);
    const publishedMatch = entry.match(/<published>([^<]+)<\/published>/);

    const title = decodeXmlEntities(titleMatch ? titleMatch[1] : 'YouTube Short').trim();
    const author = decodeXmlEntities(authorMatch ? authorMatch[1] : fallbackAuthor).trim();
    const publishedAt = publishedMatch ? publishedMatch[1].trim() : '';

    items.push(makeShortVideo(videoId, title, author, publishedAt, category, categoryLabel));
  }

  return items;
}

export function parseYouTubeShortsHtml(
  html: string,
  fallbackAuthor = 'YouTube',
  category: ShortsCategory = 'custom',
  categoryLabel = 'Creator',
): { items: ShortVideo[]; channelName: string } {
  if (!html) return { items: [], channelName: fallbackAuthor };
  const match = html.match(/var ytInitialData = (\{[\s\S]*?\});<\/script>/);
  if (!match) return { items: [], channelName: fallbackAuthor };

  try {
    const data = JSON.parse(match[1]) as {
      metadata?: { channelMetadataRenderer?: { title?: string } };
      contents?: {
        twoColumnBrowseResultsRenderer?: {
          tabs?: {
            tabRenderer?: {
              selected?: boolean;
              title?: string;
              content?: {
                richGridRenderer?: {
                  contents?: {
                    richItemRenderer?: {
                      content?: {
                        shortsLockupViewModel?: {
                          accessibilityText?: string;
                          onTap?: {
                            innertubeCommand?: {
                              reelWatchEndpoint?: { videoId?: string };
                            };
                          };
                          overlayMetadata?: {
                            primaryText?: { content?: string };
                          };
                        };
                      };
                    };
                  }[];
                };
              };
            };
          }[];
        };
      };
    };

    const channelName =
      data.metadata?.channelMetadataRenderer?.title?.trim() || fallbackAuthor;
    const tabs = data.contents?.twoColumnBrowseResultsRenderer?.tabs ?? [];
    const items: ShortVideo[] = [];
    const seen = new Set<string>();

    for (const tab of tabs) {
      const gridItems = tab.tabRenderer?.content?.richGridRenderer?.contents ?? [];
      for (const entry of gridItems) {
        const vm = entry.richItemRenderer?.content?.shortsLockupViewModel;
        if (!vm) continue;
        const videoId = vm.onTap?.innertubeCommand?.reelWatchEndpoint?.videoId?.trim() ?? '';
        if (!isValidVideoId(videoId) || seen.has(videoId)) continue;
        seen.add(videoId);

        const rawTitle =
          vm.overlayMetadata?.primaryText?.content?.trim() ||
          vm.accessibilityText?.split(',')[0]?.trim() ||
          'YouTube Short';

        items.push(
          makeShortVideo(videoId, rawTitle, channelName, '', category, categoryLabel),
        );
      }
    }

    return { items, channelName };
  } catch {
    return { items: [], channelName: fallbackAuthor };
  }
}

export const FALLBACK_MARVEL_SHORTS: ShortVideo[] = [
  makeShortVideo('4URxYUR3zus', 'Doom is here.', 'Marvel Entertainment', '2025-03-26T00:00:00Z', 'marvel', 'Marvel'),
  makeShortVideo('HgJXvb7utnM', 'Ready for this team-up.', 'Marvel Entertainment', '2025-03-26T00:00:00Z', 'marvel', 'Marvel'),
  makeShortVideo('sMpr91Mbr6o', 'UK Fan Event Highlights', 'Marvel Entertainment', '2025-03-25T00:00:00Z', 'marvel', 'Marvel'),
  makeShortVideo('_TS9oWGDbcM', 'Cyclops & Gambit', 'Marvel Entertainment', '2025-03-24T00:00:00Z', 'marvel', 'Marvel'),
  makeShortVideo('69ABhVDHOMk', 'The Avengers assembled in London', 'Marvel Entertainment', '2025-03-24T00:00:00Z', 'marvel', 'Marvel'),
  makeShortVideo('RUjMypm_XBE', 'Avengers: Doomsday Cast Roll Call', 'Marvel Entertainment', '2025-03-23T00:00:00Z', 'marvel', 'Marvel'),
  makeShortVideo('XneT_bjHwow', '"Don\'t they know it\'s the end of the world?"', 'Marvel Entertainment', '2025-03-22T00:00:00Z', 'marvel', 'Marvel'),
  makeShortVideo('yIJ-mnh8JrQ', 'Inside the Marvel Studios Teaser', 'Marvel Entertainment', '2025-03-21T00:00:00Z', 'marvel', 'Marvel'),
];

export const FALLBACK_MIXED_SHORTS: ShortVideo[] = [
  ...FALLBACK_MARVEL_SHORTS,
  makeShortVideo('NjJLxaiN7pY', 'New Boss Reveal & Gameplay', 'IGN', '2025-03-20T00:00:00Z', 'gaming', 'Gaming'),
  makeShortVideo('qfp8ZMglYvQ', 'Next-Gen Frame Tech Tested', 'Marques Brownlee', '2025-03-19T00:00:00Z', 'tech', 'Tech'),
];

export function parseIsoDurationSeconds(isoDuration: string): number | null {
  const m = isoDuration.match(/^PT(?:(\d+)H)?(?:(\d+)M)?(?:(\d+)S)?$/i);
  if (!m) return null;
  const hours = Number(m[1] || 0);
  const mins = Number(m[2] || 0);
  const secs = Number(m[3] || 0);
  return hours * 3600 + mins * 60 + secs;
}

let cachedMixedPool: ShortVideo[] | null = null;
let cachedMixedAt = 0;
let inflightMixedPrefetch: Promise<ShortVideo[]> | null = null;
const CLIENT_POOL_TTL_MS = 5 * 60 * 1000;

export function getCachedMixedPool(): ShortVideo[] | null {
  if (cachedMixedPool && Date.now() - cachedMixedAt < CLIENT_POOL_TTL_MS) {
    return cachedMixedPool;
  }
  return null;
}

export function setCachedMixedPool(items: ShortVideo[]): void {
  cachedMixedPool = items;
  cachedMixedAt = Date.now();
}

export async function fetchMixedShortsPoolClient(force = false): Promise<ShortVideo[]> {
  if (!force) {
    const cached = getCachedMixedPool();
    if (cached && cached.length > 0) return cached;
  }
  if (inflightMixedPrefetch) return inflightMixedPrefetch;

  inflightMixedPrefetch = (async () => {
    const res = await fetch('/api/shorts?mode=mixed');
    const data = (await res.json()) as { items?: ShortVideo[]; error?: string };
    if (!res.ok || !data.items || data.items.length === 0) {
      throw new Error(data.error || 'Could not load YouTube Shorts.');
    }
    setCachedMixedPool(data.items);
    return data.items;
  })();

  try {
    return await inflightMixedPrefetch;
  } finally {
    inflightMixedPrefetch = null;
  }
}
