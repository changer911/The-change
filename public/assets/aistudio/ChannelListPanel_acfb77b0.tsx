import { useState, useEffect, useRef, FormEvent } from 'react';
import {
  Hash, Lock, Plus, KeyRound, Users, X, Copy, Check, UserPlus, Loader2,
  Globe, Camera, MessageCircle, BellOff, Bell, Volume2, VolumeX, Pencil, Moon,
  UserCircle, Phone, Volume, Trash2, ChevronLeft,
} from 'lucide-react';
import type { Room, RoomInviteWithRoom, Profile, PresenceUser, PresenceStatus, SubRoom } from '@/lib/types';
import type { UnreadMap } from '@/hooks/useNotifications';
import type { VoiceOccupant } from '@/hooks/useVoiceChannel';
import { displayName } from '@/lib/types';
import { supabase } from '@/lib/supabase';
import { Avatar } from '@/components/Avatar';

interface ChannelListPanelProps {
  profile: Profile;
  isOwnerUser: boolean;
  rooms: Room[];
  activeRoom: Room | null;
  subRooms: SubRoom[];
  activeSubRoomId: string | null;
  onSelectSubRoom: (id: string) => void;
  onCreateSubRoom: (name: string, type: 'text' | 'voice') => Promise<boolean>;
  onRenameSubRoom: (id: string, name: string) => Promise<boolean>;
  onDeleteSubRoom: (id: string) => Promise<boolean>;
  invites: RoomInviteWithRoom[];
  onlineUsers: PresenceUser[];
  voiceOccupancy: Record<string, VoiceOccupant[]>;
  unread: UnreadMap;
  status: PresenceStatus;
  soundEnabled: boolean;
  onChangeStatus: (status: PresenceStatus) => void;
  onToggleSound: () => void;
  onSelectRoom: (room: Room) => void;
  onBackToIcons: () => void;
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
  onOpenProfileEditor: () => void;
  open: boolean;
  onClose: () => void;
}

