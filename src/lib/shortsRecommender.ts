import type { ShortVideo } from './youtubeShorts';

export type FeedReason = 'random' | 'recommended' | 'explore' | 'custom';

export interface RecommendedShort {
  short: ShortVideo;
  reason: FeedReason;
  reasonLabel: string;
}

export interface UserShortsProfile {
  categoryScores: Record<string, number>;
  totalWatchEvents: number;
  seenVideoIds: string[];
}

export type WatchSignalType = 'watch' | 'skip' | 'unmute' | 'share' | 'open';

const STORAGE_PREFIX = 'the_change_shorts_profile_v1:';
const MAX_SEEN_IDS = 1200;

export function createEmptyProfile(): UserShortsProfile {
  return {
    categoryScores: {},
    totalWatchEvents: 0,
    seenVideoIds: [],
  };
}

export function loadUserShortsProfile(userId: string): UserShortsProfile {
  if (typeof window === 'undefined' || !userId) return createEmptyProfile();
  try {
    const raw = window.localStorage.getItem(`${STORAGE_PREFIX}${userId}`);
    if (!raw) return createEmptyProfile();
    const parsed = JSON.parse(raw) as Partial<UserShortsProfile>;
    return {
      categoryScores:
        parsed.categoryScores && typeof parsed.categoryScores === 'object'
          ? { ...parsed.categoryScores }
          : {},
      totalWatchEvents:
        typeof parsed.totalWatchEvents === 'number' && Number.isFinite(parsed.totalWatchEvents)
          ? parsed.totalWatchEvents
          : 0,
      seenVideoIds: Array.isArray(parsed.seenVideoIds)
        ? parsed.seenVideoIds.filter((id): id is string => typeof id === 'string')
        : [],
    };
  } catch {
    return createEmptyProfile();
  }
}

export function saveUserShortsProfile(userId: string, profile: UserShortsProfile): void {
  if (typeof window === 'undefined' || !userId) return;
  try {
    window.localStorage.setItem(`${STORAGE_PREFIX}${userId}`, JSON.stringify(profile));
  } catch {
    // Ignore storage quota errors
  }
}

export function applyWatchSignal(
  profile: UserShortsProfile,
  short: Pick<ShortVideo, 'videoId' | 'category'>,
  signal: WatchSignalType,
  dwellMs = 0,
): UserShortsProfile {
  const nextScores: Record<string, number> = { ...profile.categoryScores };
  const current = nextScores[short.category] ?? 0;

  let delta = 0;
  let countsAsWatchEvent = false;

  if (signal === 'watch') {
    if (dwellMs >= 11000) {
      delta = 3.5;
      countsAsWatchEvent = true;
    } else if (dwellMs >= 5500) {
      delta = 2.4;
      countsAsWatchEvent = true;
    } else if (dwellMs >= 2200) {
      delta = 1.2;
      countsAsWatchEvent = true;
    }
  } else if (signal === 'skip') {
    delta = -0.35;
  } else if (signal === 'unmute') {
    delta = 1.5;
    countsAsWatchEvent = true;
  } else if (signal === 'share') {
    delta = 3.2;
    countsAsWatchEvent = true;
  } else if (signal === 'open') {
    delta = 2.0;
    countsAsWatchEvent = true;
  }

  nextScores[short.category] = Math.max(0, Number((current + delta).toFixed(2)));

  const seenSet = new Set(profile.seenVideoIds);
  if (countsAsWatchEvent || signal === 'skip') {
    seenSet.delete(short.videoId);
    seenSet.add(short.videoId);
  }
  const seenArr = Array.from(seenSet);
  const trimmedSeen = seenArr.length > MAX_SEEN_IDS ? seenArr.slice(-MAX_SEEN_IDS) : seenArr;

  return {
    categoryScores: nextScores,
    totalWatchEvents: profile.totalWatchEvents + (countsAsWatchEvent ? 1 : 0),
    seenVideoIds: trimmedSeen,
  };
}

export function shuffleWithRng<T>(items: T[], rng: () => number = Math.random): T[] {
  const arr = [...items];
  for (let i = arr.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    const tmp = arr[i];
    arr[i] = arr[j];
    arr[j] = tmp;
  }
  return arr;
}

export function getTopCategories(profile: UserShortsProfile): string[] {
  return Object.entries(profile.categoryScores)
    .filter(([, score]) => score > 0)
    .sort((a, b) => b[1] - a[1])
    .map(([category]) => category);
}

/**
 * Builds a personalized feed batch:
 * - Cold-start (totalWatchEvents < 2 or no scores): fully randomized across all categories.
 * - Personalized: ~75-80% weighted toward what the user watches most, while interleaving
 *   an exploration Short from a less-watched or unseen category roughly every 4th-5th clip.
 */
