import type React from 'react';
import { useState, useEffect, useRef, useCallback, type FormEvent } from 'react';
import {
  Send, LogOut, Users, Loader2, Menu, Hash, Globe, Lock, Trash2, MessageCircle,
  Check, CheckCheck, Phone, Video, ImagePlus, BarChart3, Pencil, X, MoreVertical,
  Reply, Camera, Link2, User, CalendarDays, Coins, Zap, Sparkles, ShoppingBag, Clapperboard, Gift,
} from 'lucide-react';
import { supabase } from '@/lib/supabase';
import type { Message, PresenceUser, Profile, Room, Poll } from '@/lib/types';
import { getRoleBadge } from '@/lib/roles';
import { getDopeProgress } from '@/lib/dopesStore';
import { findYouTubeShortsUrlsInText, type ShortVideo } from '@/lib/youtubeShorts';
import { Avatar } from '@/components/Avatar';
import { EmojiPicker } from '@/components/EmojiPicker';
import { AnimatedSticker } from '@/components/AnimatedSticker';
import {
  encodeStickerMessage,
  formatMessagePreview,
  parseStickerMessage,
  type StickerId,
} from '@/lib/emojiStickerCatalog';
import { BackgroundPicker, BACKGROUNDS } from '@/components/BackgroundPicker';
import {
  buildCustomChatBgStyle,
  loadStoredChatBgId,
  resolveChatBgId,
  saveStoredChatBgId,
} from '@/lib/chatBackground';
import {
  isSafeAudioUrl,
  isSafeHttpUrl,
  isSafeImageUrl,
  sanitizeStorageFilename,
  validateImageUpload,
} from '@/lib/security';
import { UserProfileCard } from '@/components/UserProfileCard';
import { RoomMembersPanel } from '@/components/RoomMembersPanel';
import { useRoomMembers } from '@/hooks/useRoomMembers';
import { PollMessage } from '@/components/PollMessage';
import { PollComposer } from '@/components/PollComposer';
import { MeetingChatCard } from '@/components/MeetingChatCard';
import { CreateMeetingModal } from '@/components/CreateMeetingModal';
import { useMeetings } from '@/hooks/useMeetings';
import { VoiceRecorder, VoicePlayer } from '@/components/VoiceRecorder';
import { GlassButton } from '@/components/GlassButton';
import { DragToReply } from '@/components/DragToReply';
import { DopesStoreView } from '@/components/doomsday/DopesStoreView';
import {
  NAMEPLATE_SUBSTATUS,
  ProfileNameplate,
  resolveNameplateKey,
} from '@/components/doomsday/ProfileNameplate';
import {
  ShortsFeedView,
  type ShareShortResult,
  type ShareShortTarget,
} from '@/components/doomsday/ShortsFeedView';
import { InlineShortCard } from '@/components/doomsday/InlineShortCard';
import type { FriendWithProfile } from '@/hooks/useFriends';

interface ChatRoomProps {
  profile: Profile;
  room: Room;
  allRooms: Room[];
  friends: FriendWithProfile[];
  subRoomId: string | null;
  activeSubRoomName: string | null;
  isOwnerUser: boolean;
  canModerateUser: boolean;
  storeOpen: boolean;
  shortsOpen: boolean;
  initialShortVideoId: string | null;
  onClearInitialShortVideo: () => void;
  hammerEnabled: boolean;
  dopeRewardBanner: string | null;
  onToggleHammer: () => void;
  onReplayIntro: () => void;
  onOpenStore: () => void;
  onCloseStore: () => void;
  onOpenShorts: (videoId?: string) => void;
  onCloseShorts: () => void;
  onNavigateToSharedTarget: (room: Room, subRoomId: string | null) => void;
  onBuyOrToggleDesign: (designId: string) => Promise<{
    ok: boolean;
    message: string;
    tone: 'success' | 'error';
  }>;
  onTriggerMjolnir: () => void;
  onTriggerDoomDelete: () => void;
  onTriggerShieldRoll: () => void;
  onMessageSentForDopes: () => Promise<void>;
  onSignOut: () => Promise<void>;
  onToggleSidebar: () => void;
  onStartDM: (userId: string) => Promise<Room | null>;
  onRoomRead: (roomId: string) => void;
  onStartCall: (
    roomId: string,
    peerId: string,
    peerName: string,
    peerAvatar: string | null,
    options?: { video?: boolean },
  ) => void;
  onJoinByCode: (code: string) => Promise<Room | null>;
  onRenameRoom: (roomId: string, newName: string) => Promise<boolean>;
  onUpdateServerIcon: (roomId: string, iconUrl: string) => Promise<boolean>;
  onOpenProfileEditor: () => void;
  onOpenGiftDopes: (recipientId?: string) => void;
  onUpdateBgDesign: (designId: string) => Promise<boolean>;
  onVoiceRecordingChange?: (recording: boolean, duration: number) => void;
}

const LOAD_LIMIT = 100;
const JOIN_CODE_REGEX = /\b([A-Z0-9]{6,8})\b/g;

function formatTime(iso: string): string {
  const d = new Date(iso);
  return d.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
}

function formatDateLabel(iso: string): string {
  const d = new Date(iso);
  const today = new Date();
  const yesterday = new Date();
  yesterday.setDate(today.getDate() - 1);
  if (d.toDateString() === today.toDateString()) return 'Today';
  if (d.toDateString() === yesterday.toDateString()) return 'Yesterday';
  return d.toLocaleDateString([], { month: 'short', day: 'numeric', year: 'numeric' });
}

function renderContentWithCodes(
  content: string,
  onJoinCode: (code: string) => void,
  isOwn: boolean,
): React.ReactNode {
  if (!content) return null;
  const parts: React.ReactNode[] = [];
  let lastIndex = 0;
  let match: RegExpExecArray | null;
  const regex = new RegExp(JOIN_CODE_REGEX);
  let key = 0;
  while ((match = regex.exec(content)) !== null) {
    if (match.index > lastIndex) {
      parts.push(content.slice(lastIndex, match.index));
    }
    const code = match[1];
    parts.push(
      <span key={`code-${key++}`} className="inline-flex flex-col gap-0.5 align-middle">
        <code
          className={`font-mono text-xs px-1.5 py-0.5 rounded ${
            isOwn ? 'bg-white/15 text-[#9CFC33]' : 'bg-[#309C48]/25 text-[#9CFC33]'
          } font-bold tracking-wider`}
        >
          {code}
        </code>
        <button
          onClick={() => onJoinCode(code)}
          className={`text-[10px] font-medium px-1.5 py-0.5 rounded ${
            isOwn
              ? 'bg-white/10 hover:bg-white/20 text-white'
              : 'bg-[#309C48]/25 hover:bg-[#309C48]/40 text-[#9CFC33]'
          } transition-colors`}
        >
          Join Server
        </button>
      </span>,
    );
    lastIndex = match.index + match[0].length;
  }
  if (lastIndex < content.length) {
    parts.push(content.slice(lastIndex));
  }
  return <span className="break-words">{parts}</span>;
}

interface MessageMenuState {
  messageId: string;
  x: number;
  y: number;
}

