import type { PresenceStatus } from './types';

export interface PresenceStorageLike {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
}

const DND_STORAGE_PREFIX = 'the-change-dnd:';

export function resolveAutomaticStatus(options: {
  isConnected: boolean;
  isDnd: boolean;
}): PresenceStatus {
  if (!options.isConnected) return 'offline';
  return options.isDnd ? 'dnd' : 'online';
}

export function loadDndPreference(
  profileId: string,
  storage?: PresenceStorageLike | null,
): boolean | null {
  try {
    const store = storage ?? (typeof window !== 'undefined' ? window.localStorage : null);
    if (!store) return null;
    const raw = store.getItem(`${DND_STORAGE_PREFIX}${profileId}`);
    if (raw === 'true') return true;
    if (raw === 'false') return false;
    return null;
  } catch {
    return null;
  }
}

export function saveDndPreference(
  profileId: string,
  enabled: boolean,
  storage?: PresenceStorageLike | null,
): void {
  try {
    const store = storage ?? (typeof window !== 'undefined' ? window.localStorage : null);
    if (!store) return;
    store.setItem(`${DND_STORAGE_PREFIX}${profileId}`, enabled ? 'true' : 'false');
  } catch {
    // ignore storage quota errors
  }
}
