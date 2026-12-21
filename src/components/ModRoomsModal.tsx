import { useEffect, useMemo, useState } from 'react';
import {
  Check,
  Copy,
  Globe,
  Loader2,
  Lock,
  MessageCircle,
  Search,
  Shield,
  Trash2,
  X,
  ArrowUpRight,
} from 'lucide-react';
import { supabase } from '@/lib/supabase';
import type { Profile, Room } from '@/lib/types';
import { isSafeImageUrl } from '@/lib/security';
import { GENERAL_ROOM_ID, isOwnerProfile } from '@/lib/roles';
import {
  buildModRoomEntries,
  countModRoomsByFilter,
  filterModRooms,
  type ModRoomFilter,
} from '@/lib/modRooms';

interface ModRoomsModalProps {
  open: boolean;
  onClose: () => void;
  currentProfile: Profile;
  rooms: Room[];
  joinedRoomIds: Set<string>;
  activeRoomId: string | null;
  onSelectRoom: (room: Room) => void;
  onDeleteRoom: (roomId: string) => Promise<{ ok: boolean; error?: string }>;
  onDeleteAllCreatedRooms: () => Promise<{ ok: boolean; deletedCount: number; error?: string }>;
}

const FILTER_TABS: { id: ModRoomFilter; label: string }[] = [
  { id: 'all', label: 'All' },
  { id: 'servers', label: 'Servers' },
  { id: 'private', label: 'Private' },
  { id: 'public', label: 'Public' },
  { id: 'dm', label: 'DMs' },
];

function formatCreatedDate(iso: string): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return 'Unknown';
  return date.toLocaleDateString([], { month: 'short', day: 'numeric', year: 'numeric' });
}

