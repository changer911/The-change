import test from 'node:test';
import assert from 'node:assert/strict';
import {
  loadDndPreference,
  resolveAutomaticStatus,
  saveDndPreference,
  type PresenceStorageLike,
} from './presence';

function makeMemoryStorage(): PresenceStorageLike {
  const map = new Map<string, string>();
  return {
    getItem: (k) => map.get(k) ?? null,
    setItem: (k, v) => {
      map.set(k, v);
    },
  };
}

test('presence automatic online/offline & DND logic', async (t) => {
  await t.test('resolves online when connected and DND is off', () => {
    assert.equal(resolveAutomaticStatus({ isConnected: true, isDnd: false }), 'online');
  });

  await t.test('resolves dnd when connected and DND is on', () => {
    assert.equal(resolveAutomaticStatus({ isConnected: true, isDnd: true }), 'dnd');
  });

  await t.test('resolves offline automatically whenever disconnected regardless of DND', () => {
    assert.equal(resolveAutomaticStatus({ isConnected: false, isDnd: false }), 'offline');
    assert.equal(resolveAutomaticStatus({ isConnected: false, isDnd: true }), 'offline');
  });

  await t.test('persists and loads per-user DND preference cleanly', () => {
    const storage = makeMemoryStorage();
    assert.equal(loadDndPreference('user-1', storage), null);
    saveDndPreference('user-1', true, storage);
    assert.equal(loadDndPreference('user-1', storage), true);
    saveDndPreference('user-1', false, storage);
    assert.equal(loadDndPreference('user-1', storage), false);
  });
});
