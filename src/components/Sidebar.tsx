import { useState, useEffect, useRef, FormEvent } from 'react';
import {
  Hash,
  Lock,
  Plus,
  KeyRound,
  Users,
  X,
  Copy,
  Check,
  UserPlus,
  Loader2,
  Globe,
  Camera,
  MessageCircle,
  BellOff,
  Volume2,
  VolumeX,
  Pencil,
  UserCircle,
  Phone,
} from 'lucide-react';
import type { Room, RoomInviteWithRoom, Profile, PresenceUser, PresenceStatus } from '@/lib/types';
import type { UnreadMap } from '@/hooks/useNotifications';
import { displayName } from '@/lib/types';
import { supabase } from '@/lib/supabase';
import { Avatar } from '@/components/Avatar';

interface SidebarProps {
  profile: Profile;
  isOwnerUser: boolean;
  rooms: Room[];
  activeRoom: Room | null;
  invites: RoomInviteWithRoom[];
  onlineUsers: PresenceUser[];
  unread: UnreadMap;
  status: PresenceStatus;
  isDnd?: boolean;
  soundEnabled: boolean;
  onToggleDnd: () => void;
  onToggleSound: () => void;
  onSelectRoom: (room: Room) => void;
  onCreateRoom: (name: string, isPublic: boolean) => Promise<Room | null>;
  onJoinByCode: (code: string) => Promise<Room | null>;
  onAcceptInvite: (inviteId: string) => Promise<Room | null>;
  onDeclineInvite: (inviteId: string) => Promise<void>;
  onSendInvite: (roomId: string, inviteeId: string) => Promise<boolean>;
  onStartDM: (userId: string) => Promise<Room | null>;
  onUploadAvatar: (file: File) => Promise<string | null>;
  onChangeUsername: (newUsername: string) => Promise<boolean>;
  onChangePassword: (newPassword: string) => Promise<boolean>;
  onChangeDisplayName: (newDisplayName: string) => Promise<boolean>;
  onStartCall: (roomId: string, peerId: string, peerName: string, peerAvatar: string | null) => void;
  open: boolean;
  onClose: () => void;
}

