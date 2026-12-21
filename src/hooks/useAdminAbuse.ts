import { useCallback, useEffect, useRef, useState } from 'react';
import { supabase } from '@/lib/supabase';
import type { AdminAbuseBroadcast, AdminAbuseEvent } from '@/lib/types';
import { getAdminAbuseStatus } from '@/lib/adminAbuse';

export function useAdminAbuse(enabled: boolean) {
  const [events, setEvents] = useState<AdminAbuseEvent[]>([]);
  const [broadcasts, setBroadcasts] = useState<AdminAbuseBroadcast[]>([]);
  const [nowMs, setNowMs] = useState(() => Date.now());
  const broadcastChannelRef = useRef<ReturnType<typeof supabase.channel> | null>(null);

  const fetchEvents = useCallback(async () => {
    if (!enabled) {
      setEvents([]);
      return;
    }
    const { data, error } = await supabase
      .from('admin_abuse_events')
      .select('id, title, starts_at, ends_at, created_by, created_at, cancelled_at')
      .order('starts_at', { ascending: false });
    if (error) {
      return;
    }
    setEvents((data as AdminAbuseEvent[]) || []);
    setNowMs(Date.now());
  }, [enabled]);

  const fetchBroadcasts = useCallback(async () => {
    if (!enabled) {
      setBroadcasts([]);
      return;
    }
    const { data, error } = await supabase
      .from('admin_abuse_broadcasts')
      .select('id, message, sender_id, sender_name, created_at, expires_at')
      .order('created_at', { ascending: false });
    if (error) {
      return;
    }
    setBroadcasts((data as AdminAbuseBroadcast[]) || []);
    setNowMs(Date.now());
  }, [enabled]);

  useEffect(() => {
    if (!enabled) {
      setEvents([]);
      setBroadcasts([]);
      broadcastChannelRef.current = null;
      return;
    }
    void fetchEvents();
    void fetchBroadcasts();

    const ch = supabase
      .channel('admin-abuse-events')
      .on(
        'postgres_changes',
        { event: '*', schema: 'public', table: 'admin_abuse_events' },
        () => {
          void fetchEvents();
        },
      )
      .on(
        'postgres_changes',
        { event: '*', schema: 'public', table: 'admin_abuse_broadcasts' },
        () => {
          void fetchBroadcasts();
        },
      )
      .subscribe();

    const liveCh = supabase
      .channel('admin-abuse-live')
      .on('broadcast', { event: 'owner_broadcast' }, ({ payload }) => {
        const b = payload as AdminAbuseBroadcast | null;
        if (!b || !b.id) return;
        setBroadcasts((prev) => [b, ...prev.filter((x) => x.id !== b.id).slice(0, 9)]);
        setNowMs(Date.now());
      })
      .on('broadcast', { event: 'clear_broadcast' }, () => {
        setBroadcasts([]);
      })
      .subscribe();

    broadcastChannelRef.current = liveCh;

    const onReconnect = () => {
      void fetchEvents();
      void fetchBroadcasts();
    };
    window.addEventListener('live-ws-reconnected', onReconnect);

    return () => {
      window.removeEventListener('live-ws-reconnected', onReconnect);
      supabase.removeChannel(ch);
      supabase.removeChannel(liveCh);
      if (broadcastChannelRef.current === liveCh) {
        broadcastChannelRef.current = null;
      }
    };
  }, [enabled, fetchEvents, fetchBroadcasts]);

  const status = getAdminAbuseStatus(events, nowMs);
  const currentBroadcast =
    broadcasts.find((b) => {
      const exp = Date.parse(b.expires_at);
      return Number.isFinite(exp) && exp > nowMs;
    }) ?? null;

  useEffect(() => {
    if (!enabled) return;
    const hasPendingEvent = events.some((e) => !e.cancelled_at && Date.parse(e.ends_at) > Date.now());
    const hasLiveBroadcast = broadcasts.some((b) => Date.parse(b.expires_at) > Date.now());
    if (!hasPendingEvent && !hasLiveBroadcast) return;
    const interval = window.setInterval(() => {
      setNowMs(Date.now());
    }, 1000);
    return () => window.clearInterval(interval);
  }, [enabled, events, broadcasts]);

  const scheduleAdminAbuse = useCallback(
    async (params: {
      title: string;
      startsAtIso: string;
      durationMinutes: number;
    }): Promise<{ ok: boolean; message?: string; event?: AdminAbuseEvent }> => {
      const { data, error } = await supabase.rpc('schedule_admin_abuse', {
        p_title: params.title,
        p_starts_at: params.startsAtIso,
        p_duration_minutes: params.durationMinutes,
      });
      if (error) {
        return { ok: false, message: error.message || 'Could not schedule Admin Abuse event.' };
      }
      await fetchEvents();
      return { ok: true, event: data as AdminAbuseEvent };
    },
    [fetchEvents],
  );

  const stopAdminAbuse = useCallback(
    async (eventId?: string): Promise<{ ok: boolean; message?: string }> => {
      const { error } = await supabase.rpc('stop_admin_abuse', {
        p_event_id: eventId ?? null,
      });
      if (error) {
        return { ok: false, message: error.message || 'Could not stop Admin Abuse event.' };
      }
      await fetchEvents();
      return { ok: true };
    },
    [fetchEvents],
  );

  const sendBroadcast = useCallback(
    async (params: {
      message: string;
      senderId: string;
      senderName: string;
      durationSeconds?: number;
    }): Promise<{ ok: boolean; message?: string; broadcast?: AdminAbuseBroadcast }> => {
      const clean = params.message.trim().slice(0, 180);
      if (!clean) {
        return { ok: false, message: 'Type a message to display on screen.' };
      }
      const durationSeconds = Math.min(60, Math.max(5, Math.round(params.durationSeconds ?? 15)));
      const { data, error } = await supabase.rpc('send_admin_abuse_broadcast', {
        p_message: clean,
        p_duration_seconds: durationSeconds,
      });

      const createdRow: AdminAbuseBroadcast =
        !error && data
          ? (data as AdminAbuseBroadcast)
          : {
              id: globalThis.crypto.randomUUID(),
              message: clean,
              sender_id: params.senderId,
              sender_name: params.senderName,
              created_at: new Date().toISOString(),
              expires_at: new Date(Date.now() + durationSeconds * 1000).toISOString(),
            };

      setBroadcasts((prev) => [createdRow, ...prev.filter((b) => b.id !== createdRow.id).slice(0, 9)]);
      setNowMs(Date.now());
      void broadcastChannelRef.current?.send({
        type: 'broadcast',
        event: 'owner_broadcast',
        payload: createdRow,
      });
      return { ok: true, broadcast: createdRow };
    },
    [],
  );

  const clearBroadcast = useCallback(async (): Promise<{ ok: boolean }> => {
    await supabase.rpc('clear_admin_abuse_broadcast');
    setBroadcasts([]);
    void broadcastChannelRef.current?.send({
      type: 'broadcast',
      event: 'clear_broadcast',
      payload: {},
    });
    return { ok: true };
  }, []);

  return {
    events,
    status,
    currentBroadcast,
    nowMs,
    scheduleAdminAbuse,
    stopAdminAbuse,
    sendBroadcast,
    clearBroadcast,
    refreshEvents: fetchEvents,
  };
}
