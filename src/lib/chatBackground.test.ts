import test from 'node:test';
import assert from 'node:assert/strict';
import {
  DEFAULT_CHAT_BG_ID,
  DEFAULT_CHAT_BG_IMAGE_URL,
  buildCustomChatBgStyle,
  getChatBgStorageKey,
  isSafeCustomBgUrl,
  loadStoredChatBgId,
  resolveChatBgId,
  saveStoredChatBgId,
} from './chatBackground';

function createMemoryStorage() {
  const map = new Map<string, string>();
  return {
    getItem(key: string) {
      return map.get(key) ?? null;
    },
    setItem(key: string, value: string) {
      map.set(key, value);
    },
  };
}

test('chatBackground persistence and default resolution', async (t) => {
  const known = new Set(['default', 'aurora2', 'spiderman', 'grid']);

  await t.test('falls back to default image when neither stored nor profile background is set', () => {
    assert.equal(DEFAULT_CHAT_BG_IMAGE_URL, 'https://images5.alphacoders.com/141/1415592.png');
    assert.equal(
      resolveChatBgId({ profileBgDesign: null, storedBgId: null, knownPresetIds: known }),
      DEFAULT_CHAT_BG_ID,
    );
    assert.equal(
      resolveChatBgId({ profileBgDesign: 'unknown-id', storedBgId: '', knownPresetIds: known }),
      DEFAULT_CHAT_BG_ID,
    );
  });

  await t.test('preserves changed background across close/reopen even if profile still reports default', () => {
    const storage = createMemoryStorage();
    saveStoredChatBgId('user-1', 'spiderman', storage);
    const loaded = loadStoredChatBgId('user-1', storage);
    assert.equal(
      resolveChatBgId({ profileBgDesign: 'default', storedBgId: loaded, knownPresetIds: known }),
      'spiderman',
    );
  });

  await t.test('uses profile.bg_design on a new device/browser when localStorage is empty', () => {
    const storage = createMemoryStorage();
    const loaded = loadStoredChatBgId('user-1', storage);
    assert.equal(loaded, null);
    assert.equal(
      resolveChatBgId({ profileBgDesign: 'aurora2', storedBgId: loaded, knownPresetIds: known }),
      'aurora2',
    );
  });

  await t.test('allows switching back to default and isolates per-user storage keys', () => {
    const storage = createMemoryStorage();
    saveStoredChatBgId('user-1', 'grid', storage);
    saveStoredChatBgId('user-2', 'aurora2', storage);
    assert.notEqual(getChatBgStorageKey('user-1'), getChatBgStorageKey('user-2'));
    assert.equal(loadStoredChatBgId('user-1', storage), 'grid');
    assert.equal(loadStoredChatBgId('user-2', storage), 'aurora2');

    saveStoredChatBgId('user-1', DEFAULT_CHAT_BG_ID, storage);
    assert.equal(
      resolveChatBgId({
        profileBgDesign: DEFAULT_CHAT_BG_ID,
        storedBgId: loadStoredChatBgId('user-1', storage),
        knownPresetIds: known,
      }),
      DEFAULT_CHAT_BG_ID,
    );
  });

  await t.test('validates custom URLs safely and rejects javascript: and SVG data URIs', () => {
    assert.equal(isSafeCustomBgUrl('https://images.pexels.com/photos/4078516/pexels-photo-4078516.jpeg'), true);
    assert.equal(isSafeCustomBgUrl('javascript:alert(1)'), false);
    assert.equal(isSafeCustomBgUrl('data:image/svg+xml;base64,PHN2Zz48L3N2Zz4='), false);
    assert.equal(
      resolveChatBgId({
        profileBgDesign: 'default',
        storedBgId: 'custom:https://example.com/bg.jpg',
        knownPresetIds: known,
      }),
      'custom:https://example.com/bg.jpg',
    );
    assert.equal(
      resolveChatBgId({
        profileBgDesign: 'default',
        storedBgId: 'custom:javascript:alert(1)',
        knownPresetIds: known,
      }),
      DEFAULT_CHAT_BG_ID,
    );

    const style = buildCustomChatBgStyle('custom:https://example.com/my bg.jpg');
    assert.match(String(style.backgroundImage), /https:\/\/example\.com\/my%20bg\.jpg/);
  });
});