export function ModRoomsModal({
  open,
  onClose,
  currentProfile,
  rooms,
  joinedRoomIds,
  activeRoomId,
  onSelectRoom,
  onDeleteRoom,
  onDeleteAllCreatedRooms,
}: ModRoomsModalProps) {
  const [filter, setFilter] = useState<ModRoomFilter>('all');
  const [searchQuery, setSearchQuery] = useState('');
  const [loadingMeta, setLoadingMeta] = useState(false);
  const [profilesById, setProfilesById] = useState<
    Map<string, Pick<Profile, 'id' | 'username' | 'display_name'>>
  >(new Map());
  const [memberCountsByRoomId, setMemberCountsByRoomId] = useState<Map<string, number>>(new Map());
  const [copiedRoomId, setCopiedRoomId] = useState<string | null>(null);
  const [iconErrors, setIconErrors] = useState<Record<string, boolean>>({});
  const [confirmDeleteRoomId, setConfirmDeleteRoomId] = useState<string | null>(null);
  const [deletingRoomId, setDeletingRoomId] = useState<string | null>(null);
  const [confirmDeleteAll, setConfirmDeleteAll] = useState(false);
  const [deletingAll, setDeletingAll] = useState(false);

  useEffect(() => {
    if (!open) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    document.addEventListener('keydown', handleKeyDown);
    return () => document.removeEventListener('keydown', handleKeyDown);
  }, [open, onClose]);

  useEffect(() => {
    if (!open) return;
    let cancelled = false;

    const refreshMeta = async (showSpinner: boolean) => {
      if (showSpinner) setLoadingMeta(true);
      try {
        const [profRes, memRes] = await Promise.all([
          supabase.from('profiles').select('id, username, display_name'),
          supabase.from('room_members').select('room_id, user_id'),
        ]);
        if (cancelled) return;
        const pMap = new Map<string, Pick<Profile, 'id' | 'username' | 'display_name'>>();
        ((profRes.data as Pick<Profile, 'id' | 'username' | 'display_name'>[]) ?? []).forEach((p) => {
          pMap.set(p.id, p);
        });
        setProfilesById(pMap);

        const cMap = new Map<string, number>();
        ((memRes.data as { room_id: string; user_id: string }[]) ?? []).forEach((m) => {
          cMap.set(m.room_id, (cMap.get(m.room_id) ?? 0) + 1);
        });
        setMemberCountsByRoomId(cMap);
      } finally {
        if (!cancelled && showSpinner) setLoadingMeta(false);
      }
    };

    void refreshMeta(true);

    const ch = supabase
      .channel('mod-rooms-live-meta')
      .on('postgres_changes', { event: '*', schema: 'public', table: 'profiles' }, () => {
        void refreshMeta(false);
      })
      .on('postgres_changes', { event: '*', schema: 'public', table: 'room_members' }, () => {
        void refreshMeta(false);
      })
      .subscribe();

    return () => {
      cancelled = true;
      supabase.removeChannel(ch);
    };
  }, [open, rooms]);

  const entries = useMemo(
    () =>
      buildModRoomEntries({
        rooms,
        profilesById,
        memberCountsByRoomId,
        joinedRoomIds,
      }),
    [rooms, profilesById, memberCountsByRoomId, joinedRoomIds],
  );

  const counts = useMemo(() => countModRoomsByFilter(entries), [entries]);
  const visibleEntries = useMemo(
    () => filterModRooms(entries, filter, searchQuery),
    [entries, filter, searchQuery],
  );

  if (!open || !isOwnerProfile(currentProfile)) return null;

  const deletableCount = rooms.filter((r) => r.id !== GENERAL_ROOM_ID).length;

  const handleCopyCode = (roomId: string, code: string) => {
    navigator.clipboard.writeText(code).then(() => {
      setCopiedRoomId(roomId);
      setTimeout(() => {
        setCopiedRoomId((prev) => (prev === roomId ? null : prev));
      }, 1500);
    });
  };

  const handleDeleteSingleRoom = async (roomId: string) => {
    if (deletingRoomId) return;
    setDeletingRoomId(roomId);
    await onDeleteRoom(roomId);
    setDeletingRoomId(null);
    setConfirmDeleteRoomId(null);
  };

  const handleDeleteAll = async () => {
    if (deletingAll) return;
    setDeletingAll(true);
    await onDeleteAllCreatedRooms();
    setDeletingAll(false);
    setConfirmDeleteAll(false);
  };

  return (
    <div
      className="fixed inset-0 z-50 bg-black/70 backdrop-blur-xs flex items-center justify-center p-3 sm:p-6"
      onClick={onClose}
      role="presentation"
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="mod-rooms-modal-title"
        data-testid="mod-rooms-modal"
        className="ios-liquid-panel ios-spring-pop w-full max-w-3xl max-h-[86vh] flex flex-col rounded-2xl border border-purple-400/35 shadow-2xl overflow-hidden text-[#eef5ec]"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div
          className="px-5 py-4 border-b border-purple-400/30 flex flex-wrap items-center justify-between gap-3 shrink-0"
          style={{
            background:
              'linear-gradient(135deg, rgba(36, 16, 62, 0.85) 0%, rgba(13, 31, 20, 0.92) 100%)',
          }}
        >
          <div className="flex items-center gap-3 min-w-0">
            <div className="w-10 h-10 rounded-xl bg-purple-500/20 border border-purple-400/45 flex items-center justify-center shrink-0">
              <Shield className="w-5 h-5 text-[#9CFC33]" />
            </div>
            <div className="min-w-0">
              <h2 id="mod-rooms-modal-title" className="text-base font-bold text-[#eef5ec] truncate">
                All Created Rooms
              </h2>
              <p className="text-xs text-[#b8a8d8] truncate">
                Owner directory across every created server and direct message
              </p>
            </div>
          </div>
          <div className="flex items-center gap-2 shrink-0">
            {deletableCount > 0 && (
              confirmDeleteAll ? (
                <div className="flex items-center gap-1.5 bg-rose-950/75 border border-rose-400/45 rounded-xl px-2.5 py-1">
                  <span className="text-[11px] font-semibold text-rose-100">
                    Delete all {deletableCount}?
                  </span>
                  <button
                    type="button"
                    data-testid="confirm-delete-all-rooms-btn"
                    disabled={deletingAll}
                    onClick={handleDeleteAll}
                    className="px-2 py-1 rounded-lg text-[11px] font-bold bg-rose-600 hover:bg-rose-500 text-white disabled:opacity-50"
                  >
                    {deletingAll ? 'Deleting...' : 'Yes'}
                  </button>
                  <button
                    type="button"
                    onClick={() => setConfirmDeleteAll(false)}
                    className="px-2 py-1 rounded-lg text-[11px] font-semibold bg-white/10 hover:bg-white/20 text-white"
                  >
                    No
                  </button>
                </div>
              ) : (
                <button
                  type="button"
                  data-testid="delete-all-created-rooms-btn"
                  onClick={() => setConfirmDeleteAll(true)}
                  className="iphone-glass-btn iphone-glass-btn-danger px-3 py-1.5 rounded-xl text-xs font-semibold text-rose-100 inline-flex items-center gap-1.5"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                  <span>Delete All ({deletableCount})</span>
                </button>
              )
            )}
            <button
              type="button"
              onClick={onClose}
              aria-label="Close all rooms directory"
              data-testid="mod-rooms-close-btn"
              className="w-9 h-9 rounded-xl flex items-center justify-center text-[#9eb6a0] hover:text-white hover:bg-[#163322] transition-colors shrink-0"
            >
              <X className="w-5 h-5" />
            </button>
          </div>
        </div>

        {/* Summary metrics */}
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-px bg-[#309C48]/25 border-b border-[#309C48]/30 shrink-0">
          <div className="px-4 py-2.5 bg-[#08120c]">
            <p className="text-[11px] text-[#78967a] uppercase tracking-wider font-semibold">Total Rooms</p>
            <p className="text-lg font-bold text-[#eef5ec] tabular-nums">{counts.all}</p>
          </div>
          <div className="px-4 py-2.5 bg-[#08120c]">
            <p className="text-[11px] text-[#78967a] uppercase tracking-wider font-semibold">Private Servers</p>
            <p className="text-lg font-bold text-[#9CFC33] tabular-nums">{counts.private}</p>
          </div>
          <div className="px-4 py-2.5 bg-[#08120c]">
            <p className="text-[11px] text-[#78967a] uppercase tracking-wider font-semibold">Public Servers</p>
            <p className="text-lg font-bold text-[#48C078] tabular-nums">{counts.public}</p>
          </div>
          <div className="px-4 py-2.5 bg-[#08120c]">
            <p className="text-[11px] text-[#78967a] uppercase tracking-wider font-semibold">Direct Messages</p>
            <p className="text-lg font-bold text-[#c4b5fd] tabular-nums">{counts.dm}</p>
          </div>
        </div>

        {/* Search & Filter Controls */}
        <div className="px-5 py-3 border-b border-[#309C48]/25 flex flex-col sm:flex-row sm:items-center gap-2.5 shrink-0 bg-[#0a1810]">
          <div className="relative flex-1 min-w-0">
            <Search className="w-4 h-4 text-[#78967a] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search by room name, owner, or join code..."
              data-testid="mod-rooms-search"
              autoFocus
              className="w-full pl-9 pr-8 py-2 bg-[#07110a] border border-[#309C48]/45 rounded-xl text-sm text-[#eef5ec] placeholder-[#68846a] focus:outline-none focus:ring-2 focus:ring-[#9CFC33]/40"
            />
            {searchQuery && (
              <button
                type="button"
                onClick={() => setSearchQuery('')}
                aria-label="Clear search"
                className="absolute right-2.5 top-1/2 -translate-y-1/2 text-[#78967a] hover:text-white"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            )}
          </div>

          <div className="flex flex-wrap items-center gap-1.5">
            {FILTER_TABS.map((tab) => {
              const active = filter === tab.id;
              return (
                <button
                  key={tab.id}
                  type="button"
                  data-testid={`mod-rooms-filter-${tab.id}`}
                  onClick={() => setFilter(tab.id)}
                  className={`iphone-glass-btn px-3 py-1.5 rounded-full text-xs font-semibold whitespace-nowrap shrink-0 tabular-nums ${
                    active
                      ? 'iphone-glass-btn-active text-white'
                      : 'iphone-glass-btn-subtle text-[#9eb6a0] hover:text-white'
                  }`}
                >
                  {tab.label} ({counts[tab.id]})
                </button>
              );
            })}
          </div>
        </div>

        {/* Rooms List */}
        <div className="flex-1 overflow-y-auto min-h-0">
          {loadingMeta && entries.length === 0 ? (
            <div className="divide-y divide-[#309C48]/20">
              {[0, 1, 2, 3].map((row) => (
                <div key={row} className="px-5 py-3.5 flex items-center gap-3 animate-pulse">
                  <div className="w-9 h-9 rounded-xl bg-[#163322]" />
                  <div className="flex-1 space-y-2">
                    <div className="h-3.5 w-40 bg-[#163322] rounded" />
                    <div className="h-3 w-64 bg-[#112619] rounded" />
                  </div>
                  <div className="h-8 w-20 bg-[#163322] rounded-lg" />
                </div>
              ))}
            </div>
          ) : visibleEntries.length === 0 ? (
            <div className="px-6 py-12 text-center space-y-3">
              <p className="text-sm font-medium text-[#b9c7b5]">
                {searchQuery || filter !== 'all'
                  ? 'No rooms match your current search or filter.'
                  : 'No rooms have been created yet.'}
              </p>
              {(searchQuery || filter !== 'all') && (
                <button
                  type="button"
                  onClick={() => {
                    setSearchQuery('');
                    setFilter('all');
                  }}
                  className="px-3.5 py-2 rounded-xl text-xs font-semibold bg-[#163322] hover:bg-[#1d422c] text-[#9CFC33] border border-[#48C078]/35 transition-colors"
                >
                  Clear filters
                </button>
              )}
            </div>
          ) : (
            <ul className="divide-y divide-[#309C48]/20">
              {visibleEntries.map((entry) => {
                const { room, category, displayTitle, ownerLabel, memberCount, isMember } = entry;
                const isActive = activeRoomId === room.id;
                const showIconImg =
                  room.icon_url && isSafeImageUrl(room.icon_url) && !iconErrors[room.id];

                return (
                  <li
                    key={room.id}
                    data-testid={`mod-room-row-${room.id}`}
                    className={`px-5 py-3 flex items-center justify-between gap-3 transition-colors ${
                      isActive ? 'bg-[#122b1b]/90' : 'hover:bg-[#0e2015]/80'
                    }`}
                  >
                    <div className="flex items-center gap-3 min-w-0 flex-1">
                      <div className="w-9 h-9 rounded-xl bg-[#112619] border border-[#309C48]/35 flex items-center justify-center shrink-0 overflow-hidden">
                        {showIconImg ? (
                          <img
                            src={room.icon_url!}
                            alt={displayTitle}
                            referrerPolicy="no-referrer"
                            className="w-full h-full object-cover"
                            onError={() => setIconErrors((prev) => ({ ...prev, [room.id]: true }))}
                          />
                        ) : category === 'dm' ? (
                          <MessageCircle className="w-4 h-4 text-[#c4b5fd]" />
                        ) : category === 'public' ? (
                          <Globe className="w-4 h-4 text-[#48C078]" />
                        ) : (
                          <Lock className="w-4 h-4 text-[#9CFC33]" />
                        )}
                      </div>

                      <div className="min-w-0 flex-1">
                        <div className="flex items-center gap-2 min-w-0">
                          <span className="text-sm font-semibold text-[#eef5ec] truncate">
                            {displayTitle}
                          </span>
                          {isActive && (
                            <span className="text-[11px] font-semibold text-[#9CFC33] whitespace-nowrap shrink-0">
                              Viewing
                            </span>
                          )}
                          {!isActive && !isMember && (
                            <span className="text-[11px] font-medium text-[#fbbf24] whitespace-nowrap shrink-0">
                              Not joined
                            </span>
                          )}
                        </div>
                        <p className="text-xs text-[#8fb889] truncate tabular-nums">
                          {category === 'dm'
                            ? 'Direct message'
                            : category === 'public'
                              ? 'Public server'
                              : 'Private server'}
                          {' · '}
                          Created by {ownerLabel}
                          {' · '}
                          {memberCount} {memberCount === 1 ? 'member' : 'members'}
                          {' · '}
                          {formatCreatedDate(room.created_at)}
                        </p>
                      </div>
                    </div>

                    <div className="flex items-center gap-2 shrink-0">
                      {category !== 'dm' && (
                        <button
                          type="button"
                          onClick={() => handleCopyCode(room.id, room.join_code)}
                          title={`Copy join code ${room.join_code}`}
                          className="hidden sm:inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg bg-[#07110a] hover:bg-[#13291b] border border-[#309C48]/35 text-xs font-mono text-[#b9c7b5] hover:text-white whitespace-nowrap shrink-0 transition-colors"
                        >
                          <span>{room.join_code}</span>
                          {copiedRoomId === room.id ? (
                            <Check className="w-3 h-3 text-[#9CFC33]" />
                          ) : (
                            <Copy className="w-3 h-3 text-[#78967a]" />
                          )}
                        </button>
                      )}
                      {room.id !== GENERAL_ROOM_ID && (
                        confirmDeleteRoomId === room.id ? (
                          <div className="flex items-center gap-1 bg-rose-950/75 border border-rose-400/45 rounded-lg px-2 py-1">
                            <button
                              type="button"
                              data-testid={`mod-confirm-delete-room-${room.id}`}
                              disabled={deletingRoomId === room.id}
                              onClick={() => handleDeleteSingleRoom(room.id)}
                              className="text-[11px] font-bold text-rose-200 hover:text-white px-1.5 py-0.5 rounded bg-rose-600/70"
                            >
                              {deletingRoomId === room.id ? '...' : 'Delete'}
                            </button>
                            <button
                              type="button"
                              onClick={() => setConfirmDeleteRoomId(null)}
                              className="text-[11px] font-semibold text-[#b9c7b5] hover:text-white px-1 py-0.5"
                            >
                              No
                            </button>
                          </div>
                        ) : (
                          <button
                            type="button"
                            data-testid={`mod-delete-room-${room.id}`}
                            onClick={() => setConfirmDeleteRoomId(room.id)}
                            aria-label={`Delete ${displayTitle}`}
                            title={`Delete ${displayTitle}`}
                            className="p-1.5 rounded-lg text-rose-300/80 hover:text-white hover:bg-rose-500/25 border border-rose-400/25 transition-colors shrink-0"
                          >
                            {deletingRoomId === room.id ? (
                              <Loader2 className="w-3.5 h-3.5 animate-spin" />
                            ) : (
                              <Trash2 className="w-3.5 h-3.5" />
                            )}
                          </button>
                        )
                      )}
                      <button
                        type="button"
                        data-testid={`mod-open-room-${room.id}`}
                        onClick={() => {
                          onSelectRoom(room);
                          onClose();
                        }}
                        className="iphone-glass-btn iphone-glass-btn-primary inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-full text-xs font-semibold text-white whitespace-nowrap shrink-0"
                      >
                        <span>Open</span>
                        <ArrowUpRight className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </li>
                );
              })}
            </ul>
          )}
        </div>
      </div>
    </div>
  );
}
