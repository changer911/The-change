import type React from 'react';
import { useState, useEffect, useRef, type FormEvent } from 'react';
import {
  Hash, Lock, Plus, KeyRound, X, Copy, Check, UserPlus, Loader2,
  Globe, Camera, BellOff, Volume2, VolumeX, Pencil,
  UserCircle, Phone, Volume, Trash2, ChevronLeft, ShoppingBag, Coins, Clapperboard, Shield, Crown, Gift,
} from 'lucide-react';
import type { Room, RoomInviteWithRoom, Profile, PresenceUser, PresenceStatus, SubRoom } from '@/lib/types';
import type { UnreadMap } from '@/hooks/useNotifications';
import type { VoiceOccupant } from '@/hooks/useVoiceChannel';
import { displayName } from '@/lib/types';
import { isModerator } from '@/lib/chatUtils';
import { canDeleteRoom } from '@/lib/roles';
import { supabase } from '@/lib/supabase';
import { Avatar } from '@/components/Avatar';
import { getDesignById } from '@/lib/dopesStore';
import {
  NAMEPLATE_SUBSTATUS,
  ProfileNameplate,
  resolveNameplateKey,
} from '@/components/doomsday/ProfileNameplate';

interface ChannelListPanelProps {
  profile: Profile;
  isOwnerUser: boolean;
  rooms: Room[];
  activeRoom: Room | null;
  subRooms: SubRoom[];
  activeSubRoomId: string | null;
  storeOpen: boolean;
  shortsOpen: boolean;
  onOpenStore: () => void;
  onOpenShorts: () => void;
  onSelectSubRoom: (id: string) => void;
  onCreateSubRoom: (name: string, type: 'text' | 'voice') => Promise<boolean>;
  onRenameSubRoom: (id: string, name: string) => Promise<boolean>;
  onDeleteSubRoom: (id: string) => Promise<boolean>;
  invites: RoomInviteWithRoom[];
  onlineUsers: PresenceUser[];
  voiceOccupancy: Record<string, VoiceOccupant[]>;
  unread: UnreadMap;
  status: PresenceStatus;
  isDnd?: boolean;
  soundEnabled: boolean;
  onToggleDnd: () => void;
  onToggleSound: () => void;
  onSelectRoom: (room: Room) => void;
  onBackToIcons: () => void;
  onCreateRoom: (name: string, isPublic: boolean) => Promise<Room | null>;
  onJoinByCode: (code: string) => Promise<Room | null>;
  onAcceptInvite: (inviteId: string) => Promise<Room | null>;
  onDeclineInvite: (inviteId: string) => Promise<void>;
  onSendInvite: (roomId: string, inviteeId: string) => Promise<boolean>;
  onStartDM: (userId: string) => Promise<Room | null>;
  onDeleteRoom: (roomId: string) => Promise<{ ok: boolean; error?: string }>;
  onUploadAvatar: (file: File) => Promise<string | null>;
  onChangeUsername: (newUsername: string) => Promise<boolean>;
  onChangePassword: (newPassword: string) => Promise<boolean>;
  onChangeDisplayName: (newDisplayName: string) => Promise<boolean>;
  onStartCall: (
    roomId: string,
    peerId: string,
    peerName: string,
    peerAvatar: string | null,
    options?: { video?: boolean },
  ) => void;
  onOpenProfileEditor: () => void;
  allRoomsCount: number;
  onOpenModRooms: () => void;
  onOpenOwnerControls: () => void;
  onOpenGiftDopes: () => void;
  open: boolean;
  onClose: () => void;
}

