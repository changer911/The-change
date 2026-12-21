import { useEffect, useState, useCallback } from 'react';
import { supabase } from '@/lib/supabase';
import type { Room, RoomInviteWithRoom, Profile } from '@/lib/types';
import { GENERAL_ROOM_ID } from '@/lib/roles';

const ROOM_SELECT = 'id, name, join_code, is_public, owner_id, created_at, dm_participant_a, dm_participant_b, icon_url';

export function useRooms(profile: Profile | null) {
  const [rooms, setRooms] = useState<Room[]>([]);
  const [joinedRoomIds, setJoinedRoomIds] = useState<Set<string>>(new Set());
  const [invites, setInvites] = useState<RoomInviteWithRoom[]>([]);
  const [activeRoom, setActiveRoom] = useState<Room | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const fetchRooms = useCallback(async () => {
    const [{ data, error: err }, memRes] = await Promise.all([
      supabase.from('rooms').select(ROOM_SELECT).order('created_at', { ascending: true }),
      profile
        ? supabase.from('room_members').select('room_id').eq('user_id', profile.id)
        : Promise.resolve({ data: [], error: null }),
    ]);

    if (err) {
      console.error('Failed to load rooms:', err.message);
      return;
    }
    const list = (data as Room[]) || [];
    setRooms(list);

    const nextJoined = new Set<string>(
      ((memRes.data as { room_id: string }[]) ?? []).map((m) => m.room_id),
    );
    setJoinedRoomIds(nextJoined);

    setActiveRoom((prev) => {
      if (prev && list.some((r) => r.id === prev.id)) return prev;
      return list.find((r) => r.id === GENERAL_ROOM_ID) || list[0] || null;
    });
  }, [profile]);

  const fetchInvites = useCallback(async () => {
    if (!profile) return;
    const { data, error: err } = await supabase
      .from('room_invites')
      .select(`
        id, room_id, inviter_id, invitee_id, status, created_at,
        room:rooms(${ROOM_SELECT})
      `)
      .eq('invitee_id', profile.id)
      .eq('status', 'pending')
      .order('created_at', { ascending: false });

    if (err) {
      console.error('Failed to load invites:', err.message);
      return;
    }
    setInvites((data as unknown as RoomInviteWithRoom[]) || []);
  }, [profile]);

  useEffect(() => {
    if (!profile) return;
    let mounted = true;

    (async () => {
      setLoading(true);
      await Promise.all([fetchRooms(), fetchInvites()]);
      if (mounted) setLoading(false);
    })();

    const roomChannel = supabase
      .channel('rooms-changes')
      .on(
        'postgres_changes',
        { event: '*', schema: 'public', table: 'rooms' },
        () => fetchRooms(),
      )
      .on(
        'postgres_changes',
        { event: '*', schema: 'public', table: 'room_members' },
        () => fetchRooms(),
      )
      .on(
        'postgres_changes',
        { event: '*', schema: 'public', table: 'room_invites' },
        () => fetchInvites(),
      )
      .subscribe();

    const onReconnect = () => {
      void fetchRooms();
      void fetchInvites();
    };
    window.addEventListener('live-ws-reconnected', onReconnect);

    return () => {
      mounted = false;
      window.removeEventListener('live-ws-reconnected', onReconnect);
      supabase.removeChannel(roomChannel);
    };
  }, [profile, fetchRooms, fetchInvites]);

  const createRoom = useCallback(
    async (name: string, isPublic: boolean): Promise<Room | null> => {
      setError(null);
      const { data, error: err } = await supabase.rpc('create_room', {
        p_name: name,
        p_is_public: isPublic,
      });
      if (err) {
        setError('Could not create the room. Please try again.');
        console.error('create_room failed:', err.message);
        return null;
      }
      const room = data as unknown as Room;
      await fetchRooms();
      setActiveRoom(room);
      return room;
    },
    [fetchRooms],
  );

  const startDM = useCallback(
    async (otherUserId: string): Promise<Room | null> => {
      setError(null);
      const { data, error: err } = await supabase.rpc('start_dm', {
        p_other_user_id: otherUserId,
      });
      if (err) {
        setError('Could not start the conversation. Please try again.');
        console.error('start_dm failed:', err.message);
        return null;
      }
      const room = data as unknown as Room;
      await fetchRooms();
      setActiveRoom(room);
      return room;
    },
    [fetchRooms],
  );

  const joinRoomByCode = useCallback(
    async (code: string): Promise<Room | null> => {
      setError(null);
      const { data, error: err } = await supabase.rpc('join_room_by_code', {
        p_code: code,
      });
      if (err) {
        setError('That code did not match any room. Double-check and try again.');
        console.error('join_room_by_code failed:', err.message);
        return null;
      }
      const room = data as unknown as Room;
      await fetchRooms();
      setActiveRoom(room);
      return room;
    },
    [fetchRooms],
  );

  const acceptInvite = useCallback(
    async (inviteId: string): Promise<Room | null> => {
      setError(null);
      const { data, error: err } = await supabase.rpc('accept_room_invite', {
        p_invite_id: inviteId,
      });
      if (err) {
        setError('Could not accept that invite.');
        console.error('accept_room_invite failed:', err.message);
        return null;
      }
      const room = data as unknown as Room;
      await Promise.all([fetchRooms(), fetchInvites()]);
      setActiveRoom(room);
      return room;
    },
    [fetchRooms, fetchInvites],
  );

  const declineInvite = useCallback(
    async (inviteId: string): Promise<void> => {
      const { error: err } = await supabase
        .from('room_invites')
        .update({ status: 'declined' })
        .eq('id', inviteId);
      if (err) {
        setError('Could not decline that invite.');
        console.error('decline_invite failed:', err.message);
        return;
      }
      await fetchInvites();
    },
    [fetchInvites],
  );

  const sendInvite = useCallback(
    async (roomId: string, inviteeId: string): Promise<boolean> => {
      const { error: err } = await supabase.from('room_invites').insert({
        room_id: roomId,
        invitee_id: inviteeId,
      });
      if (err) {
        if (err.code === '23505') {
          setError('That person has already been invited to this room.');
        } else {
          setError('Could not send the invite.');
        }
        console.error('send_invite failed:', err.message);
        return false;
      }
      return true;
    },
    [],
  );

  const selectRoom = useCallback((room: Room) => {
    setActiveRoom(room);
  }, []);

  const renameRoom = useCallback(
    async (roomId: string, newName: string): Promise<boolean> => {
      const { error: err } = await supabase.rpc('rename_server', {
        p_room_id: roomId,
        p_new_name: newName,
      });
      if (err) {
        console.error('rename_server failed:', err.message);
        return false;
      }
      setActiveRoom((prev) => (prev?.id === roomId ? { ...prev, name: newName } : prev));
      setRooms((prev) => prev.map((r) => (r.id === roomId ? { ...r, name: newName } : r)));
      return true;
    },
    [],
  );

  const updateServerIcon = useCallback(
    async (roomId: string, iconUrl: string): Promise<boolean> => {
      const { error: err } = await supabase.rpc('update_server_icon', {
        p_room_id: roomId,
        p_icon_url: iconUrl,
      });
      if (err) {
        console.error('update_server_icon failed:', err.message);
        return false;
      }
      setActiveRoom((prev) => (prev?.id === roomId ? { ...prev, icon_url: iconUrl } : prev));
      setRooms((prev) => prev.map((r) => (r.id === roomId ? { ...r, icon_url: iconUrl } : r)));
      return true;
    },
    [],
  );

  const deleteRoom = useCallback(
    async (roomId: string): Promise<{ ok: boolean; error?: string }> => {
      if (roomId === GENERAL_ROOM_ID) {
        return { ok: false, error: 'The General room cannot be deleted.' };
      }
      const { error: err } = await supabase.rpc('delete_room', { p_room_id: roomId });
      if (err) {
        return { ok: false, error: err.message || 'Could not delete the room.' };
      }
      await fetchRooms();
      setActiveRoom((prev) => {
        if (!prev || prev.id !== roomId) return prev;
        return rooms.find((r) => r.id === GENERAL_ROOM_ID) ?? rooms.find((r) => r.id !== roomId) ?? null;
      });
      return { ok: true };
    },
    [fetchRooms, rooms],
  );

  const deleteAllCreatedRooms = useCallback(async (): Promise<{
    ok: boolean;
    deletedCount: number;
    error?: string;
  }> => {
    const deletable = rooms.filter((r) => r.id !== GENERAL_ROOM_ID);
    let deletedCount = 0;
    for (const r of deletable) {
      const { error: err } = await supabase.rpc('delete_room', { p_room_id: r.id });
      if (err) {
        await fetchRooms();
        return { ok: false, deletedCount, error: err.message || 'Could not delete all rooms.' };
      }
      deletedCount += 1;
    }
    await fetchRooms();
    setActiveRoom((prev) => {
      if (!prev || prev.id === GENERAL_ROOM_ID) return prev;
      return rooms.find((r) => r.id === GENERAL_ROOM_ID) ?? null;
    });
    return { ok: true, deletedCount };
  }, [rooms, fetchRooms]);

  const personalRooms = profile
    ? rooms.filter(
        (r) =>
          r.is_public ||
          joinedRoomIds.has(r.id) ||
          r.dm_participant_a === profile.id ||
          r.dm_participant_b === profile.id,
      )
    : [];

  return {
    rooms,
    personalRooms,
    joinedRoomIds,
    invites,
    activeRoom,
    loading,
    error,
    setError,
    createRoom,
    startDM,
    joinRoomByCode,
    acceptInvite,
    declineInvite,
    sendInvite,
    selectRoom,
    renameRoom,
    updateServerIcon,
    deleteRoom,
    deleteAllCreatedRooms,
    generalRoomId: GENERAL_ROOM_ID,
  };
}
