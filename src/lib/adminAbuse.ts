import type { AdminAbuseEvent } from './types.ts';

export interface AdminAbuseStatus {
  phase: 'idle' | 'scheduled' | 'active';
  activeEvent: AdminAbuseEvent | null;
  nextScheduledEvent: AdminAbuseEvent | null;
  remainingMs: number;
  startsInMs: number;
}

export function validateAdminAbuseSchedule(params: {
  title: string;
  startsAtMs: number;
  durationMinutes: number;
  nowMs?: number;
}): { ok: true; title: string; startsAtIso: string; endsAtIso: string } | { ok: false; message: string } {
  const nowMs = params.nowMs ?? Date.now();
  const cleanTitle = params.title.trim() || 'Admin Abuse Party';
  if (cleanTitle.length > 60) {
    return { ok: false, message: 'Event title must be 60 characters or fewer.' };
  }
  if (!Number.isFinite(params.startsAtMs)) {
    return { ok: false, message: 'Choose a valid start time.' };
  }
  const dur = Math.round(params.durationMinutes);
  if (!Number.isFinite(dur) || dur < 1 || dur > 1440) {
    return { ok: false, message: 'Duration must be between 1 and 1440 minutes.' };
  }
  const endsAtMs = params.startsAtMs + dur * 60_000;
  if (endsAtMs <= nowMs) {
    return { ok: false, message: 'Scheduled event end time must be in the future.' };
  }
  return {
    ok: true,
    title: cleanTitle,
    startsAtIso: new Date(params.startsAtMs).toISOString(),
    endsAtIso: new Date(endsAtMs).toISOString(),
  };
}

export function getAdminAbuseStatus(
  events: AdminAbuseEvent[],
  nowMs = Date.now(),
): AdminAbuseStatus {
  const live = events.filter((e) => !e.cancelled_at);

  const active = live
    .filter((e) => {
      const s = Date.parse(e.starts_at);
      const end = Date.parse(e.ends_at);
      return Number.isFinite(s) && Number.isFinite(end) && s <= nowMs && nowMs < end;
    })
    .sort((a, b) => Date.parse(b.ends_at) - Date.parse(a.ends_at));

  if (active.length > 0) {
    const activeEvent = active[0];
    return {
      phase: 'active',
      activeEvent,
      nextScheduledEvent: null,
      remainingMs: Math.max(0, Date.parse(activeEvent.ends_at) - nowMs),
      startsInMs: 0,
    };
  }

  const upcoming = live
    .filter((e) => {
      const s = Date.parse(e.starts_at);
      return Number.isFinite(s) && s > nowMs;
    })
    .sort((a, b) => Date.parse(a.starts_at) - Date.parse(b.starts_at));

  if (upcoming.length > 0) {
    const nextScheduledEvent = upcoming[0];
    return {
      phase: 'scheduled',
      activeEvent: null,
      nextScheduledEvent,
      remainingMs: 0,
      startsInMs: Math.max(0, Date.parse(nextScheduledEvent.starts_at) - nowMs),
    };
  }

  return {
    phase: 'idle',
    activeEvent: null,
    nextScheduledEvent: null,
    remainingMs: 0,
    startsInMs: 0,
  };
}

export function formatAbuseCountdown(ms: number): string {
  const totalSec = Math.max(0, Math.ceil(ms / 1000));
  const hours = Math.floor(totalSec / 3600);
  const mins = Math.floor((totalSec % 3600) / 60);
  const secs = totalSec % 60;
  const pad = (n: number) => String(n).padStart(2, '0');
  if (hours > 0) {
    return `${hours}:${pad(mins)}:${pad(secs)}`;
  }
  return `${pad(mins)}:${pad(secs)}`;
}
