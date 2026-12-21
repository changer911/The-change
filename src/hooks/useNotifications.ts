import { useEffect, useState, useCallback, useRef } from 'react';
import { supabase } from '@/lib/supabase';
import type { PresenceStatus } from '@/lib/types';
import {
  loadDndPreference,
  resolveAutomaticStatus,
  saveDndPreference,
} from '@/lib/presence';
import {
  INCOMING_MESSAGE_DISPLAY_MS,
  shouldPlayIncomingSound,
  shouldShowIncomingIslandPreview,
  type IncomingIslandMessage,
} from '@/lib/dynamicIsland';
import { formatMessagePreview } from '@/lib/emojiStickerCatalog';

export type UnreadMap = Record<string, number>;
export type ReadReceiptsMap = Record<string, number>;

const SOUND_KEY = 'chat-sound-enabled';

let audioCtx: AudioContext | null = null;

function generateNotificationSound(): AudioContext | null {
  try {
    const AudioCtx =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    return new AudioCtx();
  } catch {
    return null;
  }
}

function playNotificationChime() {
  if (!audioCtx) audioCtx = generateNotificationSound();
  if (!audioCtx) return;
  try {
    if (audioCtx.state === 'suspended') {
      audioCtx.resume().catch(() => {});
    }
    const now = audioCtx.currentTime;
    // Crisp two-tone glass chime for incoming messages
    const notes: Array<{ freq: number; start: number; dur: number; peak: number }> = [
      { freq: 784, start: 0, dur: 0.14, peak: 0.14 },
      { freq: 1174.66, start: 0.085, dur: 0.22, peak: 0.12 },
    ];
    for (const n of notes) {
      const osc = audioCtx.createOscillator();
      const gain = audioCtx.createGain();
      osc.connect(gain);
      gain.connect(audioCtx.destination);
      osc.type = 'sine';
      osc.frequency.setValueAtTime(n.freq, now + n.start);
      gain.gain.setValueAtTime(0.001, now + n.start);
      gain.gain.exponentialRampToValueAtTime(n.peak, now + n.start + 0.014);
      gain.gain.exponentialRampToValueAtTime(0.001, now + n.start + n.dur);
      osc.start(now + n.start);
      osc.stop(now + n.start + n.dur + 0.02);
    }
  } catch {
    // Ignore autoplay/audio device failures gracefully
  }
}