export function ChannelListPanel({
  profile, isOwnerUser, rooms, activeRoom, subRooms, activeSubRoomId,
  storeOpen, shortsOpen, onOpenStore, onOpenShorts,
  onSelectSubRoom, onCreateSubRoom, onRenameSubRoom, onDeleteSubRoom,
  invites, voiceOccupancy, unread, status, isDnd, soundEnabled,
  onToggleDnd, onToggleSound, onSelectRoom, onBackToIcons,
  onCreateRoom, onJoinByCode, onAcceptInvite, onDeclineInvite, onSendInvite,
  onDeleteRoom, onUploadAvatar, onChangeUsername, onChangePassword, onChangeDisplayName,
  onStartCall, onOpenProfileEditor, allRoomsCount, onOpenModRooms, onOpenOwnerControls, onOpenGiftDopes, open, onClose,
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
  const [confirmDeleteRoom, setConfirmDeleteRoom] = useState(false);
  const [deletingRoom, setDeletingRoom] = useState(false);
  const profileMenuRef = useRef<HTMLDivElement | null>(null);
  const inviteBoxRef = useRef<HTMLDivElement | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    setConfirmDeleteRoom(false);
  }, [activeRoom?.id]);

  const isDMRoom = (room: Room) => room.dm_participant_a !== null;
  const dmRooms = rooms.filter(isDMRoom);
  const regularRooms = rooms.filter((r) => !isDMRoom(r));
  const activeIsDM = activeRoom ? isDMRoom(activeRoom) : false;
  const isOwner = activeRoom && activeRoom.owner_id === profile.id;
  const dopes = profile.dopes ?? 0;
  const equippedDesign = getDesignById(profile.equipped_design_id);

  const dmOtherIdsKey = dmRooms
    .map((room) =>
      room.dm_participant_a === profile.id ? room.dm_participant_b : room.dm_participant_a,
    )
    .filter(Boolean)
    .sort()
    .join(',');

  useEffect(() => {
    const otherIds = dmOtherIdsKey ? dmOtherIdsKey.split(',') : [];
    if (otherIds.length === 0) {
      setDmAvatars((prev) => (Object.keys(prev).length === 0 ? prev : {}));
      return;
    }
    let cancelled = false;
    const refreshDm = () => {
      supabase
        .from('profiles')
        .select('id, username, avatar_url, display_name, status, custom_status, equipped_design_id, equipped_nameplate_id')
        .in('id', otherIds)
        .then(({ data }) => {
          if (cancelled) return;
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
      .channel('channel-list-live-dm-profiles')
      .on('postgres_changes', { event: '*', schema: 'public', table: 'profiles' }, () => {
        refreshDm();
      })
      .subscribe();
    return () => {
      cancelled = true;
      supabase.removeChannel(ch);
    };
  }, [dmOtherIdsKey]);

  useEffect(() => {
    if (!showInvite) return;
    let cancelled = false;
    const refreshInviteUsers = () => {
      supabase
        .from('profiles')
        .select('id, username, created_at, avatar_url, equipped_design_id, equipped_nameplate_id')
        .neq('id', profile.id)
        .order('username')
        .then(({ data }) => {
          if (!cancelled) setAllUsers((data as Profile[]) || []);
        });
    };
    refreshInviteUsers();
    const ch = supabase
      .channel('channel-list-live-invite-profiles')
      .on('postgres_changes', { event: '*', schema: 'public', table: 'profiles' }, () => {
        refreshInviteUsers();
      })
      .subscribe();
    return () => {
      cancelled = true;
      supabase.removeChannel(ch);
    };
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
        <div className="fixed inset-0 bg-black/60 backdrop-blur-xs z-30 md:hidden" onClick={onClose} />
      )}
      <aside
        className={`fixed md:relative z-40 md:z-auto inset-y-0 left-[76px] md:left-0 w-64 rounded-none md:rounded-2xl ios-liquid-panel border-r md:border border-purple-400/25 shadow-2xl flex flex-col overflow-hidden transition-transform duration-400 ease-[cubic-bezier(0.34,1.4,0.64,1)] ${
          open ? 'translate-x-0 pointer-events-auto' : '-translate-x-[360px] md:translate-x-0 pointer-events-none md:pointer-events-auto'
        }`}
        style={{
          background:
            'linear-gradient(180deg, rgba(16, 20, 36, 0.90) 0%, rgba(11, 42, 24, 0.86) 58%, rgba(18, 68, 37, 0.78) 100%)',
        }}
      >
        {/* Doomsday Emerald + Violet Liquid Glass Profile Header */}
        <div
          className="px-3.5 py-3 border-b border-purple-400/25 relative z-40"
          style={{
            background:
              'linear-gradient(145deg, rgba(36, 22, 64, 0.84) 0%, rgba(12, 46, 26, 0.90) 58%, rgba(26, 88, 48, 0.84) 100%)',
          }}
          ref={profileMenuRef}
        >
          <div className="flex items-center gap-3">
            <button
              onClick={onBackToIcons}
              className="md:hidden text-[#8fb889] hover:text-white p-1 rounded-lg hover:bg-[#163322] transition-colors shrink-0"
              aria-label="Back to rooms"
            >
              <ChevronLeft className="w-4 h-4" />
            </button>
            <div className="relative shrink-0">
              <Avatar
                username={profile.username}
                avatarUrl={profile.avatar_url}
                designId={profile.equipped_design_id}
                size={38}
              />
              <span
                className={`absolute -bottom-0.5 -right-0.5 w-3 h-3 rounded-full ring-2 ring-[#0b1811] z-20 ${
                  status === 'online' ? 'bg-[#9CFC33]' : status === 'dnd' ? 'bg-amber-500' : 'bg-slate-500'
                }`}
              />
              <button
                onClick={() => fileInputRef.current?.click()}
                disabled={avatarBusy}
                className="absolute -bottom-1 -right-1 w-5 h-5 rounded-full bg-[#309C48] hover:bg-[#48C078] text-white flex items-center justify-center transition-colors shadow-lg ring-2 ring-[#0b1811] disabled:opacity-50 z-30"
                aria-label="Change profile picture"
              >
                {avatarBusy ? <Loader2 className="w-3 h-3 animate-spin" /> : <Camera className="w-3 h-3" />}
              </button>
              <input ref={fileInputRef} type="file" accept="image/png,image/jpeg,image/jpg,image/webp,image/gif" onChange={handleAvatarChange} className="hidden" />
            </div>
            <div className="min-w-0 flex-1">
              <p className="text-[#eef5ec] font-bold text-sm truncate">{displayName(profile)}</p>
              <div className="flex items-center gap-1.5 text-[11px] truncate">
                {status === 'online' ? (
                  <span className="text-[#9CFC33] font-medium">Online</span>
                ) : status === 'dnd' ? (
                  <span className="text-amber-400 font-medium">Do Not Disturb</span>
                ) : (
                  <span className="text-[#78967a]">Offline</span>
                )}
                {equippedDesign && (
                  <span className="text-[10px] text-[#9cf58e] truncate">· {equippedDesign.name}</span>
                )}
              </div>
            </div>
            <button
              onClick={() => setShowProfileMenu((v) => !v)}
              className="iphone-glass-btn iphone-glass-btn-subtle text-[#b9c7b5] hover:text-white p-1.5 rounded-lg"
              aria-label="Profile settings"
            >
              <Pencil className="w-3.5 h-3.5" />
            </button>
            <button onClick={onClose} className="md:hidden text-[#8fb889] hover:text-white p-1 rounded-lg hover:bg-[#163322] transition-colors" aria-label="Close">
              <X className="w-4 h-4" />
            </button>
          </div>
          {showProfileMenu && (
            <div
              data-testid="profile-settings-menu"
              className="ios-spring-pop absolute top-full left-2 right-2 mt-1.5 rounded-2xl shadow-2xl p-2 space-y-1 z-50 max-h-[70vh] overflow-y-auto border border-[#86efac]/35"
              style={{
                background:
                  'linear-gradient(168deg, rgba(8, 24, 15, 0.98) 0%, rgba(12, 38, 22, 0.97) 100%)',
                boxShadow:
                  'inset 0 1px 0 rgba(255,255,255,0.22), 0 18px 42px rgba(0, 0, 0, 0.86)',
              }}
            >
              <div className="space-y-1.5 pb-2 border-b border-[#309C48]/30">
                <div className="flex items-center justify-between px-2">
                  <p className="text-[10px] font-semibold text-[#78967a] uppercase tracking-wider">Status</p>
                  <span className="text-[10px] text-[#78967a]">Auto Online/Offline</span>
                </div>
                {(() => {
                  const dndActive = isDnd ?? status === 'dnd';
                  return (
                    <button
                      type="button"
                      data-testid="toggle-dnd-btn"
                      aria-pressed={dndActive}
                      onClick={onToggleDnd}
                      className={`w-full flex items-center gap-2 px-2 py-1.5 rounded-lg transition-colors ${
                        dndActive
                          ? 'bg-amber-500/20 border border-amber-500/40'
                          : 'hover:bg-[#132b1c]'
                      }`}
                    >
                      <span className="w-2.5 h-2.5 rounded-full bg-amber-500 shrink-0" />
                      <BellOff className="w-3.5 h-3.5 text-amber-400 shrink-0" />
                      <span className="text-sm text-[#eef5ec]">Do Not Disturb</span>
                      {dndActive ? (
                        <Check className="w-3.5 h-3.5 text-amber-400 ml-auto shrink-0" />
                      ) : (
                        <span className="text-[10px] text-[#78967a] ml-auto shrink-0">Off</span>
                      )}
                    </button>
                  );
                })()}
              </div>
              {editingUsername ? (
                <form onSubmit={handleUsernameSubmit} className="space-y-2 py-1">
                  <input type="text" value={newUsername} onChange={(e) => setNewUsername(e.target.value)} placeholder="New username" maxLength={30} autoFocus
                    className="w-full px-3 py-2 bg-[#07110a] border border-[#309C48]/50 rounded-lg text-white placeholder-[#68846a] text-sm focus:outline-none focus:ring-2 focus:ring-[#9CFC33]/40" />
                  {usernameError && <p className="text-[11px] text-rose-400">{usernameError}</p>}
                  <div className="flex gap-2">
                    <button type="submit" disabled={!newUsername.trim() || usernameBusy}
                      className="flex-1 text-xs bg-[#309C48] hover:bg-[#48C078] text-white py-1.5 rounded-md font-medium disabled:opacity-50 flex items-center justify-center gap-1">
                      {usernameBusy && <Loader2 className="w-3 h-3 animate-spin" />} Save
                    </button>
                    <button type="button" onClick={() => { setEditingUsername(false); setNewUsername(''); setUsernameError(null); }}
                      className="flex-1 text-xs bg-[#163322] hover:bg-[#1e442e] text-[#eef5ec] py-1.5 rounded-md font-medium">Cancel</button>
                  </div>
                </form>
              ) : (
                <button onClick={() => { setEditingUsername(true); setNewUsername(profile.username); }}
                  className="w-full flex items-center gap-2 px-2 py-2 rounded-lg hover:bg-[#132b1c] text-left transition-colors">
                  <Pencil className="w-3.5 h-3.5 text-[#7BD84B]" />
                  <span className="text-sm text-[#eef5ec]">Change username</span>
                </button>
              )}
              {editingDisplayName ? (
                <form onSubmit={handleDisplayNameSubmit} className="space-y-2 py-1">
                  <input type="text" value={newDisplayName} onChange={(e) => setNewDisplayName(e.target.value)} placeholder="Display name" maxLength={30} autoFocus
                    className="w-full px-3 py-2 bg-[#07110a] border border-[#309C48]/50 rounded-lg text-white placeholder-[#68846a] text-sm focus:outline-none focus:ring-2 focus:ring-[#9CFC33]/40" />
                  {displayNameError && <p className="text-[11px] text-rose-400">{displayNameError}</p>}
                  <div className="flex gap-2">
                    <button type="submit" disabled={displayNameBusy}
                      className="flex-1 text-xs bg-[#309C48] hover:bg-[#48C078] text-white py-1.5 rounded-md font-medium disabled:opacity-50 flex items-center justify-center gap-1">
                      {displayNameBusy && <Loader2 className="w-3 h-3 animate-spin" />} Save
                    </button>
                    <button type="button" onClick={() => { setEditingDisplayName(false); setDisplayNameError(null); }}
                      className="flex-1 text-xs bg-[#163322] hover:bg-[#1e442e] text-[#eef5ec] py-1.5 rounded-md font-medium">Cancel</button>
                  </div>
                </form>
              ) : (
                <button onClick={() => { setEditingDisplayName(true); setNewDisplayName(profile.display_name || ''); }}
                  className="w-full flex items-center gap-2 px-2 py-2 rounded-lg hover:bg-[#132b1c] text-left transition-colors">
                  <UserCircle className="w-3.5 h-3.5 text-[#9CFC33]" />
                  <span className="text-sm text-[#eef5ec]">Display name</span>
                  <span className="text-[10px] text-[#78967a] ml-auto truncate max-w-[80px]">{profile.display_name || 'Not set'}</span>
                </button>
              )}
              {editingPassword ? (
                <form onSubmit={handlePasswordSubmit} className="space-y-2 py-1">
                  <input type="password" value={newPassword} onChange={(e) => setNewPassword(e.target.value)} placeholder="New password (6+ chars)" minLength={6} autoFocus
                    className="w-full px-3 py-2 bg-[#07110a] border border-[#309C48]/50 rounded-lg text-white placeholder-[#68846a] text-sm focus:outline-none focus:ring-2 focus:ring-[#9CFC33]/40" />
                  <input type="password" value={confirmPassword} onChange={(e) => setConfirmPassword(e.target.value)} placeholder="Confirm new password" minLength={6}
                    className="w-full px-3 py-2 bg-[#07110a] border border-[#309C48]/50 rounded-lg text-white placeholder-[#68846a] text-sm focus:outline-none focus:ring-2 focus:ring-[#9CFC33]/40" />
                  {newPassword.length > 0 && confirmPassword.length > 0 && newPassword !== confirmPassword && <p className="text-[11px] text-rose-400">Passwords don't match</p>}
                  {passwordError && <p className="text-[11px] text-rose-400">{passwordError}</p>}
                  {passwordSuccess && <p className="text-[11px] text-[#9CFC33]">Password changed successfully!</p>}
                  <div className="flex gap-2">
                    <button type="submit" disabled={newPassword.length < 6 || newPassword !== confirmPassword || passwordBusy}
                      className="flex-1 text-xs bg-[#309C48] hover:bg-[#48C078] text-white py-1.5 rounded-md font-medium disabled:opacity-50 flex items-center justify-center gap-1">
                      {passwordBusy && <Loader2 className="w-3 h-3 animate-spin" />} Save
                    </button>
                    <button type="button" onClick={() => { setEditingPassword(false); setNewPassword(''); setConfirmPassword(''); setPasswordError(null); }}
                      className="flex-1 text-xs bg-[#163322] hover:bg-[#1e442e] text-[#eef5ec] py-1.5 rounded-md font-medium">Cancel</button>
                  </div>
                </form>
              ) : (
                <button onClick={() => setEditingPassword(true)}
                  className="w-full flex items-center gap-2 px-2 py-2 rounded-lg hover:bg-[#132b1c] text-left transition-colors">
                  <KeyRound className="w-3.5 h-3.5 text-[#c79442]" />
                  <span className="text-sm text-[#eef5ec]">Change password</span>
                </button>
              )}
              <div className="border-t border-[#309C48]/30 pt-1">
                <div className="px-2 py-2">
                  <p className="text-[10px] font-semibold text-[#78967a] uppercase tracking-wider mb-1">Your Login ID</p>
                  {isModerator(profile.username) ? (
                    <div
                      data-testid="owner-login-id-notice"
                      className="bg-[#07110a] border border-[#309C48]/35 rounded-lg px-2.5 py-2"
                    >
                      <p className="text-xs font-semibold text-[#fde047]">Password Required</p>
                      <p className="text-[10px] text-[#8fb889] mt-0.5 leading-snug">
                        Owner accounts sign in with username and password (Login ID disabled for security).
                      </p>
                    </div>
                  ) : (
                    <>
                      <div className="flex items-center gap-2">
                        <code
                          data-testid="profile-login-id"
                          className="flex-1 font-mono text-sm text-[#fde047] bg-[#07110a] px-2 py-1.5 rounded-lg tracking-wider text-center"
                        >
                          {profile.login_id || 'Not set'}
                        </code>
                        <button
                          type="button"
                          onClick={() => {
                            if (!profile.login_id) return;
                            const id = profile.login_id;
                            const markCopied = () => {
                              setCopiedId(true);
                              setTimeout(() => setCopiedId(false), 1500);
                            };
                            if (navigator.clipboard?.writeText) {
                              navigator.clipboard.writeText(id).then(markCopied).catch(() => {});
                            }
                          }}
                          className="p-1.5 rounded-lg text-[#8fb889] hover:text-white hover:bg-[#163322] transition-colors"
                          aria-label="Copy login ID"
                        >
                          {copiedId ? <Check className="w-3.5 h-3.5 text-[#9CFC33]" /> : <Copy className="w-3.5 h-3.5" />}
                        </button>
                      </div>
                      <p className="text-[10px] text-[#78967a] mt-1">Use this ID to sign in without a username or password.</p>
                    </>
                  )}
                </div>
              </div>
              <div className="border-t border-[#309C48]/30 pt-1">
                <button
                  type="button"
                  data-testid="customize-profile-btn"
                  onClick={() => {
                    setShowProfileMenu(false);
                    onOpenProfileEditor();
                  }}
                  className="w-full flex items-center gap-2 px-2 py-2 rounded-lg hover:bg-[#132b1c] text-left transition-colors"
                >
                  <UserCircle className="w-3.5 h-3.5 text-[#9CFC33]" />
                  <span className="text-sm text-[#eef5ec]">Customize Profile</span>
                </button>
              </div>
              <div className="border-t border-[#309C48]/30 pt-1">
                <button onClick={onToggleSound}
                  className="w-full flex items-center justify-between px-2 py-2 rounded-lg hover:bg-[#132b1c] transition-colors">
                  <span className="flex items-center gap-2">
                    {soundEnabled ? <Volume2 className="w-3.5 h-3.5 text-[#9CFC33]" /> : <VolumeX className="w-3.5 h-3.5 text-[#78967a]" />}
                    <span className="text-sm text-[#eef5ec]">Notification sound</span>
                  </span>
                  <span className={`w-9 h-5 rounded-full transition-colors relative ${soundEnabled ? 'bg-[#309C48]' : 'bg-[#1c3525]'}`}>
                    <span className={`absolute top-0.5 w-4 h-4 rounded-full bg-white transition-transform ${soundEnabled ? 'translate-x-4' : 'translate-x-0.5'}`} />
                  </span>
                </button>
              </div>
            </div>
          )}
        </div>

        {/* Invitations */}
        {invites.filter((inv) => inv.room).length > 0 && (
          <div className="px-3 py-2 border-b border-[#309C48]/30 space-y-2">
            <p className="text-[11px] font-semibold text-[#9CFC33] uppercase tracking-wider px-1">Invitations</p>
            {invites.filter((inv) => inv.room).map((inv) => (
              <div key={inv.id} className="bg-[#309C48]/15 border border-[#7BD84B]/30 rounded-lg p-2.5">
                <p className="text-xs text-[#eef5ec]">Invited to <span className="font-semibold text-white">{inv.room!.name}</span></p>
                <div className="flex gap-1.5 mt-2">
                  <button onClick={() => onAcceptInvite(inv.id)} className="flex-1 text-xs iphone-glass-btn iphone-glass-btn-primary text-white py-1.5 rounded-md font-medium">Accept</button>
                  <button onClick={() => onDeclineInvite(inv.id)} className="flex-1 text-xs iphone-glass-btn iphone-glass-btn-subtle text-[#b9c7b5] py-1.5 rounded-md font-medium">Decline</button>
                </div>
              </div>
            ))}
          </div>
        )}

        {/* Create/Join buttons */}
        <div className="px-3 py-2 space-y-1.5 border-b border-[#309C48]/30">
          <div className="flex gap-1.5">
            <button onClick={() => setMode(mode === 'create' ? 'none' : 'create')}
              className={`flex-1 inline-flex items-center justify-center gap-1.5 text-xs py-2 rounded-lg font-medium iphone-glass-btn ${mode === 'create' ? 'iphone-glass-btn-active text-white' : 'iphone-glass-btn-subtle text-[#b9c7b5]'}`}>
              <Plus className="w-3.5 h-3.5" /> Create
            </button>
            <button onClick={() => setMode(mode === 'join' ? 'none' : 'join')}
              className={`flex-1 inline-flex items-center justify-center gap-1.5 text-xs py-2 rounded-lg font-medium iphone-glass-btn ${mode === 'join' ? 'iphone-glass-btn-active text-white' : 'iphone-glass-btn-subtle text-[#b9c7b5]'}`}>
              <KeyRound className="w-3.5 h-3.5" /> Join
            </button>
          </div>
          {isOwnerUser && (
            <div className="space-y-1.5">
              <button
                type="button"
                data-testid="sidebar-owner-controls-btn"
                onClick={() => {
                  onOpenOwnerControls();
                  onClose();
                }}
                className="w-full inline-flex items-center justify-between px-3 py-2 rounded-lg text-xs font-semibold iphone-glass-btn iphone-glass-btn-subtle text-[#f3e8ff] hover:text-white border border-purple-400/25"
              >
                <span className="inline-flex items-center gap-1.5 min-w-0">
                  <Crown className="w-3.5 h-3.5 text-[#c084fc] shrink-0" />
                  <span className="truncate">Owner Controls 🪩</span>
                </span>
                <span className="text-[10px] font-bold text-[#c084fc] shrink-0">Admin</span>
              </button>
              <button
                type="button"
                data-testid="sidebar-mod-rooms-btn"
                onClick={() => {
                  onOpenModRooms();
                  onClose();
                }}
                className="w-full inline-flex items-center justify-between px-3 py-2 rounded-lg text-xs font-semibold iphone-glass-btn iphone-glass-btn-subtle text-[#eef5ec] hover:text-white"
              >
                <span className="inline-flex items-center gap-1.5 min-w-0">
                  <Shield className="w-3.5 h-3.5 text-[#9CFC33] shrink-0" />
                  <span className="truncate">All Rooms</span>
                </span>
                <span className="text-[11px] font-bold text-[#9CFC33] tabular-nums shrink-0">
                  {allRoomsCount}
                </span>
              </button>
            </div>
          )}
        </div>

        {mode === 'create' && (
          <form onSubmit={handleCreate} className="px-3 py-3 border-b border-[#309C48]/30 space-y-2.5 bg-[#09140d]/60">
            <input type="text" value={roomName} onChange={(e) => setRoomName(e.target.value)} placeholder="Server name" maxLength={40} autoFocus
              className="w-full px-3 py-2 bg-[#07110a] border border-[#309C48]/45 rounded-lg text-white placeholder-[#68846a] text-sm focus:outline-none focus:ring-2 focus:ring-[#9CFC33]/40" />
            {isOwnerUser && (
              <label className="flex items-center gap-2 text-xs text-[#b9c7b5] cursor-pointer select-none">
                <input type="checkbox" checked={isPublic} onChange={(e) => setIsPublic(e.target.checked)} className="w-4 h-4 rounded accent-[#7BD84B]" />
                Open to everyone (no code needed)
              </label>
            )}
            <button type="submit" disabled={!roomName.trim() || busy}
              className="w-full py-2 rounded-lg iphone-glass-btn iphone-glass-btn-primary text-white text-sm font-semibold disabled:opacity-50 flex items-center justify-center gap-1.5">
              {busy && <Loader2 className="w-3.5 h-3.5 animate-spin" />} Create Server
            </button>
          </form>
        )}

        {mode === 'join' && (
          <form onSubmit={handleJoin} className="px-3 py-3 border-b border-[#309C48]/30 space-y-2.5 bg-[#09140d]/60">
            <input type="text" value={joinCode} onChange={(e) => setJoinCode(e.target.value.toUpperCase())} placeholder="Enter 6-char code" maxLength={6} autoFocus
              className="w-full px-3 py-2 bg-[#07110a] border border-[#309C48]/45 rounded-lg text-white placeholder-[#68846a] text-sm font-mono tracking-wider focus:outline-none focus:ring-2 focus:ring-[#9CFC33]/40 uppercase" />
            <button type="submit" disabled={!joinCode.trim() || busy}
              className="w-full py-2 rounded-lg iphone-glass-btn iphone-glass-btn-primary text-white text-sm font-semibold disabled:opacity-50 flex items-center justify-center gap-1.5">
              {busy && <Loader2 className="w-3.5 h-3.5 animate-spin" />} Join Server
            </button>
          </form>
        )}

        {/* Main scrollable channel & store area */}
        <div className="flex-1 overflow-y-auto py-2.5 px-2.5 space-y-4">
          {activeRoom && !activeIsDM && (
            <div className="space-y-3">
              {/* Room name header */}
              <div className="px-1 pb-2 border-b border-[#309C48]/30 space-y-1.5">
                <div className="flex items-center gap-2">
                  {activeRoom.is_public ? <Globe className="w-4 h-4 text-[#9CFC33] shrink-0" /> : <Hash className="w-4 h-4 text-[#7BD84B] shrink-0" />}
                  <span className="text-[#eef5ec] font-bold text-sm truncate flex-1">{activeRoom.name}</span>
                  {!activeRoom.is_public && <Lock className="w-3 h-3 text-[#78967a] shrink-0" />}
                  {canDeleteRoom(profile, activeRoom) && !confirmDeleteRoom && (
                    <button
                      type="button"
                      data-testid="sidebar-delete-room-btn"
                      onClick={() => setConfirmDeleteRoom(true)}
                      className="p-1 rounded-md text-[#8fb889] hover:text-rose-300 hover:bg-rose-500/20 transition-colors shrink-0"
                      title="Delete room"
                      aria-label={`Delete ${activeRoom.name}`}
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  )}
                </div>
                {canDeleteRoom(profile, activeRoom) && confirmDeleteRoom && (
                  <div className="flex items-center justify-between gap-1.5 px-2 py-1.5 rounded-lg bg-rose-950/65 border border-rose-400/40">
                    <span className="text-[11px] text-rose-100 font-semibold truncate">Delete room?</span>
                    <div className="flex items-center gap-1 shrink-0">
                      <button
                        type="button"
                        data-testid="sidebar-delete-room-confirm"
                        disabled={deletingRoom}
                        onClick={async () => {
                          setDeletingRoom(true);
                          await onDeleteRoom(activeRoom.id);
                          setDeletingRoom(false);
                          setConfirmDeleteRoom(false);
                        }}
                        className="px-2 py-0.5 rounded bg-rose-600 hover:bg-rose-500 text-white text-[11px] font-bold disabled:opacity-50"
                      >
                        {deletingRoom ? '...' : 'Yes'}
                      </button>
                      <button
                        type="button"
                        onClick={() => setConfirmDeleteRoom(false)}
                        className="px-2 py-0.5 rounded bg-white/10 hover:bg-white/20 text-[#eef5ec] text-[11px]"
                      >
                        No
                      </button>
                    </div>
                  </div>
                )}
              </div>

              {/* Text channels */}
              <div>
                <div className="flex items-center justify-between px-1 mb-1.5">
                  <p className="text-[11px] font-bold text-[#78967a] uppercase tracking-widest">Text Channels</p>
                  {isOwner && (
                    <button onClick={() => setShowCreateSub('text')} className="text-[#78967a] hover:text-[#9CFC33] transition-colors" aria-label="Add text channel">
                      <Plus className="w-3.5 h-3.5" />
                    </button>
                  )}
                </div>
                {showCreateSub === 'text' && (
                  <form onSubmit={handleCreateSub} className="px-1 mb-2 space-y-1.5">
                    <input type="text" value={subName} onChange={(e) => setSubName(e.target.value)} placeholder="Channel name" maxLength={40} autoFocus
                      className="w-full px-2.5 py-1.5 bg-[#07110a] border border-[#309C48]/50 rounded-lg text-white placeholder-[#68846a] text-xs focus:outline-none focus:ring-2 focus:ring-[#9CFC33]/40" />
                    <div className="flex gap-1.5">
                      <button type="submit" disabled={!subName.trim() || subBusy}
                        className="flex-1 text-xs bg-[#309C48] hover:bg-[#48C078] text-white py-1 rounded-md font-medium disabled:opacity-50 flex items-center justify-center gap-1">
                        {subBusy && <Loader2 className="w-3 h-3 animate-spin" />} Create
                      </button>
                      <button type="button" onClick={() => { setShowCreateSub(null); setSubName(''); }}
                        className="text-xs bg-[#163322] hover:bg-[#1e442e] text-[#eef5ec] py-1 px-2 rounded-md">Cancel</button>
                    </div>
                  </form>
                )}
                <ul className="space-y-1.5">
                  {textChannels.map((sr) => {
                    const isActive = !storeOpen && !shortsOpen && activeSubRoomId === sr.id;
                    return (
                      <li key={sr.id} className="group relative">
                        {editingSubId === sr.id ? (
                          <div className="flex items-center gap-1 px-1">
                            <input type="text" value={editSubName} onChange={(e) => setEditSubName(e.target.value)} autoFocus maxLength={40}
                              onKeyDown={(e) => { if (e.key === 'Enter') handleRenameSub(sr.id); if (e.key === 'Escape') { setEditingSubId(null); setEditSubName(''); } }}
                              className="flex-1 px-2 py-1 bg-[#07110a] border border-[#7BD84B]/50 rounded text-white text-xs focus:outline-none" />
                            <button onClick={() => handleRenameSub(sr.id)} className="text-[#9CFC33] hover:text-white p-0.5"><Check className="w-3.5 h-3.5" /></button>
                            <button onClick={() => { setEditingSubId(null); setEditSubName(''); }} className="text-[#8fb889] hover:text-white p-0.5"><X className="w-3.5 h-3.5" /></button>
                          </div>
                        ) : confirmDeleteSub === sr.id ? (
                          <div className="flex items-center gap-1 px-2 py-1.5 bg-[#0e2015] border border-red-500/30 rounded-lg">
                            <span className="text-[11px] text-[#eef5ec] flex-1">Delete?</span>
                            <button onClick={() => handleDeleteSub(sr.id)} className="text-xs text-red-400 hover:text-red-300 px-1.5 py-0.5 rounded hover:bg-red-500/10">Yes</button>
                            <button onClick={() => setConfirmDeleteSub(null)} className="text-xs text-[#8fb889] hover:text-white px-1.5 py-0.5 rounded hover:bg-[#163322]">No</button>
                          </div>
                        ) : (
                          <button onClick={() => { onSelectSubRoom(sr.id); onClose(); }}
                            className={`w-full flex items-center gap-2 px-2.5 py-2 rounded-xl text-left iphone-glass-btn ${
                              isActive ? 'iphone-glass-btn-active text-[#eef5ec]' : 'iphone-glass-btn-subtle text-[#9eb6a0] hover:text-[#eef5ec]'
                            }`}>
                            <Hash className={`w-3.5 h-3.5 shrink-0 ${isActive ? 'text-[#9CFC33]' : 'text-[#648030]'}`} />
                            <span className="text-sm font-medium truncate flex-1">{sr.name}</span>
                          </button>
                        )}
                        {isOwner && editingSubId !== sr.id && confirmDeleteSub !== sr.id && (
                          <div className="absolute right-1.5 top-1/2 -translate-y-1/2 flex items-center gap-0.5 opacity-0 group-hover:opacity-100 transition-opacity z-10">
                            <button onClick={() => { setEditingSubId(sr.id); setEditSubName(sr.name); }} className="p-1 rounded text-[#8fb889] hover:text-[#9CFC33] hover:bg-[#163322]"><Pencil className="w-3 h-3" /></button>
                            <button onClick={() => setConfirmDeleteSub(sr.id)} className="p-1 rounded text-[#8fb889] hover:text-red-400 hover:bg-[#163322]"><Trash2 className="w-3 h-3" /></button>
                          </div>
                        )}
                      </li>
                    );
                  })}
                  {textChannels.length === 0 && <li className="text-[#78967a] text-xs px-2 py-1">No text channels</li>}
                </ul>
              </div>

              {/* Voice channels */}
              <div>
                <div className="flex items-center justify-between px-1 mb-1.5">
                  <p className="text-[11px] font-bold text-[#78967a] uppercase tracking-widest">Voice Channels</p>
                  {isOwner && (
                    <button onClick={() => setShowCreateSub('voice')} className="text-[#78967a] hover:text-[#9CFC33] transition-colors" aria-label="Add voice channel">
                      <Plus className="w-3.5 h-3.5" />
                    </button>
                  )}
                </div>
                {showCreateSub === 'voice' && (
                  <form onSubmit={handleCreateSub} className="px-1 mb-2 space-y-1.5">
                    <input type="text" value={subName} onChange={(e) => setSubName(e.target.value)} placeholder="Voice channel name" maxLength={40} autoFocus
                      className="w-full px-2.5 py-1.5 bg-[#07110a] border border-[#309C48]/50 rounded-lg text-white placeholder-[#68846a] text-xs focus:outline-none focus:ring-2 focus:ring-[#9CFC33]/40" />
                    <div className="flex gap-1.5">
                      <button type="submit" disabled={!subName.trim() || subBusy}
                        className="flex-1 text-xs bg-[#309C48] hover:bg-[#48C078] text-white py-1 rounded-md font-medium disabled:opacity-50 flex items-center justify-center gap-1">
                        {subBusy && <Loader2 className="w-3 h-3 animate-spin" />} Create
                      </button>
                      <button type="button" onClick={() => { setShowCreateSub(null); setSubName(''); }}
                        className="text-xs bg-[#163322] hover:bg-[#1e442e] text-[#eef5ec] py-1 px-2 rounded-md">Cancel</button>
                    </div>
                  </form>
                )}
                <ul className="space-y-1.5">
                  {voiceChannels.map((sr) => {
                    const isActive = !storeOpen && !shortsOpen && activeSubRoomId === sr.id;
                    return (
                      <li key={sr.id} className="group relative">
                        {confirmDeleteSub === sr.id ? (
                          <div className="flex items-center gap-1 px-2 py-1.5 bg-[#0e2015] border border-red-500/30 rounded-lg">
                            <span className="text-[11px] text-[#eef5ec] flex-1">Delete?</span>
                            <button onClick={() => handleDeleteSub(sr.id)} className="text-xs text-red-400 hover:text-red-300 px-1.5 py-0.5 rounded hover:bg-red-500/10">Yes</button>
                            <button onClick={() => setConfirmDeleteSub(null)} className="text-xs text-[#8fb889] hover:text-white px-1.5 py-0.5 rounded hover:bg-[#163322]">No</button>
                          </div>
                        ) : (
                          <button onClick={() => { onSelectSubRoom(sr.id); onClose(); }}
                            className={`w-full flex items-center gap-2 px-2.5 py-2 rounded-xl text-left iphone-glass-btn ${
                              isActive ? 'iphone-glass-btn-active text-[#eef5ec]' : 'iphone-glass-btn-subtle text-[#9eb6a0] hover:text-[#eef5ec]'
                            }`}>
                            <Volume className={`w-3.5 h-3.5 shrink-0 ${isActive ? 'text-[#9CFC33]' : 'text-[#648030]'}`} />
                            <span className="text-sm font-medium truncate flex-1">{sr.name}</span>
                          </button>
                        )}
                        {(voiceOccupancy[sr.id] ?? []).length > 0 && (
                          <ul className="ml-7 mt-1 mb-1 space-y-0.5">
                            {(voiceOccupancy[sr.id] ?? []).map((u) => (
                              <li key={u.userId} className="flex items-center gap-1.5 min-w-0 text-[11px] text-[#9eb6a0]">
                                <Avatar username={u.username} avatarUrl={u.avatarUrl} size={16} />
                                <span className="truncate">{u.username}</span>
                              </li>
                            ))}
                          </ul>
                        )}
                        {isOwner && confirmDeleteSub !== sr.id && (
                          <div className="absolute right-1.5 top-1/2 -translate-y-1/2 flex items-center gap-0.5 opacity-0 group-hover:opacity-100 transition-opacity z-10">
                            <button onClick={() => setConfirmDeleteSub(sr.id)} className="p-1 rounded text-[#8fb889] hover:text-red-400 hover:bg-[#163322]"><Trash2 className="w-3 h-3" /></button>
                          </div>
                        )}
                      </li>
                    );
                  })}
                  {voiceChannels.length === 0 && <li className="text-[#78967a] text-xs px-2 py-1">No voice channels</li>}
                </ul>
              </div>
            </div>
          )}

          {/* DM list */}
          {(!activeRoom || activeIsDM) && (
            <>
              {dmRooms.length > 0 && (
                <>
                  <p className="text-[11px] font-bold text-[#78967a] uppercase tracking-widest px-1 mb-1.5">Direct Messages</p>
                  <ul className="space-y-1.5 mb-3">
                    {dmRooms.map((room) => {
                      const isActive = !storeOpen && !shortsOpen && activeRoom?.id === room.id;
                      const isParticipant =
                        room.dm_participant_a === profile.id || room.dm_participant_b === profile.id;
                      const otherId = isParticipant
                        ? (room.dm_participant_a === profile.id ? room.dm_participant_b : room.dm_participant_a)
                        : null;
                      const peerProfile = otherId ? dmProfiles[otherId] : null;
                      const nameplateId = peerProfile?.equipped_nameplate_id ?? null;
                      const hasNameplate = Boolean(nameplateId && resolveNameplateKey(nameplateId));
                      const labelText = isParticipant
                        ? (peerProfile?.display_name || peerProfile?.username || room.name)
                        : `${room.name} (Mod view)`;
                      const peerStatusColor =
                        peerProfile?.status === 'online'
                          ? 'bg-[#9CFC33]'
                          : peerProfile?.status === 'dnd'
                          ? 'bg-amber-500'
                          : 'bg-slate-500';
                      const rightControls = (
                        <>
                          {unread[room.id] > 0 && (
                            <span className="shrink-0 min-w-[18px] h-[18px] px-1 rounded-full bg-[#309C48] text-[#eef5ec] text-[10px] font-bold flex items-center justify-center border border-[#9CFC33]/40">
                              {unread[room.id] > 99 ? '99+' : unread[room.id]}
                            </span>
                          )}
                          {isParticipant && (
                            <button
                              type="button"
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
                              className="shrink-0 w-7 h-7 rounded-full bg-[#163322]/90 hover:bg-[#309C48] text-[#eef5ec] flex items-center justify-center opacity-0 group-hover:opacity-100 focus:opacity-100 transition-all shadow-md"
                              aria-label={`Call ${room.name}`}
                            >
                              <Phone className="w-3.5 h-3.5" />
                            </button>
                          )}
                        </>
                      );

                      if (hasNameplate && nameplateId) {
                        return (
                          <li key={room.id}>
                            <ProfileNameplate
                              themeId={nameplateId}
                              variant="compact"
                              active={isActive}
                              className="group"
                              testId={`dm-sidebar-nameplate-${room.id}`}
                              onMainClick={() => {
                                onSelectRoom(room);
                                onClose();
                              }}
                              leftSlot={
                                <span className="relative shrink-0">
                                  <Avatar
                                    username={peerProfile?.username || room.name}
                                    avatarUrl={getDmAvatar(room)}
                                    designId={peerProfile?.equipped_design_id}
                                    size={26}
                                  />
                                  <span
                                    className={`absolute -bottom-0.5 -right-0.5 w-2.5 h-2.5 rounded-full ring-2 ring-[#0b1811] z-20 ${peerStatusColor}`}
                                  />
                                </span>
                              }
                              label={labelText}
                              substatus={
                                peerProfile?.custom_status ||
                                NAMEPLATE_SUBSTATUS[nameplateId] ||
                                undefined
                              }
                              rightSlot={rightControls}
                            />
                          </li>
                        );
                      }

                      return (
                        <li key={room.id}>
                          <div className={`group relative w-full flex items-center gap-2 px-2.5 py-2 rounded-xl text-left iphone-glass-btn ${isActive ? 'iphone-glass-btn-active text-white' : 'iphone-glass-btn-subtle text-[#b9c7b5]'}`}>
                            <button onClick={() => { onSelectRoom(room); onClose(); }} className="flex items-center gap-2.5 flex-1 min-w-0">
                              <Avatar username={room.name} avatarUrl={getDmAvatar(room)} designId={peerProfile?.equipped_design_id} size={24} />
                              <span className="text-sm truncate flex-1 text-left">
                                {labelText}
                              </span>
                            </button>
                            {rightControls}
                          </div>
                        </li>
                      );
                    })}
                  </ul>
                </>
              )}

              <p className="text-[11px] font-bold text-[#78967a] uppercase tracking-widest px-1 mb-1.5">Your Servers</p>
              <ul className="space-y-1.5">
                {regularRooms.map((room) => {
                  const isActive = !storeOpen && !shortsOpen && activeRoom?.id === room.id;
                  const owns = room.owner_id === profile.id;
                  return (
                    <li key={room.id}>
                      <button onClick={() => { onSelectRoom(room); onClose(); }}
                        className={`w-full flex items-center gap-2.5 px-2.5 py-2 rounded-xl text-left iphone-glass-btn ${isActive ? 'iphone-glass-btn-active text-white' : 'iphone-glass-btn-subtle text-[#b9c7b5]'}`}>
                        {room.is_public ? <Globe className="w-4 h-4 shrink-0 text-[#9CFC33]" /> : <Hash className="w-4 h-4 shrink-0 text-[#7BD84B]" />}
                        <span className="text-sm truncate flex-1">{room.name}</span>
                        {owns && !room.is_public && <Lock className="w-3 h-3 text-[#78967a] shrink-0" />}
                        {unread[room.id] > 0 && (
                          <span className="shrink-0 min-w-[18px] h-[18px] px-1 rounded-full bg-[#309C48] text-white text-[10px] font-bold flex items-center justify-center">
                            {unread[room.id] > 99 ? '99+' : unread[room.id]}
                          </span>
                        )}
                      </button>
                    </li>
                  );
                })}
                {regularRooms.length === 0 && <li className="text-[#78967a] text-xs px-2.5 py-2">No servers yet</li>}
              </ul>
            </>
          )}

          {/* Media & Cosmetics Shop */}
          <div className="pt-2 border-t border-[#309C48]/25 space-y-2">
            <p className="text-[11px] font-bold text-[#78967a] uppercase tracking-widest px-1">
              Feeds & Cosmetics
            </p>
            <button
              type="button"
              data-testid="sidebar-shorts-btn"
              onClick={() => {
                onOpenShorts();
                onClose();
              }}
              className={`w-full flex items-center justify-between px-3 py-2.5 rounded-xl text-xs font-bold text-left iphone-glass-btn ${
                shortsOpen
                  ? 'iphone-glass-btn-active text-[#eef5ec]'
                  : 'iphone-glass-btn-subtle text-[#b9c7b5]'
              }`}
            >
              <span className="flex items-center gap-2 min-w-0">
                <Clapperboard className="w-4 h-4 text-[#9CFC33] shrink-0" />
                <span className="truncate">YT Shorts</span>
              </span>
              <span className="text-[10px] font-semibold text-[#9CFC33] shrink-0">Scroll</span>
            </button>
            <button
              type="button"
              data-testid="sidebar-dopes-store-btn"
              onClick={onOpenStore}
              className={`w-full flex items-center justify-between px-3 py-2.5 rounded-xl text-xs font-bold text-left iphone-glass-btn ${
                storeOpen
                  ? 'iphone-glass-btn-primary text-[#eef5ec]'
                  : 'iphone-glass-btn-subtle text-[#b9c7b5]'
              }`}
            >
              <span className="flex items-center gap-2 min-w-0">
                <ShoppingBag className="w-4 h-4 text-[#fde047] shrink-0" />
                <span className="truncate">Dopes Store</span>
              </span>
              <span
                className="px-2 py-0.5 rounded-full text-[10px] font-black tabular-nums shrink-0 flex items-center gap-1"
                style={{
                  backgroundColor: 'rgba(217, 185, 56, 0.2)',
                  border: '1px solid rgba(253, 224, 71, 0.45)',
                  color: '#fde047',
                }}
              >
                <Coins className="w-3 h-3" />
                {isOwnerUser ? '∞' : dopes}
              </span>
            </button>
            <button
              type="button"
              data-testid="sidebar-gift-dopes-btn"
              onClick={() => {
                onOpenGiftDopes();
                onClose();
              }}
              className="w-full flex items-center justify-between px-3 py-2.5 rounded-xl text-xs font-bold text-left iphone-glass-btn iphone-glass-btn-subtle text-[#f3e8ff] hover:text-white border border-purple-400/20"
            >
              <span className="flex items-center gap-2 min-w-0">
                <Gift className="w-4 h-4 text-[#c084fc] shrink-0" />
                <span className="truncate">Gift Dopes</span>
              </span>
              <span className="text-[10px] font-semibold text-[#c084fc] shrink-0">
                {isOwnerUser ? '∞/day' : '70/day'}
              </span>
            </button>
          </div>
        </div>

        {/* Room code/invite footer + Dopes wallet summary */}
        {activeRoom && !activeIsDM && (
          <div className="relative z-20 border-t border-[#309C48]/30 px-3 py-2.5 space-y-2 bg-[#08130c]/75">
            <div className="flex items-center justify-between gap-2 text-xs">
              <div className="flex items-center gap-1.5 min-w-0">
                <span className="text-[#78967a]">Code:</span>
                <code className="font-mono text-xs text-[#eef5ec] bg-[#07110a] border border-[#309C48]/40 px-2 py-0.5 rounded">{activeRoom.join_code}</code>
                {!activeRoom.is_public && (
                  <button onClick={copyCode} className="text-[#8fb889] hover:text-white p-1 rounded hover:bg-[#163322] transition-colors" aria-label="Copy code">
                    {copied ? <Check className="w-3.5 h-3.5 text-[#9CFC33]" /> : <Copy className="w-3.5 h-3.5" />}
                  </button>
                )}
              </div>
              <span className="text-[10px] font-bold text-[#fde047] tabular-nums shrink-0">
                {isOwnerUser ? '∞ Dopes' : `${dopes} Dopes`}
              </span>
            </div>
            {(isOwner || activeRoom.is_public) && (
              <div className="relative" ref={inviteBoxRef}>
                <button onClick={() => setShowInvite((v) => !v)}
                  className="w-full inline-flex items-center justify-center gap-1.5 text-xs py-1.5 rounded-lg iphone-glass-btn iphone-glass-btn-subtle text-[#eef5ec] font-medium">
                  <UserPlus className="w-3.5 h-3.5 text-[#9CFC33]" /> Invite People
                </button>
                {showInvite && (
                  <div className="absolute bottom-full mb-2 left-0 right-0 bg-[#0d1f14] border border-[#48C078]/40 rounded-xl shadow-2xl p-2 space-y-2 z-50">
                    <input type="text" value={inviteSearch} onChange={(e) => setInviteSearch(e.target.value)} placeholder="Search by username..." autoFocus
                      className="w-full px-3 py-1.5 bg-[#07110a] border border-[#309C48]/50 rounded-lg text-white placeholder-[#68846a] text-sm focus:outline-none focus:ring-2 focus:ring-[#9CFC33]/40" />
                    <ul className="max-h-48 overflow-y-auto space-y-0.5">
                      {filteredUsers.length === 0 && <li className="text-xs text-[#78967a] px-2 py-1.5">No users found</li>}
                      {filteredUsers.map((u) => (
                        <li key={u.id}>
                          <button onClick={() => handleInviteUser(u.id)}
                            className="w-full flex items-center gap-2 px-2 py-1.5 rounded-lg hover:bg-[#163322] text-left transition-colors">
                            <Avatar username={u.username} avatarUrl={u.avatar_url} designId={u.equipped_design_id} size={20} />
                            <span className="text-sm text-[#eef5ec] truncate">{u.username}</span>
                            <UserPlus className="w-3.5 h-3.5 text-[#9CFC33] ml-auto" />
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