export function ChatRoom({
  profile,
  room,
  allRooms,
  friends,
  subRoomId,
  activeSubRoomName,
  isOwnerUser,
  canModerateUser,
  storeOpen,
  shortsOpen,
  initialShortVideoId,
  onClearInitialShortVideo,
  hammerEnabled,
  dopeRewardBanner,
  onToggleHammer,
  onReplayIntro,
  onOpenStore,
  onCloseStore,
  onOpenShorts,
  onCloseShorts,
  onNavigateToSharedTarget,
  onBuyOrToggleDesign,
  onTriggerMjolnir,
  onTriggerDoomDelete,
  onTriggerShieldRoll,
  onMessageSentForDopes,
  onSignOut,
  onToggleSidebar,
  onStartDM,
  onRoomRead,
  onStartCall,
  onJoinByCode,
  onRenameRoom,
  onUpdateServerIcon,
  onOpenGiftDopes,
  onUpdateBgDesign,
  onVoiceRecordingChange,
}: ChatRoomProps) {
  const isDM = room.dm_participant_a !== null;
  const isModInspectingDM =
    isDM && room.dm_participant_a !== profile.id && room.dm_participant_b !== profile.id;
  const canSend = !isModInspectingDM && (isDM || !room.is_public || isOwnerUser);
  const canManage = room.owner_id === profile.id || isOwnerUser;
  const canModerate = canModerateUser;
  const [messages, setMessages] = useState<Message[]>([]);
  const [input, setInput] = useState('');
  const [, setPresence] = useState<Record<string, PresenceUser>>({});
  const [loadingMore, setLoadingMore] = useState(false);
  const [hasMore, setHasMore] = useState(true);
  const [sending, setSending] = useState(false);
  const [messageAvatars, setMessageAvatars] = useState<Record<string, string | null>>({});
  const [senderDesigns, setSenderDesigns] = useState<Record<string, string | null>>({});
  const [messageReads, setMessageReads] = useState<Record<string, number>>({});
  const [senderDisplayNames, setSenderDisplayNames] = useState<Record<string, string | null>>({});
  const [senderRoleMeta, setSenderRoleMeta] = useState<
    Record<string, Pick<Profile, 'username' | 'is_permanent_owner' | 'mod_expires_at'>>
  >({});
  const [dmOtherAvatar, setDmOtherAvatar] = useState<string | null>(null);
  const [dmOtherDisplayName, setDmOtherDisplayName] = useState<string | null>(null);
  const [dmOtherDesignId, setDmOtherDesignId] = useState<string | null>(null);
  const [dmOtherNameplateId, setDmOtherNameplateId] = useState<string | null>(null);
  const [dmOtherStatus, setDmOtherStatus] = useState<string>('offline');
  const [dmInspectLabel, setDmInspectLabel] = useState<string | null>(null);
  const [membersOpen, setMembersOpen] = useState(false);
  const [showPollComposer, setShowPollComposer] = useState(false);
  const [imageUploading, setImageUploading] = useState(false);
  const [pollsMap, setPollsMap] = useState<Record<string, Poll>>({});
  const [showMeetingComposer, setShowMeetingComposer] = useState(false);
  const { meetingsMap, loadMeetings, setRsvp, createMeeting } = useMeetings(room.id, profile.id, profile.username);
  const [editingRoomName, setEditingRoomName] = useState(false);
  const [newRoomName, setNewRoomName] = useState('');
  const [renamingBusy, setRenamingBusy] = useState(false);
  const [, setJoinStatus] = useState<Record<string, 'idle' | 'joining' | 'joined' | 'error'>>({});
  const [menuOpen, setMenuOpen] = useState<MessageMenuState | null>(null);
  const [replyTo, setReplyTo] = useState<Message | null>(null);
  const [deletingMsgId, setDeletingMsgId] = useState<string | null>(null);
  const [deletedForMe, setDeletedForMe] = useState<Set<string>>(new Set());
  const [serverIconBusy, setServerIconBusy] = useState(false);
  const [iconUrlDialog, setIconUrlDialog] = useState(false);
  const [iconUrlInput, setIconUrlInput] = useState('');
  const [iconUrlError, setIconUrlError] = useState(false);
  const [viewingUserId, setViewingUserId] = useState<string | null>(null);
  const [lightboxImage, setLightboxImage] = useState<string | null>(null);
  const { members } = useRoomMembers(room.id);
  const knownBgIds = new Set(BACKGROUNDS.map((b) => b.id));
  const [bgId, setBgId] = useState<string>(() =>
    resolveChatBgId({
      profileBgDesign: profile.bg_design,
      storedBgId: loadStoredChatBgId(profile.id),
      knownPresetIds: knownBgIds,
    }),
  );

  useEffect(() => {
    setBgId(
      resolveChatBgId({
        profileBgDesign: profile.bg_design,
        storedBgId: loadStoredChatBgId(profile.id),
        knownPresetIds: new Set(BACKGROUNDS.map((b) => b.id)),
      }),
    );
  }, [profile.id, profile.bg_design]);

  const activeBg = bgId.startsWith('custom:')
    ? { id: bgId, name: 'Custom', style: buildCustomChatBgStyle(bgId), preview: {} }
    : BACKGROUNDS.find((b) => b.id === bgId) || BACKGROUNDS[0];

  const handleBgChange = useCallback(
    (id: string) => {
      setBgId(id);
      saveStoredChatBgId(profile.id, id);
      void onUpdateBgDesign(id);
    },
    [profile.id, onUpdateBgDesign],
  );

  const scrollRef = useRef<HTMLDivElement | null>(null);
  const bottomRef = useRef<HTMLDivElement | null>(null);
  const inputRef = useRef<HTMLInputElement | null>(null);
  const imageInputRef = useRef<HTMLInputElement | null>(null);
  const serverIconInputRef = useRef<HTMLInputElement | null>(null);
  const isPinnedRef = useRef(true);
  const oldestRef = useRef<string | null>(null);
  const menuRef = useRef<HTMLDivElement | null>(null);

  const scrollToBottom = useCallback((behavior: ScrollBehavior = 'smooth') => {
    bottomRef.current?.scrollIntoView({ behavior });
  }, []);

  useEffect(() => {
    if (!shortsOpen && !storeOpen) {
      requestAnimationFrame(() => scrollToBottom('auto'));
    }
  }, [shortsOpen, storeOpen, scrollToBottom]);

  const fetchMessageReads = useCallback(async (msgs: Message[]) => {
    const ownMsgIds = msgs.filter((m) => m.user_id === profile.id && !m.id.startsWith('optimistic-')).map((m) => m.id);
    if (ownMsgIds.length === 0) return;
    const { data } = await supabase
      .from('message_reads')
      .select('message_id, user_id')
      .in('message_id', ownMsgIds);
    if (data) {
      const counts: Record<string, number> = {};
      (data as { message_id: string; user_id: string }[]).forEach((r) => {
        if (r.user_id !== profile.id) {
          counts[r.message_id] = (counts[r.message_id] || 0) + 1;
        }
      });
      setMessageReads((prev) => ({ ...prev, ...counts }));
    }
  }, [profile.id]);

  const markMessagesRead = useCallback(async (_roomId: string, msgs: Message[]) => {
    const otherMsgIds = msgs.filter((m) => m.user_id !== profile.id && !m.id.startsWith('optimistic-')).map((m) => m.id);
    if (otherMsgIds.length === 0) return;
    const rows = otherMsgIds.map((id) => ({ message_id: id, user_id: profile.id }));
    const { error } = await supabase
      .from('message_reads')
      .upsert(rows, { onConflict: 'message_id,user_id', ignoreDuplicates: true });
    if (error) console.error('Failed to mark messages read:', error.message);
  }, [profile.id]);

  const fetchMessageAvatars = useCallback(async (msgs: Message[]) => {
    const userIds = [...new Set(msgs.map((m) => m.user_id).filter((id) => id && id !== profile.id))];
    if (userIds.length === 0) return;
    const { data } = await supabase
      .from('profiles')
      .select('id, username, avatar_url, display_name, equipped_design_id, is_permanent_owner, mod_expires_at')
      .in('id', userIds);
    if (data) {
      const avMap: Record<string, string | null> = {};
      const dnMap: Record<string, string | null> = {};
      const dsMap: Record<string, string | null> = {};
      const roleMap: Record<string, Pick<Profile, 'username' | 'is_permanent_owner' | 'mod_expires_at'>> = {};
      data.forEach((p: {
        id: string;
        username?: string;
        avatar_url: string | null;
        display_name: string | null;
        equipped_design_id?: string | null;
        is_permanent_owner?: boolean | null;
        mod_expires_at?: string | null;
      }) => {
        avMap[p.id] = p.avatar_url;
        dnMap[p.id] = p.display_name;
        dsMap[p.id] = p.equipped_design_id ?? null;
        roleMap[p.id] = {
          username: p.username || '',
          is_permanent_owner: p.is_permanent_owner ?? false,
          mod_expires_at: p.mod_expires_at ?? null,
        };
      });
      setMessageAvatars((prev) => ({ ...prev, ...avMap }));
      setSenderDisplayNames((prev) => ({ ...prev, ...dnMap }));
      setSenderDesigns((prev) => ({ ...prev, ...dsMap }));
      setSenderRoleMeta((prev) => ({ ...prev, ...roleMap }));
    }
  }, [profile.id]);

  const fetchPolls = useCallback(async (msgs: Message[]) => {
    const pollIds = msgs.map((m) => m.poll_id).filter(Boolean) as string[];
    if (pollIds.length === 0) return;
    const uniqueIds = [...new Set(pollIds)];
    const { data: pollData } = await supabase
      .from('polls')
      .select('id, room_id, question, created_by, created_at, closed_at')
      .in('id', uniqueIds);
    if (!pollData) return;
    const { data: optData } = await supabase
      .from('poll_options')
      .select('id, poll_id, text, ordinal')
      .in('poll_id', uniqueIds);
    const pollMap: Record<string, Poll> = {};
    (pollData as Poll[]).forEach((p) => {
      pollMap[p.id] = { ...p, options: [] };
    });
    if (optData) {
      (optData as Poll['options']).forEach((o) => {
        if (pollMap[o.poll_id]) pollMap[o.poll_id].options.push(o);
      });
    }
    setPollsMap((prev) => ({ ...prev, ...pollMap }));
  }, []);

  const loadDeletedForMe = useCallback(async () => {
    const { data } = await supabase
      .from('message_deletions')
      .select('message_id')
      .eq('user_id', profile.id);
    if (data) {
      setDeletedForMe(new Set((data as { message_id: string }[]).map((r) => r.message_id)));
    }
  }, [profile.id]);

  useEffect(() => {
    loadDeletedForMe();
  }, [loadDeletedForMe]);

  useEffect(() => {
    if (!isDM) {
      setDmOtherAvatar(null);
      setDmOtherDesignId(null);
      setDmOtherNameplateId(null);
      setDmInspectLabel(null);
      return;
    }
    if (isModInspectingDM) {
      const ids = [room.dm_participant_a, room.dm_participant_b].filter(Boolean) as string[];
      supabase
        .from('profiles')
        .select('id, username, display_name, avatar_url, equipped_design_id, equipped_nameplate_id')
        .in('id', ids)
        .then(({ data }) => {
          const rows = (data as { id: string; username: string; display_name: string | null; avatar_url: string | null; equipped_design_id?: string | null; equipped_nameplate_id?: string | null }[]) ?? [];
          const profA = rows.find((p) => p.id === room.dm_participant_a);
          const profB = rows.find((p) => p.id === room.dm_participant_b);
          const labelA = profA ? (profA.display_name || profA.username) : 'Unknown';
          const labelB = profB ? (profB.display_name || profB.username) : 'Unknown';
          setDmInspectLabel(`${labelA} ↔ ${labelB}`);
          setDmOtherAvatar(profA?.avatar_url ?? null);
          setDmOtherDesignId(profA?.equipped_design_id ?? null);
          setDmOtherNameplateId(profA?.equipped_nameplate_id ?? null);
          setDmOtherStatus('offline');
        });
      return;
    }
    setDmInspectLabel(null);
    const otherId =
      room.dm_participant_a === profile.id
        ? room.dm_participant_b
        : room.dm_participant_a;
    if (!otherId) return;
    let cancelled = false;
    supabase
      .from('profiles')
      .select('username, avatar_url, display_name, status, equipped_design_id, equipped_nameplate_id')
      .eq('id', otherId)
      .maybeSingle()
      .then(({ data }) => {
        if (cancelled) return;
        setDmOtherAvatar(data?.avatar_url ?? null);
        setDmOtherDisplayName(data?.display_name || data?.username || null);
        setDmOtherStatus(data?.status ?? 'offline');
        setDmOtherDesignId(data?.equipped_design_id ?? null);
        setDmOtherNameplateId(data?.equipped_nameplate_id ?? null);
      });
    const peerChannel = supabase
      .channel(`dm-peer:${otherId}`)
      .on(
        'postgres_changes',
        { event: 'UPDATE', schema: 'public', table: 'profiles', filter: `id=eq.${otherId}` },
        (payload) => {
          const row = payload.new as {
            username?: string;
            avatar_url?: string | null;
            display_name?: string | null;
            status?: string;
            equipped_design_id?: string | null;
            equipped_nameplate_id?: string | null;
          };
          if (row.status) setDmOtherStatus(row.status);
          if (row.display_name || row.username) {
            setDmOtherDisplayName(row.display_name || row.username || null);
          }
          if (row.avatar_url !== undefined) setDmOtherAvatar(row.avatar_url ?? null);
          if (row.equipped_design_id !== undefined) setDmOtherDesignId(row.equipped_design_id ?? null);
          if (row.equipped_nameplate_id !== undefined) setDmOtherNameplateId(row.equipped_nameplate_id ?? null);
        },
      )
      .subscribe();
    return () => {
      cancelled = true;
      supabase.removeChannel(peerChannel);
    };
  }, [isDM, isModInspectingDM, room.dm_participant_a, room.dm_participant_b, profile.id]);

  const loadInitial = useCallback(async () => {
    let query = supabase
      .from('messages')
      .select('id, user_id, username, content, created_at, room_id, sub_room_id, image_url, voice_url, voice_duration, poll_id, meeting_id, reply_to')
      .eq('room_id', room.id)
      .order('created_at', { ascending: false })
      .limit(LOAD_LIMIT);
    if (subRoomId) {
      query = query.eq('sub_room_id', subRoomId);
    } else {
      query = query.is('sub_room_id', null);
    }
    const { data, error } = await query;

    if (error) {
      console.error('Failed to load messages:', error.message);
      return;
    }
    const ordered = (data as Message[]).reverse();
    setMessages(ordered);
    setHasMore(ordered.length >= LOAD_LIMIT);
    if (ordered.length > 0) oldestRef.current = ordered[0].created_at;
    setTimeout(() => scrollToBottom('auto'), 0);
    fetchMessageAvatars(ordered);
    fetchMessageReads(ordered);
    markMessagesRead(room.id, ordered);
    await Promise.all([fetchPolls(ordered), loadMeetings(ordered)]);
    setTimeout(() => scrollToBottom('auto'), 60);
  }, [room.id, subRoomId, scrollToBottom, fetchMessageAvatars, fetchMessageReads, markMessagesRead, fetchPolls, loadMeetings]);

  useEffect(() => {
    setMessages([]);
    setHasMore(true);
    setMessageAvatars({});
    setPollsMap({});
    setReplyTo(null);
    oldestRef.current = null;
    loadInitial();
    onRoomRead(room.id);

    const channel = supabase
      .channel(`room-${room.id}-${subRoomId ?? 'null'}`, { config: { presence: { key: profile.id } } })
      .on(
        'postgres_changes',
        { event: 'INSERT', schema: 'public', table: 'messages', filter: `room_id=eq.${room.id}` },
        (payload) => {
          const msg = payload.new as Message;
          if (subRoomId ? msg.sub_room_id !== subRoomId : msg.sub_room_id !== null) return;
          setMessages((prev) => {
            if (prev.some((m) => m.id === msg.id)) return prev;
            const ownOptimistic = prev.find(
              (m) =>
                m.id.startsWith('optimistic-') &&
                m.user_id === msg.user_id &&
                m.content === msg.content,
            );
            if (ownOptimistic) {
              return prev.map((m) => (m.id === ownOptimistic.id ? msg : m));
            }
            return [...prev, msg];
          });
          fetchMessageAvatars([msg]);
          fetchMessageReads([msg]);
          if (msg.poll_id) fetchPolls([msg]);
          if (msg.meeting_id) loadMeetings([msg]);
          if (isPinnedRef.current) {
            setTimeout(() => scrollToBottom('smooth'), 0);
          }
          if (msg.user_id !== profile.id) {
            onRoomRead(room.id);
            markMessagesRead(room.id, [msg]);
          }
        },
      )
      .on(
        'postgres_changes',
        { event: 'DELETE', schema: 'public', table: 'messages', filter: `room_id=eq.${room.id}` },
        (payload) => {
          const deletedId = (payload.old as Message).id;
          setMessages((prev) => prev.filter((m) => m.id !== deletedId));
        },
      )
      .on(
        'postgres_changes',
        { event: 'INSERT', schema: 'public', table: 'message_reads' },
        (payload) => {
          const read = payload.new as { message_id: string; user_id: string };
          if (read.user_id === profile.id) return;
          setMessageReads((prev) => ({
            ...prev,
            [read.message_id]: (prev[read.message_id] || 0) + 1,
          }));
        },
      )
      .on('presence', { event: 'sync' }, () => {
        const state = channel.presenceState() as Record<
          string,
          { username: string; joined_at: number; avatar_url?: string | null }[]
        >;
        const next: Record<string, PresenceUser> = {};
        Object.entries(state).forEach(([key, metas]) => {
          if (metas.length > 0) {
            next[key] = {
              username: metas[0].username,
              joined_at: metas[0].joined_at,
              avatar_url: metas[0].avatar_url ?? null,
            };
          }
        });
        setPresence(next);
      })
      .subscribe(async (status) => {
        if (status === 'SUBSCRIBED') {
          await channel.track({
            username: profile.username,
            joined_at: Date.now(),
            avatar_url: profile.avatar_url,
          });
        }
      });

    return () => {
      supabase.removeChannel(channel);
    };
  }, [room.id, subRoomId, profile.id, profile.username, profile.avatar_url, loadInitial, scrollToBottom, fetchMessageAvatars, fetchMessageReads, markMessagesRead, onRoomRead, fetchPolls, loadMeetings]);

  const handleScroll = () => {
    const el = scrollRef.current;
    if (!el) return;
    const nearBottom = el.scrollHeight - el.scrollTop - el.clientHeight < 80;
    isPinnedRef.current = nearBottom;
  };

  const loadMore = async () => {
    if (loadingMore || !hasMore || !oldestRef.current) return;
    setLoadingMore(true);
    const prevScrollHeight = scrollRef.current?.scrollHeight ?? 0;

    let moreQuery = supabase
      .from('messages')
      .select('id, user_id, username, content, created_at, room_id, sub_room_id, image_url, voice_url, voice_duration, poll_id, meeting_id, reply_to')
      .eq('room_id', room.id)
      .order('created_at', { ascending: false })
      .lt('created_at', oldestRef.current)
      .limit(LOAD_LIMIT);
    if (subRoomId) {
      moreQuery = moreQuery.eq('sub_room_id', subRoomId);
    } else {
      moreQuery = moreQuery.is('sub_room_id', null);
    }
    const { data, error } = await moreQuery;

    if (error) {
      console.error('Failed to load older messages:', error.message);
      setLoadingMore(false);
      return;
    }
    const older = (data as Message[]).reverse();
    if (older.length === 0) {
      setHasMore(false);
      setLoadingMore(false);
      return;
    }
    setMessages((prev) => [...older, ...prev]);
    oldestRef.current = older[0].created_at;
    if (older.length < LOAD_LIMIT) setHasMore(false);
    fetchMessageAvatars(older);
    fetchMessageReads(older);
    fetchPolls(older);
    loadMeetings(older);

    requestAnimationFrame(() => {
      const el = scrollRef.current;
      if (el) {
        el.scrollTop = el.scrollHeight - prevScrollHeight;
      }
    });
    setLoadingMore(false);
  };

  const sendTextMessage = async (rawText: string, clearComposer = false) => {
    const text = rawText.trim();
    if (!text || sending || !canSend) return;
    setSending(true);
    if (clearComposer) setInput('');

    const tempId = `optimistic-${Date.now()}`;
    const optimistic: Message = {
      id: tempId,
      user_id: profile.id,
      username: profile.username,
      content: text,
      created_at: new Date().toISOString(),
      room_id: room.id,
      sub_room_id: subRoomId,
      image_url: null,
      voice_url: null,
      voice_duration: null,
      poll_id: null,
      reply_to: replyTo?.id ?? null,
    };
    setMessages((prev) => [...prev, optimistic]);
    isPinnedRef.current = true;
    setTimeout(() => scrollToBottom('smooth'), 0);
    const currentReplyTo = replyTo;
    setReplyTo(null);

    const insertPayload: Record<string, unknown> = {
      content: text,
      username: profile.username,
      room_id: room.id,
      user_id: profile.id,
    };
    if (subRoomId) insertPayload.sub_room_id = subRoomId;
    if (currentReplyTo) insertPayload.reply_to = currentReplyTo.id;
    const { data, error } = await supabase
      .from('messages')
      .insert(insertPayload)
      .select('id, user_id, username, content, created_at, room_id, sub_room_id, image_url, voice_url, voice_duration, poll_id, meeting_id, reply_to')
      .maybeSingle();

    if (error) {
      setMessages((prev) => prev.filter((m) => m.id !== tempId));
      if (clearComposer) setInput(text);
      if (currentReplyTo) setReplyTo(currentReplyTo);
      console.error('Failed to send:', error.message);
    } else if (data) {
      setMessages((prev) =>
        prev.map((m) => (m.id === tempId ? (data as Message) : m)),
      );
      onTriggerMjolnir();
      await onMessageSentForDopes();
    }
    setSending(false);
  };

  const send = async (e: FormEvent) => {
    e.preventDefault();
    await sendTextMessage(input, true);
  };

  const sendSticker = async (stickerId: StickerId, optionalText?: string) => {
    await sendTextMessage(encodeStickerMessage(stickerId, optionalText), false);
  };

  const handleShareShortToTarget = async (
    short: ShortVideo,
    target: ShareShortTarget,
    note?: string,
  ): Promise<ShareShortResult> => {
    const cleanNote = (note || '').trim();
    const messageText = cleanNote
      ? `${cleanNote}\n${short.title} — ${short.shortsUrl}`
      : `${short.title} — ${short.shortsUrl}`;

    if (target.kind === 'room') {
      if (target.room.id === room.id && !isDM) {
        await sendTextMessage(messageText, false);
        return {
          ok: true,
          targetLabel: target.label,
          resolvedRoom: target.room,
          resolvedSubRoomId: subRoomId,
        };
      }

      const { data: targetSubRooms } = await supabase
        .from('sub_rooms')
        .select('id, type, ordinal, created_at')
        .eq('room_id', target.room.id)
        .order('ordinal', { ascending: true })
        .order('created_at', { ascending: true });

      const textSub = (targetSubRooms as { id: string; type: string }[] | null)?.find(
        (sr) => sr.type === 'text',
      );
      const targetSubId = textSub?.id ?? null;

      const payload: Record<string, unknown> = {
        content: messageText,
        username: profile.username,
        room_id: target.room.id,
        user_id: profile.id,
      };
      if (targetSubId) payload.sub_room_id = targetSubId;

      const { error } = await supabase.from('messages').insert(payload);
      if (error) {
        return {
          ok: false,
          targetLabel: target.label,
          resolvedRoom: null,
          resolvedSubRoomId: null,
          error: error.message || 'Could not share Short to room.',
        };
      }

      onTriggerMjolnir();
      await onMessageSentForDopes();
      return {
        ok: true,
        targetLabel: target.label,
        resolvedRoom: target.room,
        resolvedSubRoomId: targetSubId,
      };
    }

    let resolvedDmRoom: Room | null = null;
    if (target.roomId) {
      resolvedDmRoom = allRooms.find((r) => r.id === target.roomId) ?? null;
    }
    if (!resolvedDmRoom) {
      const { data: dmData, error: dmErr } = await supabase.rpc('start_dm', {
        p_other_user_id: target.userId,
      });
      if (dmErr || !dmData) {
        return {
          ok: false,
          targetLabel: target.label,
          resolvedRoom: null,
          resolvedSubRoomId: null,
          error: dmErr?.message || 'Could not start direct message.',
        };
      }
      resolvedDmRoom = dmData as unknown as Room;
    }

    if (resolvedDmRoom.id === room.id) {
      await sendTextMessage(messageText, false);
      return {
        ok: true,
        targetLabel: target.label,
        resolvedRoom: resolvedDmRoom,
        resolvedSubRoomId: null,
      };
    }

    const { error: insertErr } = await supabase.from('messages').insert({
      content: messageText,
      username: profile.username,
      room_id: resolvedDmRoom.id,
      user_id: profile.id,
    });
    if (insertErr) {
      return {
        ok: false,
        targetLabel: target.label,
        resolvedRoom: null,
        resolvedSubRoomId: null,
        error: insertErr.message || 'Could not send direct message.',
      };
    }

    onTriggerMjolnir();
    await onMessageSentForDopes();
    return {
      ok: true,
      targetLabel: target.label,
      resolvedRoom: resolvedDmRoom,
      resolvedSubRoomId: null,
    };
  };

  const handleImageUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file || !canSend) return;
    const check = validateImageUpload(file);
    if (!check.ok) {
      console.warn(check.error);
      if (imageInputRef.current) imageInputRef.current.value = '';
      return;
    }
    setImageUploading(true);
    const safeName = sanitizeStorageFilename(file.name);
    const fileName = `${profile.id}-${Date.now()}-${safeName}`;
    const { error: upErr } = await supabase.storage
      .from('chat-images')
      .upload(fileName, file, { contentType: file.type || `image/${check.extension}` });
    if (upErr) {
      console.error('Image upload failed:', upErr.message);
      setImageUploading(false);
      if (imageInputRef.current) imageInputRef.current.value = '';
      return;
    }
    const { data: urlData } = supabase.storage.from('chat-images').getPublicUrl(fileName);
    const imageUrl = urlData.publicUrl;
    if (!isSafeImageUrl(imageUrl)) {
      console.error('Image upload returned unsafe URL');
      setImageUploading(false);
      if (imageInputRef.current) imageInputRef.current.value = '';
      return;
    }

    const tempId = `optimistic-${Date.now()}`;
    const optimistic: Message = {
      id: tempId,
      user_id: profile.id,
      username: profile.username,
      content: '',
      created_at: new Date().toISOString(),
      room_id: room.id,
      sub_room_id: subRoomId,
      image_url: imageUrl,
      voice_url: null,
      voice_duration: null,
      poll_id: null,
      reply_to: null,
    };
    setMessages((prev) => [...prev, optimistic]);
    isPinnedRef.current = true;
    setTimeout(() => scrollToBottom('smooth'), 0);

    const imgInsert: Record<string, unknown> = {
      room_id: room.id,
      user_id: profile.id,
      username: profile.username,
      content: '',
      image_url: imageUrl,
    };
    if (subRoomId) imgInsert.sub_room_id = subRoomId;
    const { error: msgErr } = await supabase.from('messages').insert(imgInsert);
    if (msgErr) {
      setMessages((prev) => prev.filter((m) => m.id !== tempId));
      console.error('Image message insert failed:', msgErr.message);
    } else {
      setMessages((prev) => prev.map((m) => (m.id === tempId ? { ...m, id: `sent-${tempId}` } : m)));
      onTriggerMjolnir();
      await onMessageSentForDopes();
    }
    setImageUploading(false);
    if (imageInputRef.current) imageInputRef.current.value = '';
  };

  const handleServerIconUrl = async () => {
    const url = iconUrlInput.trim();
    if (!url) return;
    if (!isSafeHttpUrl(url)) {
      setIconUrlError(true);
      return;
    }
    setServerIconBusy(true);
    await onUpdateServerIcon(room.id, url);
    setServerIconBusy(false);
    setIconUrlDialog(false);
    setIconUrlInput('');
    setIconUrlError(false);
  };

  const handleServerIconUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file || !(canManage || canModerate)) return;
    const check = validateImageUpload(file);
    if (!check.ok) {
      console.warn(check.error);
      if (serverIconInputRef.current) serverIconInputRef.current.value = '';
      return;
    }
    setServerIconBusy(true);
    const safeName = sanitizeStorageFilename(file.name);
    const fileName = `server-${room.id}-${Date.now()}-${safeName}`;
    const { error: upErr } = await supabase.storage
      .from('chat-images')
      .upload(fileName, file, { contentType: file.type || `image/${check.extension}` });
    if (upErr) {
      console.error('Server icon upload failed:', upErr.message);
      setServerIconBusy(false);
      if (serverIconInputRef.current) serverIconInputRef.current.value = '';
      return;
    }
    const { data: urlData } = supabase.storage.from('chat-images').getPublicUrl(fileName);
    if (!isSafeImageUrl(urlData.publicUrl)) {
      setServerIconBusy(false);
      if (serverIconInputRef.current) serverIconInputRef.current.value = '';
      return;
    }
    await onUpdateServerIcon(room.id, urlData.publicUrl);
    setServerIconBusy(false);
    if (serverIconInputRef.current) serverIconInputRef.current.value = '';
  };

  const deleteMessageForMe = async (msg: Message) => {
    setMenuOpen(null);
    setDeletedForMe((prev) => new Set(prev).add(msg.id));
    setMessages((prev) => prev.filter((m) => m.id !== msg.id));
    const { error } = await supabase
      .from('message_deletions')
      .insert({ message_id: msg.id, user_id: profile.id });
    if (error) console.error('Failed to record delete-for-me:', error.message);
  };

  const deleteMessageModerator = async (msg: Message) => {
    setMenuOpen(null);
    setMessages((prev) => prev.filter((m) => m.id !== msg.id));
    const { error } = await supabase.rpc('moderator_delete_message', { p_message_id: msg.id });
    if (error) {
      console.error('Moderator delete failed:', error.message);
      loadInitial();
    }
  };

  const deleteMessageOwn = async (msg: Message) => {
    setMenuOpen(null);
    setMessages((prev) => prev.filter((m) => m.id !== msg.id));
    const { error } = await supabase.from('messages').delete().eq('id', msg.id);
    if (error) {
      console.error('Failed to delete:', error.message);
      loadInitial();
    }
  };

  const triggerDoomVaporizeDelete = (msg: Message, mode: 'own' | 'moderator' | 'forMe') => {
    setMenuOpen(null);
    if (profile.disable_doomsday_animations) {
      if (mode === 'own') void deleteMessageOwn(msg);
      else if (mode === 'moderator') void deleteMessageModerator(msg);
      else void deleteMessageForMe(msg);
      return;
    }
    onTriggerDoomDelete();
    setDeletingMsgId(msg.id);
    window.setTimeout(() => {
      if (mode === 'own') void deleteMessageOwn(msg);
      else if (mode === 'moderator') void deleteMessageModerator(msg);
      else void deleteMessageForMe(msg);
      setDeletingMsgId(null);
    }, 420);
  };

  const handleReplyAction = (msg: Message) => {
    setReplyTo(msg);
    setMenuOpen(null);
    onTriggerShieldRoll();
    inputRef.current?.focus();
  };

  const handleJoinCode = async (code: string) => {
    const key = code;
    setJoinStatus((prev) => ({ ...prev, [key]: 'joining' }));
    const result = await onJoinByCode(code);
    if (result) {
      setJoinStatus((prev) => ({ ...prev, [key]: 'joined' }));
    } else {
      setJoinStatus((prev) => ({ ...prev, [key]: 'error' }));
      setTimeout(() => setJoinStatus((prev) => { const n = { ...prev }; delete n[key]; return n; }), 3000);
    }
  };

  const handleRenameRoom = async () => {
    const name = newRoomName.trim();
    if (!name || renamingBusy) return;
    setRenamingBusy(true);
    const ok = await onRenameRoom(room.id, name);
    setRenamingBusy(false);
    if (ok) {
      setEditingRoomName(false);
    }
  };

  const handleMessageMenu = (e: React.MouseEvent, msg: Message) => {
    e.preventDefault();
    const rect = (e.currentTarget as HTMLElement).getBoundingClientRect();
    setMenuOpen({ messageId: msg.id, x: rect.left, y: rect.bottom + 4 });
  };

  useEffect(() => {
    if (!menuOpen) return;
    const handler = (e: MouseEvent) => {
      if (menuRef.current && !menuRef.current.contains(e.target as Node)) {
        setMenuOpen(null);
      }
    };
    document.addEventListener('mousedown', handler);
    return () => document.removeEventListener('mousedown', handler);
  }, [menuOpen]);

  const insertEmoji = useCallback((emoji: string) => {
    const inputEl = inputRef.current;
    if (!inputEl) {
      setInput((prev) => prev + emoji);
      return;
    }
    const start = inputEl.selectionStart ?? inputEl.value.length;
    const end = inputEl.selectionEnd ?? inputEl.value.length;
    const next = inputEl.value.slice(0, start) + emoji + inputEl.value.slice(end);
    setInput(next);
    requestAnimationFrame(() => {
      inputEl.focus();
      const pos = start + emoji.length;
      inputEl.setSelectionRange(pos, pos);
    });
  }, []);

  const RoomIcon = isDM ? MessageCircle : room.is_public ? Globe : Hash;
  const dmOtherId = isDM && !isModInspectingDM
    ? (room.dm_participant_a === profile.id ? room.dm_participant_b : room.dm_participant_a)
    : null;
  const dmDisplayLabel = isModInspectingDM && dmInspectLabel ? dmInspectLabel : (dmOtherDisplayName || room.name);
  const dmStatusColor =
    dmOtherStatus === 'online' ? 'bg-[#9CFC33]' :
    dmOtherStatus === 'dnd' ? 'bg-amber-400' : 'bg-slate-500';
  const dmStatusLabel = isModInspectingDM
    ? 'Private DM · Moderator view'
    : dmOtherStatus === 'online' ? 'Online' :
      dmOtherStatus === 'dnd' ? 'Do Not Disturb' : 'Offline';

  const menuMsg = menuOpen ? messages.find((m) => m.id === menuOpen.messageId) : null;
  const replyToMsg = replyTo ? messages.find((m) => m.id === replyTo.id) : null;
  const visibleMessages = messages.filter((m) => !deletedForMe.has(m.id));
  const dopes = profile.dopes ?? 0;
  const dopeProgress = getDopeProgress(profile.sent_messages_count ?? 0);

  return (
    <div
      className="flex-1 flex min-w-0 min-h-0 rounded-none md:rounded-2xl ios-liquid-panel border border-purple-400/25 shadow-2xl overflow-hidden"
      style={{
        background:
          'linear-gradient(180deg, rgba(12, 22, 32, 0.90) 0%, rgba(10, 34, 20, 0.86) 65%, rgba(16, 56, 31, 0.80) 100%)',
      }}
    >
      <div className="flex-1 flex flex-col min-w-0 min-h-0">
        {/* Doomsday Emerald + Purple Liquid Glass Header */}
        <header
          className="border-b border-purple-400/25 px-3 sm:px-5 py-2.5 sm:py-3 flex items-center justify-between gap-2 shrink-0 backdrop-blur-xl"
          style={{
            background:
              'linear-gradient(145deg, rgba(34, 22, 60, 0.82) 0%, rgba(10, 38, 22, 0.90) 54%, rgba(26, 86, 46, 0.84) 100%)',
          }}
        >
          <div className="flex items-center gap-2 min-w-0">
            <button
              onClick={onToggleSidebar}
              className="md:hidden text-[#b9c7b5] hover:text-white p-1.5 rounded-lg hover:bg-[#163322] transition-colors shrink-0"
              aria-label="Open servers"
            >
              <Menu className="w-5 h-5" />
            </button>

            {shortsOpen ? (
              <>
                <div className="w-9 h-9 rounded-xl bg-gradient-to-br from-[#309C48] to-[#15803d] border border-[#9CFC33]/40 flex items-center justify-center shadow-md shrink-0">
                  <Clapperboard className="w-5 h-5 text-white" strokeWidth={2.2} />
                </div>
                <div className="min-w-0">
                  <h1 className="text-[#eef5ec] font-bold text-sm sm:text-base leading-tight truncate">
                    YouTube Shorts
                  </h1>
                  <p className="text-[#b9c7b5] text-[11px] truncate hidden sm:block">
                    Watch &amp; share personalized YouTube Shorts
                  </p>
                </div>
              </>
            ) : storeOpen ? (
              <>
                <div className="w-9 h-9 rounded-xl bg-gradient-to-br from-[#c79442] to-[#309C48] border border-[#fde047]/40 flex items-center justify-center shadow-md shrink-0">
                  <ShoppingBag className="w-5 h-5 text-white" strokeWidth={2.2} />
                </div>
                <div className="min-w-0">
                  <h1 className="text-[#eef5ec] font-bold text-sm sm:text-base leading-tight truncate">
                    Dopes Store
                  </h1>
                  <p className="text-[#b9c7b5] text-[11px] truncate hidden sm:block">
                    Earn 10 Dopes every 10th message · Discord-style cosmetics
                  </p>
                </div>
              </>
            ) : isDM && dmOtherNameplateId && resolveNameplateKey(dmOtherNameplateId) ? (
              <div className="w-[215px] sm:w-[270px] min-w-0">
                <ProfileNameplate
                  themeId={dmOtherNameplateId}
                  variant="compact"
                  className="!h-[44px] !px-2.5 !rounded-xl"
                  leftSlot={
                    <span className="relative shrink-0">
                      <Avatar
                        username={room.name}
                        avatarUrl={dmOtherAvatar}
                        designId={dmOtherDesignId}
                        size={28}
                        className="shadow-md"
                      />
                      <span
                        className={`absolute -bottom-0.5 -right-0.5 w-2.5 h-2.5 rounded-full ring-2 ring-[#0b1811] ${dmStatusColor}`}
                      />
                    </span>
                  }
                  label={dmDisplayLabel}
                  substatus={dmStatusLabel}
                  rightSlot={<Lock className="w-3 h-3 text-white/65 shrink-0" />}
                  testId="dm-header-nameplate"
                />
              </div>
            ) : (
              <>
                {isDM ? (
                  <div className="relative shrink-0 hidden sm:block">
                    <Avatar username={room.name} avatarUrl={dmOtherAvatar} designId={dmOtherDesignId} size={36} className="shadow-md" />
                    <span className={`absolute -bottom-0.5 -right-0.5 w-3 h-3 rounded-full ring-2 ring-[#0b1811] ${dmStatusColor}`} />
                  </div>
                ) : room.icon_url && isSafeImageUrl(room.icon_url) ? (
                  <div className="relative shrink-0 group/icon hidden sm:block">
                    <img
                      src={room.icon_url}
                      alt={room.name}
                      referrerPolicy="no-referrer"
                      className="w-9 h-9 rounded-xl object-cover shadow-md border border-[#48C078]/35"
                    />
                    {(canManage || canModerate) && (
                      <div className="absolute inset-0 bg-black/70 rounded-xl flex flex-col items-center justify-center gap-1 opacity-0 group-hover/icon:opacity-100 transition-opacity">
                        <button
                          onClick={() => serverIconInputRef.current?.click()}
                          disabled={serverIconBusy}
                          className="text-white hover:text-[#9CFC33] transition-colors"
                          aria-label="Upload server icon"
                        >
                          {serverIconBusy ? <Loader2 className="w-4 h-4 animate-spin" /> : <Camera className="w-4 h-4" />}
                        </button>
                        <button
                          onClick={() => setIconUrlDialog(true)}
                          className="text-white hover:text-[#9CFC33] transition-colors"
                          aria-label="Paste image URL"
                        >
                          <Link2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    )}
                    <input ref={serverIconInputRef} type="file" accept="image/png,image/jpeg,image/webp,image/gif" onChange={handleServerIconUpload} className="hidden" />
                  </div>
                ) : (
                  <div className="relative shrink-0 group/icon hidden sm:block">
                    <div className="w-9 h-9 rounded-xl bg-gradient-to-br from-[#309C48] via-[#48C078] to-[#15803d] border border-[#9CFC33]/40 flex items-center justify-center shadow-md shadow-[#309C48]/25">
                      <RoomIcon className="w-5 h-5 text-white" strokeWidth={2.2} />
                    </div>
                    {(canManage || canModerate) && (
                      <div className="absolute inset-0 bg-black/70 rounded-xl flex flex-col items-center justify-center gap-1 opacity-0 group-hover/icon:opacity-100 transition-opacity">
                        <button
                          onClick={() => serverIconInputRef.current?.click()}
                          disabled={serverIconBusy}
                          className="text-white hover:text-[#9CFC33] transition-colors"
                          aria-label="Upload server icon"
                        >
                          {serverIconBusy ? <Loader2 className="w-4 h-4 animate-spin" /> : <Camera className="w-4 h-4" />}
                        </button>
                        <button
                          onClick={() => setIconUrlDialog(true)}
                          className="text-white hover:text-[#9CFC33] transition-colors"
                          aria-label="Paste image URL"
                        >
                          <Link2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    )}
                    <input ref={serverIconInputRef} type="file" accept="image/png,image/jpeg,image/webp,image/gif" onChange={handleServerIconUpload} className="hidden" />
                  </div>
                )}
                <div className="min-w-0">
                  {editingRoomName && (canManage || canModerate) ? (
                    <div className="flex items-center gap-1">
                      <input
                        type="text"
                        value={newRoomName}
                        onChange={(e) => setNewRoomName(e.target.value)}
                        onKeyDown={(e) => { if (e.key === 'Enter') handleRenameRoom(); if (e.key === 'Escape') setEditingRoomName(false); }}
                        autoFocus
                        maxLength={50}
                        className="px-2 py-0.5 bg-[#07110a] border border-[#7BD84B]/50 rounded-lg text-white text-sm font-semibold focus:outline-none focus:ring-2 focus:ring-[#9CFC33]/30"
                      />
                      <button
                        onClick={handleRenameRoom}
                        disabled={renamingBusy || !newRoomName.trim()}
                        className="text-[#9CFC33] hover:text-white p-1 rounded hover:bg-[#163322] disabled:opacity-40"
                      >
                        {renamingBusy ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Check className="w-3.5 h-3.5" />}
                      </button>
                      <button
                        onClick={() => { setEditingRoomName(false); setNewRoomName(''); }}
                        className="text-[#8fb889] hover:text-white p-1 rounded hover:bg-[#163322]"
                      >
                        <X className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  ) : (
                    <div className="flex items-center gap-1.5">
                      <h1 className="text-[#eef5ec] font-bold text-sm sm:text-base leading-tight truncate">
                        {isDM ? dmDisplayLabel : activeSubRoomName ? `#${activeSubRoomName}` : room.name}
                      </h1>
                      {(canManage || canModerate) && !isDM && (
                        <button
                          onClick={() => { setEditingRoomName(true); setNewRoomName(room.name); }}
                          className="hidden sm:inline-flex text-[#78967a] hover:text-[#9CFC33] p-0.5 rounded hover:bg-[#163322] transition-colors shrink-0"
                          aria-label="Rename server"
                        >
                          <Pencil className="w-3.5 h-3.5" />
                        </button>
                      )}
                      {(isDM || !room.is_public) && (
                        <Lock className="w-3.5 h-3.5 text-[#78967a] shrink-0" />
                      )}
                    </div>
                  )}
                  <p className="text-[#8fb889] text-[11px] truncate">
                    {isDM
                      ? dmStatusLabel
                      : `${room.name} · ${members.length} ${members.length === 1 ? 'member' : 'members'}`}
                  </p>
                </div>
              </>
            )}
          </div>

          <div className="flex items-center gap-1.5 sm:gap-2 shrink-0">
            {/* Header Dopes balance pill */}
            <button
              type="button"
              data-testid="header-dopes-balance"
              onClick={() => (storeOpen ? onCloseStore() : onOpenStore())}
              className={`iphone-glass-btn px-2.5 sm:px-3 py-1.5 rounded-xl text-xs font-bold flex items-center gap-1.5 whitespace-nowrap shrink-0 ${
                storeOpen ? 'iphone-glass-btn-primary text-[#fde047]' : 'text-[#fde047]'
              }`}
              title={isOwnerUser ? 'Unlimited Owner Dopes · Open Dopes Store' : 'Open Dopes Store'}
            >
              <Coins className="w-3.5 h-3.5 shrink-0" />
              <span className="tabular-nums">
                {isOwnerUser ? '∞' : dopes}
                <span className="hidden sm:inline"> Dopes</span>
              </span>
            </button>

            {/* Gift Dopes button */}
            <button
              type="button"
              data-testid="header-gift-dopes-btn"
              onClick={() => onOpenGiftDopes(dmOtherId ?? undefined)}
              className="iphone-glass-btn iphone-glass-btn-subtle px-2.5 py-1.5 rounded-xl text-xs font-semibold text-[#e9d5ff] hover:text-white border border-purple-400/30 hidden sm:inline-flex items-center gap-1.5 whitespace-nowrap shrink-0"
              title="Gift Dopes to a user"
              aria-label="Gift Dopes"
            >
              <Gift className="w-3.5 h-3.5 text-[#c084fc]" />
              <span className="hidden md:inline">Gift</span>
            </button>

            {/* Thor's Hammer Toggle */}
            <button
              type="button"
              data-testid="hammer-toggle-btn"
              onClick={onToggleHammer}
              className={`iphone-glass-btn px-2 sm:px-2.5 py-1.5 rounded-xl text-xs font-bold flex items-center gap-1.5 whitespace-nowrap shrink-0 ${
                hammerEnabled ? 'iphone-glass-btn-active text-[#eef5ec]' : 'iphone-glass-btn-subtle text-[#9eb6a0]'
              }`}
              title="Toggle Thor's Hammer strike animation when sending"
              aria-label="Toggle Thor's Hammer"
            >
              <Zap className={`w-3.5 h-3.5 shrink-0 ${hammerEnabled ? 'text-[#9CFC33]' : 'text-[#78967a]'}`} />
              <span className="hidden lg:inline">Hammer:</span>
              <span className="hidden sm:inline">{hammerEnabled ? 'On' : 'Off'}</span>
            </button>

            {/* Replay Intro */}
            <button
              type="button"
              data-testid="intro-replay-btn"
              onClick={onReplayIntro}
              className="iphone-glass-btn iphone-glass-btn-subtle px-2.5 py-1.5 rounded-xl text-xs font-semibold text-[#eef5ec] hidden sm:inline-flex items-center gap-1.5 whitespace-nowrap shrink-0"
              title="Replay Avengers: Doomsday intro"
              aria-label="Intro"
            >
              <Sparkles className="w-3.5 h-3.5 text-[#9CFC33]" />
              <span>Intro</span>
            </button>

            {isDM && dmOtherId && !storeOpen && !shortsOpen && (
              <div className="flex items-center gap-1.5 shrink-0">
                <GlassButton
                  variant={dmOtherStatus === 'dnd' ? 'ghost' : 'accent'}
                  onClick={() =>
                    onStartCall(
                      room.id,
                      dmOtherId,
                      dmOtherDisplayName || room.name,
                      dmOtherAvatar,
                      { video: false },
                    )
                  }
                  className={`p-2 rounded-xl inline-flex items-center gap-1.5 text-sm shrink-0 ${
                    dmOtherStatus === 'dnd'
                      ? 'text-amber-300 border border-amber-400/35 bg-amber-500/10 hover:bg-amber-500/15'
                      : 'text-white'
                  }`}
                  aria-label="Voice Call"
                  title={
                    dmOtherStatus === 'dnd'
                      ? 'Do Not Disturb — cannot receive calls'
                      : 'Start voice call'
                  }
                >
                  <Phone className="w-4 h-4" />
                </GlassButton>
                <GlassButton
                  variant="ghost"
                  onClick={() =>
                    onStartCall(
                      room.id,
                      dmOtherId,
                      dmOtherDisplayName || room.name,
                      dmOtherAvatar,
                      { video: true },
                    )
                  }
                  className={`p-2 rounded-xl inline-flex items-center gap-1.5 text-sm shrink-0 border ${
                    dmOtherStatus === 'dnd'
                      ? 'text-amber-300 border-amber-400/35 bg-amber-500/10 hover:bg-amber-500/15'
                      : 'text-[#eef5ec] border-purple-400/30 hover:bg-purple-500/20'
                  }`}
                  aria-label="Video Call"
                  title={
                    dmOtherStatus === 'dnd'
                      ? 'Do Not Disturb — cannot receive calls'
                      : 'Start video call'
                  }
                >
                  <Video
                    className={`w-4 h-4 ${
                      dmOtherStatus === 'dnd' ? 'text-amber-300' : 'text-purple-300'
                    }`}
                  />
                </GlassButton>
              </div>
            )}

            {!isDM && !storeOpen && !shortsOpen && (
              <GlassButton
                variant="ghost"
                onClick={() => setMembersOpen((v) => !v)}
                className={`p-2 rounded-xl inline-flex items-center gap-1.5 text-sm text-[#eef5ec] shrink-0 ${
                  membersOpen ? 'ring-2 ring-[#9CFC33]/50' : ''
                }`}
                aria-label="Toggle members"
              >
                <Users className="w-4 h-4" />
              </GlassButton>
            )}

            <GlassButton
              variant="ghost"
              onClick={onSignOut}
              className="inline-flex items-center gap-1.5 text-xs sm:text-sm text-[#eef5ec] px-2.5 sm:px-3 py-1.5 rounded-xl whitespace-nowrap shrink-0"
              aria-label="Sign Out"
            >
              <LogOut className="w-4 h-4" />
              <span className="hidden xl:inline">Sign Out</span>
            </GlassButton>
          </div>
        </header>

        {shortsOpen ? (
          <ShortsFeedView
            profile={profile}
            isOwnerUser={isOwnerUser}
            rooms={allRooms}
            friends={friends}
            activeRoom={room}
            activeSubRoomName={activeSubRoomName}
            initialVideoId={initialShortVideoId}
            onClearInitialVideo={onClearInitialShortVideo}
            onShareShortToTarget={handleShareShortToTarget}
            onNavigateToSharedTarget={onNavigateToSharedTarget}
            onBackToChat={onCloseShorts}
          />
        ) : storeOpen ? (
          <DopesStoreView
            profile={profile}
            onBuyOrToggleDesign={onBuyOrToggleDesign}
            onBackToChat={onCloseStore}
            onOpenGiftDopes={() => onOpenGiftDopes()}
          />
        ) : (
          <>
            <div
              ref={scrollRef}
              onScroll={handleScroll}
              data-testid="chat-bg-surface"
              data-bg-id={activeBg.id}
              style={activeBg.style}
              className="flex-1 overflow-y-auto px-3 sm:px-6 py-4 scroll-smooth transition-all duration-500"
            >
              <div className="max-w-3xl mx-auto">
                {hasMore && (
                  <div className="flex justify-center mb-4">
                    <button
                      onClick={loadMore}
                      disabled={loadingMore}
                      className="text-xs text-[#b9c7b5] hover:text-white iphone-glass-btn iphone-glass-btn-subtle px-3.5 py-1.5 rounded-full inline-flex items-center gap-1.5"
                    >
                      {loadingMore && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                      Load older messages
                    </button>
                  </div>
                )}

                {visibleMessages.length === 0 && (
                  isDM ? (
                    <div
                      data-testid="dm-first-message-prompt"
                      className="flex flex-col items-center text-center py-10 sm:py-14 px-4 max-w-md mx-auto"
                    >
                      <div className="mb-4 rounded-full p-1 ring-2 ring-[#9CFC33]/35 bg-[#0b1f14]/70 shadow-xl">
                        <Avatar
                          username={room.name}
                          avatarUrl={dmOtherAvatar}
                          designId={dmOtherDesignId}
                          size={76}
                        />
                      </div>
                      <div className="px-4 py-2 rounded-2xl bg-[#07150e]/60 backdrop-blur-sm">
                        <h2 className="text-xl sm:text-2xl font-bold text-[#eef5ec] tracking-tight drop-shadow">
                          {dmDisplayLabel}
                        </h2>
                        <p className="text-sm text-[#c7d9c8] mt-1 max-w-xs leading-relaxed">
                          This is the beginning of your direct message history with{' '}
                          <span className="text-white font-semibold">{dmDisplayLabel}</span>.
                        </p>
                      </div>

                      {canSend && (
                        <div className="mt-6 flex flex-col items-center gap-3 p-5 rounded-3xl border border-[#86efac]/25 bg-[#091c12]/78 backdrop-blur-xl shadow-2xl w-full max-w-[290px]">
                          <AnimatedSticker stickerId="wave_hi" size="xl" />
                          <p className="text-xs text-[#b9c7b5]">
                            Break the ice with a friendly animated wave!
                          </p>
                          <GlassButton
                            type="button"
                            variant="primary"
                            data-testid="dm-wave-hi-btn"
                            disabled={sending}
                            onClick={() => sendSticker('wave_hi', 'Hi! 👋')}
                            className="w-full py-2.5 px-5 rounded-full text-sm font-semibold text-white inline-flex items-center justify-center gap-2 disabled:opacity-50"
                          >
                            <span>Wave to say hi!</span>
                            <span aria-hidden="true">👋</span>
                          </GlassButton>
                        </div>
                      )}
                    </div>
                  ) : (
                    <div className="text-center py-16">
                      <p className="text-[#b9c7b5] text-sm">
                        No messages yet. Say hello to summon Mjolnir and earn Dopes!
                      </p>
                    </div>
                  )
                )}

                {visibleMessages.map((msg, idx) => {
                  const isSystem = msg.user_id === '' && !msg.poll_id;
                  const isOwn = msg.user_id === profile.id;
                  const prev = visibleMessages[idx - 1];
                  const showDateSeparator =
                    !prev ||
                    formatDateLabel(prev.created_at) !== formatDateLabel(msg.created_at);

                  if (isSystem) {
                    return (
                      <div key={msg.id}>
                        {showDateSeparator && (
                          <div className="flex items-center gap-3 my-4">
                            <div className="flex-1 h-px bg-[#309C48]/30" />
                            <span className="text-[11px] text-[#8fb889] font-medium">
                              {formatDateLabel(msg.created_at)}
                            </span>
                            <div className="flex-1 h-px bg-[#309C48]/30" />
                          </div>
                        )}
                        <div className="flex justify-center my-2">
                          <span className="text-[11px] text-[#b9c7b5] bg-[#0b1811]/75 border border-[#309C48]/30 px-3 py-1 rounded-full">
                            {msg.content}
                          </span>
                        </div>
                      </div>
                    );
                  }

                  const groupWithPrev =
                    prev &&
                    prev.user_id === msg.user_id &&
                    !showDateSeparator &&
                    new Date(msg.created_at).getTime() -
                      new Date(prev.created_at).getTime() <
                      5 * 60 * 1000;

                  const msgAvatar = isOwn ? profile.avatar_url : messageAvatars[msg.user_id];
                  const msgDesignId = isOwn
                    ? profile.equipped_design_id
                    : (senderDesigns[msg.user_id] ??
                      members.find((m) => m.user_id === msg.user_id)?.equipped_design_id ??
                      null);
                  const poll = msg.poll_id ? pollsMap[msg.poll_id] : null;
                  const meeting = msg.meeting_id ? meetingsMap[msg.meeting_id] : null;
                  const parsedSticker = parseStickerMessage(msg.content);
                  const msgReply = msg.reply_to ? messages.find((m) => m.id === msg.reply_to) : null;
                  const showMenuButton = !msg.id.startsWith('optimistic-') && !msg.id.startsWith('sent-');
                  const isVaporizing = deletingMsgId === msg.id;

                  return (
                    <div
                      key={msg.id}
                      className={`group/msg ${isVaporizing ? 'animate-doom-vaporize' : ''}`}
                    >
                      {showDateSeparator && (
                        <div className="flex items-center gap-3 my-4">
                          <div className="flex-1 h-px bg-[#309C48]/30" />
                          <span className="text-[11px] text-[#8fb889] font-medium">
                            {formatDateLabel(msg.created_at)}
                          </span>
                          <div className="flex-1 h-px bg-[#309C48]/30" />
                        </div>
                      )}
                      <DragToReply
                        disabled={!showMenuButton}
                        onReply={() => handleReplyAction(msg)}
                      >
                        <div
                          className={`flex ${isOwn ? 'justify-end' : 'justify-start'} ${
                            groupWithPrev ? 'mt-0.5' : 'mt-3.5'
                          }`}
                        >
                          {!isOwn && !groupWithPrev && (
                            <button
                              onClick={() => setViewingUserId(msg.user_id)}
                              className="mr-3 mt-4 shrink-0"
                              aria-label="View profile"
                            >
                              <Avatar
                                username={msg.username}
                                avatarUrl={msgAvatar}
                                designId={msgDesignId}
                                size={36}
                              />
                            </button>
                          )}
                          {!isOwn && groupWithPrev && <div className="w-9 mr-3 shrink-0" />}
                          <div
                            className={`relative max-w-[78%] sm:max-w-[70%] ${
                              isOwn ? 'items-end' : 'items-start'
                            } flex flex-col`}
                          >
                            {!groupWithPrev && (
                              <div
                                className={`flex items-baseline gap-2 mb-1 ${
                                  isOwn ? 'flex-row-reverse' : ''
                                }`}
                              >
                                {(() => {
                                  const roleInfo = getRoleBadge(
                                    senderRoleMeta[msg.user_id] ?? {
                                      username: msg.username,
                                      is_permanent_owner: false,
                                      mod_expires_at: null,
                                    },
                                  );
                                  const isSpecialRole = roleInfo.kind !== 'member';
                                  const isOwnerRole =
                                    roleInfo.kind === 'primary-owner' ||
                                    roleInfo.kind === 'permanent-owner';
                                  return (
                                    <button
                                      onClick={() => !isOwn && setViewingUserId(msg.user_id)}
                                      className={`text-xs font-bold cursor-${isOwn ? 'default' : 'pointer'} hover:underline ${
                                        isOwn
                                          ? 'text-[#9CFC33]'
                                          : isOwnerRole
                                          ? 'text-[#fde047]'
                                          : isSpecialRole
                                          ? 'text-[#d8b4fe]'
                                          : 'text-[#7BD84B]'
                                      }`}
                                    >
                                      {isOwn
                                        ? 'You'
                                        : (senderDisplayNames[msg.user_id] || msg.username)}
                                      {isSpecialRole && !isOwn && (
                                        <span
                                          className={`ml-1 text-[9px] px-1 py-0.5 rounded font-bold uppercase ${
                                            isOwnerRole
                                              ? 'bg-[#c79442]/25 text-[#fde047]'
                                              : 'bg-purple-500/25 text-purple-200'
                                          }`}
                                        >
                                          {isOwnerRole ? 'OWNER' : 'MOD'}
                                        </span>
                                      )}
                                    </button>
                                  );
                                })()}
                                <span className="text-[10px] text-[#8fb889]">
                                  {formatTime(msg.created_at)}
                                </span>
                              </div>
                            )}

                            {msgReply && (
                              <div
                                className={`mb-1 px-2.5 py-1 rounded-lg text-[11px] border-l-2 backdrop-blur-sm ${
                                  isOwn
                                    ? 'bg-[#309C48]/20 border-[#9CFC33]'
                                    : 'bg-[#0b1811]/85 border-[#7BD84B]/60'
                                }`}
                              >
                                <span className={isOwn ? 'text-[#9CFC33]' : 'text-[#7BD84B]'}>
                                  Replying to{' '}
                                  {msgReply.user_id === profile.id
                                    ? 'you'
                                    : (senderDisplayNames[msgReply.user_id] || msgReply.username)}
                                </span>
                                <p className="text-[#b9c7b5] truncate max-w-[200px]">
                                  {formatMessagePreview(msgReply.content, msgReply)}
                                </p>
                              </div>
                            )}

                            {meeting ? (
                              <MeetingChatCard
                                meeting={meeting}
                                profileId={profile.id}
                                onRsvp={(status) => setRsvp(meeting.id, status)}
                              />
                            ) : poll ? (
                              <div>
                                <PollMessage poll={poll} message={msg} profileId={profile.id} />
                              </div>
                            ) : msg.voice_url && isSafeAudioUrl(msg.voice_url) ? (
                              <div
                                className={`px-3.5 py-2.5 rounded-2xl border backdrop-blur-md ${
                                  isOwn
                                    ? 'border-[#9CFC33]/40 text-[#eef5ec] rounded-br-md'
                                    : 'bg-[#0c2618]/92 border-[#48C078]/40 text-[#eef5ec] rounded-bl-md'
                                }`}
                                style={
                                  isOwn
                                    ? {
                                        background:
                                          'linear-gradient(155deg, rgba(48, 176, 82, 0.84) 0%, rgba(22, 101, 52, 0.88) 100%)',
                                        boxShadow:
                                          'inset 0 1px 1px rgba(255, 255, 255, 0.30), 0 8px 20px rgba(0, 0, 0, 0.35)',
                                      }
                                    : undefined
                                }
                              >
                                <VoicePlayer url={msg.voice_url} duration={msg.voice_duration} />
                              </div>
                            ) : parsedSticker ? (
                              <div
                                data-testid="sticker-message"
                                className={`flex flex-col ${isOwn ? 'items-end' : 'items-start'} gap-1.5 py-1 animate-stk-enter`}
                              >
                                <AnimatedSticker
                                  stickerId={parsedSticker.sticker.id}
                                  size="xl"
                                  className="cursor-default"
                                />
                                {parsedSticker.text && (
                                  <div
                                    className={`px-3.5 py-1.5 rounded-2xl text-sm font-medium border backdrop-blur-md shadow-md ${
                                      isOwn
                                        ? 'border-[#9CFC33]/45 text-[#eef5ec] rounded-br-md'
                                        : 'bg-[#0a2616]/90 border-[#86efac]/35 text-[#eef5ec] rounded-bl-md'
                                    }`}
                                    style={
                                      isOwn
                                        ? {
                                            background:
                                              'linear-gradient(155deg, rgba(48, 176, 82, 0.84) 0%, rgba(22, 101, 52, 0.88) 100%)',
                                          }
                                        : undefined
                                    }
                                  >
                                    {parsedSticker.text}
                                  </div>
                                )}
                                <span className="text-[10px] text-[#8fb889] opacity-0 group-hover/msg:opacity-100 transition-opacity">
                                  {parsedSticker.sticker.name}
                                </span>
                              </div>
                            ) : (
                              <div
                                className={`px-3.5 py-2 rounded-2xl text-sm leading-relaxed break-words border backdrop-blur-md shadow-lg ${
                                  isOwn
                                    ? 'border-[#9CFC33]/45 text-[#eef5ec] rounded-br-md'
                                    : 'bg-[#0a2616]/90 border-[#86efac]/35 text-[#eef5ec] rounded-bl-md'
                                } ${groupWithPrev ? (isOwn ? 'rounded-tr-md' : 'rounded-tl-md') : ''} ${
                                  msg.image_url && !msg.content ? 'p-1' : ''
                                }`}
                                style={
                                  isOwn
                                    ? {
                                        background:
                                          'linear-gradient(155deg, rgba(48, 176, 82, 0.84) 0%, rgba(22, 101, 52, 0.88) 100%)',
                                        boxShadow:
                                          'inset 0 1px 1px rgba(255, 255, 255, 0.30), 0 8px 20px rgba(0, 0, 0, 0.35)',
                                      }
                                    : undefined
                                }
                              >
                                {msg.image_url && isSafeImageUrl(msg.image_url) && (
                                  <img
                                    src={msg.image_url}
                                    alt="Shared image"
                                    referrerPolicy="no-referrer"
                                    className="rounded-xl max-w-full max-h-80 object-cover"
                                    onClick={(e) => { e.stopPropagation(); setLightboxImage(msg.image_url!); }}
                                  />
                                )}
                                {msg.content && (
                                  <span>{renderContentWithCodes(msg.content, handleJoinCode, isOwn)}</span>
                                )}
                                {msg.content &&
                                  findYouTubeShortsUrlsInText(msg.content).map((shortRef) => (
                                    <InlineShortCard
                                      key={`${msg.id}-short-${shortRef.videoId}`}
                                      videoId={shortRef.videoId}
                                      isOwn={isOwn}
                                      onOpenInFeed={(vid) => onOpenShorts(vid)}
                                    />
                                  ))}
                              </div>
                            )}

                            {isOwn && !msg.id.startsWith('optimistic-') && !msg.id.startsWith('sent-') && (
                              <div className="flex items-center justify-end gap-1 mt-0.5 pr-1">
                                {messageReads[msg.id] > 0 ? (
                                  <>
                                    <CheckCheck className="w-3.5 h-3.5 text-[#9CFC33]" />
                                    {messageReads[msg.id] > 1 && (
                                      <span className="text-[10px] text-[#8fb889]">{messageReads[msg.id]}</span>
                                    )}
                                  </>
                                ) : (
                                  <Check className="w-3.5 h-3.5 text-[#78967a]" />
                                )}
                              </div>
                            )}

                            {/* Quick Hover Actions: Reply (Shield), Delete (Doom Eye Beam), More Menu */}
                            {showMenuButton && (
                              <div
                                className={`absolute -top-2 ${
                                  isOwn ? 'right-full mr-1.5' : 'left-full ml-1.5'
                                } opacity-0 group-hover/msg:opacity-100 focus-within:opacity-100 transition-opacity flex items-center gap-1`}
                              >
                                <button
                                  type="button"
                                  data-testid="msg-reply-btn"
                                  onClick={() => handleReplyAction(msg)}
                                  className="iphone-glass-btn iphone-glass-btn-subtle p-1.5 rounded-lg text-[#9CFC33] hover:text-white"
                                  aria-label="Reply to message"
                                  title="Reply (Shield Roll)"
                                >
                                  <Reply className="w-3.5 h-3.5" />
                                </button>
                                {(isOwn || canModerate) && (
                                  <button
                                    type="button"
                                    data-testid="msg-delete-btn"
                                    onClick={() =>
                                      triggerDoomVaporizeDelete(msg, isOwn ? 'own' : 'moderator')
                                    }
                                    className="iphone-glass-btn iphone-glass-btn-danger p-1.5 rounded-lg text-rose-200 hover:text-white"
                                    aria-label="Delete message"
                                    title="Delete (Doom Eye Beam)"
                                  >
                                    <Trash2 className="w-3.5 h-3.5" />
                                  </button>
                                )}
                                <button
                                  type="button"
                                  onClick={(e) => handleMessageMenu(e, msg)}
                                  className="iphone-glass-btn iphone-glass-btn-subtle p-1.5 rounded-lg text-[#b9c7b5] hover:text-white"
                                  aria-label="Message options"
                                >
                                  <MoreVertical className="w-3.5 h-3.5" />
                                </button>
                              </div>
                            )}
                          </div>

                          {isOwn && !groupWithPrev && (
                            <div className="ml-3 mt-4 shrink-0">
                              <Avatar
                                username={profile.username}
                                avatarUrl={profile.avatar_url}
                                designId={profile.equipped_design_id}
                                size={36}
                              />
                            </div>
                          )}
                          {isOwn && groupWithPrev && <div className="w-9 ml-3 shrink-0" />}
                        </div>
                      </DragToReply>
                    </div>
                  );
                })}
                <div ref={bottomRef} />
              </div>
            </div>

            {/* +10 Dopes Milestone Banner */}
            {dopeRewardBanner && (
              <div
                data-testid="dope-reward-toast"
                className="ios-spring-pop px-4 py-2 text-xs font-bold flex items-center justify-center gap-2 border-t border-[#9CFC33]/40 bg-gradient-to-r from-[#0e361c]/95 via-[#18582f]/95 to-[#0e361c]/95 text-[#fde047] backdrop-blur-lg"
              >
                <Coins className="w-4 h-4 text-[#fde047]" />
                <span>{dopeRewardBanner}</span>
              </div>
            )}

            {/* Reply preview */}
            {replyTo && replyToMsg && (
              <div className="ios-spring-pop px-3 sm:px-6 py-2 bg-[#0d2417]/90 backdrop-blur-lg border-t border-[#86efac]/30 flex items-center gap-2">
                <Reply className="w-4 h-4 text-[#9CFC33] shrink-0" />
                <div className="flex-1 min-w-0">
                  <span className="text-[11px] text-[#9CFC33] font-semibold">
                    Replying to{' '}
                    {replyToMsg.user_id === profile.id
                      ? 'yourself'
                      : (senderDisplayNames[replyToMsg.user_id] || replyToMsg.username)}
                  </span>
                  <p className="text-xs text-[#b9c7b5] truncate">
                    {formatMessagePreview(replyToMsg.content, replyToMsg)}
                  </p>
                </div>
                <button
                  onClick={() => setReplyTo(null)}
                  className="text-[#8fb889] hover:text-white p-1 rounded hover:bg-[#163322] shrink-0"
                  aria-label="Cancel reply"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
            )}

            <div
              className="border-t border-[#86efac]/30 backdrop-blur-xl px-3 sm:px-6 py-2.5 sm:py-3 shrink-0"
              style={{
                background:
                  'linear-gradient(180deg, rgba(10, 34, 20, 0.88) 0%, rgba(16, 54, 31, 0.84) 100%)',
              }}
            >
              <form onSubmit={send} className="max-w-3xl mx-auto flex flex-wrap sm:flex-nowrap items-center gap-2">
                {canSend ? (
                  <>
                    <div className="order-2 sm:order-1 flex items-center justify-between sm:justify-start gap-1.5 sm:gap-2 w-full sm:w-auto">
                      <BackgroundPicker selectedId={bgId} onSelect={handleBgChange} />
                      <EmojiPicker
                        onSelect={insertEmoji}
                        onSelectSticker={(stickerId) => {
                          void sendSticker(stickerId);
                        }}
                      />
                      <input
                        type="file"
                        ref={imageInputRef}
                        onChange={handleImageUpload}
                        accept="image/png,image/jpeg,image/webp,image/gif"
                        className="hidden"
                      />
                      <GlassButton
                        type="button"
                        variant="ghost"
                        onClick={() => imageInputRef.current?.click()}
                        disabled={imageUploading}
                        className="shrink-0 w-9 h-9 sm:w-10 sm:h-10 rounded-full text-[#b9c7b5] hover:text-white flex items-center justify-center disabled:opacity-40"
                        aria-label="Upload image"
                      >
                        {imageUploading ? <Loader2 className="w-4 h-4 animate-spin" /> : <ImagePlus className="w-4 h-4" />}
                      </GlassButton>
                      <GlassButton
                        type="button"
                        variant="ghost"
                        onClick={() => setShowPollComposer(true)}
                        className="shrink-0 w-9 h-9 sm:w-10 sm:h-10 rounded-full text-[#b9c7b5] hover:text-white flex items-center justify-center"
                        aria-label="Create poll"
                      >
                        <BarChart3 className="w-4 h-4" />
                      </GlassButton>
                      <GlassButton
                        type="button"
                        variant="ghost"
                        onClick={() => setShowMeetingComposer(true)}
                        className="shrink-0 w-9 h-9 sm:w-10 sm:h-10 rounded-full text-[#b9c7b5] hover:text-white flex items-center justify-center"
                        aria-label="Schedule meeting"
                      >
                        <CalendarDays className="w-4 h-4" />
                      </GlassButton>
                      <VoiceRecorder
                        roomId={room.id}
                        profileId={profile.id}
                        username={profile.username}
                        canSend={canSend}
                        subRoomId={subRoomId}
                        replyToId={replyTo?.id ?? null}
                        onRecordingStateChange={onVoiceRecordingChange}
                        onSent={async (insertedMsg) => {
                          if (insertedMsg) {
                            setMessages((prev) =>
                              prev.some((m) => m.id === insertedMsg.id)
                                ? prev
                                : [...prev, insertedMsg],
                            );
                          }
                          setReplyTo(null);
                          isPinnedRef.current = true;
                          onTriggerMjolnir();
                          await onMessageSentForDopes();
                          setTimeout(() => scrollToBottom('smooth'), 100);
                        }}
                      />
                    </div>
                    <div className="order-1 sm:order-2 flex-1 flex items-center gap-2 min-w-0 w-full sm:w-auto">
                      <input
                        ref={inputRef}
                        type="text"
                        value={input}
                        onChange={(e) => setInput(e.target.value)}
                        placeholder={
                          isOwnerUser
                            ? isDM
                              ? `Message ${dmDisplayLabel} · Unlimited Owner Dopes`
                              : `Message #${activeSubRoomName || room.name} · Unlimited Owner Dopes`
                            : isDM
                              ? `Message ${dmDisplayLabel} · ${dopeProgress.progressInCycle}/10 (+10 Dopes)`
                              : `Message #${activeSubRoomName || room.name} · ${dopeProgress.progressInCycle}/10 (+10 Dopes)`
                        }
                        disabled={sending}
                        maxLength={1000}
                        className="flex-1 min-w-0 px-4 py-2.5 bg-[#07110a]/90 border border-[#309C48]/45 rounded-full text-[#eef5ec] placeholder-[#68846a] text-sm focus:outline-none focus:ring-2 focus:ring-[#9CFC33]/40 focus:border-[#9CFC33]/70 transition-all"
                      />
                      <GlassButton
                        type="submit"
                        variant="primary"
                        disabled={!input.trim() || sending}
                        className="shrink-0 w-10 h-10 rounded-full text-white flex items-center justify-center disabled:opacity-40 disabled:cursor-not-allowed"
                        aria-label="Send message"
                      >
                        <Send className="w-4 h-4" strokeWidth={2.2} />
                      </GlassButton>
                    </div>
                  </>
                ) : (
                  <>
                    <BackgroundPicker selectedId={bgId} onSelect={handleBgChange} />
                    <div className="flex-1 text-center text-xs text-[#8fb889] py-2.5">
                      {isModInspectingDM
                        ? 'Moderator view — inspecting private direct message.'
                        : 'This is a central chat. Only owner can post here.'}
                    </div>
                  </>
                )}
              </form>
            </div>
          </>
        )}
      </div>

      {/* Message context menu */}
      {menuOpen && menuMsg && (
        <div
          ref={menuRef}
          className="fixed z-50 bg-[#0d1f14]/98 backdrop-blur-xl border border-[#48C078]/40 rounded-xl shadow-2xl py-1.5 min-w-[180px]"
          style={{ left: Math.min(menuOpen.x, window.innerWidth - 200), top: Math.min(menuOpen.y, window.innerHeight - 250) }}
        >
          {menuMsg.user_id !== profile.id && !isDM && (
            <button
              onClick={() => {
                setMenuOpen(null);
                onStartDM(menuMsg.user_id);
              }}
              className="w-full flex items-center gap-2.5 px-3 py-2 text-sm text-[#eef5ec] hover:bg-[#163322] transition-colors"
            >
              <MessageCircle className="w-4 h-4 text-[#9CFC33]" />
              DM User
            </button>
          )}
          {menuMsg.user_id !== profile.id && (
            <button
              onClick={() => {
                setViewingUserId(menuMsg.user_id);
                setMenuOpen(null);
              }}
              className="w-full flex items-center gap-2.5 px-3 py-2 text-sm text-[#eef5ec] hover:bg-[#163322] transition-colors"
            >
              <User className="w-4 h-4 text-[#7BD84B]" />
              View Profile
            </button>
          )}
          <button
            onClick={() => handleReplyAction(menuMsg)}
            className="w-full flex items-center gap-2.5 px-3 py-2 text-sm text-[#eef5ec] hover:bg-[#163322] transition-colors"
          >
            <Reply className="w-4 h-4 text-[#9CFC33]" />
            Reply
          </button>
          {menuMsg.user_id === profile.id && (
            <button
              onClick={() => triggerDoomVaporizeDelete(menuMsg, 'own')}
              className="w-full flex items-center gap-2.5 px-3 py-2 text-sm text-rose-400 hover:bg-rose-500/15 transition-colors"
            >
              <Trash2 className="w-4 h-4" />
              Delete Message
            </button>
          )}
          {menuMsg.user_id !== profile.id && canModerate && (
            <button
              onClick={() => triggerDoomVaporizeDelete(menuMsg, 'moderator')}
              className="w-full flex items-center gap-2.5 px-3 py-2 text-sm text-rose-400 hover:bg-rose-500/15 transition-colors"
            >
              <Trash2 className="w-4 h-4" />
              Delete (Moderator)
            </button>
          )}
          <button
            onClick={() => triggerDoomVaporizeDelete(menuMsg, 'forMe')}
            className="w-full flex items-center gap-2.5 px-3 py-2 text-sm text-[#b9c7b5] hover:bg-[#163322] transition-colors"
          >
            <Trash2 className="w-4 h-4" />
            Delete for Me
          </button>
        </div>
      )}

      <RoomMembersPanel
        members={members}
        profile={profile}
        open={membersOpen && !storeOpen}
        onClose={() => setMembersOpen(false)}
      />

      {iconUrlDialog && (
        <div className="fixed inset-0 z-[200] flex items-center justify-center bg-black/70 backdrop-blur-sm p-4" onClick={() => setIconUrlDialog(false)}>
          <div className="w-full max-w-sm bg-[#0d1f14] border border-[#48C078]/40 rounded-2xl shadow-2xl overflow-hidden" onClick={(e) => e.stopPropagation()}>
            <div className="flex items-center justify-between px-4 py-3 border-b border-[#309C48]/30">
              <div className="flex items-center gap-2">
                <Link2 className="w-4 h-4 text-[#9CFC33]" />
                <p className="text-sm font-semibold text-[#eef5ec]">Server Icon URL</p>
              </div>
              <button onClick={() => setIconUrlDialog(false)} className="w-8 h-8 rounded-lg flex items-center justify-center text-[#8fb889] hover:text-white hover:bg-[#163322] transition-colors">
                <X className="w-5 h-5" />
              </button>
            </div>
            <div className="p-4 space-y-3">
              <p className="text-xs text-[#8fb889]">Paste an image URL to use as the server icon.</p>
              <input
                type="url"
                value={iconUrlInput}
                onChange={(e) => { setIconUrlInput(e.target.value); setIconUrlError(false); }}
                onKeyDown={(e) => { if (e.key === 'Enter') handleServerIconUrl(); }}
                placeholder="https://example.com/icon.png"
                autoFocus
                className={`w-full px-3 py-2 bg-[#07110a] border rounded-lg text-white placeholder-[#68846a] text-sm focus:outline-none focus:ring-2 focus:ring-[#9CFC33]/40 ${iconUrlError ? 'border-red-500/50' : 'border-[#309C48]/45'}`}
              />
              {iconUrlError && <p className="text-xs text-red-400">Please enter a valid http:// or https:// image URL.</p>}
              <div className="flex items-center justify-end gap-2 pt-1">
                <button onClick={() => setIconUrlDialog(false)} className="px-3 py-1.5 text-sm text-[#b9c7b5] hover:text-white bg-[#163322] hover:bg-[#1e442e] rounded-lg transition-colors">Cancel</button>
                <button onClick={handleServerIconUrl} disabled={!iconUrlInput.trim() || serverIconBusy} className="px-3 py-1.5 text-sm font-medium text-white iphone-glass-btn iphone-glass-btn-primary disabled:opacity-40 rounded-lg inline-flex items-center gap-1.5">
                  {serverIconBusy && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                  Apply
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      <UserProfileCard
        userId={viewingUserId}
        currentUserId={profile.id}
        onClose={() => setViewingUserId(null)}
        onGiftDopes={(targetId) => {
          setViewingUserId(null);
          onOpenGiftDopes(targetId);
        }}
      />

      {showPollComposer && (
        <PollComposer
          roomId={room.id}
          profileId={profile.id}
          username={profile.username}
          subRoomId={subRoomId}
          onSent={async () => {
            setShowPollComposer(false);
            onTriggerMjolnir();
            await onMessageSentForDopes();
            setTimeout(() => scrollToBottom('smooth'), 200);
          }}
          onCancel={() => setShowPollComposer(false)}
        />
      )}

      <CreateMeetingModal
        isOpen={showMeetingComposer}
        onClose={() => setShowMeetingComposer(false)}
        onCreate={async (form) => {
          const failure = await createMeeting(form, subRoomId);
          if (!failure) {
            onTriggerMjolnir();
            await onMessageSentForDopes();
            setTimeout(() => scrollToBottom('smooth'), 200);
          }
          return failure;
        }}
      />

      {lightboxImage && isSafeImageUrl(lightboxImage) && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Image preview"
          className="fixed inset-0 z-[210] bg-black/85 backdrop-blur-sm flex items-center justify-center p-4"
          onClick={() => setLightboxImage(null)}
        >
          <button
            type="button"
            onClick={() => setLightboxImage(null)}
            className="absolute top-4 right-4 w-10 h-10 rounded-full bg-[#0d1f14]/90 hover:bg-[#163322] text-white flex items-center justify-center transition-colors border border-[#48C078]/40"
            aria-label="Close image preview"
          >
            <X className="w-5 h-5" />
          </button>
          <img
            src={lightboxImage}
            alt="Full size shared image"
            referrerPolicy="no-referrer"
            className="max-w-full max-h-[88vh] rounded-xl object-contain shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          />
        </div>
      )}
    </div>
  );
}