export function useNotifications(
  profileId: string | null,
  activeRoomId: string | null,
  activeSubRoomId: string | null = null,
  viewingOverlay = false,
) {
  const [unread, setUnread] = useState<UnreadMap>({});
  const [latestIncomingMessage, setLatestIncomingMessage] =
    useState<IncomingIslandMessage | null>(null);
  const [dndEnabled, setDndEnabled] = useState<boolean>(() =>
    profileId ? loadDndPreference(profileId) === true : false,
  );
  const [status, setStatus] = useState<PresenceStatus>(() =>
    resolveAutomaticStatus({
      isConnected: typeof navigator !== 'undefined' ? navigator.onLine !== false : true,
      isDnd: profileId ? loadDndPreference(profileId) === true : false,
    }),
  );
  const [soundEnabled, setSoundEnabled] = useState<boolean>(() => {
    try { return localStorage.getItem(SOUND_KEY) !== 'false'; } catch { return true; }
  });
  const prevUnreadRef = useRef<UnreadMap>({});
  const dndRef = useRef(dndEnabled);
  dndRef.current = dndEnabled;
  const activeRoomIdRef = useRef(activeRoomId);
  activeRoomIdRef.current = activeRoomId;
  const activeSubRoomIdRef = useRef(activeSubRoomId);
  activeSubRoomIdRef.current = activeSubRoomId;
  const viewingOverlayRef = useRef(viewingOverlay);
  viewingOverlayRef.current = viewingOverlay;
  const soundEnabledRef = useRef(soundEnabled);
  soundEnabledRef.current = soundEnabled;
  const incomingTimerRef = useRef<number | null>(null);

  const isDnd = dndEnabled || status === 'dnd';
  const isDndRef = useRef(isDnd);
  isDndRef.current = isDnd;

  const dismissIncomingMessage = useCallback(() => {
    if (incomingTimerRef.current) {
      window.clearTimeout(incomingTimerRef.current);
      incomingTimerRef.current = null;
    }
    setLatestIncomingMessage(null);
  }, []);

  const fetchUnread = useCallback(async () => {
    if (!profileId) return;
    const { data, error } = await supabase.rpc('get_unread_counts');
    if (error) {
      console.error('Failed to load unread counts:', error.message);
      return;
    }
    const map: UnreadMap = {};
    (data as { room_id: string; unread_count: number }[] || []).forEach((row) => {
      map[row.room_id] = row.unread_count;
    });
    setUnread(map);
  }, [profileId]);

  const markRoomRead = useCallback(
    async (roomId: string) => {
      if (!profileId) return;
      const now = new Date().toISOString();
      setUnread((prev) => {
        const next = { ...prev };
        delete next[roomId];
        return next;
      });
      const { error } = await supabase
        .from('room_reads')
        .upsert({ user_id: profileId, room_id: roomId, last_read_at: now });
      if (error) console.error('Failed to mark room read:', error.message);
    },
    [profileId],
  );

  const syncStatusToDb = useCallback(
    async (newStatus: PresenceStatus) => {
      if (!profileId) return;
      setStatus(newStatus);
      const { error } = await supabase
        .from('profiles')
        .update({ status: newStatus })
        .eq('id', profileId);
      if (error && error.message !== 'Not authenticated') {
        console.error('Failed to update status:', error.message);
      }
    },
    [profileId],
  );

  const toggleDnd = useCallback(() => {
    if (!profileId) return;
    const nextDnd = !dndRef.current;
    dndRef.current = nextDnd;
    isDndRef.current = nextDnd;
    setDndEnabled(nextDnd);
    saveDndPreference(profileId, nextDnd);
    if (nextDnd) {
      dismissIncomingMessage();
    }
    const connected = typeof navigator !== 'undefined' ? navigator.onLine !== false : true;
    void syncStatusToDb(resolveAutomaticStatus({ isConnected: connected, isDnd: nextDnd }));
  }, [profileId, syncStatusToDb, dismissIncomingMessage]);

  const toggleSound = useCallback(() => {
    setSoundEnabled((prev) => {
      const next = !prev;
      try { localStorage.setItem(SOUND_KEY, String(next)); } catch { /* ignore */ }
      return next;
    });
  }, []);

  // Automatically set online/offline based on connection & app lifecycle, preserving DND toggle
  useEffect(() => {
    if (!profileId) return;
    let active = true;
    const savedDnd = loadDndPreference(profileId);
    const initialConnected = typeof navigator !== 'undefined' ? navigator.onLine !== false : true;

    if (savedDnd !== null) {
      dndRef.current = savedDnd;
      setDndEnabled(savedDnd);
      void syncStatusToDb(resolveAutomaticStatus({ isConnected: initialConnected, isDnd: savedDnd }));
    } else {
      supabase
        .from('profiles')
        .select('status')
        .eq('id', profileId)
        .maybeSingle()
        .then(({ data }) => {
          if (!active) return;
          const dbDnd = data?.status === 'dnd';
          dndRef.current = dbDnd;
          setDndEnabled(dbDnd);
          saveDndPreference(profileId, dbDnd);
          const connected = typeof navigator !== 'undefined' ? navigator.onLine !== false : true;
          void syncStatusToDb(resolveAutomaticStatus({ isConnected: connected, isDnd: dbDnd }));
        });
    }

    const handleOnline = () => {
      if (!active) return;
      void syncStatusToDb(resolveAutomaticStatus({ isConnected: true, isDnd: dndRef.current }));
    };

    const handleOffline = () => {
      if (!active) return;
      void syncStatusToDb('offline');
    };

    const handleUnload = () => {
      supabase.from('profiles').update({ status: 'offline' }).eq('id', profileId).then(() => {});
    };

    window.addEventListener('online', handleOnline);
    window.addEventListener('offline', handleOffline);
    window.addEventListener('beforeunload', handleUnload);
    window.addEventListener('pagehide', handleUnload);

    return () => {
      active = false;
      window.removeEventListener('online', handleOnline);
      window.removeEventListener('offline', handleOffline);
      window.removeEventListener('beforeunload', handleUnload);
      window.removeEventListener('pagehide', handleUnload);
      void syncStatusToDb('offline');
    };
  }, [profileId, syncStatusToDb]);

  // Subscribe to new messages for unread tracking, sound chime, and Dynamic Island arrival banner
  useEffect(() => {
    if (!profileId) return;

    fetchUnread();

    const channel = supabase
      .channel('notifications')
      .on(
        'postgres_changes',
        { event: 'INSERT', schema: 'public', table: 'messages' },
        (payload) => {
          const msg = payload.new as {
            id?: string;
            room_id: string;
            sub_room_id?: string | null;
            user_id: string;
            username?: string;
            content?: string;
            image_url?: string | null;
            voice_url?: string | null;
          };
          if (!msg || !msg.user_id) return;
          const isSelf = msg.user_id === profileId;
          if (isSelf) return;

          const currentRoomId = activeRoomIdRef.current;
          const currentSubRoomId = activeSubRoomIdRef.current;
          const isViewingSameChannel =
            !viewingOverlayRef.current &&
            msg.room_id === currentRoomId &&
            (!msg.sub_room_id || !currentSubRoomId || msg.sub_room_id === currentSubRoomId);

          if (!isViewingSameChannel) {
            setUnread((prev) => {
              const next = { ...prev };
              next[msg.room_id] = (next[msg.room_id] || 0) + 1;
              return next;
            });
          }

          const dndNow = dndRef.current || isDndRef.current;

          if (shouldPlayIncomingSound({ isSelf, isDnd: dndNow, soundEnabled: soundEnabledRef.current })) {
            playNotificationChime();
          }

          if (shouldShowIncomingIslandPreview({ isSelf, isDnd: dndNow })) {
            void Promise.all([
              supabase
                .from('rooms')
                .select('id, name, icon_url, dm_participant_a')
                .eq('id', msg.room_id)
                .maybeSingle(),
              supabase
                .from('profiles')
                .select('username, display_name, avatar_url')
                .eq('id', msg.user_id)
                .maybeSingle(),
              msg.sub_room_id
                ? supabase
                    .from('sub_rooms')
                    .select('name')
                    .eq('id', msg.sub_room_id)
                    .maybeSingle()
                : Promise.resolve({ data: null }),
            ]).then(([roomRes, senderRes, subRoomRes]) => {
              if (dndRef.current || isDndRef.current) return;
              const roomRow = roomRes.data as {
                id: string;
                name: string;
                icon_url: string | null;
                dm_participant_a: string | null;
              } | null;
              const senderRow = senderRes.data as {
                username: string;
                display_name: string | null;
                avatar_url: string | null;
              } | null;
              const subRoomRow = subRoomRes.data as { name: string } | null;

              const isDM = roomRow?.dm_participant_a !== null && roomRow?.dm_participant_a !== undefined;
              const previewText = formatMessagePreview(msg.content, {
                image_url: msg.image_url,
                voice_url: msg.voice_url,
              });

              setLatestIncomingMessage({
                id: msg.id || `${Date.now()}`,
                roomId: msg.room_id,
                subRoomId: msg.sub_room_id ?? null,
                roomName: roomRow?.name || 'Chat',
                channelName: isDM ? null : subRoomRow?.name ?? null,
                isDM,
                senderName: senderRow?.display_name || senderRow?.username || msg.username || 'Member',
                senderAvatar: senderRow?.avatar_url ?? null,
                roomIconUrl: roomRow?.icon_url ?? null,
                previewText,
                receivedAt: Date.now(),
              });

              if (incomingTimerRef.current) window.clearTimeout(incomingTimerRef.current);
              incomingTimerRef.current = window.setTimeout(() => {
                setLatestIncomingMessage(null);
                incomingTimerRef.current = null;
              }, INCOMING_MESSAGE_DISPLAY_MS);
            });
          }
        },
      )
      .subscribe();

    return () => {
      if (incomingTimerRef.current) {
        window.clearTimeout(incomingTimerRef.current);
        incomingTimerRef.current = null;
      }
      supabase.removeChannel(channel);
    };
  }, [profileId, fetchUnread]);

  // Update document title with total unread count
  useEffect(() => {
    const total = Object.values(unread).reduce((sum, n) => sum + n, 0);
    if (total > 0) {
      document.title = `(${total}) The Change`;
    } else {
      document.title = 'The Change';
    }
    prevUnreadRef.current = unread;
  }, [unread]);

  return {
    unread,
    status,
    isDnd,
    soundEnabled,
    latestIncomingMessage,
    dismissIncomingMessage,
    changeStatus: syncStatusToDb,
    toggleDnd,
    toggleSound,
    markRoomRead,
    refreshUnread: fetchUnread,
  };
}
