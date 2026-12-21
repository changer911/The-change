import { useState, useEffect, useCallback } from 'react';
import { supabase } from '@/lib/supabase';
import type { Profile, Friend } from '@/lib/types';

export interface FriendWithProfile extends Friend {
  profile: Profile;
}

export function useFriends(profileId: string | null) {
  const [friends, setFriends] = useState<FriendWithProfile[]>([]);
  const [incomingRequests, setIncomingRequests] = useState<FriendWithProfile[]>([]);
  const [outgoingRequests, setOutgoingRequests] = useState<FriendWithProfile[]>([]);
  const [loading, setLoading] = useState(false);

  const fetchFriends = useCallback(async () => {
    if (!profileId) return;
    setLoading(true);

    const [incomingRes, outgoingRes] = await Promise.all([
      supabase
        .from('friends')
        .select('id, requester_id, addressee_id, status, created_at, responded_at')
        .eq('addressee_id', profileId)
        .in('status', ['pending', 'accepted']),
      supabase
        .from('friends')
        .select('id, requester_id, addressee_id, status, created_at, responded_at')
        .eq('requester_id', profileId)
        .in('status', ['pending', 'accepted']),
    ]);

    const incomingIds = (incomingRes.data || []).map((f) => f.requester_id);
    const outgoingIds = (outgoingRes.data || []).map((f) => f.addressee_id);
    const allProfileIds = [...new Set([...incomingIds, ...outgoingIds])];

    let profileMap: Record<string, Profile> = {};
    if (allProfileIds.length > 0) {
      const { data: profiles } = await supabase
        .from('profiles')
        .select('id, username, created_at, avatar_url, status, display_name, bio, banner_design, custom_status, quote, profile_image_url, pronouns, location, bg_design, equipped_design_id, equipped_nameplate_id')
        .in('id', allProfileIds);
      ((profiles || []) as unknown as Profile[]).forEach((p) => {
        profileMap[p.id] = p;
      });
    }

    const incomingAll: FriendWithProfile[] = (incomingRes.data || [])
      .map((f) => ({ ...f, profile: profileMap[f.requester_id] }))
      .filter((f) => f.profile);
    const outgoing: FriendWithProfile[] = (outgoingRes.data || [])
      .map((f) => ({ ...f, profile: profileMap[f.addressee_id] }))
      .filter((f) => f.profile);

    const acceptedByUser = new Map<string, FriendWithProfile>();
    [...outgoing, ...incomingAll]
      .filter((f) => f.status === 'accepted')
      .forEach((f) => {
        if (!acceptedByUser.has(f.profile.id)) acceptedByUser.set(f.profile.id, f);
      });

    setIncomingRequests(incomingAll.filter((f) => f.status === 'pending'));
    setOutgoingRequests(outgoing);
    setFriends([...acceptedByUser.values()]);
    setLoading(false);
  }, [profileId]);

  useEffect(() => {
    fetchFriends();
  }, [fetchFriends]);

  useEffect(() => {
    if (!profileId) return;
    const channel = supabase
      .channel(`friends-${profileId}`)
      .on('postgres_changes', { event: '*', schema: 'public', table: 'friends', filter: `addressee_id=eq.${profileId}` }, () => fetchFriends())
      .on('postgres_changes', { event: '*', schema: 'public', table: 'friends', filter: `requester_id=eq.${profileId}` }, () => fetchFriends())
      .on('postgres_changes', { event: 'UPDATE', schema: 'public', table: 'profiles' }, () => fetchFriends())
      .subscribe();
    return () => { supabase.removeChannel(channel); };
  }, [profileId, fetchFriends]);

  const sendRequest = useCallback(async (addresseeId: string): Promise<boolean> => {
    if (!profileId || addresseeId === profileId) return false;
    const { error } = await supabase
      .from('friends')
      .insert({ requester_id: profileId, addressee_id: addresseeId, status: 'pending' });
    if (error) {
      console.error('Friend request failed:', error.message);
      return false;
    }
    fetchFriends();
    return true;
  }, [profileId, fetchFriends]);

  const acceptRequest = useCallback(async (friendId: string): Promise<boolean> => {
    const { error } = await supabase
      .from('friends')
      .update({ status: 'accepted', responded_at: new Date().toISOString() })
      .eq('id', friendId);
    if (error) {
      console.error('Accept request failed:', error.message);
      return false;
    }
    fetchFriends();
    return true;
  }, [fetchFriends]);

  const declineRequest = useCallback(async (friendId: string): Promise<boolean> => {
    const { error } = await supabase
      .from('friends')
      .update({ status: 'declined', responded_at: new Date().toISOString() })
      .eq('id', friendId);
    if (error) {
      console.error('Decline request failed:', error.message);
      return false;
    }
    fetchFriends();
    return true;
  }, [fetchFriends]);

  const removeFriend = useCallback(async (friendId: string): Promise<boolean> => {
    const { error } = await supabase
      .from('friends')
      .delete()
      .eq('id', friendId);
    if (error) {
      console.error('Remove friend failed:', error.message);
      return false;
    }
    fetchFriends();
    return true;
  }, [fetchFriends]);

  const searchUsers = useCallback(async (query: string): Promise<Profile[]> => {
    if (!query.trim() || !profileId) return [];
    const { data } = await supabase
      .from('profiles')
      .select('id, username, created_at, avatar_url, status, display_name, bio, banner_design, custom_status, quote, profile_image_url, pronouns, location, bg_design, equipped_design_id, equipped_nameplate_id')
      .ilike('username', `%${query.trim()}%`)
      .neq('id', profileId)
      .limit(20);
    return (data as Profile[]) || [];
  }, [profileId]);

  const isFriend = useCallback((userId: string): boolean =>
    friends.some((f) => f.profile.id === userId),
  [friends]);

  const hasIncomingFrom = useCallback((userId: string): boolean =>
    incomingRequests.some((f) => f.profile.id === userId),
  [incomingRequests]);

  const hasOutgoingTo = useCallback((userId: string): boolean =>
    outgoingRequests.some((f) => f.profile.id === userId),
  [outgoingRequests]);

  return {
    friends,
    incomingRequests,
    outgoingRequests,
    loading,
    sendRequest,
    acceptRequest,
    declineRequest,
    removeFriend,
    searchUsers,
    isFriend,
    hasIncomingFrom,
    hasOutgoingTo,
    refresh: fetchFriends,
  };
}
