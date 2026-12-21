import { useCallback, useEffect, useMemo, useRef, useState, type FormEvent } from 'react';
import {
  ArrowLeft,
  Check,
  ChevronDown,
  ChevronUp,
  ExternalLink,
  Globe,
  Hash,
  Loader2,
  Lock,
  LogOut,
  MessageCircle,
  Play,
  RefreshCw,
  Search,
  Send,
  Sparkles,
  Volume2,
  VolumeX,
  X,
  Youtube,
} from 'lucide-react';
import type { User } from 'firebase/auth';
import {
  FALLBACK_MIXED_SHORTS,
  buildYouTubeEmbedUrl,
  fetchMixedShortsPoolClient,
  getCachedMixedPool,
  type ShortVideo,
} from '@/lib/youtubeShorts';
import {
  applyWatchSignal,
  buildPersonalizedFeed,
  loadUserShortsProfile,
  saveUserShortsProfile,
  type RecommendedShort,
  type UserShortsProfile,
} from '@/lib/shortsRecommender';
import {
  clearYouTubeAccessToken,
  getCurrentYouTubeUser,
  getYouTubeAccessToken,
  initYouTubeAuth,
  signInWithYouTube,
  signOutYouTube,
} from '@/lib/youtubeAuth';
import { supabase } from '@/lib/supabase';
import { Avatar } from '@/components/Avatar';
import { displayName, type Profile, type Room } from '@/lib/types';
import type { FriendWithProfile } from '@/hooks/useFriends';

export type ShareShortTarget =
  | {
      kind: 'room';
      room: Room;
      label: string;
    }
  | {
      kind: 'dm';
      roomId: string | null;
      userId: string;
      label: string;
      avatarUrl: string | null;
      designId?: string | null;
    };

export interface ShareShortResult {
  ok: boolean;
  targetLabel: string;
  resolvedRoom: Room | null;
  resolvedSubRoomId: string | null;
  error?: string;
}

interface ShortsFeedViewProps {
  profile: Profile;
  isOwnerUser: boolean;
  rooms: Room[];
  friends: FriendWithProfile[];
  activeRoom: Room;
  activeSubRoomName: string | null;
  initialVideoId?: string | null;
  onClearInitialVideo?: () => void;
  onShareShortToTarget: (
    short: ShortVideo,
    target: ShareShortTarget,
    note?: string,
  ) => Promise<ShareShortResult>;
  onNavigateToSharedTarget: (room: Room, subRoomId: string | null) => void;
  onBackToChat: () => void;
}

const INITIAL_BATCH_SIZE = 120;
const APPEND_BATCH_SIZE = 60;

