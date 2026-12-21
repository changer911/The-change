import { useState, useEffect } from 'react';
import { X, UserPlus, Check, UserMinus, Loader2, Search, MessageCircle, Phone, Bell } from 'lucide-react';
import type { Profile, Room, PresenceStatus } from '@/lib/types';
import { displayName, isModerator } from '@/lib/types';
import { supabase } from '@/lib/supabase';
import { Avatar } from '@/components/Avatar';
import { UserProfileCard } from '@/components/UserProfileCard';
import { useFriends } from '@/hooks/useFriends';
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
  onStartCall: (roomId: string, peerId: string, peerName: string, peerAvatar: string | null) => void;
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
  const [starting, setStarting] = useState<string | null>(null);
  const [viewingUserId, setViewingUserId] = useState<string | null>(null);
  const [activeTab, setActiveTab] = useState<'friends' | 'requests' | 'search'>('friends');
  const [busyId, setBusyId] = useState<string | null>(null);

  const dmRooms = rooms.filter((r) => r.dm_participant_a !== null);

  useEffect(() => {
    const otherIds = dmRooms
      .map((r) => (r.dm_participant_a === profile.id ? r.dm_participant_b : r.dm_participant_a))
      .filter(Boolean) as string[];
    if (otherIds.length === 0) return;
    supabase
      .from('profiles')
      .select('id, username, avatar_url, display_name, status, banner_design')
      .in('id', otherIds)
      .then(({ data }) => {
        const map: Record<string, Profile> = {};
        (data || []).forEach((p: Record<string, unknown>) => { map[p.id as string] = p as unknown as Profile; });
        setDmProfiles(map);
      });
  }, [dmRooms, profile.id]);

  useEffect(() => {
    if (!open) return;
    if (incomingRequests.length > 0) setActiveTab('requests');
  }, [open, incomingRequests.length]);

  useEffect(() => {
    if (!search.trim()) {
      setSearchResults([]);
      return;
    }
    setSearching(true);
    const timer = setTimeout(async () => {
      const results = await onSearchUsers(search);
      setSearchResults(results);
      setSearching(false);
    }, 300);
    return () => clearTimeout(timer);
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
      <div className="fixed inset-0 bg-black/60 z-50" onClick={onClose} />
      <div className="fixed top-0 right-0 bottom-0 w-80 sm:w-96 bg-slate-900 border-l border-slate-800 z-50 flex flex-col shadow-2xl">
        <div className="px-4 py-3.5 border-b border-slate-800 flex items-center justify-between">
          <div className="flex items-center gap-2">
            <MessageCircle className="w-5 h-5 text-sky-400" />
            <h2 className="text-white font-bold text-base">Direct Messages</h2>
          </div>
          <button onClick={onClose} className="text-slate-400 hover:text-white p-1.5 rounded-lg hover:bg-slate-800 transition-colors">
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Search bar */}
        <div className="px-3 py-2.5 border-b border-slate-800">
          <div className="relative">
            <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-slate-500" />
            <input
              type="text"
              value={search}
              onChange={(e) => { setSearch(e.target.value); setActiveTab('search'); }}
              placeholder="Search by username..."
              className="w-full pl-9 pr-3 py-2 bg-slate-800 border border-slate-700 rounded-lg text-white placeholder-slate-500 text-sm focus:outline-none focus:ring-2 focus:ring-sky-500/50"
            />
          </div>
        </div>

        {/* Tabs */}
        <div className="flex border-b border-slate-800">
          <button
            onClick={() => setActiveTab('friends')}
            className={`flex-1 py-2 text-xs font-medium transition-colors ${activeTab === 'friends' ? 'text-sky-400 border-b-2 border-sky-400' : 'text-slate-400 hover:text-slate-200'}`}
          >
            Friends ({friends.length})
          </button>
          <button
            onClick={() => setActiveTab('requests')}
            className={`flex-1 py-2 text-xs font-medium transition-colors flex items-center justify-center gap-1 ${activeTab === 'requests' ? 'text-sky-400 border-b-2 border-sky-400' : 'text-slate-400 hover:text-slate-200'}`}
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
                <ul className="space-y-0.5">
                  {searchResults.map((u) => (
                    <li key={u.id}>
                      <div className="group flex items-center gap-2.5 px-2 py-2 rounded-lg hover:bg-slate-800/60 transition-colors">
                        <button onClick={() => setViewingUserId(u.id)} className="flex items-center gap-2.5 flex-1 min-w-0">
                          <span className="relative shrink-0">
                            <Avatar username={u.username} avatarUrl={u.avatar_url} size={32} />
                            <span className={`absolute -bottom-0.5 -right-0.5 w-2.5 h-2.5 rounded-full ring-2 ring-slate-900 ${statusColor(u.status)}`} />
                          </span>
                          <div className="min-w-0 flex-1">
                            <p className="text-sm text-slate-200 truncate">{displayName(u)}</p>
                            {u.display_name && <p className="text-[10px] text-slate-500 truncate">{u.username}</p>}
                          </div>
                        </button>
                        {isFriend(u.id) ? (
                          <span className="text-[10px] text-emerald-400 font-medium shrink-0">Friends</span>
                        ) : hasIncomingFrom(u.id) ? (
                          <button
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
                          <span className="text-[10px] text-slate-500 shrink-0">Sent</span>
                        ) : (
                          <button
                            onClick={() => handleSendRequest(u.id)}
                            disabled={busyId === u.id}
                            className="shrink-0 text-xs bg-sky-500 hover:bg-sky-400 text-white px-2.5 py-1.5 rounded-lg font-medium flex items-center gap-1 disabled:opacity-50"
                          >
                            {busyId === u.id ? <Loader2 className="w-3 h-3 animate-spin" /> : <UserPlus className="w-3 h-3" />}
                            Add
                          </button>
                        )}
                      </div>
                    </li>
                  ))}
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
                <ul className="space-y-1">
                  {incomingRequests.map((req) => (
                    <li key={req.id}>
                      <div className="flex items-center gap-2.5 px-2 py-2 rounded-lg bg-slate-800/60">
                        <button onClick={() => setViewingUserId(req.profile.id)} className="flex items-center gap-2.5 flex-1 min-w-0">
                          <span className="relative shrink-0">
                            <Avatar username={req.profile.username} avatarUrl={req.profile.avatar_url} size={32} />
                            <span className={`absolute -bottom-0.5 -right-0.5 w-2.5 h-2.5 rounded-full ring-2 ring-slate-900 ${statusColor(req.profile.status)}`} />
                          </span>
                          <div className="min-w-0 flex-1">
                            <p className="text-sm text-slate-200 truncate">{displayName(req.profile)}</p>
                            <p className="text-[10px] text-slate-500 truncate">{req.profile.username}</p>
                          </div>
                        </button>
                        <button
                          onClick={() => handleAccept(req.id)}
                          disabled={busyId === req.id}
                          className="shrink-0 w-7 h-7 rounded-full bg-emerald-500 hover:bg-emerald-400 text-white flex items-center justify-center disabled:opacity-50"
                          aria-label="Accept"
                        >
                          {busyId === req.id ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Check className="w-3.5 h-3.5" />}
                        </button>
                        <button
                          onClick={() => handleDecline(req.id)}
                          disabled={busyId === req.id}
                          className="shrink-0 w-7 h-7 rounded-full bg-rose-500 hover:bg-rose-400 text-white flex items-center justify-center disabled:opacity-50"
                          aria-label="Decline"
                        >
                          <X className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </li>
                  ))}
                </ul>
              )}

              {outgoingRequests.filter((r) => r.status === 'pending').length > 0 && (
                <>
                  <p className="text-[11px] font-semibold text-slate-500 uppercase tracking-wider px-1 mb-1.5 mt-4">Sent Requests</p>
                  <ul className="space-y-1">
                    {outgoingRequests.filter((r) => r.status === 'pending').map((req) => (
                      <li key={req.id}>
                        <div className="flex items-center gap-2.5 px-2 py-2 rounded-lg bg-slate-800/40">
                          <Avatar username={req.profile.username} avatarUrl={req.profile.avatar_url} size={32} />
                          <div className="min-w-0 flex-1">
                            <p className="text-sm text-slate-200 truncate">{displayName(req.profile)}</p>
                            <p className="text-[10px] text-slate-500 truncate">Pending</p>
                          </div>
                        </div>
                      </li>
                    ))}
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
                  <ul className="space-y-0.5">
                    {dmRooms.map((room) => {
                      const otherId = room.dm_participant_a === profile.id ? room.dm_participant_b : room.dm_participant_a;
                      const peer = otherId ? dmProfiles[otherId] : null;
                      const peerName = peer?.display_name || peer?.username || room.name;
                      return (
                        <li key={room.id}>
                          <div className="group flex items-center gap-2.5 px-2 py-2 rounded-lg hover:bg-slate-800/60 transition-colors">
                            <button onClick={() => { onSelectRoom(room); onClose(); }} className="flex items-center gap-2.5 flex-1 min-w-0">
                              <span className="relative shrink-0">
                                <Avatar username={peer?.username || room.name} avatarUrl={peer?.avatar_url ?? null} size={32} />
                                <span className={`absolute -bottom-0.5 -right-0.5 w-2.5 h-2.5 rounded-full ring-2 ring-slate-900 ${statusColor(peer?.status)}`} />
                              </span>
                              <span className="text-sm text-slate-200 truncate">{peerName}</span>
                            </button>
                            {otherId && (
                              <button
                                onClick={() => onStartCall(room.id, otherId, peerName, peer?.avatar_url ?? null)}
                                className="shrink-0 w-7 h-7 rounded-full bg-slate-700 hover:bg-emerald-500 text-slate-300 hover:text-white flex items-center justify-center opacity-0 group-hover:opacity-100 transition-all"
                                aria-label={`Call ${peerName}`}
                              >
                                <Phone className="w-3 h-3" />
                              </button>
                            )}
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
                  <p className="text-slate-500 text-xs px-2 py-3 text-center">No friends yet. Search for people above!</p>
                ) : (
                  <ul className="space-y-0.5">
                    {friends.map((f) => (
                      <li key={f.id}>
                        <div className="group flex items-center gap-2.5 px-2 py-2 rounded-lg hover:bg-slate-800/60 transition-colors">
                          <button onClick={() => setViewingUserId(f.profile.id)} className="flex items-center gap-2.5 flex-1 min-w-0">
                            <span className="relative shrink-0">
                              <Avatar username={f.profile.username} avatarUrl={f.profile.avatar_url} size={32} />
                              <span className={`absolute -bottom-0.5 -right-0.5 w-2.5 h-2.5 rounded-full ring-2 ring-slate-900 ${statusColor(f.profile.status)}`} />
                            </span>
                            <div className="min-w-0 flex-1">
                              <p className="text-sm text-slate-200 truncate">{displayName(f.profile)}</p>
                              {f.profile.display_name && <p className="text-[10px] text-slate-500 truncate">{f.profile.username}</p>}
                            </div>
                          </button>
                          <button
                            onClick={() => handleStartDM(f.profile.id)}
                            disabled={starting === f.profile.id}
                            className="shrink-0 w-7 h-7 rounded-full bg-slate-700 hover:bg-sky-500 text-slate-300 hover:text-white flex items-center justify-center opacity-0 group-hover:opacity-100 transition-all disabled:opacity-50"
                            aria-label={`Message ${f.profile.username}`}
                          >
                            {starting === f.profile.id ? <Loader2 className="w-3 h-3 animate-spin" /> : <MessageCircle className="w-3 h-3" />}
                          </button>
                          <button
                            onClick={() => handleRemoveFriend(f.id)}
                            disabled={busyId === f.id}
                            className="shrink-0 w-7 h-7 rounded-full bg-slate-700 hover:bg-rose-500 text-slate-300 hover:text-white flex items-center justify-center opacity-0 group-hover:opacity-100 transition-all disabled:opacity-50"
                            aria-label="Remove friend"
                          >
                            {busyId === f.id ? <Loader2 className="w-3 h-3 animate-spin" /> : <UserMinus className="w-3 h-3" />}
                          </button>
                        </div>
                      </li>
                    ))}
                  </ul>
                )}
              </div>
            </>
          )}
        </div>
      </div>
      <UserProfileCard userId={viewingUserId} onClose={() => setViewingUserId(null)} />
    </>
  );
}
