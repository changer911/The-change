import type { Profile, Room } from '@/lib/types';
import { displayName } from '@/lib/types';

export type ModRoomFilter = 'all' | 'servers' | 'private' | 'public' | 'dm';
export type ModRoomCategory = 'public' | 'private' | 'dm';

export interface EnrichedModRoom {
  room: Room;
  category: ModRoomCategory;
  displayTitle: string;
  ownerLabel: string;
  participantLabel: string | null;
  memberCount: number;
  isMember: boolean;
}

export function getModRoomCategory(room: Room): ModRoomCategory {
  if (room.dm_participant_a !== null) return 'dm';
  return room.is_public ? 'public' : 'private';
}

export function getModRoomParticipantLabel(
  room: Room,
  profilesById: Map<string, Pick<Profile, 'id' | 'username' | 'display_name'>>,
): string | null {
  if (room.dm_participant_a === null) return null;
  const profA = profilesById.get(room.dm_participant_a);
  const profB = room.dm_participant_b ? profilesById.get(room.dm_participant_b) : undefined;
  const labelA = profA ? displayName(profA) : 'Unknown user';
  const labelB = profB ? displayName(profB) : 'Unknown user';
  return `${labelA} ↔ ${labelB}`;
}

export function buildModRoomEntries(params: {
  rooms: Room[];
  profilesById: Map<string, Pick<Profile, 'id' | 'username' | 'display_name'>>;
  memberCountsByRoomId: Map<string, number>;
  joinedRoomIds: Set<string>;
}): EnrichedModRoom[] {
  const { rooms, profilesById, memberCountsByRoomId, joinedRoomIds } = params;

  return [...rooms]
    .sort((a, b) => {
      if (a.created_at !== b.created_at) {
        return b.created_at.localeCompare(a.created_at);
      }
      return a.name.localeCompare(b.name);
    })
    .map((room) => {
      const category = getModRoomCategory(room);
      const ownerProf = room.owner_id ? profilesById.get(room.owner_id) : undefined;
      const ownerLabel = ownerProf ? displayName(ownerProf) : 'System';
      const participantLabel = getModRoomParticipantLabel(room, profilesById);
      const displayTitle = category === 'dm' && participantLabel ? participantLabel : room.name;
      const fallbackCount = category === 'dm' ? 2 : 0;
      const memberCount = memberCountsByRoomId.get(room.id) ?? fallbackCount;
      const isMember =
        room.is_public ||
        joinedRoomIds.has(room.id) ||
        room.dm_participant_a !== null && joinedRoomIds.has(room.id);

      return {
        room,
        category,
        displayTitle,
        ownerLabel,
        participantLabel,
        memberCount,
        isMember,
      };
    });
}

export function filterModRooms(
  entries: EnrichedModRoom[],
  filter: ModRoomFilter,
  searchQuery: string,
): EnrichedModRoom[] {
  const needle = searchQuery.trim().toLowerCase();

  return entries.filter((entry) => {
    if (filter === 'servers' && entry.category === 'dm') return false;
    if (filter === 'private' && entry.category !== 'private') return false;
    if (filter === 'public' && entry.category !== 'public') return false;
    if (filter === 'dm' && entry.category !== 'dm') return false;

    if (!needle) return true;

    const haystacks = [
      entry.displayTitle,
      entry.room.name,
      entry.room.join_code,
      entry.ownerLabel,
      entry.participantLabel ?? '',
    ];
    return haystacks.some((val) => val.toLowerCase().includes(needle));
  });
}

export function countModRoomsByFilter(
  entries: EnrichedModRoom[],
): Record<ModRoomFilter, number> {
  const counts: Record<ModRoomFilter, number> = {
    all: entries.length,
    servers: 0,
    private: 0,
    public: 0,
    dm: 0,
  };
  for (const entry of entries) {
    if (entry.category === 'dm') {
      counts.dm += 1;
    } else {
      counts.servers += 1;
      if (entry.category === 'private') counts.private += 1;
      else counts.public += 1;
    }
  }
  return counts;
}
