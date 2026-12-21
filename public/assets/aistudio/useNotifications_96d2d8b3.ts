import { useEffect, useState, useCallback, useRef } from 'react';
import { supabase } from '@/lib/supabase';
import type { PresenceStatus } from '@/lib/types';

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

function playPop() {
  if (!audioCtx) audioCtx = generateNotificationSound();
  if (!audioCtx) return;
  if (audioCtx.state === 'suspended') audioCtx.resume();
  const osc = audioCtx.createOscillator();
  const gain = audioCtx.createGain();
  osc.connect(gain);
  gain.connect(audioCtx.destination);
  osc.type = 'sine';
  osc.frequency.setValueAtTime(880, audioCtx.currentTime);
  osc.frequency.exponentialRampToValueAtTime(440, audioCtx.currentTime + 0.15);
  gain.gain.setValueAtTime(0.18, audioCtx.currentTime);
  gain.gain.exponentialRampToValueAtTime(0.001, audioCtx.currentTime + 0.2);
  osc.start(audioCtx.currentTime);
  osc.stop(audioCtx.currentTime + 0.2);
}

export function useNotifications(
  profileId: string | null,
  activeRoomId: string | null,
) {
  const [unread, setUnread] = useState<UnreadMap>({});
  const [status, setStatus] = useState<PresenceStatus>('online');
  const [soundEnabled, setSoundEnabled] = useState<boolean>(() => {
    try { return localStorage.getItem(SOUND_KEY) !== 'false'; } catch { return true; }
  });
  const prevUnreadRef = useRef<UnreadMap>({});

  const isDnd = status === 'dnd';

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

  const changeStatus = useCallback(
    async (newStatus: PresenceStatus) => {
      if (!profileId) return;
      setStatus(newStatus);
      const { error } = await supabase
        .from('profiles')
        .update({ status: newStatus })
        .eq('id', profileId);
      if (error) console.error('Failed to update status:', error.message);
    },
    [profileId],
  );

  const toggleSound = useCallback(() => {
    setSoundEnabled((prev) => {
      const next = !prev;
      try { localStorage.setItem(SOUND_KEY, String(next)); } catch { /* ignore */ }
      return next;
    });
  }, []);

  // Load initial status from DB
  useEffect(() => {
    if (!profileId) return;
    supabase
      .from('profiles')
      .select('status')
      .eq('id', profileId)
      .maybeSingle()
      .then(({ data }) => {
        if (data?.status) setStatus(data.status as PresenceStatus);
      });
  }, [profileId]);

  // Set online on mount, offline on unmount
  useEffect(() => {
    if (!profileId) return;
    changeStatus('online');
    const handler = () => {
      // Best-effort: send a beacon-style request via fetch with keepalive
      supabase.from('profiles').update({ status: 'offline' }).eq('id', profileId).then(() => {});
    };
    window.addEventListener('beforeunload', handler);
    return () => {
      window.removeEventListener('beforeunload', handler);
      changeStatus('offline');
    };
  }, [profileId, changeStatus]);

  // Subscribe to new messages for unread tracking + sound
  useEffect(() => {
    if (!profileId) return;

    fetchUnread();

    const channel = supabase
      .channel('notifications')
      .on(
        'postgres_changes',
        { event: 'INSERT', schema: 'public', table: 'messages' },
        (payload) => {
          const msg = payload.new as { room_id: string; user_id: string };
          if (msg.user_id === profileId) return;
          if (msg.room_id === activeRoomId) return;

          setUnread((prev) => {
            const next = { ...prev };
            next[msg.room_id] = (next[msg.room_id] || 0) + 1;
            return next;
          });

          if (soundEnabled && !isDnd) {
            playPop();
          }
        },
      )
      .subscribe();

    return () => {
      supabase.removeChannel(channel);
    };
  }, [profileId, activeRoomId, fetchUnread, soundEnabled, isDnd]);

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
    changeStatus,
    toggleSound,
    markRoomRead,
    refreshUnread: fetchUnread,
  };
}
