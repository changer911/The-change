import { useState, useEffect } from 'react';
import { X, UserPlus, Check, UserMinus, Loader2, Search, MessageCircle, Phone, Video, Bell } from 'lucide-react';
import type { Profile, Room, PresenceStatus } from '@/lib/types';
import { displayName } from '@/lib/types';
import { supabase } from '@/lib/supabase';
import { Avatar } from '@/components/Avatar';
import { UserProfileCard } from '@/components/UserProfileCard';
import {
  NAMEPLATE_SUBSTATUS,
  ProfileNameplate,
  resolveNameplateKey,
} from '@/components/doomsday/ProfileNameplate';
import type { FriendWithProfile } from '@/hooks/useFriends';

interface DMHubProps {
  open: boolean;
  onClose: () => void;
  profile: Profile;
  rooms: Room[];
  friends: FriendWithProfile[];
  incomingRequests: FriendWithProfile[];
  outgoingRequests: FriendWithProfile[];
  onSendFriendRequest: (userId: string) => Promise<boolean>;
  onAcceptFriendRequest: (friendId: string) => Promise<boolean>;
  onDeclineFriendRequest: (friendId: string) => Promise<boolean>;
  onRemoveFriend: (friendId: string) => Promise<boolean>;
  onSearchUsers: (query: string) => Promise<Profile[]>;
  isFriend: (userId: string) => boolean;
  hasIncomingFrom: (userId: string) => boolean;
  hasOutgoingTo: (userId: string) => boolean;
  onStartDM: (userId: string) => Promise<Room | null>;
  onSelectRoom: (room: Room) => void;
  onStartCall: (
    roomId: string,
    peerId: string,
    peerName: string,
    peerAvatar: string | null,
    options?: { video?: boolean },
  ) => void;
}

