import test from 'node:test';
import assert from 'node:assert/strict';
import {
  UNIQUE_EMOJI_CATALOG,
  EMOJI_CATEGORIES,
  STICKER_CATALOG,
  searchEmojis,
  searchStickers,
  encodeStickerMessage,
  parseStickerMessage,
  formatMessagePreview,
  pushRecentEmoji,
  MAX_RECENT_EMOJIS,
} from './emojiStickerCatalog';

test('emoji catalog is greatly expanded, deduplicated, and covers all categories', () => {
  assert.ok(UNIQUE_EMOJI_CATALOG.length >= 420, `expected >= 420 emojis, got ${UNIQUE_EMOJI_CATALOG.length}`);
  const seen = new Set<string>();
  for (const entry of UNIQUE_EMOJI_CATALOG) {
    assert.equal(seen.has(entry.emoji), false, `duplicate emoji ${entry.emoji}`);
    seen.add(entry.emoji);
    assert.ok(entry.name.trim().length > 0);
  }
  for (const cat of EMOJI_CATEGORIES) {
    const count = UNIQUE_EMOJI_CATALOG.filter((e) => e.category === cat.id).length;
    assert.ok(count >= 25, `category ${cat.id} should have >= 25 emojis, got ${count}`);
  }
});

test('searchEmojis matches names, keywords, multi-word terms, and categories', () => {
  const waveResults = searchEmojis('wave');
  assert.ok(waveResults.some((e) => e.emoji === '👋'));

  const pizzaResults = searchEmojis('pizza');
  assert.ok(pizzaResults.some((e) => e.emoji === '🍕'));

  const thorResults = searchEmojis('mjolnir');
  assert.ok(thorResults.some((e) => e.emoji === '🔨'));

  const catLaughResults = searchEmojis('cat lol');
  assert.ok(catLaughResults.some((e) => e.emoji === '😹'));

  const scoped = searchEmojis('heart', 'hearts');
  assert.ok(scoped.length > 0);
  assert.ok(scoped.every((e) => e.category === 'hearts'));

  assert.equal(searchEmojis('xyzzynonexistent999').length, 0);
});

test('sticker catalog includes Discord-style waving hi sticker and 36+ animated stickers with search', () => {
  assert.ok(STICKER_CATALOG.length >= 36, `expected >= 36 stickers, got ${STICKER_CATALOG.length}`);
  const uniqueIds = new Set(STICKER_CATALOG.map((s) => s.id));
  assert.equal(uniqueIds.size, STICKER_CATALOG.length);

  for (const term of [
    'wave', 'gg', 'salute', 'hug', 'bruh', 'tea', 'trophy', 'disco', 'bongo', 'coffee',
    'high five', 'peek', 'gm', 'chef', 'river', 'bonk', 'confetti', 'goat', 'money', 'gaming', 'pizza', 'ghost',
  ]) {
    const matches = searchStickers(term);
    assert.ok(matches.length > 0, `expected stickers matching "${term}"`);
  }

  for (const cat of ['greetings', 'reactions', 'hype', 'vibes'] as const) {
    const list = searchStickers('', cat);
    assert.ok(list.length >= 8, `expected >= 8 stickers in category "${cat}", got ${list.length}`);
  }

  const greetings = searchStickers('', 'greetings');
  assert.ok(greetings.some((s) => s.id === 'wave_hi'));
});

test('encodeStickerMessage and parseStickerMessage round-trip cleanly with optional text', () => {
  const bare = encodeStickerMessage('wave_hi');
  assert.equal(bare, '[[sticker:wave_hi]]');
  const parsedBare = parseStickerMessage(bare);
  assert.ok(parsedBare);
  assert.equal(parsedBare.sticker.id, 'wave_hi');
  assert.equal(parsedBare.text, '');

  const withText = encodeStickerMessage('wave_hi', 'Hi! 👋');
  assert.equal(withText, '[[sticker:wave_hi]] Hi! 👋');
  const parsedWithText = parseStickerMessage(withText);
  assert.ok(parsedWithText);
  assert.equal(parsedWithText.sticker.id, 'wave_hi');
  assert.equal(parsedWithText.text, 'Hi! 👋');

  // Unknown or normal text returns null
  assert.equal(parseStickerMessage('[[sticker:does_not_exist]]'), null);
  assert.equal(parseStickerMessage('Hello world'), null);
});

test('formatMessagePreview renders friendly text for stickers and media', () => {
  assert.equal(formatMessagePreview('[[sticker:wave_hi]]'), 'Waving Hi sticker');
  assert.equal(formatMessagePreview('[[sticker:wave_hi]] Hi!'), 'Hi! · Waving Hi sticker');
  assert.equal(formatMessagePreview('Plain text'), 'Plain text');
  assert.equal(formatMessagePreview('', { image_url: 'https://x/a.png' }), '[image]');
  assert.equal(formatMessagePreview('', { voice_url: 'https://x/a.webm' }), '[voice message]');
  assert.equal(formatMessagePreview(''), '[message]');
});

test('pushRecentEmoji moves selected emoji to front and enforces max length', () => {
  const a = pushRecentEmoji(['😂', '🔥', '❤️'], '🔥');
  assert.deepEqual(a, ['🔥', '😂', '❤️']);

  let list: string[] = [];
  for (let i = 0; i < MAX_RECENT_EMOJIS + 5; i++) {
    list = pushRecentEmoji(list, `e${i}`);
  }
  assert.equal(list.length, MAX_RECENT_EMOJIS);
  assert.equal(list[0], `e${MAX_RECENT_EMOJIS + 4}`);
});