export function Sidebar({
  profile,
  isOwnerUser,
  rooms,
  activeRoom,
  invites,
  onlineUsers,
  unread,
  status,
  isDnd,
  soundEnabled,
  onToggleDnd,
  onToggleSound,
  onSelectRoom,
  onCreateRoom,
  onJoinByCode,
  onAcceptInvite,
  onDeclineInvite,
  onSendInvite,
  onStartDM,
  onUploadAvatar,
  onChangeUsername,
  onChangePassword,
  onChangeDisplayName,
  onStartCall,
  open,
  onClose,
}: SidebarProps) {
  const [mode, setMode] = useState<'none' | 'create' | 'join'>('none');
  const [roomName, setRoomName] = useState('');
  const [isPublic, setIsPublic] = useState(false);
  const [joinCode, setJoinCode] = useState('');
  const [busy, setBusy] = useState(false);
  const [copied, setCopied] = useState(false);
  const [showInvite, setShowInvite] = useState(false);
  const [allUsers, setAllUsers] = useState<Profile[]>([]);
  const [inviteSearch, setInviteSearch] = useState('');
  const [avatarBusy, setAvatarBusy] = useState(false);
  const [dmAvatars, setDmAvatars] = useState<Record<string, string | null>>({});
  const [dmProfiles, setDmProfiles] = useState<Record<string, Profile>>({});
  const [showProfileMenu, setShowProfileMenu] = useState(false);
  const [editingUsername, setEditingUsername] = useState(false);
  const [newUsername, setNewUsername] = useState('');
  const [usernameBusy, setUsernameBusy] = useState(false);
  const [usernameError, setUsernameError] = useState<string | null>(null);
  const [editingPassword, setEditingPassword] = useState(false);
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [passwordBusy, setPasswordBusy] = useState(false);
  const [passwordError, setPasswordError] = useState<string | null>(null);
  const [passwordSuccess, setPasswordSuccess] = useState(false);
  const [editingDisplayName, setEditingDisplayName] = useState(false);
  const [newDisplayName, setNewDisplayName] = useState('');
  const [displayNameBusy, setDisplayNameBusy] = useState(false);
  const [displayNameError, setDisplayNameError] = useState<string | null>(null);
  const profileMenuRef = useRef<HTMLDivElement | null>(null);
  const inviteBoxRef = useRef<HTMLDivElement | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const isDMRoom = (room: Room) => room.dm_participant_a !== null;

  const dmRooms = rooms.filter(isDMRoom);
  const regularRooms = rooms.filter((r) => !isDMRoom(r));

  useEffect(() => {
    const dmIds = dmRooms.map((r) => r.id);
    if (dmIds.length === 0) {
      setDmAvatars({});
      return;
    }
    // Fetch participant profiles for DM rooms
    const otherUserIds = dmRooms.map((room) => {
      const otherId =
        room.dm_participant_a === profile.id
          ? room.dm_participant_b
          : room.dm_participant_a;
      return otherId;
    });
    const refreshDm = () => {
      supabase
        .from('profiles')
        .select('id, username, avatar_url, display_name, status')
        .in('id', otherUserIds.filter(Boolean) as string[])
        .then(({ data }) => {
          const avMap: Record<string, string | null> = {};
          const profMap: Record<string, Profile> = {};
          (data || []).forEach((p: Record<string, unknown>) => {
            avMap[p.id as string] = p.avatar_url as string | null;
            profMap[p.id as string] = p as unknown as Profile;
          });
          setDmAvatars(avMap);
          setDmProfiles(profMap);
        });
    };
    refreshDm();
    const ch = supabase
      .channel('sidebar-live-dm-profiles')
      .on('postgres_changes', { event: '*', schema: 'public', table: 'profiles' }, refreshDm)
      .subscribe();
    return () => {
      supabase.removeChannel(ch);
    };
  }, [dmRooms, profile.id]);

  useEffect(() => {
    if (!showInvite) return;
    let cancelled = false;
    const refreshInviteUsers = () => {
      supabase
        .from('profiles')
        .select('id, username, created_at, avatar_url')
        .neq('id', profile.id)
        .order('username')
        .then(({ data }) => {
          if (!cancelled) setAllUsers((data as Profile[]) || []);
        });
    };
    refreshInviteUsers();
    const ch = supabase
      .channel('sidebar-live-invite-profiles')
      .on('postgres_changes', { event: '*', schema: 'public', table: 'profiles' }, refreshInviteUsers)
      .subscribe();
    return () => {
      cancelled = true;
      supabase.removeChannel(ch);
    };
  }, [showInvite, profile.id]);

  useEffect(() => {
    if (!showInvite) return;
    const handler = (e: MouseEvent) => {
      if (inviteBoxRef.current && !inviteBoxRef.current.contains(e.target as Node)) {
        setShowInvite(false);
      }
    };
    document.addEventListener('mousedown', handler);
    return () => document.removeEventListener('mousedown', handler);
  }, [showInvite]);

  useEffect(() => {
    if (!showProfileMenu) return;
    const handler = (e: MouseEvent) => {
      if (profileMenuRef.current && !profileMenuRef.current.contains(e.target as Node)) {
        setShowProfileMenu(false);
        setEditingUsername(false);
        setEditingPassword(false);
        setEditingDisplayName(false);
        setUsernameError(null);
        setPasswordError(null);
        setDisplayNameError(null);
      }
    };
    document.addEventListener('mousedown', handler);
    return () => document.removeEventListener('mousedown', handler);
  }, [showProfileMenu]);

  const handleUsernameSubmit = async (e: FormEvent) => {
    e.preventDefault();
    if (!newUsername.trim() || usernameBusy) return;
    setUsernameBusy(true);
    setUsernameError(null);
    const ok = await onChangeUsername(newUsername.trim());
    setUsernameBusy(false);
    if (ok) {
      setEditingUsername(false);
      setNewUsername('');
    } else {
      setUsernameError('That username may already be taken.');
    }
  };

  const handlePasswordSubmit = async (e: FormEvent) => {
    e.preventDefault();
    if (newPassword.length < 6 || newPassword !== confirmPassword || passwordBusy) return;
    setPasswordBusy(true);
    setPasswordError(null);
    const ok = await onChangePassword(newPassword);
    setPasswordBusy(false);
    if (ok) {
      setEditingPassword(false);
      setNewPassword('');
      setConfirmPassword('');
      setPasswordSuccess(true);
      setTimeout(() => setPasswordSuccess(false), 2500);
    } else {
      setPasswordError('Could not change password. Please try again.');
    }
  };

  const handleDisplayNameSubmit = async (e: FormEvent) => {
    e.preventDefault();
    if (displayNameBusy) return;
    setDisplayNameBusy(true);
    setDisplayNameError(null);
    const ok = await onChangeDisplayName(newDisplayName.trim());
    setDisplayNameBusy(false);
    if (ok) {
      setEditingDisplayName(false);
    } else {
      setDisplayNameError('Could not update display name.');
    }
  };

  const resetForm = () => {
    setMode('none');
    setRoomName('');
    setJoinCode('');
    setIsPublic(false);
  };

  const handleCreate = async (e: FormEvent) => {
    e.preventDefault();
    if (!roomName.trim() || busy) return;
    setBusy(true);
    const room = await onCreateRoom(roomName.trim(), isPublic);
    setBusy(false);
    if (room) resetForm();
  };

  const handleJoin = async (e: FormEvent) => {
    e.preventDefault();
    if (!joinCode.trim() || busy) return;
    setBusy(true);
    const room = await onJoinByCode(joinCode.trim());
    setBusy(false);
    if (room) resetForm();
  };

  const copyCode = () => {
    if (!activeRoom) return;
    navigator.clipboard.writeText(activeRoom.join_code).then(() => {
      setCopied(true);
      setTimeout(() => setCopied(false), 1500);
    });
  };

  const handleInviteUser = async (userId: string) => {
    if (!activeRoom) return;
    const ok = await onSendInvite(activeRoom.id, userId);
    if (ok) setShowInvite(false);
  };

  const handleAvatarChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setAvatarBusy(true);
    await onUploadAvatar(file);
    setAvatarBusy(false);
    if (fileInputRef.current) fileInputRef.current.value = '';
  };

  const filteredUsers = allUsers.filter((u) =>
    u.username.toLowerCase().includes(inviteSearch.toLowerCase()),
  );

  const isOwner = activeRoom && activeRoom.owner_id === profile.id;

  const getDmAvatar = (room: Room) => {
    const otherId =
      room.dm_participant_a === profile.id
        ? room.dm_participant_b
        : room.dm_participant_a;
    return otherId ? dmAvatars[otherId] : undefined;
  };

  return (
    <>
      {open && (
        <div
          className="fixed inset-0 bg-black/50 z-30 md:hidden"
          onClick={onClose}
        />
      )}
      <aside
        className={`fixed md:relative z-40 md:z-auto inset-y-0 left-0 w-72 bg-slate-900/95 backdrop-blur-md border-r border-slate-800 flex flex-col transition-transform duration-300 ${
          open ? 'translate-x-0' : '-translate-x-full md:translate-x-0'
        }`}
      >
        {/* Profile header with avatar */}
        <div className="px-4 py-3 border-b border-slate-800 relative" ref={profileMenuRef}>
          <div className="flex items-center gap-3">
            <div className="relative shrink-0">
              <Avatar username={profile.username} avatarUrl={profile.avatar_url} size={40} />
              <span className={`absolute -bottom-0.5 -right-0.5 w-3 h-3 rounded-full ring-2 ring-slate-900 ${
                status === 'online' ? 'bg-emerald-500' : status === 'dnd' ? 'bg-amber-500' : 'bg-slate-500'
              }`} />
              <button
                onClick={() => fileInputRef.current?.click()}
                disabled={avatarBusy}
                className="absolute -bottom-1 -right-1 w-5 h-5 rounded-full bg-sky-500 hover:bg-sky-400 text-white flex items-center justify-center transition-colors shadow-lg ring-2 ring-slate-900 disabled:opacity-50"
                aria-label="Change profile picture"
              >
                {avatarBusy ? (
                  <Loader2 className="w-3 h-3 animate-spin" />
                ) : (
                  <Camera className="w-3 h-3" />
                )}
              </button>
              <input
                ref={fileInputRef}
                type="file"
                accept="image/png,image/jpeg,image/jpg,image/webp,image/gif"
                onChange={handleAvatarChange}
                className="hidden"
              />
            </div>
            <div className="min-w-0 flex-1">
              <p className="text-white font-semibold text-sm truncate">{displayName(profile)}</p>
              <p className="text-xs truncate">{
                status === 'online' ? <span className="text-emerald-400">Online</span> :
                status === 'dnd' ? <span className="text-amber-400">Do Not Disturb</span> :
                <span className="text-slate-500">Offline</span>
              }</p>
            </div>
            <button
              onClick={() => setShowProfileMenu((v) => !v)}
              className="text-slate-400 hover:text-white p-1.5 rounded-lg hover:bg-slate-800 transition-colors"
              aria-label="Profile settings"
            >
              <Pencil className="w-3.5 h-3.5" />
            </button>
            <button
              onClick={onClose}
              className="md:hidden text-slate-400 hover:text-white p-1 rounded-lg hover:bg-slate-800 transition-colors"
              aria-label="Close sidebar"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
          {showProfileMenu && (
            <div className="absolute top-full left-2 right-2 mt-1 bg-slate-800 border border-slate-700 rounded-xl shadow-2xl p-2 space-y-1 z-50 max-h-[70vh] overflow-y-auto">
              {/* Presence status selector (Online/Offline is automatic, DND is manual) */}
              <div className="space-y-1.5 pb-2 border-b border-slate-700">
                <div className="flex items-center justify-between px-2">
                  <p className="text-[10px] font-semibold text-slate-500 uppercase tracking-wider">Status</p>
                  <span className="text-[10px] text-slate-500">Auto Online/Offline</span>
                </div>
                {(() => {
                  const dndActive = isDnd ?? status === 'dnd';
                  return (
                    <button
                      type="button"
                      aria-pressed={dndActive}
                      onClick={onToggleDnd}
                      className={`w-full flex items-center gap-2 px-2 py-1.5 rounded-lg transition-colors ${
                        dndActive ? 'bg-amber-500/20 border border-amber-500/40' : 'hover:bg-slate-700/60'
                      }`}
                    >
                      <span className="w-2.5 h-2.5 rounded-full bg-amber-500 shrink-0" />
                      <BellOff className="w-3.5 h-3.5 text-amber-400 shrink-0" />
                      <span className="text-sm text-slate-200">Do Not Disturb</span>
                      {dndActive ? (
                        <Check className="w-3.5 h-3.5 text-amber-400 ml-auto shrink-0" />
                      ) : (
                        <span className="text-[10px] text-slate-500 ml-auto shrink-0">Off</span>
                      )}
                    </button>
                  );
                })()}
              </div>

              {/* Change username */}
              {editingUsername ? (
                <form onSubmit={handleUsernameSubmit} className="space-y-2 py-1">
                  <input
                    type="text"
                    value={newUsername}
                    onChange={(e) => setNewUsername(e.target.value)}
                    placeholder="New username"
                    maxLength={30}
                    autoFocus
                    className="w-full px-3 py-2 bg-slate-900 border border-slate-700 rounded-lg text-white placeholder-slate-500 text-sm focus:outline-none focus:ring-2 focus:ring-sky-500/50"
                  />
                  {usernameError && (
                    <p className="text-[11px] text-rose-400">{usernameError}</p>
                  )}
                  <div className="flex gap-2">
                    <button
                      type="submit"
                      disabled={!newUsername.trim() || usernameBusy}
                      className="flex-1 text-xs bg-sky-500 hover:bg-sky-400 text-white py-1.5 rounded-md font-medium disabled:opacity-50 flex items-center justify-center gap-1"
                    >
                      {usernameBusy && <Loader2 className="w-3 h-3 animate-spin" />}
                      Save
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setEditingUsername(false);
                        setNewUsername('');
                        setUsernameError(null);
                      }}
                      className="flex-1 text-xs bg-slate-700 hover:bg-slate-600 text-slate-200 py-1.5 rounded-md font-medium"
                    >
                      Cancel
                    </button>
                  </div>
                </form>
              ) : (
                <button
                  onClick={() => {
                    setEditingUsername(true);
                    setNewUsername(profile.username);
                  }}
                  className="w-full flex items-center gap-2 px-2 py-2 rounded-lg hover:bg-slate-700 text-left transition-colors"
                >
                  <Pencil className="w-3.5 h-3.5 text-sky-400" />
                  <span className="text-sm text-slate-200">Change username</span>
                </button>
              )}

              {/* Change display name */}
              {editingDisplayName ? (
                <form onSubmit={handleDisplayNameSubmit} className="space-y-2 py-1">
                  <input
                    type="text"
                    value={newDisplayName}
                    onChange={(e) => setNewDisplayName(e.target.value)}
                    placeholder="Display name (or leave blank to use username)"
                    maxLength={30}
                    autoFocus
                    className="w-full px-3 py-2 bg-slate-900 border border-slate-700 rounded-lg text-white placeholder-slate-500 text-sm focus:outline-none focus:ring-2 focus:ring-sky-500/50"
                  />
                  {displayNameError && (
                    <p className="text-[11px] text-rose-400">{displayNameError}</p>
                  )}
                  <div className="flex gap-2">
                    <button
                      type="submit"
                      disabled={displayNameBusy}
                      className="flex-1 text-xs bg-sky-500 hover:bg-sky-400 text-white py-1.5 rounded-md font-medium disabled:opacity-50 flex items-center justify-center gap-1"
                    >
                      {displayNameBusy && <Loader2 className="w-3 h-3 animate-spin" />}
                      Save
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setEditingDisplayName(false);
                        setDisplayNameError(null);
                      }}
                      className="flex-1 text-xs bg-slate-700 hover:bg-slate-600 text-slate-200 py-1.5 rounded-md font-medium"
                    >
                      Cancel
                    </button>
                  </div>
                </form>
              ) : (
                <button
                  onClick={() => {
                    setEditingDisplayName(true);
                    setNewDisplayName(profile.display_name || '');
                  }}
                  className="w-full flex items-center gap-2 px-2 py-2 rounded-lg hover:bg-slate-700 text-left transition-colors"
                >
                  <UserCircle className="w-3.5 h-3.5 text-emerald-400" />
                  <span className="text-sm text-slate-200">Display name</span>
                  <span className="text-[10px] text-slate-500 ml-auto truncate max-w-[80px]">
                    {profile.display_name || 'Not set'}
                  </span>
                </button>
              )}

              {/* Change password */}
              {editingPassword ? (
                <form onSubmit={handlePasswordSubmit} className="space-y-2 py-1">
                  <input
                    type="password"
                    value={newPassword}
                    onChange={(e) => setNewPassword(e.target.value)}
                    placeholder="New password (6+ chars)"
                    minLength={6}
                    autoFocus
                    className="w-full px-3 py-2 bg-slate-900 border border-slate-700 rounded-lg text-white placeholder-slate-500 text-sm focus:outline-none focus:ring-2 focus:ring-sky-500/50"
                  />
                  <input
                    type="password"
                    value={confirmPassword}
                    onChange={(e) => setConfirmPassword(e.target.value)}
                    placeholder="Confirm new password"
                    minLength={6}
                    className="w-full px-3 py-2 bg-slate-900 border border-slate-700 rounded-lg text-white placeholder-slate-500 text-sm focus:outline-none focus:ring-2 focus:ring-sky-500/50"
                  />
                  {newPassword.length > 0 && confirmPassword.length > 0 && newPassword !== confirmPassword && (
                    <p className="text-[11px] text-rose-400">Passwords don't match</p>
                  )}
                  {passwordError && (
                    <p className="text-[11px] text-rose-400">{passwordError}</p>
                  )}
                  {passwordSuccess && (
                    <p className="text-[11px] text-emerald-400">Password changed successfully!</p>
                  )}
                  <div className="flex gap-2">
                    <button
                      type="submit"
                      disabled={newPassword.length < 6 || newPassword !== confirmPassword || passwordBusy}
                      className="flex-1 text-xs bg-sky-500 hover:bg-sky-400 text-white py-1.5 rounded-md font-medium disabled:opacity-50 flex items-center justify-center gap-1"
                    >
                      {passwordBusy && <Loader2 className="w-3 h-3 animate-spin" />}
                      Save
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setEditingPassword(false);
                        setNewPassword('');
                        setConfirmPassword('');
                        setPasswordError(null);
                      }}
                      className="flex-1 text-xs bg-slate-700 hover:bg-slate-600 text-slate-200 py-1.5 rounded-md font-medium"
                    >
                      Cancel
                    </button>
                  </div>
                </form>
              ) : (
                <button
                  onClick={() => setEditingPassword(true)}
                  className="w-full flex items-center gap-2 px-2 py-2 rounded-lg hover:bg-slate-700 text-left transition-colors"
                >
                  <KeyRound className="w-3.5 h-3.5 text-amber-400" />
                  <span className="text-sm text-slate-200">Change password</span>
                </button>
              )}

              {/* Sound toggle */}
              <div className="border-t border-slate-700 pt-1">
                <button
                  onClick={onToggleSound}
                  className="w-full flex items-center justify-between px-2 py-2 rounded-lg hover:bg-slate-700 transition-colors"
                >
                  <span className="flex items-center gap-2">
                    {soundEnabled ? (
                      <Volume2 className="w-3.5 h-3.5 text-emerald-400" />
                    ) : (
                      <VolumeX className="w-3.5 h-3.5 text-slate-500" />
                    )}
                    <span className="text-sm text-slate-200">Notification sound</span>
                  </span>
                  <span
                    className={`w-9 h-5 rounded-full transition-colors relative ${
                      soundEnabled ? 'bg-emerald-500' : 'bg-slate-600'
                    }`}
                  >
                    <span
                      className={`absolute top-0.5 w-4 h-4 rounded-full bg-white transition-transform ${
                        soundEnabled ? 'translate-x-4' : 'translate-x-0.5'
                      }`}
                    />
                  </span>
                </button>
              </div>
            </div>
          )}
        </div>

        {invites.filter((inv) => inv.room).length > 0 && (
          <div className="px-3 py-2 border-b border-slate-800 space-y-2">
            <p className="text-[11px] font-semibold text-sky-400 uppercase tracking-wider px-1">
              Invitations
            </p>
            {invites.filter((inv) => inv.room).map((inv) => (
              <div
                key={inv.id}
                className="bg-sky-500/10 border border-sky-500/20 rounded-lg p-2.5"
              >
                <p className="text-xs text-slate-200">
                  Invited to{' '}
                  <span className="font-semibold text-white">{inv.room!.name}</span>
                </p>
                <div className="flex gap-1.5 mt-2">
                  <button
                    onClick={() => onAcceptInvite(inv.id)}
                    className="flex-1 text-xs bg-sky-500 hover:bg-sky-400 text-white py-1.5 rounded-md font-medium transition-colors"
                  >
                    Accept
                  </button>
                  <button
                    onClick={() => onDeclineInvite(inv.id)}
                    className="flex-1 text-xs bg-slate-700 hover:bg-slate-600 text-slate-200 py-1.5 rounded-md font-medium transition-colors"
                  >
                    Decline
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}

        <div className="px-3 py-2 flex gap-1.5 border-b border-slate-800">
          <button
            onClick={() => setMode(mode === 'create' ? 'none' : 'create')}
            className={`flex-1 inline-flex items-center justify-center gap-1.5 text-xs py-2 rounded-lg font-medium transition-colors ${
              mode === 'create'
                ? 'bg-sky-500 text-white'
                : 'bg-slate-800 text-slate-300 hover:bg-slate-700'
            }`}
          >
            <Plus className="w-3.5 h-3.5" />
            Create
          </button>
          <button
            onClick={() => setMode(mode === 'join' ? 'none' : 'join')}
            className={`flex-1 inline-flex items-center justify-center gap-1.5 text-xs py-2 rounded-lg font-medium transition-colors ${
              mode === 'join'
                ? 'bg-emerald-500 text-white'
                : 'bg-slate-800 text-slate-300 hover:bg-slate-700'
            }`}
          >
            <KeyRound className="w-3.5 h-3.5" />
            Join
          </button>
        </div>

        {mode === 'create' && (
          <form onSubmit={handleCreate} className="px-3 py-3 border-b border-slate-800 space-y-2.5">
            <input
              type="text"
              value={roomName}
              onChange={(e) => setRoomName(e.target.value)}
              placeholder="Room name"
              maxLength={40}
              autoFocus
              className="w-full px-3 py-2 bg-slate-800 border border-slate-700 rounded-lg text-white placeholder-slate-500 text-sm focus:outline-none focus:ring-2 focus:ring-sky-500/50"
            />
            {isOwnerUser && (
              <label className="flex items-center gap-2 text-xs text-slate-300 cursor-pointer select-none">
                <input
                  type="checkbox"
                  checked={isPublic}
                  onChange={(e) => setIsPublic(e.target.checked)}
                  className="w-4 h-4 rounded accent-sky-500"
                />
                Open to everyone (no code needed)
              </label>
            )}
            <button
              type="submit"
              disabled={!roomName.trim() || busy}
              className="w-full py-2 rounded-lg bg-gradient-to-r from-sky-500 to-emerald-500 text-white text-sm font-medium disabled:opacity-50 flex items-center justify-center gap-1.5"
            >
              {busy && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
              Create Room
            </button>
          </form>
        )}

        {mode === 'join' && (
          <form onSubmit={handleJoin} className="px-3 py-3 border-b border-slate-800 space-y-2.5">
            <input
              type="text"
              value={joinCode}
              onChange={(e) => setJoinCode(e.target.value.toUpperCase())}
              placeholder="Enter 6-char code"
              maxLength={6}
              autoFocus
              className="w-full px-3 py-2 bg-slate-800 border border-slate-700 rounded-lg text-white placeholder-slate-500 text-sm font-mono tracking-wider focus:outline-none focus:ring-2 focus:ring-emerald-500/50 uppercase"
            />
            <button
              type="submit"
              disabled={!joinCode.trim() || busy}
              className="w-full py-2 rounded-lg bg-emerald-500 hover:bg-emerald-400 text-white text-sm font-medium disabled:opacity-50 flex items-center justify-center gap-1.5"
            >
              {busy && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
              Join Room
            </button>
          </form>
        )}

        <div className="flex-1 overflow-y-auto py-2 px-2">
          {/* DM section */}
          {dmRooms.length > 0 && (
            <>
              <p className="text-[11px] font-semibold text-slate-500 uppercase tracking-wider px-2 mb-1">
                Direct Messages
              </p>
              <ul className="space-y-0.5 mb-3">
                {dmRooms.map((room) => {
                  const isActive = activeRoom?.id === room.id;
                  const otherId =
                    room.dm_participant_a === profile.id
                      ? room.dm_participant_b
                      : room.dm_participant_a;
                  const peerProfile = otherId ? dmProfiles[otherId] : null;
                  return (
                    <li key={room.id}>
                      <div
                        className={`group relative w-full flex items-center gap-2.5 px-2.5 py-2 rounded-lg transition-colors text-left ${
                          isActive
                            ? 'bg-slate-800 text-white'
                            : 'text-slate-300 hover:bg-slate-800/60'
                        }`}
                      >
                        <button
                          onClick={() => {
                            onSelectRoom(room);
                            onClose();
                          }}
                          className="flex items-center gap-2.5 flex-1 min-w-0"
                        >
                          <Avatar
                            username={room.name}
                            avatarUrl={getDmAvatar(room)}
                            size={24}
                          />
                          <span className="text-sm truncate flex-1 text-left">{room.name}</span>
                        </button>
                        {unread[room.id] > 0 && (
                          <span className="shrink-0 min-w-[18px] h-[18px] px-1 rounded-full bg-sky-500 text-white text-[10px] font-bold flex items-center justify-center">
                            {unread[room.id] > 99 ? '99+' : unread[room.id]}
                          </span>
                        )}
                        <button
                          onClick={() => {
                            if (otherId) {
                              onStartCall(
                                room.id,
                                otherId,
                                peerProfile?.display_name || peerProfile?.username || room.name,
                                peerProfile?.avatar_url ?? null,
                              );
                            }
                          }}
                          className="shrink-0 w-8 h-8 rounded-full bg-slate-700 hover:bg-emerald-500 text-slate-300 hover:text-white flex items-center justify-center opacity-0 group-hover:opacity-100 transition-all"
                          aria-label={`Call ${room.name}`}
                        >
                          <Phone className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </li>
                  );
                })}
              </ul>
            </>
          )}

          {/* Regular rooms section */}
          <p className="text-[11px] font-semibold text-slate-500 uppercase tracking-wider px-2 mb-1">
            Your Rooms
          </p>
          <ul className="space-y-0.5">
            {regularRooms.map((room) => {
              const isActive = activeRoom?.id === room.id;
              const owns = room.owner_id === profile.id;
              return (
                <li key={room.id}>
                  <button
                    onClick={() => {
                      onSelectRoom(room);
                      onClose();
                    }}
                    className={`w-full flex items-center gap-2.5 px-2.5 py-2 rounded-lg transition-colors text-left ${
                      isActive
                        ? 'bg-slate-800 text-white'
                        : 'text-slate-300 hover:bg-slate-800/60'
                    }`}
                  >
                    {room.is_public ? (
                      <Globe className="w-4 h-4 shrink-0 text-emerald-400" />
                    ) : (
                      <Hash className="w-4 h-4 shrink-0 text-slate-500" />
                    )}
                    <span className="text-sm truncate flex-1">{room.name}</span>
                    {owns && !room.is_public && (
                      <Lock className="w-3 h-3 text-slate-500 shrink-0" />
                    )}
                    {unread[room.id] > 0 && (
                      <span className={`shrink-0 min-w-[18px] h-[18px] px-1 rounded-full text-[10px] font-bold flex items-center justify-center ${
                        isActive ? 'bg-sky-500 text-white' : 'bg-sky-500/80 text-white'
                      }`}>
                        {unread[room.id] > 99 ? '99+' : unread[room.id]}
                      </span>
                    )}
                  </button>
                </li>
              );
            })}
            {regularRooms.length === 0 && (
              <li className="text-slate-500 text-xs px-2.5 py-2">No rooms yet</li>
            )}
          </ul>
        </div>

        {activeRoom && !isDMRoom(activeRoom) && (
          <div className="border-t border-slate-800 px-3 py-3 space-y-2">
            <div className="flex items-center gap-2 text-xs">
              <span className="text-slate-400">Code:</span>
              <code className="font-mono text-sm text-white bg-slate-800 px-2 py-0.5 rounded">
                {activeRoom.join_code}
              </code>
              {!activeRoom.is_public && (
                <button
                  onClick={copyCode}
                  className="text-slate-400 hover:text-white p-1 rounded hover:bg-slate-800 transition-colors"
                  aria-label="Copy code"
                >
                  {copied ? (
                    <Check className="w-3.5 h-3.5 text-emerald-400" />
                  ) : (
                    <Copy className="w-3.5 h-3.5" />
                  )}
                </button>
              )}
            </div>
            {(isOwner || activeRoom.is_public) && (
              <div className="relative" ref={inviteBoxRef}>
                <button
                  onClick={() => setShowInvite((v) => !v)}
                  className="w-full inline-flex items-center justify-center gap-1.5 text-xs py-2 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-200 font-medium transition-colors"
                >
                  <UserPlus className="w-3.5 h-3.5" />
                  Invite People
                </button>
                {showInvite && (
                  <div className="absolute bottom-full mb-2 left-0 right-0 bg-slate-800 border border-slate-700 rounded-xl shadow-2xl p-2 space-y-2 z-50">
                    <input
                      type="text"
                      value={inviteSearch}
                      onChange={(e) => setInviteSearch(e.target.value)}
                      placeholder="Search by username..."
                      autoFocus
                      className="w-full px-3 py-1.5 bg-slate-900 border border-slate-700 rounded-lg text-white placeholder-slate-500 text-sm focus:outline-none focus:ring-2 focus:ring-sky-500/50"
                    />
                    <ul className="max-h-48 overflow-y-auto space-y-0.5">
                      {filteredUsers.length === 0 && (
                        <li className="text-xs text-slate-500 px-2 py-1.5">No users found</li>
                      )}
                      {filteredUsers.map((u) => (
                        <li key={u.id}>
                          <button
                            onClick={() => handleInviteUser(u.id)}
                            className="w-full flex items-center gap-2 px-2 py-1.5 rounded-lg hover:bg-slate-700 text-left transition-colors"
                          >
                            <Avatar username={u.username} avatarUrl={u.avatar_url} size={20} />
                            <span className="text-sm text-slate-200 truncate">{u.username}</span>
                            <UserPlus className="w-3.5 h-3.5 text-slate-500 ml-auto" />
                          </button>
                        </li>
                      ))}
                    </ul>
                  </div>
                )}
              </div>
            )}
          </div>
        )}
      </aside>
    </>
  );
}

export function OnlineUsersPanel({
  online,
  profile,
  open,
  onClose,
  onStartDM,
}: {
  online: PresenceUser[];
  profile: Profile;
  open: boolean;
  onClose: () => void;
  onStartDM: (userId: string) => Promise<Room | null>;
}) {
  const sorted = [...online].sort((a, b) => a.joined_at - b.joined_at);

  const handleStartDM = async (username: string) => {
    if (username === profile.username) return;
    // Look up the user's profile id by username
    const { data } = await supabase
      .from('profiles')
      .select('id')
      .eq('username', username)
      .maybeSingle();
    if (data?.id) {
      await onStartDM(data.id);
      onClose();
    }
  };

  return (
    <>
      {open && (
        <div className="fixed inset-0 bg-black/50 z-30" onClick={onClose} />
      )}
      <aside
        className={`fixed md:relative z-40 md:z-auto inset-y-0 right-0 w-64 bg-slate-900/95 backdrop-blur-md border-l border-slate-800 flex flex-col transition-transform duration-300 ${
          open ? 'translate-x-0' : 'translate-x-full md:translate-x-0'
        }`}
      >
        <div className="px-4 py-3 border-b border-slate-800 flex items-center justify-between">
          <div className="flex items-center gap-2">
            <Users className="w-4 h-4 text-emerald-400" />
            <h2 className="text-white font-semibold text-sm">Online</h2>
          </div>
          <button
            onClick={onClose}
            className="md:hidden text-slate-400 hover:text-white p-1 rounded-lg hover:bg-slate-800 transition-colors"
            aria-label="Close"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
        <ul className="flex-1 overflow-y-auto p-2 space-y-1">
          {sorted.length === 0 && (
            <li className="text-slate-500 text-xs px-3 py-2">No one online</li>
          )}
          {sorted.map((u, i) => {
            const isMe = u.username === profile.username;
            return (
              <li key={i}>
                <button
                  disabled={isMe}
                  onClick={() => handleStartDM(u.username)}
                  className={`w-full flex items-center gap-2.5 px-3 py-2 rounded-lg transition-colors text-left ${
                    isMe
                      ? 'cursor-default'
                      : 'hover:bg-slate-800/60 cursor-pointer group'
                  }`}
                >
                  <span className="relative shrink-0">
                    <Avatar username={u.username} avatarUrl={u.avatar_url} size={28} />
                    <span className="absolute -bottom-0.5 -right-0.5 w-3 h-3 rounded-full bg-emerald-400 ring-2 ring-slate-900" />
                  </span>
                  <span className="text-sm text-slate-200 truncate flex-1">{u.username}</span>
                  {isMe ? (
                    <span className="text-[10px] text-slate-500">you</span>
                  ) : (
                    <MessageCircle className="w-3.5 h-3.5 text-slate-500 group-hover:text-sky-400 transition-colors shrink-0" />
                  )}
                </button>
              </li>
            );
          })}
        </ul>
        <div className="px-3 py-2 border-t border-slate-800">
          <p className="text-[11px] text-slate-500 text-center">
            Click a user to start a private chat
          </p>
        </div>
      </aside>
    </>
  );
}
