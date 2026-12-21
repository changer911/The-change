import { useState, useEffect, useRef, useCallback, FormEvent } from 'react';
import {
  Send, LogOut, Users, Loader2, Menu, Hash, Globe, Lock, Trash2, MessageCircle,
  Check, CheckCheck, Phone, ImagePlus, BarChart3, Pencil, X, MoreVertical,
  Reply, Camera, Link2, User, CalendarDays,
} from 'lucide-react';
import { supabase } from '@/lib/supabase';
import type { Message, PresenceUser, Profile, Room, Poll } from '@/lib/types';
import { displayName, isModerator } from '@/lib/types';
import { Avatar } from '@/components/Avatar';
import { EmojiPicker } from '@/components/EmojiPicker';
import { BackgroundPicker, BACKGROUNDS } from '@/components/BackgroundPicker';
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
import { FireworksOverlay, type FireworkBurst } from '@/components/FireworksOverlay';

interface ChatRoomProps {
  profile: Profile;
  room: Room;
  subRoomId: string | null;
  isOwnerUser: boolean;
  onSignOut: () => Promise<void>;
  onToggleSidebar: () => void;
  onStartDM: (userId: string) => Promise<Room | null>;
  onRoomRead: (roomId: string) => void;
  onStartCall: (roomId: string, peerId: string, peerName: string, peerAvatar: string | null) => void;
  onJoinByCode: (code: string) => Promise<Room | null>;
  onRenameRoom: (roomId: string, newName: string) => Promise<boolean>;
  onUpdateServerIcon: (roomId: string, iconUrl: string) => Promise<boolean>;
  onOpenProfileEditor: () => void;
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
            isOwn ? 'bg-white/20 text-white' : 'bg-sky-500/20 text-sky-300'
          } font-bold tracking-wider`}
        >
          {code}
        </code>
        <button
          onClick={() => onJoinCode(code)}
          className={`text-[10px] font-medium px-1.5 py-0.5 rounded ${
            isOwn
              ? 'bg-white/10 hover:bg-white/20 text-white'
              : 'bg-sky-500/20 hover:bg-sky-500/30 text-sky-300'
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
  subRoomId,
  isOwnerUser,
  onSignOut,
  onToggleSidebar,
  onStartDM,
  onRoomRead,
  onStartCall,
  onJoinByCode,
  onRenameRoom,
  onUpdateServerIcon,
  onOpenProfileEditor,
}: ChatRoomProps) {
  const isDM = room.dm_participant_a !== null;
  const canSend = isDM || !room.is_public || isOwnerUser;
  const canManage = room.owner_id === profile.id;
  const canModerate = isOwnerUser;
  const [messages, setMessages] = useState<Message[]>([]);
  const [input, setInput] = useState('');
  const [presence, setPresence] = useState<Record<string, PresenceUser>>({});
  const [loadingMore, setLoadingMore] = useState(false);
  const [hasMore, setHasMore] = useState(true);
  const [sending, setSending] = useState(false);
  const [messageAvatars, setMessageAvatars] = useState<Record<string, string | null>>({});
  const [messageReads, setMessageReads] = useState<Record<string, number>>({});
  const [senderDisplayNames, setSenderDisplayNames] = useState<Record<string, string | null>>({});
  const [dmOtherAvatar, setDmOtherAvatar] = useState<string | null>(null);
  const [dmOtherDisplayName, setDmOtherDisplayName] = useState<string | null>(null);
  const [dmOtherStatus, setDmOtherStatus] = useState<string>('offline');
  const [membersOpen, setMembersOpen] = useState(false);
  const [showPollComposer, setShowPollComposer] = useState(false);
  const [imageUploading, setImageUploading] = useState(false);
  const [pollsMap, setPollsMap] = useState<Record<string, Poll>>({});
  const [showMeetingComposer, setShowMeetingComposer] = useState(false);
  const { meetingsMap, loadMeetings, setRsvp, createMeeting } = useMeetings(room.id, profile.id, profile.username);
  const [editingRoomName, setEditingRoomName] = useState(false);
  const [newRoomName, setNewRoomName] = useState('');
  const [renamingBusy, setRenamingBusy] = useState(false);
  const [joinStatus, setJoinStatus] = useState<Record<string, 'idle' | 'joining' | 'joined' | 'error'>>({});
  const [menuOpen, setMenuOpen] = useState<MessageMenuState | null>(null);
  const [replyTo, setReplyTo] = useState<Message | null>(null);
  const [fireworkBurst, setFireworkBurst] = useState<FireworkBurst | null>(null);
  const [deletedForMe, setDeletedForMe] = useState<Set<string>>(new Set());
  const [serverIconBusy, setServerIconBusy] = useState(false);
  const [iconUrlDialog, setIconUrlDialog] = useState(false);
  const [iconUrlInput, setIconUrlInput] = useState('');
  const [iconUrlError, setIconUrlError] = useState(false);
  const [viewingUserId, setViewingUserId] = useState<string | null>(null);
  const { members } = useRoomMembers(room.id);
  const [bgId, setBgId] = useState<string>(() => {
    try { return localStorage.getItem('chat-bg') || 'default'; }
    catch { return 'default'; }
  });

  const activeBg = bgId.startsWith('custom:')
    ? { id: bgId, name: 'Custom', style: { backgroundColor: '#0f172a', backgroundImage: `url("${bgId.slice(7)}")`, backgroundSize: 'cover', backgroundPosition: 'center', backgroundRepeat: 'no-repeat' } as React.CSSProperties, preview: {} }
    : BACKGROUNDS.find((b) => b.id === bgId) || BACKGROUNDS[0];

  const handleBgChange = useCallback((id: string) => {
    setBgId(id);
    try { localStorage.setItem('chat-bg', id); } catch { /* ignore */ }
  }, []);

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
      .select('id, avatar_url, display_name')
      .in('id', userIds);
    if (data) {
      const avMap: Record<string, string | null> = {};
      const dnMap: Record<string, string | null> = {};
      data.forEach((p: { id: string; avatar_url: string | null; display_name: string | null }) => {
        avMap[p.id] = p.avatar_url;
        dnMap[p.id] = p.display_name;
      });
      setMessageAvatars((prev) => ({ ...prev, ...avMap }));
      setSenderDisplayNames((prev) => ({ ...prev, ...dnMap }));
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
      return;
    }
    const otherId =
      room.dm_participant_a === profile.id
        ? room.dm_participant_b
        : room.dm_participant_a;
    if (!otherId) return;
    supabase
      .from('profiles')
      .select('avatar_url, display_name, status')
      .eq('id', otherId)
      .maybeSingle()
      .then(({ data }) => {
        setDmOtherAvatar(data?.avatar_url ?? null);
        setDmOtherDisplayName(data?.display_name ?? null);
        setDmOtherStatus(data?.status ?? 'offline');
      });
  }, [isDM, room.dm_participant_a, room.dm_participant_b, profile.id]);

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
    fetchPolls(ordered);
    loadMeetings(ordered);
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

  const send = async (e: FormEvent) => {
    e.preventDefault();
    const text = input.trim();
    if (!text || sending || !canSend) return;
    setSending(true);
    setInput('');
    if (profile.fireworks_on_send) {
      const rect = e.currentTarget.getBoundingClientRect();
      setFireworkBurst({ id: Date.now(), x: rect.right - 24, y: rect.top });
    }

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
      setInput(text);
      if (currentReplyTo) setReplyTo(currentReplyTo);
      console.error('Failed to send:', error.message);
    } else if (data) {
      setMessages((prev) =>
        prev.map((m) => (m.id === tempId ? (data as Message) : m)),
      );
    }
    setSending(false);
  };

  const handleImageUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file || !canSend) return;
    setImageUploading(true);
    const fileName = `${profile.id}-${Date.now()}-${file.name.replace(/\s/g, '_')}`;
    const { error: upErr } = await supabase.storage
      .from('chat-images')
      .upload(fileName, file, { contentType: file.type });
    if (upErr) {
      console.error('Image upload failed:', upErr.message);
      setImageUploading(false);
      if (imageInputRef.current) imageInputRef.current.value = '';
      return;
    }
    const { data: urlData } = supabase.storage.from('chat-images').getPublicUrl(fileName);
    const imageUrl = urlData.publicUrl;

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
    }
    setImageUploading(false);
    if (imageInputRef.current) imageInputRef.current.value = '';
  };

  const handleServerIconUrl = async () => {
    const url = iconUrlInput.trim();
    if (!url) return;
    try { new URL(url); } catch { setIconUrlError(true); return; }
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
    setServerIconBusy(true);
    const fileName = `server-${room.id}-${Date.now()}-${file.name.replace(/\s/g, '_')}`;
    const { error: upErr } = await supabase.storage
      .from('chat-images')
      .upload(fileName, file, { contentType: file.type });
    if (upErr) {
      console.error('Server icon upload failed:', upErr.message);
      setServerIconBusy(false);
      if (serverIconInputRef.current) serverIconInputRef.current.value = '';
      return;
    }
    const { data: urlData } = supabase.storage.from('chat-images').getPublicUrl(fileName);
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
  const dmOtherId = isDM
    ? (room.dm_participant_a === profile.id ? room.dm_participant_b : room.dm_participant_a)
    : null;
  const dmDisplayLabel = dmOtherDisplayName || room.name;
  const dmStatusColor =
    dmOtherStatus === 'online' ? 'bg-emerald-400' :
    dmOtherStatus === 'dnd' ? 'bg-amber-400' : 'bg-slate-500';
  const dmStatusLabel =
    dmOtherStatus === 'online' ? 'Online' :
    dmOtherStatus === 'dnd' ? 'Do Not Disturb' : 'Offline';

  const menuMsg = menuOpen ? messages.find((m) => m.id === menuOpen.messageId) : null;
  const replyToMsg = replyTo ? messages.find((m) => m.id === replyTo.id) : null;

  const visibleMessages = messages.filter((m) => !deletedForMe.has(m.id));

  return (
    <div className="flex-1 flex flex-col min-w-0 bg-slate-900">
      <FireworksOverlay burst={fireworkBurst} />
      <header className="border-b border-slate-800 bg-slate-900/80 backdrop-blur-md px-3 sm:px-4 py-3 flex items-center justify-between shrink-0">
        <div className="flex items-center gap-2 min-w-0">
          <button
            onClick={onToggleSidebar}
            className="md:hidden text-slate-300 hover:text-white p-1.5 rounded-lg hover:bg-slate-800 transition-colors shrink-0"
            aria-label="Open servers"
          >
            <Menu className="w-5 h-5" />
          </button>
          {isDM ? (
            <div className="relative shrink-0">
              <Avatar username={room.name} avatarUrl={dmOtherAvatar} size={36} className="shadow-md" />
              <span className={`absolute -bottom-0.5 -right-0.5 w-3 h-3 rounded-full ring-2 ring-slate-900 ${dmStatusColor}`} />
            </div>
          ) : room.icon_url ? (
            <div className="relative shrink-0 group/icon">
              <img src={room.icon_url} alt={room.name} className="w-9 h-9 rounded-xl object-cover shadow-md" />
              {(canManage || canModerate) && (
                <div className="absolute inset-0 bg-black/70 rounded-xl flex flex-col items-center justify-center gap-1 opacity-0 group-hover/icon:opacity-100 transition-opacity">
                  <button
                    onClick={() => serverIconInputRef.current?.click()}
                    disabled={serverIconBusy}
                    className="text-white hover:text-sky-300 transition-colors"
                    aria-label="Upload server icon"
                  >
                    {serverIconBusy ? <Loader2 className="w-4 h-4 animate-spin" /> : <Camera className="w-4 h-4" />}
                  </button>
                  <button
                    onClick={() => setIconUrlDialog(true)}
                    className="text-white hover:text-sky-300 transition-colors"
                    aria-label="Paste image URL"
                  >
                    <Link2 className="w-3.5 h-3.5" />
                  </button>
                </div>
              )}
              <input ref={serverIconInputRef} type="file" accept="image/*" onChange={handleServerIconUpload} className="hidden" />
            </div>
          ) : (
            <div className="relative shrink-0 group/icon">
              <div className="w-9 h-9 rounded-xl bg-gradient-to-br from-sky-400 to-emerald-400 flex items-center justify-center shadow-md shadow-sky-500/20">
                <RoomIcon className="w-5 h-5 text-white" strokeWidth={2.2} />
              </div>
              {(canManage || canModerate) && (
                <div className="absolute inset-0 bg-black/70 rounded-xl flex flex-col items-center justify-center gap-1 opacity-0 group-hover/icon:opacity-100 transition-opacity">
                  <button
                    onClick={() => serverIconInputRef.current?.click()}
                    disabled={serverIconBusy}
                    className="text-white hover:text-sky-300 transition-colors"
                    aria-label="Upload server icon"
                  >
                    {serverIconBusy ? <Loader2 className="w-4 h-4 animate-spin" /> : <Camera className="w-4 h-4" />}
                  </button>
                  <button
                    onClick={() => setIconUrlDialog(true)}
                    className="text-white hover:text-sky-300 transition-colors"
                    aria-label="Paste image URL"
                  >
                    <Link2 className="w-3.5 h-3.5" />
                  </button>
                </div>
              )}
              <input ref={serverIconInputRef} type="file" accept="image/*" onChange={handleServerIconUpload} className="hidden" />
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
                  className="px-2 py-0.5 bg-slate-800 border border-sky-500/50 rounded-lg text-white text-sm font-semibold focus:outline-none focus:ring-2 focus:ring-sky-500/30"
                />
                <button
                  onClick={handleRenameRoom}
                  disabled={renamingBusy || !newRoomName.trim()}
                  className="text-sky-400 hover:text-sky-300 p-1 rounded hover:bg-slate-800 disabled:opacity-40"
                >
                  {renamingBusy ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Check className="w-3.5 h-3.5" />}
                </button>
                <button
                  onClick={() => { setEditingRoomName(false); setNewRoomName(''); }}
                  className="text-slate-400 hover:text-white p-1 rounded hover:bg-slate-800"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              </div>
            ) : (
              <div className="flex items-center gap-1.5">
                <h1 className="text-white font-semibold text-base leading-tight truncate">
                  {isDM ? dmDisplayLabel : room.name}
                </h1>
                {(canManage || canModerate) && !isDM && (
                  <button
                    onClick={() => { setEditingRoomName(true); setNewRoomName(room.name); }}
                    className="text-slate-500 hover:text-sky-400 p-0.5 rounded hover:bg-slate-800 transition-colors"
                    aria-label="Rename server"
                  >
                    <Pencil className="w-3.5 h-3.5" />
                  </button>
                )}
                {isDM ? (
                  <Lock className="w-3.5 h-3.5 text-slate-500 shrink-0" />
                ) : !room.is_public ? (
                  <Lock className="w-3.5 h-3.5 text-slate-500 shrink-0" />
                ) : null}
              </div>
            )}
            <p className="text-slate-400 text-xs truncate">
              {isDM
                ? dmStatusLabel
                : `${members.length} ${members.length === 1 ? 'member' : 'members'}`}
            </p>
          </div>
        </div>
        <div className="flex items-center gap-2 shrink-0">
          {isDM && dmOtherId && (
            <GlassButton
              variant="accent"
              onClick={() =>
                onStartCall(
                  room.id,
                  dmOtherId,
                  dmOtherDisplayName || room.name,
                  dmOtherAvatar,
                )
              }
              className="p-2 rounded-lg transition-colors inline-flex items-center gap-1.5 text-sm text-white"
              aria-label="Call"
            >
              <Phone className="w-4 h-4" />
            </GlassButton>
          )}
          {!isDM && (
            <GlassButton
              variant="ghost"
              onClick={() => setMembersOpen((v) => !v)}
              className={`p-2 rounded-lg transition-colors inline-flex items-center gap-1.5 text-sm text-slate-200 ${membersOpen ? 'ring-2 ring-sky-500/50' : ''}`}
              aria-label="Toggle members"
            >
              <Users className="w-4 h-4" />
            </GlassButton>
          )}
          <GlassButton
            variant="ghost"
            onClick={onSignOut}
            className="inline-flex items-center gap-1.5 text-sm text-slate-200 px-3 py-1.5 rounded-lg"
          >
            <LogOut className="w-4 h-4" />
            <span className="hidden sm:inline">Sign Out</span>
          </GlassButton>
        </div>
      </header>

      <div
        ref={scrollRef}
        onScroll={handleScroll}
        style={activeBg.style}
        className="flex-1 overflow-y-auto px-3 sm:px-6 py-4 scroll-smooth transition-all duration-500"
      >
        <div className="max-w-3xl mx-auto">
          {hasMore && (
            <div className="flex justify-center mb-4">
              <button
                onClick={loadMore}
                disabled={loadingMore}
                className="text-xs text-slate-400 hover:text-slate-200 bg-slate-800/60 hover:bg-slate-800 px-3 py-1.5 rounded-full transition-colors inline-flex items-center gap-1.5"
              >
                {loadingMore && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                Load older messages
              </button>
            </div>
          )}

          {visibleMessages.length === 0 && (
            <div className="text-center py-16">
              <p className="text-slate-400 text-sm">
                {isDM
                  ? 'No messages yet. Say hello to start your private conversation!'
                  : 'No messages yet. Say hello to start the conversation!'}
              </p>
            </div>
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
                      <div className="flex-1 h-px bg-slate-800" />
                      <span className="text-[11px] text-slate-500 font-medium">
                        {formatDateLabel(msg.created_at)}
                      </span>
                      <div className="flex-1 h-px bg-slate-800" />
                    </div>
                  )}
                  <div className="flex justify-center my-2">
                    <span className="text-[11px] text-slate-500 bg-slate-800/50 px-3 py-1 rounded-full">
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
            const poll = msg.poll_id ? pollsMap[msg.poll_id] : null;
            const meeting = msg.meeting_id ? meetingsMap[msg.meeting_id] : null;
            const msgReply = msg.reply_to ? messages.find((m) => m.id === msg.reply_to) : null;
            const showMenuButton = !msg.id.startsWith('optimistic-') && !msg.id.startsWith('sent-');

            return (
              <div key={msg.id} className="group/msg">
                {showDateSeparator && (
                  <div className="flex items-center gap-3 my-4">
                    <div className="flex-1 h-px bg-slate-800" />
                    <span className="text-[11px] text-slate-500 font-medium">
                      {formatDateLabel(msg.created_at)}
                    </span>
                    <div className="flex-1 h-px bg-slate-800" />
                  </div>
                )}
                <DragToReply
                  disabled={!showMenuButton}
                  onReply={() => { setReplyTo(msg); inputRef.current?.focus(); }}
                >
                <div
                  className={`flex ${isOwn ? 'justify-end' : 'justify-start'} ${
                    groupWithPrev ? 'mt-0.5' : 'mt-3'
                  }`}
                >
                  {!isOwn && !groupWithPrev && (
                    <button
                      onClick={() => setViewingUserId(msg.user_id)}
                      className="mr-2.5 mt-4 shrink-0"
                      aria-label="View profile"
                    >
                      <Avatar
                        username={msg.username}
                        avatarUrl={msgAvatar}
                        size={36}
                      />
                    </button>
                  )}
                  {!isOwn && groupWithPrev && <div className="w-9 mr-2.5 shrink-0" />}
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
                        <button
                          onClick={() => !isOwn && setViewingUserId(msg.user_id)}
                          className={`text-xs font-semibold cursor-${isOwn ? 'default' : 'pointer'} hover:underline ${
                            isOwn ? 'text-sky-400' : isModerator(msg.username) ? 'text-amber-400' : 'text-emerald-400'
                          }`}
                        >
                          {isOwn
                            ? 'You'
                            : (senderDisplayNames[msg.user_id] || msg.username)}
                          {isModerator(msg.username) && !isOwn && (
                            <span className="ml-1 text-[9px] bg-amber-500/20 text-amber-400 px-1 py-0.5 rounded font-bold">MOD</span>
                          )}
                        </button>
                        <span className="text-[10px] text-slate-500">
                          {formatTime(msg.created_at)}
                        </span>
                      </div>
                    )}
                    {msgReply && (
                      <div className={`mb-1 px-2.5 py-1 rounded-lg text-[11px] border-l-2 ${
                        isOwn ? 'bg-sky-500/10 border-sky-400' : 'bg-slate-800/60 border-slate-500'
                      }`}>
                        <span className={isOwn ? 'text-sky-300' : 'text-slate-400'}>
                          Replying to {msgReply.user_id === profile.id ? 'you' : (senderDisplayNames[msgReply.user_id] || msgReply.username)}
                        </span>
                        <p className="text-slate-500 truncate max-w-[200px]">{msgReply.content || (msgReply.image_url ? '[image]' : '[message]')}</p>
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
                    ) : msg.voice_url ? (
                      <div
                        className={`px-3.5 py-2.5 rounded-2xl ${
                          isOwn
                            ? 'bg-gradient-to-br from-sky-500 to-sky-600 text-white rounded-br-md'
                            : 'bg-slate-800 text-slate-100 rounded-bl-md'
                        }`}
                      >
                        <VoicePlayer url={msg.voice_url} duration={msg.voice_duration} />
                      </div>
                    ) : (
                      <div
                        className={`px-3.5 py-2 rounded-2xl text-sm leading-relaxed break-words ${
                          isOwn
                            ? 'bg-gradient-to-br from-sky-500 to-sky-600 text-white rounded-br-md'
                            : 'bg-slate-800 text-slate-100 rounded-bl-md'
                        } ${groupWithPrev ? (isOwn ? 'rounded-tr-md' : 'rounded-tl-md') : ''} ${
                          msg.image_url && !msg.content ? 'p-1' : ''
                        }`}
                      >
                        {msg.image_url && (
                          <img
                            src={msg.image_url}
                            alt="Shared image"
                            className="rounded-xl max-w-full max-h-80 object-cover"
                            onClick={(e) => { e.stopPropagation(); window.open(msg.image_url!, '_blank'); }}
                          />
                        )}
                        {msg.content && (
                          <span>{renderContentWithCodes(msg.content, handleJoinCode, isOwn)}</span>
                        )}
                      </div>
                    )}
                    {isOwn && !msg.id.startsWith('optimistic-') && !msg.id.startsWith('sent-') && (
                      <div className="flex items-center justify-end gap-1 mt-0.5 pr-1">
                        {messageReads[msg.id] > 0 ? (
                          <>
                            <CheckCheck className="w-3.5 h-3.5 text-sky-400" />
                            {messageReads[msg.id] > 1 && (
                              <span className="text-[10px] text-slate-500">{messageReads[msg.id]}</span>
                            )}
                          </>
                        ) : (
                          <Check className="w-3.5 h-3.5 text-slate-500" />
                        )}
                      </div>
                    )}
                    {showMenuButton && (
                      <button
                        onClick={(e) => handleMessageMenu(e, msg)}
                        className={`absolute top-0 ${isOwn ? 'right-full mr-1' : 'left-full ml-1'} opacity-0 group-hover/msg:opacity-100 transition-opacity p-1.5 rounded-lg text-slate-400 hover:text-white hover:bg-slate-800`}
                        aria-label="Message options"
                      >
                        <MoreVertical className="w-4 h-4" />
                      </button>
                    )}
                  </div>
                </div>
                </DragToReply>
              </div>
            );
          })}
          <div ref={bottomRef} />
        </div>
      </div>

      {/* Reply preview */}
      {replyTo && replyToMsg && (
        <div className="px-3 sm:px-6 py-2 bg-slate-800/60 border-t border-slate-700 flex items-center gap-2">
          <Reply className="w-4 h-4 text-sky-400 shrink-0" />
          <div className="flex-1 min-w-0">
            <span className="text-[11px] text-sky-400 font-medium">Replying to {replyToMsg.user_id === profile.id ? 'yourself' : (senderDisplayNames[replyToMsg.user_id] || replyToMsg.username)}</span>
            <p className="text-xs text-slate-400 truncate">{replyToMsg.content || (replyToMsg.image_url ? '[image]' : '[message]')}</p>
          </div>
          <button onClick={() => setReplyTo(null)} className="text-slate-400 hover:text-white p-1 rounded hover:bg-slate-700 shrink-0">
            <X className="w-4 h-4" />
          </button>
        </div>
      )}

      <div className="border-t border-slate-800 bg-slate-900/80 backdrop-blur-md px-3 sm:px-6 py-3 shrink-0">
        <form onSubmit={send} className="max-w-3xl mx-auto flex items-center gap-2">
          <BackgroundPicker selectedId={bgId} onSelect={handleBgChange} />
          {canSend ? (
            <>
              <EmojiPicker onSelect={insertEmoji} />
              <input
                type="file"
                ref={imageInputRef}
                onChange={handleImageUpload}
                accept="image/*"
                className="hidden"
              />
              <GlassButton
                type="button"
                variant="ghost"
                onClick={() => imageInputRef.current?.click()}
                disabled={imageUploading}
                className="shrink-0 w-10 h-10 rounded-full text-slate-300 hover:text-white flex items-center justify-center disabled:opacity-40"
                aria-label="Upload image"
              >
                {imageUploading ? <Loader2 className="w-4 h-4 animate-spin" /> : <ImagePlus className="w-4 h-4" />}
              </GlassButton>
              <GlassButton
                type="button"
                variant="ghost"
                onClick={() => setShowPollComposer(true)}
                className="shrink-0 w-10 h-10 rounded-full text-slate-300 hover:text-white flex items-center justify-center"
                aria-label="Create poll"
              >
                <BarChart3 className="w-4 h-4" />
              </GlassButton>
              <GlassButton
                type="button"
                variant="ghost"
                onClick={() => setShowMeetingComposer(true)}
                className="shrink-0 w-10 h-10 rounded-full text-slate-300 hover:text-white flex items-center justify-center"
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
                onSent={() => { setTimeout(() => scrollToBottom('smooth'), 100); }}
              />
              <input
                ref={inputRef}
                type="text"
                value={input}
                onChange={(e) => setInput(e.target.value)}
                placeholder={isDM ? `Message ${dmDisplayLabel}` : `Message ${room.name}`}
                disabled={sending}
                maxLength={1000}
                className="flex-1 px-4 py-2.5 bg-slate-800 border border-slate-700 rounded-full text-white placeholder-slate-500 text-sm focus:outline-none focus:ring-2 focus:ring-sky-500/50 focus:border-sky-500/50 transition-all"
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
            </>
          ) : (
            <div className="flex-1 text-center text-xs text-slate-500 py-2.5">
              This is a central chat. Only owner can post here.
            </div>
          )}
        </form>
      </div>

      {/* Message context menu */}
      {menuOpen && menuMsg && (
        <div
          ref={menuRef}
          className="fixed z-50 bg-slate-800 border border-slate-700 rounded-xl shadow-2xl py-1.5 min-w-[180px]"
          style={{ left: Math.min(menuOpen.x, window.innerWidth - 200), top: Math.min(menuOpen.y, window.innerHeight - 250) }}
        >
          {menuMsg.user_id !== profile.id && !isDM && (
            <button
              onClick={() => {
                setMenuOpen(null);
                onStartDM(menuMsg.user_id);
              }}
              className="w-full flex items-center gap-2.5 px-3 py-2 text-sm text-slate-200 hover:bg-slate-700 transition-colors"
            >
              <MessageCircle className="w-4 h-4 text-sky-400" />
              DM User
            </button>
          )}
          {menuMsg.user_id !== profile.id && (
            <button
              onClick={() => {
                setViewingUserId(menuMsg.user_id);
                setMenuOpen(null);
              }}
              className="w-full flex items-center gap-2.5 px-3 py-2 text-sm text-slate-200 hover:bg-slate-700 transition-colors"
            >
              <User className="w-4 h-4 text-sky-400" />
              View Profile
            </button>
          )}
          <button
            onClick={() => {
              setReplyTo(menuMsg);
              setMenuOpen(null);
              inputRef.current?.focus();
            }}
            className="w-full flex items-center gap-2.5 px-3 py-2 text-sm text-slate-200 hover:bg-slate-700 transition-colors"
          >
            <Reply className="w-4 h-4 text-sky-400" />
            Reply
          </button>
          {menuMsg.user_id === profile.id && (
            <button
              onClick={() => deleteMessageOwn(menuMsg)}
              className="w-full flex items-center gap-2.5 px-3 py-2 text-sm text-red-400 hover:bg-red-500/10 transition-colors"
            >
              <Trash2 className="w-4 h-4" />
              Delete Message
            </button>
          )}
          {menuMsg.user_id !== profile.id && canModerate && (
            <button
              onClick={() => deleteMessageModerator(menuMsg)}
              className="w-full flex items-center gap-2.5 px-3 py-2 text-sm text-red-400 hover:bg-red-500/10 transition-colors"
            >
              <Trash2 className="w-4 h-4" />
              Delete (Moderator)
            </button>
          )}
          <button
            onClick={() => deleteMessageForMe(menuMsg)}
            className="w-full flex items-center gap-2.5 px-3 py-2 text-sm text-slate-300 hover:bg-slate-700 transition-colors"
          >
            <Trash2 className="w-4 h-4" />
            Delete for Me
          </button>
        </div>
      )}

      <RoomMembersPanel
        members={members}
        profile={profile}
        open={membersOpen}
        onClose={() => setMembersOpen(false)}
      />
      {iconUrlDialog && (
        <div className="fixed inset-0 z-[200] flex items-center justify-center bg-black/70 backdrop-blur-sm p-4" onClick={() => setIconUrlDialog(false)}>
          <div className="w-full max-w-sm bg-slate-800 border border-slate-700 rounded-2xl shadow-2xl overflow-hidden" onClick={(e) => e.stopPropagation()}>
            <div className="flex items-center justify-between px-4 py-3 border-b border-slate-700">
              <div className="flex items-center gap-2">
                <Link2 className="w-4 h-4 text-sky-400" />
                <p className="text-sm font-semibold text-slate-100">Server Icon URL</p>
              </div>
              <button onClick={() => setIconUrlDialog(false)} className="w-8 h-8 rounded-lg flex items-center justify-center text-slate-400 hover:text-white hover:bg-slate-700 transition-colors">
                <X className="w-5 h-5" />
              </button>
            </div>
            <div className="p-4 space-y-3">
              <p className="text-xs text-slate-400">Paste an image URL to use as the server icon.</p>
              <input
                type="url"
                value={iconUrlInput}
                onChange={(e) => { setIconUrlInput(e.target.value); setIconUrlError(false); }}
                onKeyDown={(e) => { if (e.key === 'Enter') handleServerIconUrl(); }}
                placeholder="https://example.com/icon.png"
                autoFocus
                className={`w-full px-3 py-2 bg-slate-800 border rounded-lg text-white placeholder-slate-500 text-sm focus:outline-none focus:ring-2 focus:ring-sky-500/50 ${iconUrlError ? 'border-red-500/50' : 'border-slate-700'}`}
              />
              {iconUrlError && <p className="text-xs text-red-400">Please enter a valid URL.</p>}
              <div className="flex items-center justify-end gap-2 pt-1">
                <button onClick={() => setIconUrlDialog(false)} className="px-3 py-1.5 text-sm text-slate-300 hover:text-white bg-slate-700 hover:bg-slate-600 rounded-lg transition-colors">Cancel</button>
                <button onClick={handleServerIconUrl} disabled={!iconUrlInput.trim() || serverIconBusy} className="px-3 py-1.5 text-sm font-medium text-white bg-sky-500 hover:bg-sky-400 disabled:opacity-40 rounded-lg transition-colors inline-flex items-center gap-1.5">
                  {serverIconBusy && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                  Apply
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
      <UserProfileCard userId={viewingUserId} onClose={() => setViewingUserId(null)} />

      {showPollComposer && (
        <PollComposer
          roomId={room.id}
          profileId={profile.id}
          username={profile.username}
          subRoomId={subRoomId}
          onSent={() => { setShowPollComposer(false); setTimeout(() => scrollToBottom('smooth'), 200); }}
          onCancel={() => setShowPollComposer(false)}
        />
      )}

      <CreateMeetingModal
        isOpen={showMeetingComposer}
        onClose={() => setShowMeetingComposer(false)}
        onCreate={async (form) => {
          const failure = await createMeeting(form, subRoomId);
          if (!failure) setTimeout(() => scrollToBottom('smooth'), 200);
          return failure;
        }}
      />
    </div>
  );
}
