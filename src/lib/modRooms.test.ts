import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import type { Profile, Room } from './types';
import {
  buildModRoomEntries,
  countModRoomsByFilter,
  filterModRooms,
  getModRoomCategory,
} from './modRooms';

const PROFILES = new Map<string, Pick<Profile, 'id' | 'username' | 'display_name'>>([
  ['u1', { id: 'u1', username: 'owner', display_name: 'Owner' }],
  ['u2', { id: 'u2', username: 'alice', display_name: 'Alice Vance' }],
  ['u3', { id: 'u3', username: 'bob', display_name: null }],
]);

const SAMPLE_ROOMS: Room[] = [
  {
    id: 'r-public',
    name: 'General',
    join_code: 'PUBLIC',
    is_public: true,
    owner_id: 'u1',
    created_at: '2026-01-01T00:00:00Z',
    dm_participant_a: null,
    dm_participant_b: null,
    icon_url: null,
  },
  {
    id: 'r-private',
    name: 'Secret Vault',
    join_code: 'VAULT9',
    is_public: false,
    owner_id: 'u2',
    created_at: '2026-02-01T00:00:00Z',
    dm_participant_a: null,
    dm_participant_b: null,
    icon_url: null,
  },
  {
    id: 'r-dm',
    name: 'bob',
    join_code: 'DM1234',
    is_public: false,
    owner_id: 'u2',
    created_at: '2026-03-01T00:00:00Z',
    dm_participant_a: 'u2',
    dm_participant_b: 'u3',
    icon_url: null,
  },
];

describe('modRooms pure helpers', () => {
  it('categorizes public servers, private servers, and DMs', () => {
    assert.equal(getModRoomCategory(SAMPLE_ROOMS[0]), 'public');
    assert.equal(getModRoomCategory(SAMPLE_ROOMS[1]), 'private');
    assert.equal(getModRoomCategory(SAMPLE_ROOMS[2]), 'dm');
  });

  it('builds sorted room entries with owner labels, DM pairs, and member counts', () => {
    const entries = buildModRoomEntries({
      rooms: SAMPLE_ROOMS,
      profilesById: PROFILES,
      memberCountsByRoomId: new Map([
        ['r-public', 12],
        ['r-private', 3],
      ]),
      joinedRoomIds: new Set(['r-public']),
    });

    assert.deepEqual(
      entries.map((e) => e.room.id),
      ['r-dm', 'r-private', 'r-public'],
    );
    assert.equal(entries[0].displayTitle, 'Alice Vance ↔ bob');
    assert.equal(entries[0].memberCount, 2);
    assert.equal(entries[0].isMember, false);

    assert.equal(entries[1].ownerLabel, 'Alice Vance');
    assert.equal(entries[1].memberCount, 3);
    assert.equal(entries[1].isMember, false);

    assert.equal(entries[2].isMember, true);
  });

  it('counts and filters rooms by category and search query across name, owner, and code', () => {
    const entries = buildModRoomEntries({
      rooms: SAMPLE_ROOMS,
      profilesById: PROFILES,
      memberCountsByRoomId: new Map(),
      joinedRoomIds: new Set(['r-public']),
    });

    assert.deepEqual(countModRoomsByFilter(entries), {
      all: 3,
      servers: 2,
      private: 1,
      public: 1,
      dm: 1,
    });

    assert.deepEqual(
      filterModRooms(entries, 'private', '').map((e) => e.room.id),
      ['r-private'],
    );
    assert.deepEqual(
      filterModRooms(entries, 'servers', '').map((e) => e.room.id),
      ['r-private', 'r-public'],
    );
    assert.deepEqual(
      filterModRooms(entries, 'all', 'VAULT9').map((e) => e.room.id),
      ['r-private'],
    );
    assert.deepEqual(
      filterModRooms(entries, 'all', 'alice').map((e) => e.room.id),
      ['r-dm', 'r-private'],
    );
    assert.deepEqual(filterModRooms(entries, 'public', 'vault'), []);
  });
});