export function ChannelListPanel({
  profile, isOwnerUser, rooms, activeRoom, subRooms, activeSubRoomId,
  onSelectSubRoom, onCreateSubRoom, onRenameSubRoom, onDeleteSubRoom,
  invites, onlineUsers, voiceOccupancy, unread, status, soundEnabled,
  onChangeStatus, onToggleSound, onSelectRoom, onBackToIcons,
  onCreateRoom, onJoinByCode, onAcceptInvite, onDeclineInvite, onSendInvite,
  onStartDM, onUploadAvatar, onChangeUsername, onChangePassword, onChangeDisplayName,
  onStartCall, onOpenProfileEditor, open, onClose,
}: ChannelListPanelProps) {
  const [mode, setMode] = useState<'none' | 'create' | 'join'>('none');
  const [roomName, setRoomName] = useState('');
  const [isPublic, setIsPublic] = useState(false);
  const [joinCode, setJoinCode] = useState('');
  const [busy, setBusy] = useState(false);
  const [copied, setCopied] = useState(false);
  const [copiedId, setCopiedId] = useState(false);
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
  const [showCreateSub, setShowCreateSub] = useState<'text' | 'voice' | null>(null);
  const [subName, setSubName] = useState('');
  const [subBusy, setSubBusy] = useState(false);
  const [editingSubId, setEditingSubId] = useState<string | null>(null);
  const [editSubName, setEditSubName] = useState('');
  const [confirmDeleteSub, setConfirmDeleteSub] = useState<string | null>(null);
  const profileMenuRef = useRef<HTMLDivElement | null>(null);
  const inviteBoxRef = useRef<HTMLDivElement | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const isDMRoom = (room: Room) => room.dm_participant_a !== null;
  const dmRooms = rooms.filter(isDMRoom);
  const regularRooms = rooms.filter((r) => !isDMRoom(r));
  const activeIsDM = activeRoom ? isDMRoom(activeRoom) : false;
  const isOwner = activeRoom && activeRoom.owner_id === profile.id;

  useEffect(() => {
    const otherIds = dmRooms.map((room) =>
      room.dm_participant_a === profile.id ? room.dm_participant_b : room.dm_participant_a,
    ).filter(Boolean) as string[];
    if (otherIds.length === 0) {
      setDmAvatars({});
      return;
    }
    supabase
      .from('profiles')
      .select('id, username, avatar_url, display_name, status')
      .in('id', otherIds)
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
  }, [dmRooms, profile.id]);

  useEffect(() => {
    if (!showInvite) return;
    supabase
      .from('profiles')
      .select('id, username, created_at, avatar_url')
      .neq('id', profile.id)
      .order('username')
      .then(({ data }) => setAllUsers((data as Profile[]) || []));
  }, [showInvite, profile.id]);

  useEffect(() => {
    if (!showInvite) return;
    const handler = (e: MouseEvent) => {
      if (inviteBoxRef.current && !inviteBoxRef.current.contains(e.target as Node)) setShowInvite(false);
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
    if (ok) { setEditingUsername(false); setNewUsername(''); }
    else setUsernameError('That username may already be taken.');
  };

  const handlePasswordSubmit = async (e: FormEvent) => {
    e.preventDefault();
    if (newPassword.length < 6 || newPassword !== confirmPassword || passwordBusy) return;
    setPasswordBusy(true);
    setPasswordError(null);
    const ok = await onChangePassword(newPassword);
    setPasswordBusy(false);
    if (ok) {
      setEditingPassword(false); setNewPassword(''); setConfirmPassword('');
      setPasswordSuccess(true);
      setTimeout(() => setPasswordSuccess(false), 2500);
    } else setPasswordError('Could not change password.');
  };

  const handleDisplayNameSubmit = async (e: FormEvent) => {
    e.preventDefault();
    if (displayNameBusy) return;
    setDisplayNameBusy(true);
    setDisplayNameError(null);
    const ok = await onChangeDisplayName(newDisplayName.trim());
    setDisplayNameBusy(false);
    if (ok) setEditingDisplayName(false);
    else setDisplayNameError('Could not update display name.');
  };

  const resetForm = () => { setMode('none'); setRoomName(''); setJoinCode(''); setIsPublic(false); };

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

  const handleCreateSub = async (e: FormEvent) => {
    e.preventDefault();
    if (!subName.trim() || subBusy || !showCreateSub) return;
    setSubBusy(true);
    const ok = await onCreateSubRoom(subName.trim(), showCreateSub);
    setSubBusy(false);
    if (ok) { setShowCreateSub(null); setSubName(''); }
  };

  const handleRenameSub = async (id: string) => {
    if (!editSubName.trim()) return;
    await onRenameSubRoom(id, editSubName.trim());
    setEditingSubId(null);
    setEditSubName('');
  };

  const handleDeleteSub = async (id: string) => {
    await onDeleteSubRoom(id);
    setConfirmDeleteSub(null);
  };

  const filteredUsers = allUsers.filter((u) =>
    u.username.toLowerCase().includes(inviteSearch.toLowerCase()),
  );

  const getDmAvatar = (room: Room) => {
    const otherId = room.dm_participant_a === profile.id ? room.dm_participant_b : room.dm_participant_a;
    return otherId ? dmAvatars[otherId] : undefined;
  };

  const textChannels = subRooms.filter((sr) => sr.type === 'text');
  const voiceChannels = subRooms.filter((sr) => sr.type === 'voice');

  return (
    <>
      {open && (
        <div className="fixed inset-0 bg-black/50 z-30 md:hidden" onClick={onClose} />
      )}
      <aside
        className={`fixed md:relative z-40 md:z-auto inset-y-0 left-[76px] md:left-0 w-60 bg-slate-900/95 backdrop-blur-md border-r border-slate-800 flex flex-col transition-transform duration-300 ${
          open ? 'translate-x-0' : '-translate-x-full md:translate-x-0'
        }`}
      >
        {/* Profile header */}
        <div className="px-3 py-3 border-b border-slate-800 relative" ref={profileMenuRef}>
          <div className="flex items-center gap-2.5">
            <button
              onClick={onBackToIcons}
              className="md:hidden text-slate-400 hover:text-white p-1 rounded-lg hover:bg-slate-800 transition-colors shrink-0"
              aria-label="Back to rooms"
            >
              <ChevronLeft className="w-4 h-4" />
            </button>
            <div className="relative shrink-0">
              <Avatar username={profile.username} avatarUrl={profile.avatar_url} size={36} />
              <span className={`absolute -bottom-0.5 -right-0.5 w-3 h-3 rounded-full ring-2 ring-slate-900 ${
                status === 'online' ? 'bg-emerald-500' : status === 'dnd' ? 'bg-amber-500' : 'bg-slate-500'
              }`} />
              <button
                onClick={() => fileInputRef.current?.click()}
                disabled={avatarBusy}
                className="absolute -bottom-1 -right-1 w-5 h-5 rounded-full bg-sky-500 hover:bg-sky-400 text-white flex items-center justify-center transition-colors shadow-lg ring-2 ring-slate-900 disabled:opacity-50"
                aria-label="Change profile picture"
              >
                {avatarBusy ? <Loader2 className="w-3 h-3 animate-spin" /> : <Camera className="w-3 h-3" />}
              </button>
              <input ref={fileInputRef} type="file" accept="image/png,image/jpeg,image/jpg,image/webp,image/gif" onChange={handleAvatarChange} className="hidden" />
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
            <button onClick={onClose} className="md:hidden text-slate-400 hover:text-white p-1 rounded-lg hover:bg-slate-800 transition-colors" aria-label="Close">
              <X className="w-4 h-4" />
            </button>
          </div>
          {showProfileMenu && (
            <div className="absolute top-full left-2 right-2 mt-1 bg-slate-800 border border-slate-700 rounded-xl shadow-2xl p-2 space-y-1 z-50 max-h-[70vh] overflow-y-auto">
              <div className="space-y-1 pb-2 border-b border-slate-700">
                <p className="text-[10px] font-semibold text-slate-500 uppercase tracking-wider px-2">Status</p>
                {(['online', 'dnd', 'offline'] as PresenceStatus[]).map((s) => {
                  const config = {
                    online: { label: 'Online', color: 'bg-emerald-500', icon: <Bell className="w-3.5 h-3.5" /> },
                    dnd: { label: 'Do Not Disturb', color: 'bg-amber-500', icon: <BellOff className="w-3.5 h-3.5" /> },
                    offline: { label: 'Offline', color: 'bg-slate-500', icon: <Moon className="w-3.5 h-3.5" /> },
                  }[s];
                  return (
                    <button key={s} onClick={() => onChangeStatus(s)}
                      className={`w-full flex items-center gap-2 px-2 py-1.5 rounded-lg transition-colors ${status === s ? 'bg-slate-700' : 'hover:bg-slate-700/60'}`}>
                      <span className={`w-2.5 h-2.5 rounded-full ${config.color}`} />
                      <span className="text-sm text-slate-200">{config.label}</span>
                      {status === s && <Check className="w-3.5 h-3.5 text-sky-400 ml-auto" />}
                    </button>
                  );
                })}
              </div>
              {editingUsername ? (
                <form onSubmit={handleUsernameSubmit} className="space-y-2 py-1">
                  <input type="text" value={newUsername} onChange={(e) => setNewUsername(e.target.value)} placeholder="New username" maxLength={30} autoFocus
                    className="w-full px-3 py-2 bg-slate-900 border border-slate-700 rounded-lg text-white placeholder-slate-500 text-sm focus:outline-none focus:ring-2 focus:ring-sky-500/50" />
                  {usernameError && <p className="text-[11px] text-rose-400">{usernameError}</p>}
                  <div className="flex gap-2">
                    <button type="submit" disabled={!newUsername.trim() || usernameBusy}
                      className="flex-1 text-xs bg-sky-500 hover:bg-sky-400 text-white py-1.5 rounded-md font-medium disabled:opacity-50 flex items-center justify-center gap-1">
                      {usernameBusy && <Loader2 className="w-3 h-3 animate-spin" />} Save
                    </button>
                    <button type="button" onClick={() => { setEditingUsername(false); setNewUsername(''); setUsernameError(null); }}
                      className="flex-1 text-xs bg-slate-700 hover:bg-slate-600 text-slate-200 py-1.5 rounded-md font-medium">Cancel</button>
                  </div>
                </form>
              ) : (
                <button onClick={() => { setEditingUsername(true); setNewUsername(profile.username); }}
                  className="w-full flex items-center gap-2 px-2 py-2 rounded-lg hover:bg-slate-700 text-left transition-colors">
                  <Pencil className="w-3.5 h-3.5 text-sky-400" />
                  <span className="text-sm text-slate-200">Change username</span>
                </button>
              )}
              {editingDisplayName ? (
                <form onSubmit={handleDisplayNameSubmit} className="space-y-2 py-1">
                  <input type="text" value={newDisplayName} onChange={(e) => setNewDisplayName(e.target.value)} placeholder="Display name" maxLength={30} autoFocus
                    className="w-full px-3 py-2 bg-slate-900 border border-slate-700 rounded-lg text-white placeholder-slate-500 text-sm focus:outline-none focus:ring-2 focus:ring-sky-500/50" />
                  {displayNameError && <p className="text-[11px] text-rose-400">{displayNameError}</p>}
                  <div className="flex gap-2">
                    <button type="submit" disabled={displayNameBusy}
                      className="flex-1 text-xs bg-sky-500 hover:bg-sky-400 text-white py-1.5 rounded-md font-medium disabled:opacity-50 flex items-center justify-center gap-1">
                      {displayNameBusy && <Loader2 className="w-3 h-3 animate-spin" />} Save
                    </button>
                    <button type="button" onClick={() => { setEditingDisplayName(false); setDisplayNameError(null); }}
                      className="flex-1 text-xs bg-slate-700 hover:bg-slate-600 text-slate-200 py-1.5 rounded-md font-medium">Cancel</button>
                  </div>
                </form>
              ) : (
                <button onClick={() => { setEditingDisplayName(true); setNewDisplayName(profile.display_name || ''); }}
                  className="w-full flex items-center gap-2 px-2 py-2 rounded-lg hover:bg-slate-700 text-left transition-colors">
                  <UserCircle className="w-3.5 h-3.5 text-emerald-400" />
                  <span className="text-sm text-slate-200">Display name</span>
                  <span className="text-[10px] text-slate-500 ml-auto truncate max-w-[80px]">{profile.display_name || 'Not set'}</span>
                </button>
              )}
              {editingPassword ? (
                <form onSubmit={handlePasswordSubmit} className="space-y-2 py-1">
                  <input type="password" value={newPassword} onChange={(e) => setNewPassword(e.target.value)} placeholder="New password (6+ chars)" minLength={6} autoFocus
                    className="w-full px-3 py-2 bg-slate-900 border border-slate-700 rounded-lg text-white placeholder-slate-500 text-sm focus:outline-none focus:ring-2 focus:ring-sky-500/50" />
                  <input type="password" value={confirmPassword} onChange={(e) => setConfirmPassword(e.target.value)} placeholder="Confirm new password" minLength={6}
                    className="w-full px-3 py-2 bg-slate-900 border border-slate-700 rounded-lg text-white placeholder-slate-500 text-sm focus:outline-none focus:ring-2 focus:ring-sky-500/50" />
                  {newPassword.length > 0 && confirmPassword.length > 0 && newPassword !== confirmPassword && <p className="text-[11px] text-rose-400">Passwords don't match</p>}
                  {passwordError && <p className="text-[11px] text-rose-400">{passwordError}</p>}
                  {passwordSuccess && <p className="text-[11px] text-emerald-400">Password changed successfully!</p>}
                  <div className="flex gap-2">
                    <button type="submit" disabled={newPassword.length < 6 || newPassword !== confirmPassword || passwordBusy}
                      className="flex-1 text-xs bg-sky-500 hover:bg-sky-400 text-white py-1.5 rounded-md font-medium disabled:opacity-50 flex items-center justify-center gap-1">
                      {passwordBusy && <Loader2 className="w-3 h-3 animate-spin" />} Save
                    </button>
                    <button type="button" onClick={() => { setEditingPassword(false); setNewPassword(''); setConfirmPassword(''); setPasswordError(null); }}
                      className="flex-1 text-xs bg-slate-700 hover:bg-slate-600 text-slate-200 py-1.5 rounded-md font-medium">Cancel</button>
                  </div>
                </form>
              ) : (
                <button onClick={() => setEditingPassword(true)}
                  className="w-full flex items-center gap-2 px-2 py-2 rounded-lg hover:bg-slate-700 text-left transition-colors">
                  <KeyRound className="w-3.5 h-3.5 text-amber-400" />
                  <span className="text-sm text-slate-200">Change password</span>
                </button>
              )}
              <div className="border-t border-slate-700 pt-1">
                <div className="px-2 py-2">
                  <p className="text-[10px] font-semibold text-slate-500 uppercase tracking-wider mb-1">Your Login ID</p>
                  <div className="flex items-center gap-2">
                    <code className="flex-1 font-mono text-sm text-amber-400 bg-slate-900 px-2 py-1.5 rounded-lg tracking-wider text-center">{profile.login_id || 'Not set'}</code>
                    <button
                      onClick={() => { if (profile.login_id) { navigator.clipboard.writeText(profile.login_id); setCopiedId(true); setTimeout(() => setCopiedId(false), 1500); } }}
                      className="p-1.5 rounded-lg text-slate-400 hover:text-white hover:bg-slate-700 transition-colors"
                      aria-label="Copy login ID"
                    >
                      {copiedId ? <Check className="w-3.5 h-3.5 text-emerald-400" /> : <Copy className="w-3.5 h-3.5" />}
                    </button>
                  </div>
                  <p className="text-[10px] text-slate-500 mt-1">Use this ID to sign in without a username or password.</p>
                </div>
              </div>
              <div className="border-t border-slate-700 pt-1">
                <button onClick={onOpenProfileEditor}
                  className="w-full flex items-center gap-2 px-2 py-2 rounded-lg hover:bg-slate-700 text-left transition-colors">
                  <UserCircle className="w-3.5 h-3.5 text-emerald-400" />
                  <span className="text-sm text-slate-200">Customize Profile</span>
                </button>
              </div>
              <div className="border-t border-slate-700 pt-1">
                <button onClick={onToggleSound}
                  className="w-full flex items-center justify-between px-2 py-2 rounded-lg hover:bg-slate-700 transition-colors">
                  <span className="flex items-center gap-2">
                    {soundEnabled ? <Volume2 className="w-3.5 h-3.5 text-emerald-400" /> : <VolumeX className="w-3.5 h-3.5 text-slate-500" />}
                    <span className="text-sm text-slate-200">Notification sound</span>
                  </span>
                  <span className={`w-9 h-5 rounded-full transition-colors relative ${soundEnabled ? 'bg-emerald-500' : 'bg-slate-600'}`}>
                    <span className={`absolute top-0.5 w-4 h-4 rounded-full bg-white transition-transform ${soundEnabled ? 'translate-x-4' : 'translate-x-0.5'}`} />
                  </span>
                </button>
              </div>
            </div>
          )}
        </div>

        {/* Invitations */}
        {invites.filter((inv) => inv.room).length > 0 && (
          <div className="px-3 py-2 border-b border-slate-800 space-y-2">
            <p className="text-[11px] font-semibold text-sky-400 uppercase tracking-wider px-1">Invitations</p>
            {invites.filter((inv) => inv.room).map((inv) => (
              <div key={inv.id} className="bg-sky-500/10 border border-sky-500/20 rounded-lg p-2.5">
                <p className="text-xs text-slate-200">Invited to <span className="font-semibold text-white">{inv.room!.name}</span></p>
                <div className="flex gap-1.5 mt-2">
                  <button onClick={() => onAcceptInvite(inv.id)} className="flex-1 text-xs bg-sky-500 hover:bg-sky-400 text-white py-1.5 rounded-md font-medium transition-colors">Accept</button>
                  <button onClick={() => onDeclineInvite(inv.id)} className="flex-1 text-xs bg-slate-700 hover:bg-slate-600 text-slate-200 py-1.5 rounded-md font-medium transition-colors">Decline</button>
                </div>
              </div>
            ))}
          </div>
        )}

        {/* Create/Join buttons */}
        <div className="px-3 py-2 flex gap-1.5 border-b border-slate-800">
          <button onClick={() => setMode(mode === 'create' ? 'none' : 'create')}
            className={`flex-1 inline-flex items-center justify-center gap-1.5 text-xs py-2 rounded-lg font-medium transition-colors ${mode === 'create' ? 'bg-sky-500 text-white' : 'bg-slate-800 text-slate-300 hover:bg-slate-700'}`}>
            <Plus className="w-3.5 h-3.5" /> Create
          </button>
          <button onClick={() => setMode(mode === 'join' ? 'none' : 'join')}
            className={`flex-1 inline-flex items-center justify-center gap-1.5 text-xs py-2 rounded-lg font-medium transition-colors ${mode === 'join' ? 'bg-emerald-500 text-white' : 'bg-slate-800 text-slate-300 hover:bg-slate-700'}`}>
            <KeyRound className="w-3.5 h-3.5" /> Join
          </button>
        </div>

        {mode === 'create' && (
          <form onSubmit={handleCreate} className="px-3 py-3 border-b border-slate-800 space-y-2.5">
            <input type="text" value={roomName} onChange={(e) => setRoomName(e.target.value)} placeholder="Server name" maxLength={40} autoFocus
              className="w-full px-3 py-2 bg-slate-800 border border-slate-700 rounded-lg text-white placeholder-slate-500 text-sm focus:outline-none focus:ring-2 focus:ring-sky-500/50" />
            {isOwnerUser && (
              <label className="flex items-center gap-2 text-xs text-slate-300 cursor-pointer select-none">
                <input type="checkbox" checked={isPublic} onChange={(e) => setIsPublic(e.target.checked)} className="w-4 h-4 rounded accent-sky-500" />
                Open to everyone (no code needed)
              </label>
            )}
            <button type="submit" disabled={!roomName.trim() || busy}
              className="w-full py-2 rounded-lg bg-gradient-to-r from-sky-500 to-emerald-500 text-white text-sm font-medium disabled:opacity-50 flex items-center justify-center gap-1.5">
              {busy && <Loader2 className="w-3.5 h-3.5 animate-spin" />} Create Server
            </button>
          </form>
        )}

        {mode === 'join' && (
          <form onSubmit={handleJoin} className="px-3 py-3 border-b border-slate-800 space-y-2.5">
            <input type="text" value={joinCode} onChange={(e) => setJoinCode(e.target.value.toUpperCase())} placeholder="Enter 6-char code" maxLength={6} autoFocus
              className="w-full px-3 py-2 bg-slate-800 border border-slate-700 rounded-lg text-white placeholder-slate-500 text-sm font-mono tracking-wider focus:outline-none focus:ring-2 focus:ring-emerald-500/50 uppercase" />
            <button type="submit" disabled={!joinCode.trim() || busy}
              className="w-full py-2 rounded-lg bg-emerald-500 hover:bg-emerald-400 text-white text-sm font-medium disabled:opacity-50 flex items-center justify-center gap-1.5">
              {busy && <Loader2 className="w-3.5 h-3.5 animate-spin" />} Join Server
            </button>
          </form>
        )}

        {/* Main content area */}
        <div className="flex-1 overflow-y-auto py-2 px-2">
          {/* When a regular room is active, show channels */}
          {activeRoom && !activeIsDM && (
            <div className="space-y-3">
              {/* Room name header */}
              <div className="px-1 pb-2 border-b border-slate-800">
                <div className="flex items-center gap-2">
                  {activeRoom.is_public ? <Globe className="w-4 h-4 text-emerald-400" /> : <Hash className="w-4 h-4 text-slate-500" />}
                  <span className="text-white font-semibold text-sm truncate">{activeRoom.name}</span>
                  {!activeRoom.is_public && <Lock className="w-3 h-3 text-slate-500 shrink-0" />}
                </div>
              </div>

              {/* Text channels */}
              <div>
                <div className="flex items-center justify-between px-1 mb-1">
                  <p className="text-[11px] font-semibold text-slate-500 uppercase tracking-wider">Text Channels</p>
                  {isOwner && (
                    <button onClick={() => setShowCreateSub('text')} className="text-slate-500 hover:text-sky-400 transition-colors" aria-label="Add text channel">
                      <Plus className="w-3.5 h-3.5" />
                    </button>
                  )}
                </div>
                {showCreateSub === 'text' && (
                  <form onSubmit={handleCreateSub} className="px-1 mb-2 space-y-1.5">
                    <input type="text" value={subName} onChange={(e) => setSubName(e.target.value)} placeholder="Channel name" maxLength={40} autoFocus
                      className="w-full px-2.5 py-1.5 bg-slate-800 border border-slate-700 rounded-lg text-white placeholder-slate-500 text-xs focus:outline-none focus:ring-2 focus:ring-sky-500/50" />
                    <div className="flex gap-1.5">
                      <button type="submit" disabled={!subName.trim() || subBusy}
                        className="flex-1 text-xs bg-sky-500 hover:bg-sky-400 text-white py-1 rounded-md font-medium disabled:opacity-50 flex items-center justify-center gap-1">
                        {subBusy && <Loader2 className="w-3 h-3 animate-spin" />} Create
                      </button>
                      <button type="button" onClick={() => { setShowCreateSub(null); setSubName(''); }}
                        className="text-xs bg-slate-700 hover:bg-slate-600 text-slate-200 py-1 px-2 rounded-md">Cancel</button>
                    </div>
                  </form>
                )}
                <ul className="space-y-0.5">
                  {textChannels.map((sr) => {
                    const isActive = activeSubRoomId === sr.id;
                    return (
                      <li key={sr.id} className="group relative">
                        {editingSubId === sr.id ? (
                          <div className="flex items-center gap-1 px-1">
                            <input type="text" value={editSubName} onChange={(e) => setEditSubName(e.target.value)} autoFocus maxLength={40}
                              onKeyDown={(e) => { if (e.key === 'Enter') handleRenameSub(sr.id); if (e.key === 'Escape') { setEditingSubId(null); setEditSubName(''); } }}
                              className="flex-1 px-2 py-1 bg-slate-800 border border-sky-500/50 rounded text-white text-xs focus:outline-none" />
                            <button onClick={() => handleRenameSub(sr.id)} className="text-sky-400 hover:text-sky-300 p-0.5"><Check className="w-3.5 h-3.5" /></button>
                            <button onClick={() => { setEditingSubId(null); setEditSubName(''); }} className="text-slate-400 hover:text-white p-0.5"><X className="w-3.5 h-3.5" /></button>
                          </div>
                        ) : confirmDeleteSub === sr.id ? (
                          <div className="flex items-center gap-1 px-1 py-1 bg-slate-800 rounded-lg">
                            <span className="text-[11px] text-slate-300 flex-1">Delete?</span>
                            <button onClick={() => handleDeleteSub(sr.id)} className="text-xs text-red-400 hover:text-red-300 px-1.5 py-0.5 rounded hover:bg-red-500/10">Yes</button>
                            <button onClick={() => setConfirmDeleteSub(null)} className="text-xs text-slate-400 hover:text-white px-1.5 py-0.5 rounded hover:bg-slate-700">No</button>
                          </div>
                        ) : (
                          <button onClick={() => onSelectSubRoom(sr.id)}
                            className={`w-full flex items-center gap-2 px-2 py-1.5 rounded-lg transition-colors text-left ${isActive ? 'bg-slate-800 text-white' : 'text-slate-400 hover:bg-slate-800/60 hover:text-slate-200'}`}>
                            <Hash className="w-3.5 h-3.5 shrink-0 opacity-60" />
                            <span className="text-sm truncate flex-1">{sr.name}</span>
                          </button>
                        )}
                        {isOwner && editingSubId !== sr.id && confirmDeleteSub !== sr.id && (
                          <div className="absolute right-1 top-1/2 -translate-y-1/2 flex items-center gap-0.5 opacity-0 group-hover:opacity-100 transition-opacity">
                            <button onClick={() => { setEditingSubId(sr.id); setEditSubName(sr.name); }} className="p-1 rounded text-slate-500 hover:text-sky-400 hover:bg-slate-700"><Pencil className="w-3 h-3" /></button>
                            <button onClick={() => setConfirmDeleteSub(sr.id)} className="p-1 rounded text-slate-500 hover:text-red-400 hover:bg-slate-700"><Trash2 className="w-3 h-3" /></button>
                          </div>
                        )}
                      </li>
                    );
                  })}
                  {textChannels.length === 0 && <li className="text-slate-500 text-xs px-2 py-1">No text channels</li>}
                </ul>
              </div>

              {/* Voice channels */}
              <div>
                <div className="flex items-center justify-between px-1 mb-1">
                  <p className="text-[11px] font-semibold text-slate-500 uppercase tracking-wider">Voice Channels</p>
                  {isOwner && (
                    <button onClick={() => setShowCreateSub('voice')} className="text-slate-500 hover:text-sky-400 transition-colors" aria-label="Add voice channel">
                      <Plus className="w-3.5 h-3.5" />
                    </button>
                  )}
                </div>
                {showCreateSub === 'voice' && (
                  <form onSubmit={handleCreateSub} className="px-1 mb-2 space-y-1.5">
                    <input type="text" value={subName} onChange={(e) => setSubName(e.target.value)} placeholder="Voice channel name" maxLength={40} autoFocus
                      className="w-full px-2.5 py-1.5 bg-slate-800 border border-slate-700 rounded-lg text-white placeholder-slate-500 text-xs focus:outline-none focus:ring-2 focus:ring-sky-500/50" />
                    <div className="flex gap-1.5">
                      <button type="submit" disabled={!subName.trim() || subBusy}
                        className="flex-1 text-xs bg-sky-500 hover:bg-sky-400 text-white py-1 rounded-md font-medium disabled:opacity-50 flex items-center justify-center gap-1">
                        {subBusy && <Loader2 className="w-3 h-3 animate-spin" />} Create
                      </button>
                      <button type="button" onClick={() => { setShowCreateSub(null); setSubName(''); }}
                        className="text-xs bg-slate-700 hover:bg-slate-600 text-slate-200 py-1 px-2 rounded-md">Cancel</button>
                    </div>
                  </form>
                )}
                <ul className="space-y-0.5">
                  {voiceChannels.map((sr) => {
                    const isActive = activeSubRoomId === sr.id;
                    return (
                      <li key={sr.id} className="group relative">
                        {confirmDeleteSub === sr.id ? (
                          <div className="flex items-center gap-1 px-1 py-1 bg-slate-800 rounded-lg">
                            <span className="text-[11px] text-slate-300 flex-1">Delete?</span>
                            <button onClick={() => handleDeleteSub(sr.id)} className="text-xs text-red-400 hover:text-red-300 px-1.5 py-0.5 rounded hover:bg-red-500/10">Yes</button>
                            <button onClick={() => setConfirmDeleteSub(null)} className="text-xs text-slate-400 hover:text-white px-1.5 py-0.5 rounded hover:bg-slate-700">No</button>
                          </div>
                        ) : (
                          <button onClick={() => onSelectSubRoom(sr.id)}
                            className={`w-full flex items-center gap-2 px-2 py-1.5 rounded-lg transition-colors text-left ${isActive ? 'bg-slate-800 text-white' : 'text-slate-400 hover:bg-slate-800/60 hover:text-slate-200'}`}>
                            <Volume className="w-3.5 h-3.5 shrink-0 opacity-60" />
                            <span className="text-sm truncate flex-1">{sr.name}</span>
                          </button>
                        )}
                        {(voiceOccupancy[sr.id] ?? []).length > 0 && (
                          <ul className="ml-7 mt-0.5 mb-1 space-y-0.5">
                            {(voiceOccupancy[sr.id] ?? []).map((u) => (
                              <li key={u.userId} className="flex items-center gap-1.5 min-w-0 text-[11px] text-slate-400">
                                <Avatar username={u.username} avatarUrl={u.avatarUrl} size={16} />
                                <span className="truncate">{u.username}</span>
                              </li>
                            ))}
                          </ul>
                        )}
                        {isOwner && confirmDeleteSub !== sr.id && (
                          <div className="absolute right-1 top-1/2 -translate-y-1/2 flex items-center gap-0.5 opacity-0 group-hover:opacity-100 transition-opacity">
                            <button onClick={() => setConfirmDeleteSub(sr.id)} className="p-1 rounded text-slate-500 hover:text-red-400 hover:bg-slate-700"><Trash2 className="w-3 h-3" /></button>
                          </div>
                        )}
                      </li>
                    );
                  })}
                  {voiceChannels.length === 0 && <li className="text-slate-500 text-xs px-2 py-1">No voice channels</li>}
                </ul>
              </div>
            </div>
          )}

          {/* DM list - always visible when no regular room is active, or when in a DM */}
          {(!activeRoom || activeIsDM) && (
            <>
              {dmRooms.length > 0 && (
                <>
                  <p className="text-[11px] font-semibold text-slate-500 uppercase tracking-wider px-2 mb-1">Direct Messages</p>
                  <ul className="space-y-0.5 mb-3">
                    {dmRooms.map((room) => {
                      const isActive = activeRoom?.id === room.id;
                      const otherId = room.dm_participant_a === profile.id ? room.dm_participant_b : room.dm_participant_a;
                      const peerProfile = otherId ? dmProfiles[otherId] : null;
                      return (
                        <li key={room.id}>
                          <div className={`group relative w-full flex items-center gap-2.5 px-2.5 py-2 rounded-lg transition-colors text-left ${isActive ? 'bg-slate-800 text-white' : 'text-slate-300 hover:bg-slate-800/60'}`}>
                            <button onClick={() => { onSelectRoom(room); onClose(); }} className="flex items-center gap-2.5 flex-1 min-w-0">
                              <Avatar username={room.name} avatarUrl={getDmAvatar(room)} size={24} />
                              <span className="text-sm truncate flex-1 text-left">{room.name}</span>
                            </button>
                            {unread[room.id] > 0 && (
                              <span className="shrink-0 min-w-[18px] h-[18px] px-1 rounded-full bg-sky-500 text-white text-[10px] font-bold flex items-center justify-center">
                                {unread[room.id] > 99 ? '99+' : unread[room.id]}
                              </span>
                            )}
                            <button onClick={() => { if (otherId) onStartCall(room.id, otherId, peerProfile?.display_name || peerProfile?.username || room.name, peerProfile?.avatar_url ?? null); }}
                              className="shrink-0 w-8 h-8 rounded-full bg-slate-700 hover:bg-emerald-500 text-slate-300 hover:text-white flex items-center justify-center opacity-0 group-hover:opacity-100 transition-all"
                              aria-label={`Call ${room.name}`}>
                              <Phone className="w-3.5 h-3.5" />
                            </button>
                          </div>
                        </li>
                      );
                    })}
                  </ul>
                </>
              )}

              <p className="text-[11px] font-semibold text-slate-500 uppercase tracking-wider px-2 mb-1">Your Servers</p>
              <ul className="space-y-0.5">
                {regularRooms.map((room) => {
                  const isActive = activeRoom?.id === room.id;
                  const owns = room.owner_id === profile.id;
                  return (
                    <li key={room.id}>
                      <button onClick={() => { onSelectRoom(room); onClose(); }}
                        className={`w-full flex items-center gap-2.5 px-2.5 py-2 rounded-lg transition-colors text-left ${isActive ? 'bg-slate-800 text-white' : 'text-slate-300 hover:bg-slate-800/60'}`}>
                        {room.is_public ? <Globe className="w-4 h-4 shrink-0 text-emerald-400" /> : <Hash className="w-4 h-4 shrink-0 text-slate-500" />}
                        <span className="text-sm truncate flex-1">{room.name}</span>
                        {owns && !room.is_public && <Lock className="w-3 h-3 text-slate-500 shrink-0" />}
                        {unread[room.id] > 0 && (
                          <span className="shrink-0 min-w-[18px] h-[18px] px-1 rounded-full bg-sky-500 text-white text-[10px] font-bold flex items-center justify-center">
                            {unread[room.id] > 99 ? '99+' : unread[room.id]}
                          </span>
                        )}
                      </button>
                    </li>
                  );
                })}
                {regularRooms.length === 0 && <li className="text-slate-500 text-xs px-2.5 py-2">No servers yet</li>}
              </ul>
            </>
          )}
        </div>

        {/* Room code/invite footer */}
        {activeRoom && !activeIsDM && (
          <div className="border-t border-slate-800 px-3 py-3 space-y-2">
            <div className="flex items-center gap-2 text-xs">
              <span className="text-slate-400">Code:</span>
              <code className="font-mono text-sm text-white bg-slate-800 px-2 py-0.5 rounded">{activeRoom.join_code}</code>
              {!activeRoom.is_public && (
                <button onClick={copyCode} className="text-slate-400 hover:text-white p-1 rounded hover:bg-slate-800 transition-colors" aria-label="Copy code">
                  {copied ? <Check className="w-3.5 h-3.5 text-emerald-400" /> : <Copy className="w-3.5 h-3.5" />}
                </button>
              )}
            </div>
            {(isOwner || activeRoom.is_public) && (
              <div className="relative" ref={inviteBoxRef}>
                <button onClick={() => setShowInvite((v) => !v)}
                  className="w-full inline-flex items-center justify-center gap-1.5 text-xs py-2 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-200 font-medium transition-colors">
                  <UserPlus className="w-3.5 h-3.5" /> Invite People
                </button>
                {showInvite && (
                  <div className="absolute bottom-full mb-2 left-0 right-0 bg-slate-800 border border-slate-700 rounded-xl shadow-2xl p-2 space-y-2 z-50">
                    <input type="text" value={inviteSearch} onChange={(e) => setInviteSearch(e.target.value)} placeholder="Search by username..." autoFocus
                      className="w-full px-3 py-1.5 bg-slate-900 border border-slate-700 rounded-lg text-white placeholder-slate-500 text-sm focus:outline-none focus:ring-2 focus:ring-sky-500/50" />
                    <ul className="max-h-48 overflow-y-auto space-y-0.5">
                      {filteredUsers.length === 0 && <li className="text-xs text-slate-500 px-2 py-1.5">No users found</li>}
                      {filteredUsers.map((u) => (
                        <li key={u.id}>
                          <button onClick={() => handleInviteUser(u.id)}
                            className="w-full flex items-center gap-2 px-2 py-1.5 rounded-lg hover:bg-slate-700 text-left transition-colors">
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
