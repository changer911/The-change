import test from 'node:test';
import assert from 'node:assert/strict';
import { makeShortVideo, type ShortsCategory, type ShortVideo } from './youtubeShorts';
import {
  applyWatchSignal,
  buildPersonalizedFeed,
  createEmptyProfile,
  getTopCategories,
} from './shortsRecommender';

function createSeededRng(seed = 42): () => number {
  let state = seed >>> 0;
  return () => {
    state = (1664525 * state + 1013904223) >>> 0;
    return state / 0x100000000;
  };
}

function makeTestPool(): ShortVideo[] {
  const categories: [Exclude<ShortsCategory, 'custom'>, string][] = [
    ['marvel', 'Marvel'],
    ['gaming', 'Gaming'],
    ['tech', 'Tech'],
    ['space', 'Space'],
    ['science', 'Science'],
  ];
  const pool: ShortVideo[] = [];
  for (const [cat, label] of categories) {
    for (let i = 1; i <= 8; i++) {
      pool.push(
        makeShortVideo(
          `${cat.slice(0, 4)}000000${i}`,
          `${label} Clip ${i}`,
          `${label} Creator`,
          '2026-03-20T00:00:00Z',
          cat,
          label,
        ),
      );
    }
  }
  return pool;
}

test('shortsRecommender personalization and exploration', async (t) => {
  await t.test('cold-start starts with randomized multi-category mix', () => {
    const pool = makeTestPool();
    const empty = createEmptyProfile();

    const feedA = buildPersonalizedFeed(pool, empty, {
      batchSize: 12,
      rng: createSeededRng(101),
    });
    const feedB = buildPersonalizedFeed(pool, empty, {
      batchSize: 12,
      rng: createSeededRng(999),
    });

    assert.equal(feedA.length, 12);
    assert.ok(feedA.every((item) => item.reason === 'random'));
    const distinctCategories = new Set(feedA.map((item) => item.short.category));
    assert.ok(distinctCategories.size >= 4, 'cold start should span multiple categories');
    assert.notDeepEqual(
      feedA.map((x) => x.short.videoId),
      feedB.map((x) => x.short.videoId),
      'different random seeds produce different starting orders',
    );
  });

  await t.test('recommends different feed types for different users based on what they watch most', () => {
    const pool = makeTestPool();

    let gamerProfile = createEmptyProfile();
    gamerProfile = applyWatchSignal(
      gamerProfile,
      { videoId: 'gami0000001', category: 'gaming' },
      'watch',
      9000,
    );
    gamerProfile = applyWatchSignal(
      gamerProfile,
      { videoId: 'gami0000002', category: 'gaming' },
      'share',
    );
    gamerProfile = applyWatchSignal(
      gamerProfile,
      { videoId: 'gami0000003', category: 'gaming' },
      'watch',
      7000,
    );

    let techProfile = createEmptyProfile();
    techProfile = applyWatchSignal(
      techProfile,
      { videoId: 'tech0000001', category: 'tech' },
      'watch',
      12000,
    );
    techProfile = applyWatchSignal(
      techProfile,
      { videoId: 'tech0000002', category: 'tech' },
      'unmute',
    );
    techProfile = applyWatchSignal(
      techProfile,
      { videoId: 'tech0000003', category: 'tech' },
      'watch',
      8000,
    );

    assert.equal(getTopCategories(gamerProfile)[0], 'gaming');
    assert.equal(getTopCategories(techProfile)[0], 'tech');

    const gamerFeed = buildPersonalizedFeed(pool, gamerProfile, {
      batchSize: 12,
      rng: createSeededRng(7),
    });
    const techFeed = buildPersonalizedFeed(pool, techProfile, {
      batchSize: 12,
      rng: createSeededRng(7),
    });

    const gamerGamingCount = gamerFeed.filter((x) => x.short.category === 'gaming').length;
    const techTechCount = techFeed.filter((x) => x.short.category === 'tech').length;

    assert.ok(gamerGamingCount >= 5, `expected gaming dominance for gamer, got ${gamerGamingCount}`);
    assert.ok(techTechCount >= 5, `expected tech dominance for tech user, got ${techTechCount}`);
  });

  await t.test('injects periodic exploration Shorts from other categories even for focused users', () => {
    const pool = makeTestPool();
    let focusedProfile = createEmptyProfile();
    for (let i = 1; i <= 4; i++) {
      focusedProfile = applyWatchSignal(
        focusedProfile,
        { videoId: `marv000000${i}`, category: 'marvel' },
        'watch',
        8000,
      );
    }

    const feed = buildPersonalizedFeed(pool, focusedProfile, {
      batchSize: 12,
      rng: createSeededRng(12),
    });

    const exploreSlots = feed.filter((x) => x.reason === 'explore');
    const nonMarvelCount = feed.filter((x) => x.short.category !== 'marvel').length;

    assert.ok(exploreSlots.length >= 2, 'should include periodic exploration slots');
    assert.ok(nonMarvelCount >= 2, 'exploration slots should introduce non-marvel categories');
    assert.equal(feed[3].reason, 'explore');
    assert.equal(feed[7].reason, 'explore');
  });

  await t.test('quick skips slightly decay score instead of boosting category', () => {
    let profile = createEmptyProfile();
    profile = applyWatchSignal(profile, { videoId: 'spac0000001', category: 'space' }, 'watch', 6000);
    const afterWatch = profile.categoryScores.space;
    profile = applyWatchSignal(profile, { videoId: 'spac0000002', category: 'space' }, 'skip', 400);
    assert.ok(profile.categoryScores.space < afterWatch);
  });
});
