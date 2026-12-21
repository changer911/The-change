import { useCallback, useEffect, useState } from 'react';
import { supabase } from '@/lib/supabase';
import type {
  CreateMeetingFormData,
  Meeting,
  MeetingRsvp,
  MeetingRsvpStatus,
  Message,
} from '@/lib/types';

const MEETING_COLUMNS =
  'id, room_id, sub_room_id, created_by, title, description, meeting_type, location, cover_url, starts_at, created_at';
const RSVP_COLUMNS = 'meeting_id, user_id, status';

export function useMeetings(roomId: string, profileId: string, username: string) {
  const [meetingsMap, setMeetingsMap] = useState<Record<string, Meeting>>({});

  const refreshRsvps = useCallback(async (meetingId: string) => {
    const { data, error } = await supabase
      .from('meeting_rsvps')
      .select(RSVP_COLUMNS)
      .eq('meeting_id', meetingId);
    if (error || !data) return;
    setMeetingsMap((prev) =>
      prev[meetingId]
        ? { ...prev, [meetingId]: { ...prev[meetingId], rsvps: data as MeetingRsvp[] } }
        : prev,
    );
  }, []);

  const loadMeetings = useCallback(async (msgs: Message[]) => {
    const ids = [...new Set(msgs.map((m) => m.meeting_id).filter(Boolean) as string[])];
    if (ids.length === 0) return;

    const { data: meetingData, error: meetingErr } = await supabase
      .from('meetings')
      .select(MEETING_COLUMNS)
      .in('id', ids);
    if (meetingErr || !meetingData) return;

    const { data: rsvpData, error: rsvpErr } = await supabase
      .from('meeting_rsvps')
      .select(RSVP_COLUMNS)
      .in('meeting_id', ids);
    if (rsvpErr || !rsvpData) return;

    const map: Record<string, Meeting> = {};
    (meetingData as Omit<Meeting, 'rsvps'>[]).forEach((m) => {
      map[m.id] = { ...m, rsvps: [] };
    });
    (rsvpData as MeetingRsvp[]).forEach((r) => {
      if (map[r.meeting_id]) map[r.meeting_id].rsvps.push(r);
    });
    setMeetingsMap((prev) => ({ ...prev, ...map }));
  }, []);

  useEffect(() => {
    const channel = supabase
      .channel(`meeting-rsvps-${roomId}`)
      .on(
        'postgres_changes',
        { event: '*', schema: 'public', table: 'meeting_rsvps' },
        (payload) => {
          const row = (payload.new && Object.keys(payload.new).length ? payload.new : payload.old) as {
            meeting_id?: string;
          };
          if (row.meeting_id) refreshRsvps(row.meeting_id);
        },
      )
      .subscribe();
    return () => {
      supabase.removeChannel(channel);
    };
  }, [roomId, refreshRsvps]);

  const setRsvp = useCallback(
    async (meetingId: string, status: MeetingRsvpStatus): Promise<boolean> => {
      const { error } = await supabase.from('meeting_rsvps').upsert(
        {
          meeting_id: meetingId,
          user_id: profileId,
          status,
          updated_at: new Date().toISOString(),
        },
        { onConflict: 'meeting_id,user_id' },
      );
      if (error) return false;
      await refreshRsvps(meetingId);
      return true;
    },
    [profileId, refreshRsvps],
  );

  const createMeeting = useCallback(
    async (form: CreateMeetingFormData, subRoomId: string | null): Promise<string | null> => {
      const { data: meeting, error: meetingErr } = await supabase
        .from('meetings')
        .insert({
          room_id: roomId,
          sub_room_id: subRoomId,
          created_by: profileId,
          title: form.title,
          description: form.description,
          meeting_type: form.meetingType,
          location: form.location,
          starts_at: new Date(form.startsAt).toISOString(),
        })
        .select(MEETING_COLUMNS)
        .maybeSingle();
      if (meetingErr || !meeting) return 'Could not schedule the meeting. Please try again.';

      const { error: msgErr } = await supabase.from('messages').insert({
        room_id: roomId,
        sub_room_id: subRoomId,
        user_id: profileId,
        username,
        content: form.title,
        meeting_id: meeting.id,
      });
      if (msgErr) {
        await supabase.from('meetings').delete().eq('id', meeting.id);
        return 'Could not post the meeting to the chat. Please try again.';
      }

      setMeetingsMap((prev) => ({
        ...prev,
        [meeting.id]: { ...(meeting as Omit<Meeting, 'rsvps'>), rsvps: [] },
      }));
      return null;
    },
    [roomId, profileId, username],
  );

  return { meetingsMap, loadMeetings, setRsvp, createMeeting };
}
