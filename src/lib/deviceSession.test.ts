import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  DEVICE_SESSION_STORAGE_KEY,
  LEGACY_LIVE_TOKEN_SESSION_KEY,
  LEGACY_LOCAL_DB_KEY,
  LEGACY_LOCAL_SESSION_KEY,
  clearLegacyDeviceSessions,
  readDeviceSessionToken,
  writeDeviceSessionToken,
  type MinimalStorage,
} from './deviceSession.ts';

function createMemoryStorage(initial: Record<string, string> = {}): MinimalStorage & { dump: () => Record<string, string> } {
  const map = new Map(Object.entries(initial));
  return {
    getItem: (k) => map.get(k) ?? null,
    setItem: (k, v) => {
      map.set(k, v);
    },
    removeItem: (k) => {
      map.delete(k);
    },
    dump: () => Object.fromEntries(map.entries()),
  };
}

describe('deviceSession', () => {
  it('returns null on a fresh device so Sign In is always shown first', () => {
    const store = createMemoryStorage();
    assert.equal(readDeviceSessionToken(store), null);
  });

  it('persists and restores a valid bearer token across app reopens', () => {
    const store = createMemoryStorage();
    const token = 'a'.repeat(64);
    writeDeviceSessionToken(store, token);
    assert.equal(store.getItem(DEVICE_SESSION_STORAGE_KEY), token);
    assert.equal(readDeviceSessionToken(store), token);

    writeDeviceSessionToken(store, null);
    assert.equal(readDeviceSessionToken(store), null);
  });

  it('rejects and clears malformed tokens', () => {
    const store = createMemoryStorage({
      [DEVICE_SESSION_STORAGE_KEY]: 'not valid token!',
    });
    assert.equal(readDeviceSessionToken(store), null);
    assert.equal(store.getItem(DEVICE_SESSION_STORAGE_KEY), null);
  });

  it('clears legacy buggy keys while preserving the new per-device session token', () => {
    const token = 'b'.repeat(64);
    const localStore = createMemoryStorage({
      [DEVICE_SESSION_STORAGE_KEY]: token,
      [LEGACY_LIVE_TOKEN_SESSION_KEY]: 'old-token',
      [LEGACY_LOCAL_SESSION_KEY]: 'owner-id',
      [LEGACY_LOCAL_DB_KEY]: JSON.stringify({ sessionUserId: 'owner-id', profiles: [] }),
    });
    const sessionStore = createMemoryStorage({
      [LEGACY_LIVE_TOKEN_SESSION_KEY]: 'old-tab-token',
      [LEGACY_LOCAL_SESSION_KEY]: 'owner-id',
    });

    clearLegacyDeviceSessions(localStore, sessionStore);

    assert.equal(localStore.getItem(LEGACY_LIVE_TOKEN_SESSION_KEY), null);
    assert.equal(localStore.getItem(LEGACY_LOCAL_SESSION_KEY), null);
    assert.equal(sessionStore.getItem(LEGACY_LIVE_TOKEN_SESSION_KEY), null);
    assert.equal(sessionStore.getItem(LEGACY_LOCAL_SESSION_KEY), null);
    assert.equal(JSON.parse(localStore.getItem(LEGACY_LOCAL_DB_KEY) || '{}').sessionUserId, null);
    assert.equal(readDeviceSessionToken(localStore), token);
  });
});
