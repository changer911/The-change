export interface AudioMimeChoice {
  mimeType: string;
  extension: string;
}

const CANDIDATE_AUDIO_MIMES: AudioMimeChoice[] = [
  { mimeType: 'audio/webm;codecs=opus', extension: 'webm' },
  { mimeType: 'audio/webm', extension: 'webm' },
  { mimeType: 'audio/mp4', extension: 'm4a' },
  { mimeType: 'audio/ogg;codecs=opus', extension: 'ogg' },
  { mimeType: 'audio/ogg', extension: 'ogg' },
];

export function pickSupportedAudioMimeType(
  isTypeSupported?: (mime: string) => boolean,
): AudioMimeChoice {
  if (typeof isTypeSupported === 'function') {
    for (const candidate of CANDIDATE_AUDIO_MIMES) {
      try {
        if (isTypeSupported(candidate.mimeType)) {
          return candidate;
        }
      } catch {
        // try next candidate
      }
    }
  }
  return { mimeType: 'audio/webm', extension: 'webm' };
}

export function formatVoiceDuration(seconds: number | null | undefined): string {
  if (typeof seconds !== 'number' || !Number.isFinite(seconds) || seconds < 0) {
    return '0:00';
  }
  const whole = Math.floor(seconds);
  const mins = Math.floor(whole / 60);
  const secs = whole % 60;
  return `${mins}:${secs.toString().padStart(2, '0')}`;
}

export function computeElapsedSeconds(startedAtMs: number, nowMs: number = Date.now()): number {
  if (!Number.isFinite(startedAtMs) || !Number.isFinite(nowMs) || nowMs <= startedAtMs) {
    return 1;
  }
  return Math.max(1, Math.round((nowMs - startedAtMs) / 1000));
}

export function computeAudioProgress(
  currentTime: number,
  mediaDuration: number,
  fallbackDuration?: number | null,
): { progressPct: number; effectiveDuration: number } {
  const safeCurrent =
    typeof currentTime === 'number' && Number.isFinite(currentTime) && currentTime > 0
      ? currentTime
      : 0;

  const hasValidMediaDur =
    typeof mediaDuration === 'number' && Number.isFinite(mediaDuration) && mediaDuration > 0;
  const hasValidFallback =
    typeof fallbackDuration === 'number' && Number.isFinite(fallbackDuration) && fallbackDuration > 0;

  const effectiveDuration = hasValidMediaDur
    ? mediaDuration
    : hasValidFallback
      ? fallbackDuration!
      : 0;

  if (effectiveDuration <= 0) {
    return { progressPct: 0, effectiveDuration: 0 };
  }

  const pct = Math.min(100, Math.max(0, (safeCurrent / effectiveDuration) * 100));
  return { progressPct: pct, effectiveDuration };
}

export interface MicErrorContext {
  frameBlocked?: boolean;
  permissionState?: string;
}

export function friendlyMicError(err: unknown, ctx?: MicErrorContext): string {
  const name =
    err && typeof err === 'object' && 'name' in err ? String((err as { name: unknown }).name) : '';
  const msg =
    err instanceof Error
      ? err.message
      : err && typeof err === 'object' && 'message' in err
        ? String((err as { message: unknown }).message)
        : '';

  if (name === 'NotAllowedError' || name === 'PermissionDeniedError' || /denied|permission/i.test(msg)) {
    if (ctx?.frameBlocked) {
      return 'Microphone is blocked by the preview frame. Reload or open the app in a new tab to use voice messages.';
    }
    if (ctx?.permissionState === 'granted') {
      return 'Microphone is allowed in browser settings, but the host frame or OS blocked capture. Refresh or open in a new tab.';
    }
    return 'Microphone permission denied. Allow mic access in your browser and try again.';
  }
  if (name === 'NotFoundError' || name === 'DevicesNotFoundError' || /not found|no audio/i.test(msg)) {
    return 'No microphone detected on this device.';
  }
  if (name === 'NotReadableError' || name === 'TrackStartError') {
    return 'Microphone is busy in another app or tab.';
  }
  if (name === 'SecurityError' || /secure|https/i.test(msg)) {
    return 'Voice recording requires a secure (HTTPS) connection.';
  }
  return msg || 'Could not start voice recording.';
}