export function ShortsFeedView({
  profile,
  isOwnerUser,
  rooms,
  friends,
  activeRoom,
  activeSubRoomName,
  initialVideoId,
  onClearInitialVideo,
  onShareShortToTarget,
  onNavigateToSharedTarget,
  onBackToChat,
}: ShortsFeedViewProps) {
  const [customQuery, setCustomQuery] = useState('');
  const [isCustomMode, setIsCustomMode] = useState(false);
  const [customLabel, setCustomLabel] = useState<string | null>(null);

  // YouTube Google Account state (token kept strictly in memory via youtubeAuth.ts)
  const [ytUser, setYtUser] = useState<User | null>(() => getCurrentYouTubeUser());
  const [ytToken, setYtToken] = useState<string | null>(() => getYouTubeAccessToken());
  const [ytSigningIn, setYtSigningIn] = useState(false);
  const [ytAccountTitle, setYtAccountTitle] = useState<string | null>(null);
  const [ytNotice, setYtNotice] = useState<string | null>(null);

  const [feedItems, setFeedItems] = useState<RecommendedShort[]>(() => {
    const initialProfile = loadUserShortsProfile(profile.id);
    const warmPool = getCachedMixedPool();
    const seedPool = warmPool && warmPool.length > 0 ? warmPool : FALLBACK_MIXED_SHORTS;
    return buildPersonalizedFeed(seedPool, initialProfile, {
      batchSize: Math.min(INITIAL_BATCH_SIZE, seedPool.length),
    });
  });

  const [activeIndex, setActiveIndex] = useState(0);
  const [muted, setMuted] = useState(true);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [thumbErrors, setThumbErrors] = useState<Record<string, boolean>>({});

  // Share modal & toast states
  const [shareModalShort, setShareModalShort] = useState<ShortVideo | null>(null);
  const [shareNote, setShareNote] = useState('');
  const [shareSearch, setShareSearch] = useState('');
  const [sharingTargetKey, setSharingTargetKey] = useState<string | null>(null);
  const [shareToast, setShareToast] = useState<{
    targetLabel: string;
    room: Room | null;
    subRoomId: string | null;
  } | null>(null);
  const [shareError, setShareError] = useState<string | null>(null);
  const [dmProfilesMap, setDmProfilesMap] = useState<Record<string, Profile>>({});

  const scrollContainerRef = useRef<HTMLDivElement | null>(null);
  const slideRefs = useRef<(HTMLDivElement | null)[]>([]);
  const poolRef = useRef<ShortVideo[]>(getCachedMixedPool() ?? FALLBACK_MIXED_SHORTS);
  const accountPoolRef = useRef<ShortVideo[]>([]);
  const userProfileRef = useRef<UserShortsProfile>(loadUserShortsProfile(profile.id));
  const activeIndexRef = useRef(0);
  const activeStartedAtRef = useRef<number>(Date.now());
  const toastTimerRef = useRef<number | null>(null);

  useEffect(() => {
    userProfileRef.current = loadUserShortsProfile(profile.id);
  }, [profile.id]);

  // Listen to Firebase YouTube Auth state
  useEffect(() => {
    return initYouTubeAuth(
      (user, accessToken) => {
        setYtUser(user);
        setYtToken(accessToken);
      },
      (user) => {
        setYtUser(user);
        setYtToken(getYouTubeAccessToken());
      },
    );
  }, []);

  // Fetch profiles for existing DM rooms so share targets always display clean names & avatars
  const dmRooms = useMemo(
    () => rooms.filter((r) => r.dm_participant_a !== null && r.dm_participant_b !== null),
    [rooms],
  );

  const dmOtherIdsKey = useMemo(
    () =>
      dmRooms
        .map((r) => (r.dm_participant_a === profile.id ? r.dm_participant_b : r.dm_participant_a))
        .filter((id): id is string => Boolean(id))
        .sort()
        .join(','),
    [dmRooms, profile.id],
  );

  useEffect(() => {
    const ids = dmOtherIdsKey ? dmOtherIdsKey.split(',') : [];
    if (ids.length === 0) return;
    let cancelled = false;
    supabase
      .from('profiles')
      .select('id, username, display_name, avatar_url, status, equipped_design_id')
      .in('id', ids)
      .then(({ data }) => {
        if (cancelled || !data) return;
        const map: Record<string, Profile> = {};
        (data as Profile[]).forEach((p) => {
          map[p.id] = p;
        });
        setDmProfilesMap(map);
      });
    return () => {
      cancelled = true;
    };
  }, [dmOtherIdsKey]);

  const recordSignal = useCallback(
    (
      short: ShortVideo | undefined,
      signal: 'watch' | 'skip' | 'unmute' | 'share' | 'open',
      dwellMs = 0,
    ) => {
      if (!short || short.category === 'custom') return;
      const updated = applyWatchSignal(userProfileRef.current, short, signal, dwellMs);
      userProfileRef.current = updated;
      saveUserShortsProfile(profile.id, updated);
    },
    [profile.id],
  );

  const combineAccountAndExploreFeed = useCallback(
    (accountItems: ShortVideo[], mixedPool: ShortVideo[]): RecommendedShort[] => {
      const seen = new Set<string>();
      const exploreFeed = buildPersonalizedFeed(mixedPool, userProfileRef.current, {
        batchSize: Math.max(60, INITIAL_BATCH_SIZE - accountItems.length),
      });

      const merged: RecommendedShort[] = [];
      let exploreCursor = 0;

      for (let i = 0; i < accountItems.length && merged.length < INITIAL_BATCH_SIZE; i++) {
        const acct = accountItems[i];
        if (!seen.has(acct.videoId)) {
          seen.add(acct.videoId);
          merged.push({
            short: acct,
            reason: 'recommended',
            reasonLabel: `${acct.categoryLabel} · Your YouTube`,
          });
        }

        // Every 5th clip, weave in an Explore recommendation so users still discover fresh Shorts
        if ((i + 1) % 4 === 0 && exploreCursor < exploreFeed.length) {
          while (exploreCursor < exploreFeed.length && seen.has(exploreFeed[exploreCursor].short.videoId)) {
            exploreCursor++;
          }
          if (exploreCursor < exploreFeed.length) {
            const ex = exploreFeed[exploreCursor++];
            seen.add(ex.short.videoId);
            merged.push({
              short: ex.short,
              reason: 'explore',
              reasonLabel: `${ex.short.categoryLabel} · Try something new`,
            });
          }
        }
      }

      while (merged.length < INITIAL_BATCH_SIZE && exploreCursor < exploreFeed.length) {
        const ex = exploreFeed[exploreCursor++];
        if (!seen.has(ex.short.videoId)) {
          seen.add(ex.short.videoId);
          merged.push(ex);
        }
      }

      return merged;
    },
    [],
  );

  const loadMixedPool = useCallback(async (force = false) => {
    setError(null);
    setIsCustomMode(false);
    setCustomLabel(null);

    const existingWarm = !force ? getCachedMixedPool() : null;
    if (existingWarm && existingWarm.length > 0) {
      poolRef.current = existingWarm;
      if (accountPoolRef.current.length === 0) {
        const batch = buildPersonalizedFeed(existingWarm, userProfileRef.current, {
          batchSize: INITIAL_BATCH_SIZE,
        });
        setFeedItems(batch);
        setActiveIndex(0);
        activeIndexRef.current = 0;
        activeStartedAtRef.current = Date.now();
      }
      return;
    }

    setLoading(true);
    try {
      const items = await fetchMixedShortsPoolClient(force);
      poolRef.current = items;
      const batch =
        accountPoolRef.current.length > 0
          ? combineAccountAndExploreFeed(accountPoolRef.current, items)
          : buildPersonalizedFeed(items, userProfileRef.current, {
              batchSize: INITIAL_BATCH_SIZE,
            });
      setFeedItems(batch);
      setActiveIndex(0);
      activeIndexRef.current = 0;
      activeStartedAtRef.current = Date.now();
      requestAnimationFrame(() => {
        scrollContainerRef.current?.scrollTo({ top: 0, behavior: 'auto' });
      });
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Unable to load YouTube Shorts.';
      setError(msg);
    } finally {
      setLoading(false);
    }
  }, [combineAccountAndExploreFeed]);

  const loadAccountFeed = useCallback(
    async (accessToken: string) => {
      setLoading(true);
      setError(null);
      setYtNotice(null);
      setIsCustomMode(false);
      setCustomLabel(null);
      try {
        const [accountRes, mixedPool] = await Promise.all([
          fetch('/api/shorts/account', {
            headers: { Authorization: `Bearer ${accessToken}` },
          }),
          fetchMixedShortsPoolClient().catch(() => poolRef.current),
        ]);

        poolRef.current = mixedPool.length > 0 ? mixedPool : poolRef.current;

        const data = (await accountRes.json()) as {
          accountTitle?: string;
          subscriptionsCount?: number;
          items?: ShortVideo[];
          error?: string;
        };

        if (accountRes.status === 401) {
          clearYouTubeAccessToken();
          setYtToken(null);
          setYtNotice(data.error || 'Please sign in with Google again to load your YouTube feed.');
          return;
        }

        if (!accountRes.ok) {
          throw new Error(data.error || 'Could not load your YouTube account feed.');
        }

        const acctItems = data.items ?? [];
        accountPoolRef.current = acctItems;
        setYtAccountTitle(data.accountTitle || ytUser?.displayName || 'Your YouTube');

        if (acctItems.length === 0) {
          setYtNotice(
            'Connected! No Shorts were found in your subscriptions or likes yet, so showing your personalized discovery mix.',
          );
          const batch = buildPersonalizedFeed(poolRef.current, userProfileRef.current, {
            batchSize: INITIAL_BATCH_SIZE,
          });
          setFeedItems(batch);
        } else {
          const merged = combineAccountAndExploreFeed(acctItems, poolRef.current);
          setFeedItems(merged);
        }

        setActiveIndex(0);
        activeIndexRef.current = 0;
        activeStartedAtRef.current = Date.now();
        requestAnimationFrame(() => {
          scrollContainerRef.current?.scrollTo({ top: 0, behavior: 'auto' });
        });
      } catch (err) {
        const msg = err instanceof Error ? err.message : 'Could not load your YouTube account feed.';
        setYtNotice(msg);
      } finally {
        setLoading(false);
      }
    },
    [combineAccountAndExploreFeed, ytUser?.displayName],
  );

  const loadCustomShorts = useCallback(
    async (params: { video?: string; handle?: string }) => {
      setLoading(true);
      setError(null);
      try {
        const qs = new URLSearchParams();
        if (params.video) qs.set('video', params.video);
        else if (params.handle) qs.set('handle', params.handle);

        const res = await fetch(`/api/shorts?${qs.toString()}`);
        const data = (await res.json()) as {
          items?: ShortVideo[];
          channelTitle?: string;
          error?: string;
        };
        if (!res.ok || !data.items || data.items.length === 0) {
          throw new Error(data.error || 'Could not load YouTube Shorts.');
        }

        const isVideoLookup = Boolean(params.video);
        setIsCustomMode(!isVideoLookup);
        setCustomLabel(isVideoLookup ? null : data.channelTitle || params.handle || 'Creator');

        if (isVideoLookup) {
          const [first, ...rest] = data.items;
          poolRef.current = rest.length > 0 ? rest : poolRef.current;
          const personalizedRest = buildPersonalizedFeed(poolRef.current, userProfileRef.current, {
            batchSize: INITIAL_BATCH_SIZE - 1,
            excludeVideoIds: new Set([first.videoId]),
          });
          setFeedItems([
            {
              short: first,
              reason: 'custom',
              reasonLabel: `${first.author} · Opened from chat`,
            },
            ...personalizedRest,
          ]);
        } else {
          setFeedItems(
            data.items.map((short) => ({
              short,
              reason: 'custom',
              reasonLabel: `${short.categoryLabel} · Search result`,
            })),
          );
        }

        setActiveIndex(0);
        activeIndexRef.current = 0;
        activeStartedAtRef.current = Date.now();
        requestAnimationFrame(() => {
          scrollContainerRef.current?.scrollTo({ top: 0, behavior: 'auto' });
        });
      } catch (err) {
        const msg = err instanceof Error ? err.message : 'Unable to load YouTube Shorts.';
        setError(msg);
      } finally {
        setLoading(false);
      }
    },
    [],
  );

  useEffect(() => {
    if (initialVideoId) {
      loadCustomShorts({ video: initialVideoId }).finally(() => {
        onClearInitialVideo?.();
      });
    } else if (ytToken) {
      void loadAccountFeed(ytToken);
    } else {
      void loadMixedPool();
    }
  }, [initialVideoId, ytToken, loadAccountFeed, loadCustomShorts, loadMixedPool, onClearInitialVideo]);

  // Prefetch upcoming thumbnails so rapid scrolling shows instant posters without black frames
  useEffect(() => {
    if (typeof Image === 'undefined') return;
    const end = Math.min(feedItems.length, activeIndex + 7);
    for (let i = activeIndex + 1; i < end; i++) {
      const url = feedItems[i]?.short.thumbnailUrl;
      if (url) {
        const img = new Image();
        img.referrerPolicy = 'no-referrer';
        img.src = url;
      }
    }
  }, [activeIndex, feedItems]);

  // Append fresh personalized + exploration Shorts when approaching the end of the feed
  const appendNextPersonalizedBatch = useCallback(() => {
    if (isCustomMode || poolRef.current.length === 0) return;
    setFeedItems((prev) => {
      const existingIds = new Set(prev.map((item) => item.short.videoId));
      const nextBatch = buildPersonalizedFeed(poolRef.current, userProfileRef.current, {
        batchSize: APPEND_BATCH_SIZE,
        excludeVideoIds: existingIds,
      });
      if (nextBatch.length === 0) {
        const recentIds = new Set(prev.slice(-12).map((item) => item.short.videoId));
        const recycled = buildPersonalizedFeed(poolRef.current, userProfileRef.current, {
          batchSize: APPEND_BATCH_SIZE,
          excludeVideoIds: recentIds,
        });
        return [...prev, ...recycled];
      }
      return [...prev, ...nextBatch];
    });
  }, [isCustomMode]);

  const handleSlideActivated = useCallback(
    (nextIndex: number) => {
      const prevIndex = activeIndexRef.current;
      if (nextIndex !== prevIndex) {
        const prevItem = feedItems[prevIndex];
        const dwellMs = Date.now() - activeStartedAtRef.current;
        if (prevItem) {
          if (dwellMs >= 2200) {
            recordSignal(prevItem.short, 'watch', dwellMs);
          } else if (dwellMs < 1100) {
            recordSignal(prevItem.short, 'skip', dwellMs);
          }
        }
        activeIndexRef.current = nextIndex;
        activeStartedAtRef.current = Date.now();
        setActiveIndex(nextIndex);

        if (nextIndex >= feedItems.length - 15) {
          appendNextPersonalizedBatch();
        }
      }
    },
    [feedItems, recordSignal, appendNextPersonalizedBatch],
  );

  // Flush final watch dwell when leaving Shorts view
  useEffect(() => {
    return () => {
      const current = feedItems[activeIndexRef.current];
      const dwellMs = Date.now() - activeStartedAtRef.current;
      if (current && dwellMs >= 2200) {
        recordSignal(current.short, 'watch', dwellMs);
      }
    };
  }, [feedItems, recordSignal]);

  useEffect(() => {
    const container = scrollContainerRef.current;
    if (!container || feedItems.length === 0) return;

    const observer = new IntersectionObserver(
      (entries) => {
        let bestIdx = -1;
        let bestRatio = 0;
        for (const entry of entries) {
          if (entry.isIntersecting && entry.intersectionRatio > bestRatio) {
            const idxAttr = entry.target.getAttribute('data-short-index');
            const parsed = idxAttr ? Number(idxAttr) : -1;
            if (parsed >= 0) {
              bestIdx = parsed;
              bestRatio = entry.intersectionRatio;
            }
          }
        }
        if (bestIdx >= 0) {
          handleSlideActivated(bestIdx);
        }
      },
      { root: container, threshold: [0.55, 0.75] },
    );

    slideRefs.current.forEach((el) => {
      if (el) observer.observe(el);
    });

    return () => observer.disconnect();
  }, [feedItems, handleSlideActivated]);

  const scrollToSlide = useCallback(
    (index: number) => {
      const clamped = Math.max(0, Math.min(feedItems.length - 1, index));
      handleSlideActivated(clamped);
      const target = slideRefs.current[clamped];
      if (target) {
        target.scrollIntoView({ behavior: 'smooth', block: 'start' });
      }
    },
    [feedItems.length, handleSlideActivated],
  );

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (shareModalShort) {
        if (e.key === 'Escape') setShareModalShort(null);
        return;
      }
      const tag = (e.target as HTMLElement | null)?.tagName;
      if (tag === 'INPUT' || tag === 'TEXTAREA') return;
      if (e.key === 'ArrowDown') {
        e.preventDefault();
        scrollToSlide(activeIndex + 1);
      } else if (e.key === 'ArrowUp') {
        e.preventDefault();
        scrollToSlide(activeIndex - 1);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [activeIndex, scrollToSlide, shareModalShort]);

  const handleGoogleYouTubeSignIn = async () => {
    if (ytSigningIn) return;
    setYtSigningIn(true);
    setYtNotice(null);
    setError(null);
    try {
      const { user, accessToken } = await signInWithYouTube();
      setYtUser(user);
      setYtToken(accessToken);
    } catch (err) {
      const msg =
        err instanceof Error ? err.message : 'Google Sign-In was cancelled or failed.';
      setYtNotice(msg);
    } finally {
      setYtSigningIn(false);
    }
  };

  const handleDisconnectYouTube = async () => {
    await signOutYouTube();
    accountPoolRef.current = [];
    setYtUser(null);
    setYtToken(null);
    setYtAccountTitle(null);
    setYtNotice(null);
    void loadMixedPool();
  };

  const handleLoadCustom = (e: FormEvent) => {
    e.preventDefault();
    const q = customQuery.trim();
    if (!q) return;
    loadCustomShorts({ handle: q });
  };

  const handleRefreshMix = () => {
    setCustomQuery('');
    const current = feedItems[activeIndexRef.current];
    const dwellMs = Date.now() - activeStartedAtRef.current;
    if (current && dwellMs >= 2200) {
      recordSignal(current.short, 'watch', dwellMs);
    }

    if (ytToken && accountPoolRef.current.length > 0 && !isCustomMode) {
      const merged = combineAccountAndExploreFeed(accountPoolRef.current, poolRef.current);
      setFeedItems(merged);
      setActiveIndex(0);
      activeIndexRef.current = 0;
      activeStartedAtRef.current = Date.now();
      requestAnimationFrame(() => {
        scrollContainerRef.current?.scrollTo({ top: 0, behavior: 'auto' });
      });
    } else if (poolRef.current.length > 0 && !isCustomMode) {
      const nextBatch = buildPersonalizedFeed(poolRef.current, userProfileRef.current, {
        batchSize: INITIAL_BATCH_SIZE,
      });
      setFeedItems(nextBatch);
      setActiveIndex(0);
      activeIndexRef.current = 0;
      activeStartedAtRef.current = Date.now();
      requestAnimationFrame(() => {
        scrollContainerRef.current?.scrollTo({ top: 0, behavior: 'auto' });
      });
    } else if (ytToken) {
      void loadAccountFeed(ytToken);
    } else {
      void loadMixedPool(true);
    }
  };

  const handleToggleMute = () => {
    setMuted((prev) => {
      const next = !prev;
      if (!next) {
        recordSignal(feedItems[activeIndex]?.short, 'unmute');
      }
      return next;
    });
  };

  // Build available Share Targets (Accessible Rooms + DMs/Friends)
  const shareRoomTargets = useMemo<ShareShortTarget[]>(() => {
    const q = shareSearch.trim().toLowerCase();
    return rooms
      .filter((r) => {
        if (r.dm_participant_a !== null) return false;
        return !r.is_public || r.owner_id === profile.id || isOwnerUser || r.id === activeRoom.id;
      })
      .map((r) => ({
        kind: 'room' as const,
        room: r,
        label:
          r.id === activeRoom.id && activeSubRoomName
            ? `${r.name} (#${activeSubRoomName})`
            : r.name,
      }))
      .filter((t) => !q || t.label.toLowerCase().includes(q));
  }, [rooms, profile.id, isOwnerUser, activeRoom.id, activeSubRoomName, shareSearch]);

  const shareDmTargets = useMemo<ShareShortTarget[]>(() => {
    const q = shareSearch.trim().toLowerCase();
    const byUserId = new Map<string, ShareShortTarget>();

    for (const r of dmRooms) {
      const otherId = r.dm_participant_a === profile.id ? r.dm_participant_b : r.dm_participant_a;
      if (!otherId) continue;
      const otherProfile = dmProfilesMap[otherId];
      const label = otherProfile ? displayName(otherProfile) : r.name;
      byUserId.set(otherId, {
        kind: 'dm',
        roomId: r.id,
        userId: otherId,
        label,
        avatarUrl: otherProfile?.avatar_url ?? null,
        designId: otherProfile?.equipped_design_id ?? null,
      });
    }

    for (const f of friends) {
      if (!byUserId.has(f.profile.id)) {
        byUserId.set(f.profile.id, {
          kind: 'dm',
          roomId: null,
          userId: f.profile.id,
          label: displayName(f.profile),
          avatarUrl: f.profile.avatar_url,
          designId: f.profile.equipped_design_id ?? null,
        });
      }
    }

    return Array.from(byUserId.values()).filter(
      (t) => !q || t.label.toLowerCase().includes(q),
    );
  }, [dmRooms, dmProfilesMap, friends, profile.id, shareSearch]);

  const openShareModal = (short: ShortVideo) => {
    setShareModalShort(short);
    setShareNote('');
    setShareSearch('');
    setShareError(null);
  };

  const handleConfirmShareTarget = async (target: ShareShortTarget) => {
    if (!shareModalShort || sharingTargetKey) return;
    const targetKey =
      target.kind === 'room' ? `room:${target.room.id}` : `dm:${target.userId}`;
    setSharingTargetKey(targetKey);
    setShareError(null);
    try {
      const result = await onShareShortToTarget(shareModalShort, target, shareNote);
      if (!result.ok) {
        setShareError(result.error || 'Could not share Short.');
        return;
      }
      recordSignal(shareModalShort, 'share');
      setShareModalShort(null);
      setShareToast({
        targetLabel: result.targetLabel,
        room: result.resolvedRoom,
        subRoomId: result.resolvedSubRoomId,
      });
      if (toastTimerRef.current) window.clearTimeout(toastTimerRef.current);
      toastTimerRef.current = window.setTimeout(() => {
        setShareToast(null);
      }, 5000);
    } finally {
      setSharingTargetKey(null);
    }
  };

  return (
    <div
      data-testid="shorts-feed-view"
      className="flex-1 flex flex-col min-h-0 min-w-0 relative"
    >
      {/* Top Feed Controls — Unified Personalized Feed + YouTube Google Sign-In */}
      <div
        className="border-b border-[#48C078]/30 px-3 sm:px-5 py-2.5 flex flex-wrap items-center justify-between gap-2.5 shrink-0"
        style={{
          background:
            'linear-gradient(135deg, rgba(11, 36, 21, 0.92) 0%, rgba(40, 22, 62, 0.84) 100%)',
        }}
      >
        <div className="flex items-center gap-2 min-w-0 flex-wrap">
          <button
            type="button"
            data-testid="shorts-refresh-mix-btn"
            onClick={handleRefreshMix}
            disabled={loading}
            className="px-3 py-1.5 rounded-lg text-xs font-semibold iphone-glass-btn iphone-glass-btn-active text-[#eef5ec] inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 disabled:opacity-50"
            title="Refresh personalized mixed feed"
          >
            <RefreshCw className={`w-3.5 h-3.5 text-[#9CFC33] ${loading ? 'animate-spin' : ''}`} />
            <span>{isCustomMode ? 'Back to For You Mix' : 'Refresh Mix'}</span>
          </button>

          {ytToken ? (
            <div
              data-testid="yt-account-badge"
              className="inline-flex items-center gap-2 pl-2 pr-1.5 py-1 rounded-lg bg-[#0d2718]/90 border border-[#7BD84B]/45 text-xs text-[#eef5ec]"
            >
              {ytUser?.photoURL ? (
                <img
                  src={ytUser.photoURL}
                  alt={ytAccountTitle || ytUser.displayName || 'YouTube account'}
                  className="w-5 h-5 rounded-full object-cover"
                />
              ) : (
                <Youtube className="w-4 h-4 text-[#9CFC33] shrink-0" />
              )}
              <span className="truncate max-w-[140px] font-medium">
                {ytAccountTitle || ytUser?.displayName || 'YouTube Connected'}
              </span>
              <button
                type="button"
                data-testid="yt-signout-btn"
                onClick={handleDisconnectYouTube}
                className="p-1 rounded-md text-[#9eb6a0] hover:text-white hover:bg-[#193b25] transition-colors"
                title="Disconnect YouTube account"
                aria-label="Disconnect YouTube account"
              >
                <LogOut className="w-3.5 h-3.5" />
              </button>
            </div>
          ) : (
            <button
              type="button"
              data-testid="yt-signin-btn"
              onClick={handleGoogleYouTubeSignIn}
              disabled={ytSigningIn}
              className="gsi-material-button shrink-0"
              title="Sign in with Google to load your personal YouTube subscriptions and liked Shorts"
            >
              <div className="gsi-material-button-state" />
              <div className="gsi-material-button-content-wrapper">
                <div className="gsi-material-button-icon">
                  <svg
                    version="1.1"
                    xmlns="http://www.w3.org/2000/svg"
                    viewBox="0 0 48 48"
                    style={{ display: 'block' }}
                  >
                    <path
                      fill="#EA4335"
                      d="M24 9.5c3.54 0 6.71 1.22 9.21 3.6l6.85-6.85C35.9 2.38 30.47 0 24 0 14.62 0 6.51 5.38 2.56 13.22l7.98 6.19C12.43 13.72 17.74 9.5 24 9.5z"
                    />
                    <path
                      fill="#4285F4"
                      d="M46.98 24.55c0-1.57-.15-3.09-.38-4.55H24v9.02h12.94c-.58 2.96-2.26 5.48-4.78 7.18l7.73 6c4.51-4.18 7.09-10.36 7.09-17.65z"
                    />
                    <path
                      fill="#FBBC05"
                      d="M10.53 28.59c-.48-1.45-.76-2.99-.76-4.59s.27-3.14.76-4.59l-7.98-6.19C.92 16.46 0 20.12 0 24c0 3.88.92 7.54 2.56 10.78l7.97-6.19z"
                    />
                    <path
                      fill="#34A853"
                      d="M24 48c6.48 0 11.93-2.13 15.89-5.81l-7.73-6c-2.15 1.45-4.92 2.3-8.16 2.3-6.26 0-11.57-4.22-13.47-9.91l-7.98 6.19C6.51 42.62 14.62 48 24 48z"
                    />
                    <path fill="none" d="M0 0h48v48H0z" />
                  </svg>
                </div>
                <span className="gsi-material-button-contents">
                  {ytSigningIn ? 'Connecting...' : 'Sign in with Google'}
                </span>
              </div>
            </button>
          )}

          {customLabel && (
            <span className="text-xs text-[#b9c7b5] truncate hidden sm:inline">
              Viewing {customLabel}
            </span>
          )}
        </div>

        <div className="flex items-center gap-2 w-full lg:w-auto">
          <form onSubmit={handleLoadCustom} className="flex items-center gap-1.5 flex-1 lg:w-64">
            <div className="relative flex-1">
              <Search className="w-3.5 h-3.5 text-[#78967a] absolute left-2.5 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                type="text"
                value={customQuery}
                onChange={(e) => setCustomQuery(e.target.value)}
                placeholder="@handle or youtube.com/shorts/..."
                aria-label="YouTube channel handle or Shorts link"
                className="w-full pl-8 pr-2.5 py-1.5 bg-[#07110a]/90 border border-[#309C48]/45 rounded-lg text-xs text-[#eef5ec] placeholder-[#68846a] focus:outline-none focus:ring-2 focus:ring-[#9CFC33]/40"
              />
            </div>
            <button
              type="submit"
              disabled={!customQuery.trim() || loading}
              className="px-3 py-1.5 rounded-lg text-xs font-semibold iphone-glass-btn iphone-glass-btn-primary text-white whitespace-nowrap shrink-0 disabled:opacity-40"
            >
              Load
            </button>
          </form>
          <button
            type="button"
            onClick={onBackToChat}
            className="px-3 py-1.5 rounded-lg text-xs font-semibold iphone-glass-btn iphone-glass-btn-subtle text-[#eef5ec] inline-flex items-center gap-1.5 whitespace-nowrap shrink-0"
          >
            <ArrowLeft className="w-3.5 h-3.5 text-[#9CFC33]" />
            <span>Back</span>
          </button>
        </div>
      </div>

      {ytNotice && (
        <div
          data-testid="yt-notice"
          className="mx-4 mt-2.5 px-4 py-2 rounded-xl bg-[#161a2e]/90 border border-[#844eb8]/50 text-[#eef5ec] text-xs flex items-center justify-between gap-3 shrink-0"
        >
          <span>{ytNotice}</span>
          <button
            type="button"
            onClick={() => setYtNotice(null)}
            className="text-[#9eb6a0] hover:text-white shrink-0"
            aria-label="Dismiss YouTube notice"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      )}

      {error && (
        <div className="mx-4 mt-3 px-4 py-2.5 rounded-xl bg-rose-950/70 border border-rose-500/40 text-rose-100 text-xs flex items-center justify-between gap-3 shrink-0">
          <span>{error}</span>
          <button
            type="button"
            onClick={() => {
              setCustomQuery('');
              void loadMixedPool(true);
            }}
            className="px-2.5 py-1 rounded-md bg-rose-500/20 hover:bg-rose-500/35 text-white font-semibold inline-flex items-center gap-1 shrink-0"
          >
            <RefreshCw className="w-3 h-3" /> Reload Mix
          </button>
        </div>
      )}

      {shareToast && (
        <div
          data-testid="shorts-share-toast"
          className="mx-4 mt-3 px-4 py-2 rounded-xl bg-[#0d2717]/95 border border-[#7BD84B]/55 text-[#eef5ec] text-xs flex items-center justify-between gap-3 shrink-0 shadow-lg"
        >
          <div className="flex items-center gap-2 min-w-0">
            <Check className="w-4 h-4 text-[#9CFC33] shrink-0" />
            <span className="truncate">
              Shared Short to <strong className="text-[#9CFC33]">{shareToast.targetLabel}</strong>
            </span>
          </div>
          {shareToast.room && (
            <button
              type="button"
              data-testid="shorts-open-target-btn"
              onClick={() => {
                const targetRoom = shareToast.room!;
                const targetSub = shareToast.subRoomId;
                setShareToast(null);
                onNavigateToSharedTarget(targetRoom, targetSub);
              }}
              className="px-2.5 py-1 rounded-lg iphone-glass-btn iphone-glass-btn-primary text-white font-semibold whitespace-nowrap shrink-0"
            >
              Open Chat
            </button>
          )}
        </div>
      )}

      {/* Vertical Scroll-Snap Shorts Viewport */}
      {loading && feedItems.length === 0 ? (
        <div className="flex-1 flex flex-col items-center justify-center gap-3 text-[#b9c7b5]">
          <Loader2 className="w-7 h-7 animate-spin text-[#9CFC33]" />
          <p className="text-sm font-medium">Loading personalized YouTube Shorts...</p>
        </div>
      ) : (
        <div
          ref={scrollContainerRef}
          data-testid="shorts-scroll-container"
          className="flex-1 min-h-0 overflow-y-auto snap-y snap-mandatory scroll-smooth"
        >
          {feedItems.map((entry, idx) => {
            const { short, reason, reasonLabel } = entry;
            const isActive = idx === activeIndex;
            const isPreloadNext = idx === activeIndex + 1;
            const hasThumbErr = thumbErrors[short.videoId];

            return (
              <div
                key={`${short.videoId}-${idx}`}
                ref={(el) => {
                  slideRefs.current[idx] = el;
                }}
                data-short-index={idx}
                data-short-category={short.category}
                data-short-reason={reason}
                data-testid={`short-slide-${idx}`}
                className="snap-start snap-always h-full min-h-full w-full flex items-center justify-center px-3 sm:px-6 py-3 sm:py-5"
              >
                <div className="h-full max-h-[660px] flex items-center justify-center gap-3 sm:gap-4 max-w-full">
                  {/* 9:16 Vertical Shorts Player + Docked Caption */}
                  <div className="h-full flex flex-col items-center max-w-[80vw] sm:max-w-[360px]">
                    <div className="relative flex-1 min-h-0 w-full aspect-[9/16] rounded-2xl overflow-hidden border border-[#48C078]/50 bg-[#040c07] shadow-[0_24px_64px_rgba(0,0,0,0.75)] flex items-center justify-center">
                      {/* Instant Thumbnail Backdrop prevents black flash while YouTube player mounts */}
                      {!hasThumbErr ? (
                        <img
                          src={short.thumbnailUrl}
                          alt={short.title}
                          referrerPolicy="no-referrer"
                          onError={() =>
                            setThumbErrors((prev) => ({ ...prev, [short.videoId]: true }))
                          }
                          className="absolute inset-0 w-full h-full object-cover z-0"
                        />
                      ) : (
                        <div className="absolute inset-0 w-full h-full bg-gradient-to-br from-[#0e321d] via-[#1b1530] to-[#07140c] flex flex-col items-center justify-center gap-2 p-4 text-center z-0">
                          <Youtube className="w-10 h-10 text-[#9CFC33]" />
                          <p className="text-sm font-semibold text-[#eef5ec]">{short.title}</p>
                        </div>
                      )}

                      {isActive ? (
                        <iframe
                          data-testid={`short-iframe-${idx}`}
                          src={buildYouTubeEmbedUrl(short.videoId, { autoplay: true, muted })}
                          title={short.title}
                          allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture"
                          allowFullScreen
                          loading="eager"
                          className="relative z-10 w-full h-full border-0"
                        />
                      ) : isPreloadNext ? (
                        <>
                          {/* Warm the next video's YouTube player shell ahead of scroll */}
                          <iframe
                            data-testid={`short-preload-iframe-${idx}`}
                            src={buildYouTubeEmbedUrl(short.videoId, { autoplay: false, muted: true })}
                            title={`${short.title} (preloading)`}
                            allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture"
                            loading="eager"
                            tabIndex={-1}
                            aria-hidden="true"
                            className="absolute inset-0 w-full h-full border-0 opacity-0 pointer-events-none z-0"
                          />
                          <button
                            type="button"
                            onClick={() => scrollToSlide(idx)}
                            className="relative z-10 w-full h-full group focus:outline-none bg-black/30 hover:bg-black/15 transition-colors flex items-center justify-center"
                            aria-label={`Play ${short.title}`}
                          >
                            <div className="w-14 h-14 rounded-full bg-[#091c11]/85 border border-[#9CFC33]/60 flex items-center justify-center text-[#9CFC33] shadow-xl">
                              <Play className="w-6 h-6 fill-current ml-0.5" />
                            </div>
                          </button>
                        </>
                      ) : (
                        <button
                          type="button"
                          onClick={() => scrollToSlide(idx)}
                          className="relative z-10 w-full h-full group focus:outline-none bg-black/35 hover:bg-black/20 transition-colors flex items-center justify-center"
                          aria-label={`Play ${short.title}`}
                        >
                          <div className="w-14 h-14 rounded-full bg-[#091c11]/85 border border-[#9CFC33]/60 flex items-center justify-center text-[#9CFC33] shadow-xl">
                            <Play className="w-6 h-6 fill-current ml-0.5" />
                          </div>
                        </button>
                      )}

                      {loading && isActive && (
                        <div className="absolute top-3 right-3 z-20 px-2.5 py-1 rounded-lg bg-black/75 border border-[#48C078]/40 text-[11px] text-[#9CFC33] inline-flex items-center gap-1.5">
                          <Loader2 className="w-3 h-3 animate-spin" /> Syncing
                        </div>
                      )}
                    </div>

                    <div className="w-full pt-2 px-1 shrink-0">
                      <p className="text-xs sm:text-sm font-bold text-[#eef5ec] leading-snug line-clamp-1">
                        {short.title}
                      </p>
                      <p className="text-[11px] text-[#9eb6a0] mt-0.5 truncate flex items-center gap-1.5">
                        <span className="truncate">{short.author}</span>
                        <span aria-hidden="true">·</span>
                        <span
                          data-testid={`short-reason-${idx}`}
                          className={
                            reason === 'explore'
                              ? 'text-[#9CFC33] font-semibold inline-flex items-center gap-1 shrink-0'
                              : reason === 'recommended'
                                ? 'text-[#7BD84B] font-medium shrink-0'
                                : 'text-[#9eb6a0] shrink-0'
                          }
                        >
                          {reason === 'explore' && <Sparkles className="w-3 h-3" />}
                          {reasonLabel}
                        </span>
                      </p>
                    </div>
                  </div>

                  {/* Right Vertical Controls Rail */}
                  <div className="flex flex-col items-center justify-center gap-2.5 shrink-0">
                    <button
                      type="button"
                      data-testid="shorts-prev-btn"
                      onClick={() => scrollToSlide(idx - 1)}
                      disabled={idx === 0}
                      className="w-10 h-10 rounded-xl iphone-glass-btn iphone-glass-btn-subtle text-[#eef5ec] flex items-center justify-center disabled:opacity-30"
                      aria-label="Previous Short"
                      title="Previous Short (Up Arrow)"
                    >
                      <ChevronUp className="w-5 h-5" />
                    </button>

                    <span className="text-[11px] font-mono tabular-nums text-[#b9c7b5] py-0.5">
                      {idx + 1}/{feedItems.length}
                    </span>

                    <button
                      type="button"
                      data-testid="shorts-next-btn"
                      onClick={() => scrollToSlide(idx + 1)}
                      disabled={idx >= feedItems.length - 1}
                      className="w-10 h-10 rounded-xl iphone-glass-btn iphone-glass-btn-subtle text-[#eef5ec] flex items-center justify-center disabled:opacity-30"
                      aria-label="Next Short"
                      title="Next Short (Down Arrow)"
                    >
                      <ChevronDown className="w-5 h-5" />
                    </button>

                    <div className="w-6 h-px bg-[#309C48]/35 my-1" />

                    <button
                      type="button"
                      data-testid="shorts-mute-btn"
                      onClick={handleToggleMute}
                      className="w-10 h-10 rounded-xl iphone-glass-btn iphone-glass-btn-subtle text-[#eef5ec] flex items-center justify-center"
                      aria-label={muted ? 'Unmute Shorts' : 'Mute Shorts'}
                      title={muted ? 'Unmute audio' : 'Mute audio'}
                    >
                      {muted ? (
                        <VolumeX className="w-4 h-4 text-amber-300" />
                      ) : (
                        <Volume2 className="w-4 h-4 text-[#9CFC33]" />
                      )}
                    </button>

                    <button
                      type="button"
                      data-testid="shorts-share-btn"
                      onClick={() => openShareModal(short)}
                      className="w-10 h-10 rounded-xl iphone-glass-btn iphone-glass-btn-primary text-white flex items-center justify-center transition-all"
                      aria-label="Share Short to Room or DM"
                      title="Share to a Room or DM"
                    >
                      <Send className="w-4 h-4" />
                    </button>

                    <a
                      href={short.shortsUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      onClick={() => recordSignal(short, 'open')}
                      className="w-10 h-10 rounded-xl iphone-glass-btn iphone-glass-btn-subtle text-[#b9c7b5] hover:text-white flex items-center justify-center"
                      aria-label="Open Short on YouTube"
                      title="Open on YouTube"
                    >
                      <ExternalLink className="w-4 h-4" />
                    </a>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* Share Short to Room or DM Modal */}
      {shareModalShort && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Share Short to Room or Direct Message"
          data-testid="shorts-share-modal"
          className="fixed inset-0 z-[200] flex items-center justify-center bg-black/75 backdrop-blur-sm p-4"
          onClick={() => setShareModalShort(null)}
        >
          <div
            className="w-full max-w-md rounded-2xl border border-[#48C078]/45 bg-[#0b1c12] shadow-2xl overflow-hidden flex flex-col max-h-[85vh]"
            onClick={(e) => e.stopPropagation()}
          >
            <div
              className="flex items-center justify-between px-4 py-3 border-b border-[#309C48]/30 shrink-0"
              style={{
                background:
                  'linear-gradient(135deg, rgba(16, 48, 28, 0.96) 0%, rgba(56, 30, 84, 0.90) 100%)',
              }}
            >
              <div className="min-w-0">
                <h2 className="text-sm font-bold text-[#eef5ec]">Share Short</h2>
                <p className="text-[11px] text-[#9eb6a0] truncate">{shareModalShort.title}</p>
              </div>
              <button
                type="button"
                onClick={() => setShareModalShort(null)}
                aria-label="Close share dialog"
                className="w-8 h-8 rounded-lg flex items-center justify-center text-[#9eb6a0] hover:text-white hover:bg-[#163322] transition-colors"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="p-4 space-y-3 overflow-y-auto">
              <div>
                <label className="block text-[11px] font-semibold uppercase tracking-wider text-[#9eb6a0] mb-1">
                  Optional Note
                </label>
                <input
                  type="text"
                  data-testid="shorts-share-note-input"
                  value={shareNote}
                  onChange={(e) => setShareNote(e.target.value)}
                  placeholder="Add a quick message..."
                  maxLength={220}
                  className="w-full px-3 py-2 bg-[#07110a] border border-[#309C48]/45 rounded-xl text-xs text-[#eef5ec] placeholder-[#68846a] focus:outline-none focus:ring-2 focus:ring-[#9CFC33]/40"
                />
              </div>

              <div className="relative">
                <Search className="w-3.5 h-3.5 text-[#78967a] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                <input
                  type="text"
                  data-testid="shorts-share-search-input"
                  value={shareSearch}
                  onChange={(e) => setShareSearch(e.target.value)}
                  placeholder="Filter rooms or people..."
                  className="w-full pl-8 pr-3 py-1.5 bg-[#07110a] border border-[#309C48]/35 rounded-xl text-xs text-[#eef5ec] placeholder-[#68846a] focus:outline-none focus:ring-2 focus:ring-[#9CFC33]/35"
                />
              </div>

              {shareError && (
                <div className="px-3 py-2 rounded-lg bg-rose-950/70 border border-rose-500/40 text-xs text-rose-200">
                  {shareError}
                </div>
              )}

              {/* Rooms Section */}
              <div data-testid="shorts-share-rooms">
                <p className="text-[11px] font-bold uppercase tracking-wider text-[#7BD84B] mb-1.5">
                  Rooms
                </p>
                {shareRoomTargets.length === 0 ? (
                  <p className="text-xs text-[#68846a] py-1">No matching rooms.</p>
                ) : (
                  <div className="space-y-1.5">
                    {shareRoomTargets.map((target) => {
                      if (target.kind !== 'room') return null;
                      const key = `room:${target.room.id}`;
                      const busy = sharingTargetKey === key;
                      const isCurrent = target.room.id === activeRoom.id;
                      return (
                        <button
                          key={key}
                          type="button"
                          data-testid={`share-target-room-${target.room.id}`}
                          disabled={Boolean(sharingTargetKey)}
                          onClick={() => handleConfirmShareTarget(target)}
                          className="w-full flex items-center justify-between gap-2.5 px-3 py-2 rounded-xl bg-[#0e2618]/80 hover:bg-[#163a24] border border-[#309C48]/35 text-left transition-colors disabled:opacity-50"
                        >
                          <div className="flex items-center gap-2.5 min-w-0">
                            <div className="w-8 h-8 rounded-lg bg-[#173e27] border border-[#48C078]/35 flex items-center justify-center shrink-0">
                              {target.room.is_public ? (
                                <Globe className="w-4 h-4 text-[#9CFC33]" />
                              ) : (
                                <Hash className="w-4 h-4 text-[#7BD84B]" />
                              )}
                            </div>
                            <div className="min-w-0">
                              <p className="text-xs font-semibold text-[#eef5ec] truncate flex items-center gap-1.5">
                                <span className="truncate">{target.label}</span>
                                {!target.room.is_public && (
                                  <Lock className="w-3 h-3 text-[#78967a] shrink-0" />
                                )}
                              </p>
                              {isCurrent && (
                                <p className="text-[10px] text-[#9CFC33]">Current chat</p>
                              )}
                            </div>
                          </div>
                          <span className="px-2.5 py-1 rounded-lg iphone-glass-btn iphone-glass-btn-primary text-[11px] font-semibold text-white inline-flex items-center gap-1 shrink-0">
                            {busy ? (
                              <Loader2 className="w-3 h-3 animate-spin" />
                            ) : (
                              <>
                                <Send className="w-3 h-3" />
                                Send
                              </>
                            )}
                          </span>
                        </button>
                      );
                    })}
                  </div>
                )}
              </div>

              {/* Direct Messages Section */}
              <div data-testid="shorts-share-dms">
                <p className="text-[11px] font-bold uppercase tracking-wider text-[#b794f4] mb-1.5">
                  Direct Messages
                </p>
                {shareDmTargets.length === 0 ? (
                  <p className="text-xs text-[#68846a] py-1">No matching friends or DMs.</p>
                ) : (
                  <div className="space-y-1.5">
                    {shareDmTargets.map((target) => {
                      if (target.kind !== 'dm') return null;
                      const key = `dm:${target.userId}`;
                      const busy = sharingTargetKey === key;
                      return (
                        <button
                          key={key}
                          type="button"
                          data-testid={`share-target-dm-${target.userId}`}
                          disabled={Boolean(sharingTargetKey)}
                          onClick={() => handleConfirmShareTarget(target)}
                          className="w-full flex items-center justify-between gap-2.5 px-3 py-2 rounded-xl bg-[#151828]/80 hover:bg-[#222140] border border-[#7c4ba8]/40 text-left transition-colors disabled:opacity-50"
                        >
                          <div className="flex items-center gap-2.5 min-w-0">
                            <Avatar
                              username={target.label}
                              avatarUrl={target.avatarUrl}
                              designId={target.designId}
                              size={32}
                            />
                            <div className="min-w-0">
                              <p className="text-xs font-semibold text-[#eef5ec] truncate">
                                {target.label}
                              </p>
                              <p className="text-[10px] text-[#a799c4] inline-flex items-center gap-1">
                                <MessageCircle className="w-2.5 h-2.5" />
                                Direct Message
                              </p>
                            </div>
                          </div>
                          <span className="px-2.5 py-1 rounded-lg iphone-glass-btn iphone-glass-btn-primary text-[11px] font-semibold text-white inline-flex items-center gap-1 shrink-0">
                            {busy ? (
                              <Loader2 className="w-3 h-3 animate-spin" />
                            ) : (
                              <>
                                <Send className="w-3 h-3" />
                                Send
                              </>
                            )}
                          </span>
                        </button>
                      );
                    })}
                  </div>
                )}
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
