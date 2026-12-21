import { useState, useEffect, useCallback } from 'react';
import { supabase } from '@/lib/supabase';
import type { SubRoom, Room } from '@/lib/types';

export function useSubRooms(room: Room | null) {
  const [subRooms, setSubRooms] = useState<SubRoom[]>([]);
  const [activeSubRoomId, setActiveSubRoomId] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const isDM = room?.dm_participant_a !== null && room?.dm_participant_a !== undefined;

  useEffect(() => {
    if (!room || isDM) {
      setSubRooms([]);
      setActiveSubRoomId(null);
      return;
    }
    setLoading(true);

    let cancelled = false;
    const fetchSubRooms = async () => {
      const { data, error } = await supabase
        .from('sub_rooms')
        .select('id, room_id, name, type, ordinal, created_at')
        .eq('room_id', room.id)
        .order('ordinal', { ascending: true })
        .order('created_at', { ascending: true });

      if (cancelled) return;
      if (error) {
        console.error('Failed to load sub-rooms:', error.message);
        setLoading(false);
        return;
      }
      const sorted = (data as SubRoom[]) || [];
      setSubRooms(sorted);
      const firstText = sorted.find((sr) => sr.type === 'text') || sorted[0];
      setActiveSubRoomId(firstText?.id ?? null);
      setLoading(false);
    };
    fetchSubRooms();

    const channel = supabase
      .channel(`sub-rooms-${room.id}`)
      .on(
        'postgres_changes',
        { event: '*', schema: 'public', table: 'sub_rooms', filter: `room_id=eq.${room.id}` },
        () => { fetchSubRooms(); },
      )
      .subscribe();

    return () => {
      cancelled = true;
      supabase.removeChannel(channel);
    };
  }, [room?.id, isDM]);

  const createSubRoom = useCallback(
    async (name: string, type: 'text' | 'voice') => {
      if (!room || isDM || !name.trim()) return false;
      const ordinal = subRooms.filter((sr) => sr.type === type).length;
      const { error } = await supabase
        .from('sub_rooms')
        .insert({ room_id: room.id, name: name.trim(), type, ordinal });
      if (error) {
        console.error('Failed to create sub-room:', error.message);
        return false;
      }
      return true;
    },
    [room, isDM, subRooms],
  );

  const renameSubRoom = useCallback(
    async (id: string, newName: string) => {
      if (!room || isDM || !newName.trim()) return false;
      const { error } = await supabase
        .from('sub_rooms')
        .update({ name: newName.trim() })
        .eq('id', id);
      if (error) {
        console.error('Failed to rename sub-room:', error.message);
        return false;
      }
      return true;
    },
    [room, isDM],
  );

  const deleteSubRoom = useCallback(
    async (id: string) => {
      if (!room || isDM) return false;
      const textCount = subRooms.filter((sr) => sr.type === 'text').length;
      const target = subRooms.find((sr) => sr.id === id);
      if (target?.type === 'text' && textCount <= 1) return false;
      const { error } = await supabase.from('sub_rooms').delete().eq('id', id);
      if (error) {
        console.error('Failed to delete sub-room:', error.message);
        return false;
      }
      if (activeSubRoomId === id) {
        const remaining = subRooms.filter((sr) => sr.id !== id);
        const firstText = remaining.find((sr) => sr.type === 'text') || remaining[0];
        setActiveSubRoomId(firstText?.id ?? null);
      }
      return true;
    },
    [room, isDM, subRooms, activeSubRoomId],
  );

  return {
    subRooms,
    activeSubRoomId,
    setActiveSubRoomId,
    loading,
    createSubRoom,
    renameSubRoom,
    deleteSubRoom,
  };
}