export function buildPersonalizedFeed(
  pool: ShortVideo[],
  profile: UserShortsProfile,
  options: {
    batchSize?: number;
    excludeVideoIds?: Set<string>;
    rng?: () => number;
  } = {},
): RecommendedShort[] {
  const { batchSize = 18, excludeVideoIds = new Set<string>(), rng = Math.random } = options;
  if (pool.length === 0) return [];

  const seenSet = new Set(profile.seenVideoIds);
  let candidates = pool.filter(
    (item) => !excludeVideoIds.has(item.videoId) && !seenSet.has(item.videoId),
  );
  if (candidates.length < Math.min(8, pool.length)) {
    candidates = pool.filter((item) => !excludeVideoIds.has(item.videoId));
  }
  if (candidates.length === 0) {
    candidates = [...pool];
  }

  const rankedCats = getTopCategories(profile);
  const isColdStart = profile.totalWatchEvents < 2 || rankedCats.length === 0;

  if (isColdStart) {
    // Interleave shuffled categories round-robin first, then shuffle lightly so cold start feels genuinely mixed
    const byCategory = new Map<string, ShortVideo[]>();
    for (const item of shuffleWithRng(candidates, rng)) {
      const list = byCategory.get(item.category) ?? [];
      list.push(item);
      byCategory.set(item.category, list);
    }
    const categoryKeys = shuffleWithRng(Array.from(byCategory.keys()), rng);
    const mixed: ShortVideo[] = [];
    let added = true;
    while (mixed.length < batchSize && added) {
      added = false;
      for (const cat of categoryKeys) {
        const list = byCategory.get(cat);
        if (list && list.length > 0) {
          mixed.push(list.shift()!);
          added = true;
          if (mixed.length >= batchSize) break;
        }
      }
    }

    return mixed.map((short) => ({
      short,
      reason: 'random',
      reasonLabel: `${short.categoryLabel} · Random mix`,
    }));
  }

  const preferredCategories = new Set(rankedCats.slice(0, 2));
  const preferredByCat = new Map<string, ShortVideo[]>();
  const exploreItems: ShortVideo[] = [];

  for (const item of shuffleWithRng(candidates, rng)) {
    if (preferredCategories.has(item.category)) {
      const list = preferredByCat.get(item.category) ?? [];
      list.push(item);
      preferredByCat.set(item.category, list);
    } else {
      exploreItems.push(item);
    }
  }

  // Weight top #1 category ahead of #2 while keeping variety
  const top1 = rankedCats[0];
  const top2 = rankedCats[1];
  const top1Queue = preferredByCat.get(top1) ?? [];
  const top2Queue = top2 ? preferredByCat.get(top2) ?? [] : [];
  const preferredStream: ShortVideo[] = [];

  while (top1Queue.length > 0 || top2Queue.length > 0) {
    if (top1Queue.length > 0) preferredStream.push(top1Queue.shift()!);
    if (top1Queue.length > 0) preferredStream.push(top1Queue.shift()!);
    if (top2Queue.length > 0) preferredStream.push(top2Queue.shift()!);
  }

  // Sort explore items so totally unseen/lowest-score categories come up regularly
  const sortedExplore = [...exploreItems].sort((a, b) => {
    const sa = profile.categoryScores[a.category] ?? 0;
    const sb = profile.categoryScores[b.category] ?? 0;
    if (sa !== sb) return sa - sb;
    return rng() - 0.5;
  });

  const result: RecommendedShort[] = [];
  const usedIds = new Set<string>();
  const takeUnique = (queue: ShortVideo[]): ShortVideo | null => {
    while (queue.length > 0) {
      const candidate = queue.shift()!;
      if (!usedIds.has(candidate.videoId)) {
        usedIds.add(candidate.videoId);
        return candidate;
      }
    }
    return null;
  };

  for (let i = 0; i < batchSize; i++) {
    // Every 4th/5th slot (positions 3, 7, 12, 16...) deliberately injects an exploration Short
    const isExploreSlot = i > 0 && (i % 4 === 3);

    if (isExploreSlot) {
      const explorePick = takeUnique(sortedExplore);
      if (explorePick) {
        result.push({
          short: explorePick,
          reason: 'explore',
          reasonLabel: `${explorePick.categoryLabel} · Try something new`,
        });
        continue;
      }
    }

    const prefPick = takeUnique(preferredStream);
    if (prefPick) {
      result.push({
        short: prefPick,
        reason: 'recommended',
        reasonLabel: `${prefPick.categoryLabel} · For You`,
      });
      continue;
    }

    const fallbackExplore = takeUnique(sortedExplore);
    if (fallbackExplore) {
      result.push({
        short: fallbackExplore,
        reason: 'explore',
        reasonLabel: `${fallbackExplore.categoryLabel} · Explore`,
      });
      continue;
    }

    break;
  }

  return result;
}
