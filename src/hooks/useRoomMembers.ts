import { useEffect, useState, useCallback } from 'react';
import { supabase } from '@/lib/supabase';
import type { RoomMemberWithProfile } from '@/lib/types';

export function useRoomMembers(roomId: string | null) {
  const [members, setMembers] = useState<RoomMemberWithProfile[]>([]);
  const [loading, setLoading] = useState(false);

  const fetchMembers = useCallback(async () => {
    if (!roomId) {
      setMembers([]);
      return;
    }
    setLoading(true);
    const { data, error } = await supabase
      .from('room_members')
      .select(
        `room_id, user_id, joined_at,
         profiles!room_members_user_id_fkey(username, display_name, avatar_url, status, equipped_design_id, equipped_nameplate_id)`,
      )
      .eq('room_id', roomId);

    if (error) {
      console.error('Failed to load room members:', error.message);
      setLoading(false);
      return;
    }

    const mapped: RoomMemberWithProfile[] = (data || []).map((row: any) => ({
      room_id: row.room_id,
      user_id: row.user_id,
      joined_at: row.joined_at,
      username: row.profiles?.username ?? 'Unknown',
      display_name: row.profiles?.display_name ?? null,
      avatar_url: row.profiles?.avatar_url ?? null,
      status: (row.profiles?.status as RoomMemberWithProfile['status']) ?? 'offline',
      equipped_design_id: row.profiles?.equipped_design_id ?? null,
      equipped_nameplate_id: row.profiles?.equipped_nameplate_id ?? null,
    }));
    setMembers(mapped);
    setLoading(false);
  }, [roomId]);

  useEffect(() => {
    fetchMembers();
  }, [fetchMembers]);

  // Listen for profile status changes
  useEffect(() => {
    if (!roomId) return;
    const channel = supabase
      .channel(`room-members-${roomId}`)
      .on(
        'postgres_changes',
        { event: '*', schema: 'public', table: 'room_members', filter: `room_id=eq.${roomId}` },
        () => fetchMembers(),
      )
      .on(
        'postgres_changes',
        { event: '*', schema: 'public', table: 'profiles' },
        () => fetchMembers(),
      )
      .subscribe();

    return () => {
      supabase.removeChannel(channel);
    };
  }, [roomId, fetchMembers]);

  return { members, loading, refresh: fetchMembers };
}
