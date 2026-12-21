const ALLOWED_IMAGE_MIME_TYPES = new Set([
  'image/png',
  'image/jpeg',
  'image/jpg',
  'image/webp',
  'image/gif',
]);

const ALLOWED_IMAGE_EXTENSIONS = new Set(['png', 'jpg', 'jpeg', 'webp', 'gif']);

export const MAX_IMAGE_UPLOAD_BYTES = 8 * 1024 * 1024;

const SAFE_RASTER_DATA_IMAGE_RE =
  /^data:image\/(png|jpeg|jpg|webp|gif);base64,[A-Za-z0-9+/]+=*$/i;

const SAFE_DATA_AUDIO_RE =
  /^data:audio\/(webm|ogg|mp4|mpeg|wav|aac|x-m4a|mp3)(?:;codecs=[A-Za-z0-9.,_-]+)?;base64,[A-Za-z0-9+/]+=*$/i;

function hasControlChars(value: string): boolean {
  for (let i = 0; i < value.length; i++) {
    const code = value.charCodeAt(i);
    if (code <= 0x1f || code === 0x7f) return true;
  }
  return false;
}

export function isSafeHttpUrl(rawUrl: string | null | undefined): boolean {
  if (!rawUrl || typeof rawUrl !== 'string') return false;
  const trimmed = rawUrl.trim();
  if (!trimmed || trimmed.length > 2048 || hasControlChars(trimmed)) return false;
  try {
    const parsed = new URL(trimmed);
    return (
      (parsed.protocol === 'http:' || parsed.protocol === 'https:') &&
      parsed.hostname.length > 0
    );
  } catch {
    return false;
  }
}

const SAFE_LIVE_MEDIA_RE = /^\/api\/live\/media\/[A-Za-z0-9._%-]{1,320}$/;

export function isSafeImageUrl(rawUrl: string | null | undefined): boolean {
  if (!rawUrl || typeof rawUrl !== 'string') return false;
  const trimmed = rawUrl.trim();
  if (!trimmed || hasControlChars(trimmed)) return false;
  if (SAFE_LIVE_MEDIA_RE.test(trimmed)) return true;
  if (trimmed.toLowerCase().startsWith('data:')) {
    return SAFE_RASTER_DATA_IMAGE_RE.test(trimmed);
  }
  return isSafeHttpUrl(trimmed);
}

export function isSafeAudioUrl(rawUrl: string | null | undefined): boolean {
  if (!rawUrl || typeof rawUrl !== 'string') return false;
  const trimmed = rawUrl.trim();
  if (!trimmed || hasControlChars(trimmed)) return false;
  if (SAFE_LIVE_MEDIA_RE.test(trimmed)) return true;
  if (trimmed.toLowerCase().startsWith('data:')) {
    return SAFE_DATA_AUDIO_RE.test(trimmed);
  }
  if (trimmed.toLowerCase().startsWith('blob:')) {
    try {
      const parsed = new URL(trimmed);
      return parsed.protocol === 'blob:';
    } catch {
      return false;
    }
  }
  return isSafeHttpUrl(trimmed);
}

export function validateImageUpload(
  file: { name?: string; type?: string; size: number },
  maxBytes = MAX_IMAGE_UPLOAD_BYTES,
): { ok: true; extension: string } | { ok: false; error: string } {
  if (!file || typeof file.size !== 'number' || file.size <= 0) {
    return { ok: false, error: 'Selected image file is empty.' };
  }
  if (file.size > maxBytes) {
    const mb = Math.round(maxBytes / (1024 * 1024));
    return { ok: false, error: `Image must be smaller than ${mb} MB.` };
  }
  const mime = (file.type || '').trim().toLowerCase();
  const ext = (file.name || '').split('.').pop()?.toLowerCase() || '';

  if (mime === 'image/svg+xml' || ext === 'svg') {
    return {
      ok: false,
      error: 'SVG files are not allowed. Use PNG, JPEG, WebP, or GIF.',
    };
  }

  if (mime && !ALLOWED_IMAGE_MIME_TYPES.has(mime)) {
    return {
      ok: false,
      error: 'Unsupported image format. Use PNG, JPEG, WebP, or GIF.',
    };
  }

  if (!mime && (!ext || !ALLOWED_IMAGE_EXTENSIONS.has(ext))) {
    return {
      ok: false,
      error: 'Unsupported image file extension. Use PNG, JPEG, WebP, or GIF.',
    };
  }

  const resolvedExt =
    mime === 'image/jpeg' || mime === 'image/jpg'
      ? 'jpg'
      : mime === 'image/webp'
        ? 'webp'
        : mime === 'image/gif'
          ? 'gif'
          : ext && ALLOWED_IMAGE_EXTENSIONS.has(ext)
            ? ext
            : 'png';

  return { ok: true, extension: resolvedExt };
}

export function sanitizeStorageFilename(name: string): string {
  const base = (name || 'upload')
    .replace(/^.*[\\/]/, '')
    .replace(/\.\./g, '')
    .replace(/[^a-zA-Z0-9._-]/g, '_')
    .replace(/^\.+/, '');
  return (base || 'upload').slice(0, 80);
}

export function normalizeLoginId(loginId: string): string {
  return String(loginId || '').replace(/[\s-]+/g, '').toUpperCase();
}

export function isValidLoginIdFormat(loginId: string): boolean {
  return /^[A-Z0-9]{6,12}$/.test(normalizeLoginId(loginId));
}

export function isValidUsername(username: string): boolean {
  return /^[a-zA-Z0-9_.-]{2,30}$/.test(username.trim());
}

export function isValidBearerTokenFormat(token: string): boolean {
  if (!token || typeof token !== 'string') return false;
  const trimmed = token.trim();
  if (trimmed.length < 16 || trimmed.length > 4096) return false;
  return !/[\r\n\s]/.test(trimmed);
}

export function cryptoRandomCode(length: number, alphabet = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'): string {
  if (length <= 0) return '';
  const bytes = new Uint8Array(length);
  const maxValid = Math.floor(256 / alphabet.length) * alphabet.length;
  let out = '';

  while (out.length < length) {
    if (typeof globalThis.crypto?.getRandomValues === 'function') {
      globalThis.crypto.getRandomValues(bytes);
    } else {
      throw new Error('Cryptographic random generator unavailable');
    }
    for (let i = 0; i < bytes.length && out.length < length; i++) {
      if (bytes[i] < maxValid) {
        out += alphabet[bytes[i] % alphabet.length];
      }
    }
  }
  return out;
}