export function DMHub({
  open, onClose, profile, rooms,
  friends, incomingRequests, outgoingRequests,
  onSendFriendRequest, onAcceptFriendRequest, onDeclineFriendRequest, onRemoveFriend,
  onSearchUsers, isFriend, hasIncomingFrom, hasOutgoingTo,
  onStartDM, onSelectRoom, onStartCall,
}: DMHubProps) {
  const [search, setSearch] = useState('');
  const [searchResults, setSearchResults] = useState<Profile[]>([]);
  const [searching, setSearching] = useState(false);
  const [dmProfiles, setDmProfiles] = useState<Record<string, Profile>>({});
  const [directoryProfiles, setDirectoryProfiles] = useState<Profile[]>([]);
  const [starting, setStarting] = useState<string | null>(null);
  const [viewingUserId, setViewingUserId] = useState<string | null>(null);
  const [activeTab, setActiveTab] = useState<'friends' | 'requests' | 'search'>('friends');
  const [busyId, setBusyId] = useState<string | null>(null);

  const dmRooms = rooms.filter((r) => r.dm_participant_a !== null);

  const dmOtherIdsKey = dmRooms
    .map((r) => (r.dm_participant_a === profile.id ? r.dm_participant_b : r.dm_participant_a))
    .filter(Boolean)
    .sort()
    .join(',');

  useEffect(() => {
    const otherIds = dmOtherIdsKey ? dmOtherIdsKey.split(',') : [];
    if (otherIds.length === 0) return;
    let cancelled = false;
    const refreshDmProfiles = () => {
      supabase
        .from('profiles')
        .select('id, username, avatar_url, display_name, status, custom_status, banner_design, equipped_design_id, equipped_nameplate_id')
        .in('id', otherIds)
        .then(({ data }) => {
          if (cancelled) return;
          const map: Record<string, Profile> = {};
          (data || []).forEach((p: Record<string, unknown>) => { map[p.id as string] = p as unknown as Profile; });
          setDmProfiles(map);
        });
    };
    refreshDmProfiles();
    const ch = supabase
      .channel('dmhub-live-dm-profiles')
      .on('postgres_changes', { event: '*', schema: 'public', table: 'profiles' }, () => {
        refreshDmProfiles();
      })
      .subscribe();
    return () => {
      cancelled = true;
      supabase.removeChannel(ch);
    };
  }, [dmOtherIdsKey]);

  useEffect(() => {
    if (!open) return;
    if (incomingRequests.length > 0) setActiveTab('requests');
  }, [open, incomingRequests.length]);

  useEffect(() => {
    if (!open) return;
    let cancelled = false;
    const loadDirectory = () => {
      supabase
        .from('profiles')
        .select('id, username, created_at, avatar_url, status, display_name, bio, banner_design, custom_status, quote, profile_image_url, pronouns, location, bg_design, equipped_design_id, equipped_nameplate_id')
        .neq('id', profile.id)
        .order('created_at', { ascending: false })
        .limit(50)
        .then(({ data }) => {
          if (cancelled) return;
          setDirectoryProfiles((data as Profile[]) || []);
        });
    };
    loadDirectory();
    const ch = supabase
      .channel('dmhub-live-directory')
      .on('postgres_changes', { event: '*', schema: 'public', table: 'profiles' }, () => {
        loadDirectory();
      })
      .subscribe();
    const onReconnect = () => loadDirectory();
    window.addEventListener('live-ws-reconnected', onReconnect);
    return () => {
      cancelled = true;
      window.removeEventListener('live-ws-reconnected', onReconnect);
      supabase.removeChannel(ch);
    };
  }, [open, profile.id]);

  useEffect(() => {
    if (!search.trim()) {
      setSearchResults([]);
      return;
    }
    let cancelled = false;
    setSearching(true);
    const runSearch = async () => {
      const results = await onSearchUsers(search);
      if (!cancelled) {
        setSearchResults(results);
        setSearching(false);
      }
    };
    const timer = setTimeout(() => {
      void runSearch();
    }, 300);

    const ch = supabase
      .channel('dmhub-live-search-profiles')
      .on('postgres_changes', { event: '*', schema: 'public', table: 'profiles' }, () => {
        void runSearch();
      })
      .subscribe();

    return () => {
      cancelled = true;
      clearTimeout(timer);
      supabase.removeChannel(ch);
    };
  }, [search, onSearchUsers]);

  const handleStartDM = async (userId: string) => {
    setStarting(userId);
    const room = await onStartDM(userId);
    setStarting(null);
    if (room) {
      onSelectRoom(room);
      onClose();
    }
  };

  const handleSendRequest = async (userId: string) => {
    setBusyId(userId);
    await onSendFriendRequest(userId);
    setBusyId(null);
  };

  const handleAccept = async (friendId: string) => {
    setBusyId(friendId);
    await onAcceptFriendRequest(friendId);
    setBusyId(null);
  };

  const handleDecline = async (friendId: string) => {
    setBusyId(friendId);
    await onDeclineFriendRequest(friendId);
    setBusyId(null);
  };

  const handleRemoveFriend = async (friendId: string) => {
    setBusyId(friendId);
    await onRemoveFriend(friendId);
    setBusyId(null);
  };

  const statusColor = (status?: PresenceStatus) =>
    status === 'online' ? 'bg-emerald-500' : status === 'dnd' ? 'bg-amber-500' : 'bg-slate-500';

  if (!open) return null;

  return (
    <>
      <div className="fixed inset-0 bg-black/65 backdrop-blur-xs z-50" onClick={onClose} />
      <div className="fixed top-0 right-0 bottom-0 w-80 sm:w-96 ios-liquid-panel border-l border-[#86efac]/35 z-50 flex flex-col shadow-2xl">
        <div className="px-4 py-3.5 border-b border-[#309C48]/30 flex items-center justify-between">
          <div className="flex items-center gap-2">
            <MessageCircle className="w-5 h-5 text-[#9CFC33]" />
            <h2 className="text-[#eef5ec] font-bold text-base">Direct Messages</h2>
          </div>
          <button onClick={onClose} className="text-[#8fb889] hover:text-white p-1.5 rounded-lg hover:bg-[#163322] transition-colors">
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Search bar */}
        <div className="px-3 py-2.5 border-b border-[#309C48]/30">
          <div className="relative">
            <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-[#78967a]" />
            <input
              type="text"
              value={search}
              onChange={(e) => { setSearch(e.target.value); setActiveTab('search'); }}
              placeholder="Search by username..."
              className="w-full pl-9 pr-3 py-2 bg-[#07110a] border border-[#309C48]/45 rounded-lg text-white placeholder-[#68846a] text-sm focus:outline-none focus:ring-2 focus:ring-[#9CFC33]/40"
            />
          </div>
        </div>

        {/* Tabs */}
        <div className="flex border-b border-[#309C48]/30">
          <button
            onClick={() => setActiveTab('friends')}
            className={`flex-1 py-2 text-xs font-semibold transition-colors ${activeTab === 'friends' ? 'text-[#9CFC33] border-b-2 border-[#9CFC33]' : 'text-[#8fb889] hover:text-[#eef5ec]'}`}
          >
            Friends ({friends.length})
          </button>
          <button
            onClick={() => setActiveTab('requests')}
            className={`flex-1 py-2 text-xs font-semibold transition-colors flex items-center justify-center gap-1 ${activeTab === 'requests' ? 'text-[#9CFC33] border-b-2 border-[#9CFC33]' : 'text-[#8fb889] hover:text-[#eef5ec]'}`}
          >
            <Bell className="w-3 h-3" />
            Requests ({incomingRequests.length})
          </button>
        </div>

        <div className="flex-1 overflow-y-auto">
          {/* Search results */}
          {activeTab === 'search' && (
            <div className="px-3 pt-3 pb-1">
              <p className="text-[11px] font-semibold text-slate-500 uppercase tracking-wider px-1 mb-1.5">Search Results</p>
              {searching ? (
                <div className="flex justify-center py-6">
                  <Loader2 className="w-5 h-5 animate-spin text-slate-500" />
                </div>
              ) : searchResults.length === 0 ? (
                <p className="text-slate-500 text-xs px-2 py-3 text-center">{search.trim() ? 'No users found' : 'Type to search...'}</p>
              ) : (
                <ul className="space-y-1.5">
                  {searchResults.map((u) => {
                    const nameplateId = u.equipped_nameplate_id ?? null;
                    const hasNameplate = Boolean(nameplateId && resolveNameplateKey(nameplateId));
                    const actionSlot = (
                      <div className="flex items-center gap-1 shrink-0">
                        <button
                          type="button"
                          onClick={() => handleStartDM(u.id)}
                          disabled={starting === u.id}
                          className="shrink-0 w-7 h-7 rounded-full bg-[#132b1c] hover:bg-emerald-500 text-[#eef5ec] hover:text-white flex items-center justify-center transition-all disabled:opacity-50 border border-[#309C48]/35"
                          aria-label={`Message ${u.username}`}
                          title={`Message ${displayName(u)}`}
                        >
                          {starting === u.id ? <Loader2 className="w-3 h-3 animate-spin" /> : <MessageCircle className="w-3 h-3" />}
                        </button>
                        {isFriend(u.id) ? (
                          <span className="text-[10px] text-emerald-300 font-semibold shrink-0 px-1.5 py-0.5 rounded bg-black/35">Friends</span>
                        ) : hasIncomingFrom(u.id) ? (
                          <button
                            type="button"
                            onClick={() => {
                              const req = incomingRequests.find((r) => r.profile.id === u.id);
                              if (req) handleAccept(req.id);
                            }}
                            disabled={busyId === u.id}
                            className="shrink-0 text-xs bg-emerald-500 hover:bg-emerald-400 text-white px-2.5 py-1.5 rounded-lg font-medium flex items-center gap-1 disabled:opacity-50"
                          >
                            {busyId === u.id ? <Loader2 className="w-3 h-3 animate-spin" /> : <Check className="w-3 h-3" />}
                            Accept
                          </button>
                        ) : hasOutgoingTo(u.id) ? (
                          <span className="text-[10px] text-slate-300 shrink-0 px-1.5 py-0.5 rounded bg-black/35">Sent</span>
                        ) : (
                          <button
                            type="button"
                            onClick={() => handleSendRequest(u.id)}
                            disabled={busyId === u.id}
                            className="shrink-0 text-xs bg-sky-500 hover:bg-sky-400 text-white px-2.5 py-1.5 rounded-lg font-medium flex items-center gap-1 disabled:opacity-50"
                          >
                            {busyId === u.id ? <Loader2 className="w-3 h-3 animate-spin" /> : <UserPlus className="w-3 h-3" />}
                            Add
                          </button>
                        )}
                      </div>
                    );

                    if (hasNameplate && nameplateId) {
                      return (
                        <li key={u.id}>
                          <ProfileNameplate
                            themeId={nameplateId}
                            variant="compact"
                            className="group"
                            testId={`dmhub-search-nameplate-${u.id}`}
                            onMainClick={() => setViewingUserId(u.id)}
                            leftSlot={
                              <span className="relative shrink-0">
                                <Avatar username={u.username} avatarUrl={u.avatar_url} designId={u.equipped_design_id} size={30} />
                                <span className={`absolute -bottom-0.5 -right-0.5 w-2.5 h-2.5 rounded-full ring-2 ring-slate-900 ${statusColor(u.status)}`} />
                              </span>
                            }
                            label={displayName(u)}
                            substatus={u.custom_status || (u.display_name ? u.username : NAMEPLATE_SUBSTATUS[nameplateId])}
                            rightSlot={actionSlot}
                          />
                        </li>
                      );
                    }

                    return (
                      <li key={u.id}>
                        <div className="group flex items-center gap-2.5 px-2 py-2 rounded-lg hover:bg-slate-800/60 transition-colors">
                          <button onClick={() => setViewingUserId(u.id)} className="flex items-center gap-2.5 flex-1 min-w-0 text-left">
                            <span className="relative shrink-0">
                              <Avatar username={u.username} avatarUrl={u.avatar_url} designId={u.equipped_design_id} size={32} />
                              <span className={`absolute -bottom-0.5 -right-0.5 w-2.5 h-2.5 rounded-full ring-2 ring-slate-900 ${statusColor(u.status)}`} />
                            </span>
                            <div className="min-w-0 flex-1">
                              <p className="text-sm text-slate-200 truncate">{displayName(u)}</p>
                              {u.display_name && <p className="text-[10px] text-slate-500 truncate">{u.username}</p>}
                            </div>
                          </button>
                          {actionSlot}
                        </div>
                      </li>
                    );
                  })}
                </ul>
              )}
            </div>
          )}

          {/* Friend requests */}
          {activeTab === 'requests' && (
            <div className="px-3 pt-3 pb-1">
              <p className="text-[11px] font-semibold text-slate-500 uppercase tracking-wider px-1 mb-1.5">Pending Requests ({incomingRequests.length})</p>
              {incomingRequests.length === 0 ? (
                <p className="text-slate-500 text-xs px-2 py-3 text-center">No pending requests</p>
              ) : (
                <ul className="space-y-1.5">
                  {incomingRequests.map((req) => {
                    const nameplateId = req.profile.equipped_nameplate_id ?? null;
                    const hasNameplate = Boolean(nameplateId && resolveNameplateKey(nameplateId));
                    const actionButtons = (
                      <>
                        <button
                          type="button"
                          onClick={() => handleAccept(req.id)}
                          disabled={busyId === req.id}
                          className="shrink-0 w-7 h-7 rounded-full bg-emerald-500 hover:bg-emerald-400 text-white flex items-center justify-center disabled:opacity-50"
                          aria-label="Accept"
                        >
                          {busyId === req.id ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Check className="w-3.5 h-3.5" />}
                        </button>
                        <button
                          type="button"
                          onClick={() => handleDecline(req.id)}
                          disabled={busyId === req.id}
                          className="shrink-0 w-7 h-7 rounded-full bg-rose-500 hover:bg-rose-400 text-white flex items-center justify-center disabled:opacity-50"
                          aria-label="Decline"
                        >
                          <X className="w-3.5 h-3.5" />
                        </button>
                      </>
                    );

                    if (hasNameplate && nameplateId) {
                      return (
                        <li key={req.id}>
                          <ProfileNameplate
                            themeId={nameplateId}
                            variant="compact"
                            className="group"
                            testId={`dmhub-request-nameplate-${req.profile.id}`}
                            onMainClick={() => setViewingUserId(req.profile.id)}
                            leftSlot={
                              <span className="relative shrink-0">
                                <Avatar username={req.profile.username} avatarUrl={req.profile.avatar_url} designId={req.profile.equipped_design_id} size={30} />
                                <span className={`absolute -bottom-0.5 -right-0.5 w-2.5 h-2.5 rounded-full ring-2 ring-slate-900 ${statusColor(req.profile.status)}`} />
                              </span>
                            }
                            label={displayName(req.profile)}
                            substatus={req.profile.custom_status || req.profile.username}
                            rightSlot={actionButtons}
                          />
                        </li>
                      );
                    }

                    return (
                      <li key={req.id}>
                        <div className="flex items-center gap-2.5 px-2 py-2 rounded-lg bg-slate-800/60">
                          <button onClick={() => setViewingUserId(req.profile.id)} className="flex items-center gap-2.5 flex-1 min-w-0 text-left">
                            <span className="relative shrink-0">
                              <Avatar username={req.profile.username} avatarUrl={req.profile.avatar_url} designId={req.profile.equipped_design_id} size={32} />
                              <span className={`absolute -bottom-0.5 -right-0.5 w-2.5 h-2.5 rounded-full ring-2 ring-slate-900 ${statusColor(req.profile.status)}`} />
                            </span>
                            <div className="min-w-0 flex-1">
                              <p className="text-sm text-slate-200 truncate">{displayName(req.profile)}</p>
                              <p className="text-[10px] text-slate-500 truncate">{req.profile.username}</p>
                            </div>
                          </button>
                          {actionButtons}
                        </div>
                      </li>
                    );
                  })}
                </ul>
              )}

              {outgoingRequests.filter((r) => r.status === 'pending').length > 0 && (
                <>
                  <p className="text-[11px] font-semibold text-slate-500 uppercase tracking-wider px-1 mb-1.5 mt-4">Sent Requests</p>
                  <ul className="space-y-1.5">
                    {outgoingRequests.filter((r) => r.status === 'pending').map((req) => {
                      const nameplateId = req.profile.equipped_nameplate_id ?? null;
                      const hasNameplate = Boolean(nameplateId && resolveNameplateKey(nameplateId));
                      if (hasNameplate && nameplateId) {
                        return (
                          <li key={req.id}>
                            <ProfileNameplate
                              themeId={nameplateId}
                              variant="compact"
                              leftSlot={<Avatar username={req.profile.username} avatarUrl={req.profile.avatar_url} designId={req.profile.equipped_design_id} size={30} />}
                              label={displayName(req.profile)}
                              substatus="Pending"
                            />
                          </li>
                        );
                      }
                      return (
                        <li key={req.id}>
                          <div className="flex items-center gap-2.5 px-2 py-2 rounded-lg bg-slate-800/40">
                            <Avatar username={req.profile.username} avatarUrl={req.profile.avatar_url} designId={req.profile.equipped_design_id} size={32} />
                            <div className="min-w-0 flex-1">
                              <p className="text-sm text-slate-200 truncate">{displayName(req.profile)}</p>
                              <p className="text-[10px] text-slate-500 truncate">Pending</p>
                            </div>
                          </div>
                        </li>
                      );
                    })}
                  </ul>
                </>
              )}
            </div>
          )}

          {/* Friends list */}
          {activeTab === 'friends' && !search.trim() && (
            <>
              {dmRooms.length > 0 && (
                <div className="px-3 pt-3 pb-1">
                  <p className="text-[11px] font-semibold text-slate-500 uppercase tracking-wider px-1 mb-1.5">Recent Conversations</p>
                  <ul className="space-y-1.5">
                    {dmRooms.map((room) => {
                      const otherId = room.dm_participant_a === profile.id ? room.dm_participant_b : room.dm_participant_a;
                      const peer = otherId ? dmProfiles[otherId] : null;
                      const peerName = peer?.display_name || peer?.username || room.name;
                      const nameplateId = peer?.equipped_nameplate_id ?? null;
                      const hasNameplate = Boolean(nameplateId && resolveNameplateKey(nameplateId));
                      const peerIsDnd = peer?.status === 'dnd';
                      const callBtn = otherId ? (
                        <div className="flex items-center gap-1 shrink-0 opacity-0 group-hover:opacity-100 focus-within:opacity-100 transition-opacity">
                          <button
                            type="button"
                            onClick={() => onStartCall(room.id, otherId, peerName, peer?.avatar_url ?? null, { video: false })}
                            className={`shrink-0 w-7 h-7 rounded-full flex items-center justify-center transition-all shadow-md ${
                              peerIsDnd
                                ? 'bg-amber-500/15 border border-amber-400/40 text-amber-300 hover:bg-amber-500/25'
                                : 'bg-slate-800/90 hover:bg-emerald-500 text-slate-200 hover:text-white'
                            }`}
                            aria-label={`Voice call ${peerName}`}
                            title={peerIsDnd ? `${peerName} is in Do Not Disturb — cannot receive calls` : `Voice call ${peerName}`}
                          >
                            <Phone className="w-3 h-3" />
                          </button>
                          <button
                            type="button"
                            onClick={() => onStartCall(room.id, otherId, peerName, peer?.avatar_url ?? null, { video: true })}
                            className={`shrink-0 w-7 h-7 rounded-full flex items-center justify-center transition-all shadow-md ${
                              peerIsDnd
                                ? 'bg-amber-500/15 border border-amber-400/40 text-amber-300 hover:bg-amber-500/25'
                                : 'bg-slate-800/90 hover:bg-purple-500 text-slate-200 hover:text-white'
                            }`}
                            aria-label={`Video call ${peerName}`}
                            title={peerIsDnd ? `${peerName} is in Do Not Disturb — cannot receive calls` : `Video call ${peerName}`}
                          >
                            <Video className="w-3 h-3" />
                          </button>
                        </div>
                      ) : null;

                      if (hasNameplate && nameplateId) {
                        return (
                          <li key={room.id}>
                            <ProfileNameplate
                              themeId={nameplateId}
                              variant="compact"
                              className="group"
                              testId={`dmhub-convo-nameplate-${room.id}`}
                              onMainClick={() => { onSelectRoom(room); onClose(); }}
                              leftSlot={
                                <span className="relative shrink-0">
                                  <Avatar username={peer?.username || room.name} avatarUrl={peer?.avatar_url ?? null} designId={peer?.equipped_design_id} size={30} />
                                  <span className={`absolute -bottom-0.5 -right-0.5 w-2.5 h-2.5 rounded-full ring-2 ring-slate-900 ${statusColor(peer?.status)}`} />
                                </span>
                              }
                              label={peerName}
                              substatus={peer?.custom_status || NAMEPLATE_SUBSTATUS[nameplateId] || undefined}
                              rightSlot={callBtn}
                            />
                          </li>
                        );
                      }

                      return (
                        <li key={room.id}>
                          <div className="group flex items-center gap-2.5 px-2 py-2 rounded-lg hover:bg-slate-800/60 transition-colors">
                            <button onClick={() => { onSelectRoom(room); onClose(); }} className="flex items-center gap-2.5 flex-1 min-w-0 text-left">
                              <span className="relative shrink-0">
                                <Avatar username={peer?.username || room.name} avatarUrl={peer?.avatar_url ?? null} designId={peer?.equipped_design_id} size={32} />
                                <span className={`absolute -bottom-0.5 -right-0.5 w-2.5 h-2.5 rounded-full ring-2 ring-slate-900 ${statusColor(peer?.status)}`} />
                              </span>
                              <span className="text-sm text-slate-200 truncate">{peerName}</span>
                            </button>
                            {callBtn}
                          </div>
                        </li>
                      );
                    })}
                  </ul>
                </div>
              )}

              <div className="px-3 pt-3 pb-1">
                <p className="text-[11px] font-semibold text-slate-500 uppercase tracking-wider px-1 mb-1.5">Your Friends ({friends.length})</p>
                {friends.length === 0 ? (
                  <p className="text-slate-500 text-xs px-2 py-2 text-center">No friends yet.</p>
                ) : (
                  <ul className="space-y-1.5">
                    {friends.map((f) => {
                      const nameplateId = f.profile.equipped_nameplate_id ?? null;
                      const hasNameplate = Boolean(nameplateId && resolveNameplateKey(nameplateId));
                      const friendActions = (
                        <>
                          <button
                            type="button"
                            onClick={() => handleStartDM(f.profile.id)}
                            disabled={starting === f.profile.id}
                            className="shrink-0 w-7 h-7 rounded-full bg-slate-800/90 hover:bg-sky-500 text-slate-200 hover:text-white flex items-center justify-center opacity-0 group-hover:opacity-100 focus:opacity-100 transition-all disabled:opacity-50 shadow-md"
                            aria-label={`Message ${f.profile.username}`}
                          >
                            {starting === f.profile.id ? <Loader2 className="w-3 h-3 animate-spin" /> : <MessageCircle className="w-3 h-3" />}
                          </button>
                          <button
                            type="button"
                            onClick={() => handleRemoveFriend(f.id)}
                            disabled={busyId === f.id}
                            className="shrink-0 w-7 h-7 rounded-full bg-slate-800/90 hover:bg-rose-500 text-slate-200 hover:text-white flex items-center justify-center opacity-0 group-hover:opacity-100 focus:opacity-100 transition-all disabled:opacity-50 shadow-md"
                            aria-label="Remove friend"
                          >
                            {busyId === f.id ? <Loader2 className="w-3 h-3 animate-spin" /> : <UserMinus className="w-3 h-3" />}
                          </button>
                        </>
                      );

                      if (hasNameplate && nameplateId) {
                        return (
                          <li key={f.id}>
                            <ProfileNameplate
                              themeId={nameplateId}
                              variant="compact"
                              className="group"
                              testId={`dmhub-friend-nameplate-${f.profile.id}`}
                              onMainClick={() => setViewingUserId(f.profile.id)}
                              leftSlot={
                                <span className="relative shrink-0">
                                  <Avatar username={f.profile.username} avatarUrl={f.profile.avatar_url} designId={f.profile.equipped_design_id} size={30} />
                                  <span className={`absolute -bottom-0.5 -right-0.5 w-2.5 h-2.5 rounded-full ring-2 ring-slate-900 ${statusColor(f.profile.status)}`} />
                                </span>
                              }
                              label={displayName(f.profile)}
                              substatus={f.profile.custom_status || (f.profile.display_name ? f.profile.username : NAMEPLATE_SUBSTATUS[nameplateId])}
                              rightSlot={friendActions}
                            />
                          </li>
                        );
                      }

                      return (
                        <li key={f.id}>
                          <div className="group flex items-center gap-2.5 px-2 py-2 rounded-lg hover:bg-slate-800/60 transition-colors">
                            <button onClick={() => setViewingUserId(f.profile.id)} className="flex items-center gap-2.5 flex-1 min-w-0 text-left">
                              <span className="relative shrink-0">
                                <Avatar username={f.profile.username} avatarUrl={f.profile.avatar_url} designId={f.profile.equipped_design_id} size={32} />
                                <span className={`absolute -bottom-0.5 -right-0.5 w-2.5 h-2.5 rounded-full ring-2 ring-slate-900 ${statusColor(f.profile.status)}`} />
                              </span>
                              <div className="min-w-0 flex-1">
                                <p className="text-sm text-slate-200 truncate">{displayName(f.profile)}</p>
                                {f.profile.display_name && <p className="text-[10px] text-slate-500 truncate">{f.profile.username}</p>}
                              </div>
                            </button>
                            {friendActions}
                          </div>
                        </li>
                      );
                    })}
                  </ul>
                )}
              </div>

              {(() => {
                const dmPeerIds = new Set(
                  dmRooms
                    .map((r) => (r.dm_participant_a === profile.id ? r.dm_participant_b : r.dm_participant_a))
                    .filter(Boolean) as string[],
                );
                const visiblePeople = directoryProfiles.filter(
                  (u) => !isFriend(u.id) && !dmPeerIds.has(u.id),
                );
                if (visiblePeople.length === 0) return null;
                return (
                  <div className="px-3 pt-3 pb-3" data-testid="dmhub-people-section">
                    <p className="text-[11px] font-semibold text-slate-500 uppercase tracking-wider px-1 mb-1.5">
                      People ({visiblePeople.length})
                    </p>
                    <ul className="space-y-1.5">
                      {visiblePeople.map((u) => (
                        <li key={u.id}>
                          <div className="group flex items-center gap-2.5 px-2 py-2 rounded-lg hover:bg-slate-800/60 transition-colors">
                            <button
                              type="button"
                              onClick={() => setViewingUserId(u.id)}
                              className="flex items-center gap-2.5 flex-1 min-w-0 text-left"
                            >
                              <span className="relative shrink-0">
                                <Avatar
                                  username={u.username}
                                  avatarUrl={u.avatar_url}
                                  designId={u.equipped_design_id}
                                  size={32}
                                />
                                <span
                                  className={`absolute -bottom-0.5 -right-0.5 w-2.5 h-2.5 rounded-full ring-2 ring-slate-900 ${statusColor(u.status)}`}
                                />
                              </span>
                              <div className="min-w-0 flex-1">
                                <p className="text-sm text-slate-200 truncate">{displayName(u)}</p>
                                {u.display_name && (
                                  <p className="text-[10px] text-slate-500 truncate">{u.username}</p>
                                )}
                              </div>
                            </button>
                            <div className="flex items-center gap-1 shrink-0">
                              <button
                                type="button"
                                onClick={() => handleStartDM(u.id)}
                                disabled={starting === u.id}
                                className="shrink-0 w-7 h-7 rounded-full bg-[#132b1c] hover:bg-emerald-500 text-[#eef5ec] hover:text-white flex items-center justify-center transition-all disabled:opacity-50 border border-[#309C48]/35"
                                aria-label={`Message ${u.username}`}
                                title={`Message ${displayName(u)}`}
                              >
                                {starting === u.id ? (
                                  <Loader2 className="w-3 h-3 animate-spin" />
                                ) : (
                                  <MessageCircle className="w-3 h-3" />
                                )}
                              </button>
                              {hasOutgoingTo(u.id) ? (
                                <span className="text-[10px] text-slate-300 shrink-0 px-1.5 py-0.5 rounded bg-black/35">
                                  Sent
                                </span>
                              ) : hasIncomingFrom(u.id) ? (
                                <button
                                  type="button"
                                  onClick={() => {
                                    const req = incomingRequests.find((r) => r.profile.id === u.id);
                                    if (req) handleAccept(req.id);
                                  }}
                                  disabled={busyId === u.id}
                                  className="shrink-0 text-[10px] bg-emerald-500 hover:bg-emerald-400 text-white px-2 py-1 rounded-lg font-medium"
                                >
                                  Accept
                                </button>
                              ) : (
                                <button
                                  type="button"
                                  onClick={() => handleSendRequest(u.id)}
                                  disabled={busyId === u.id}
                                  className="shrink-0 w-7 h-7 rounded-full bg-[#132b1c] hover:bg-sky-500 text-[#eef5ec] hover:text-white flex items-center justify-center transition-all disabled:opacity-50 border border-[#309C48]/35"
                                  aria-label={`Add ${u.username}`}
                                  title={`Add ${displayName(u)} as friend`}
                                >
                                  {busyId === u.id ? (
                                    <Loader2 className="w-3 h-3 animate-spin" />
                                  ) : (
                                    <UserPlus className="w-3 h-3" />
                                  )}
                                </button>
                              )}
                            </div>
                          </div>
                        </li>
                      ))}
                    </ul>
                  </div>
                );
              })()}
            </>
          )}
        </div>
      </div>
      <UserProfileCard
        userId={viewingUserId}
        currentUserId={profile.id}
        onClose={() => setViewingUserId(null)}
      />
    </>
  );
}
