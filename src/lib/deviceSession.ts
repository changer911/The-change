import { isValidBearerTokenFormat } from './security.ts';

/**
 * Per-device session token key.
 * - Never pre-seeded: a fresh device/browser always starts logged out and sees Sign In / Create Account.
 * - Written only after explicit user Sign In / Create Account on that device.
 * - Validated against the server on reopen so the user stays signed into their own account on that device.
 */
export const DEVICE_SESSION_STORAGE_KEY = 'the-change-device-session-v2';

export const LEGACY_LIVE_TOKEN_SESSION_KEY = 'the-change-live-session-token-v1';
export const LEGACY_LOCAL_SESSION_KEY = 'the-change-session-user-id-v1';
export const LEGACY_LOCAL_DB_KEY = 'the-change-local-db-v2';

export type MinimalStorage = Pick<Storage, 'getItem' | 'setItem' | 'removeItem'>;

export function readDeviceSessionToken(storage: MinimalStorage | null | undefined): string | null {
  if (!storage) return null;
  try {
    const raw = storage.getItem(DEVICE_SESSION_STORAGE_KEY);
    if (!raw) return null;
    const trimmed = raw.trim();
    if (!isValidBearerTokenFormat(trimmed)) {
      storage.removeItem(DEVICE_SESSION_STORAGE_KEY);
      return null;
    }
    return trimmed;
  } catch {
    return null;
  }
}

export function writeDeviceSessionToken(
  storage: MinimalStorage | null | undefined,
  token: string | null,
): void {
  if (!storage) return;
  try {
    if (!token) {
      storage.removeItem(DEVICE_SESSION_STORAGE_KEY);
      return;
    }
    const trimmed = token.trim();
    if (!isValidBearerTokenFormat(trimmed)) {
      storage.removeItem(DEVICE_SESSION_STORAGE_KEY);
      return;
    }
    storage.setItem(DEVICE_SESSION_STORAGE_KEY, trimmed);
  } catch {
    // Ignore storage access errors (private browsing / restricted iframes)
  }
}

export function clearLegacyDeviceSessions(
  localStore: MinimalStorage | null | undefined,
  sessionStore: MinimalStorage | null | undefined,
): void {
  if (sessionStore) {
    try {
      sessionStore.removeItem(LEGACY_LIVE_TOKEN_SESSION_KEY);
      sessionStore.removeItem(LEGACY_LOCAL_SESSION_KEY);
    } catch {
      // Ignore storage access errors
    }
  }
  if (localStore) {
    try {
      localStore.removeItem(LEGACY_LIVE_TOKEN_SESSION_KEY);
      localStore.removeItem(LEGACY_LOCAL_SESSION_KEY);
      const rawLegacyDb = localStore.getItem(LEGACY_LOCAL_DB_KEY);
      if (rawLegacyDb) {
        const parsed = JSON.parse(rawLegacyDb) as { sessionUserId?: unknown } | null;
        if (parsed && parsed.sessionUserId !== null) {
          parsed.sessionUserId = null;
          localStore.setItem(LEGACY_LOCAL_DB_KEY, JSON.stringify(parsed));
        }
      }
    } catch {
      // Ignore storage access errors
    }
  }
}
