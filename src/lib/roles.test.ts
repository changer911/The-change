import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  GENERAL_ROOM_ID,
  canAccessAllRooms,
  canDeleteRoom,
  canManageRoles,
  canModerateChat,
  canScheduleAdminAbuse,
  formatModRemaining,
  getRoleBadge,
  getTimedModRemainingMs,
  hasUnlimitedDopes,
  isOwnerProfile,
  isTimedModActive,
} from './roles.ts';

const NOW = Date.parse('2026-12-17T12:00:00.000Z');

describe('Owner vs Timed Mod vs Member permissions', () => {
  const primaryOwner = {
    id: 'owner-1',
    username: 'owner',
    is_permanent_owner: false,
    mod_expires_at: null,
  };
  const promotedOwner = {
    id: 'user-2',
    username: 'alice',
    is_permanent_owner: true,
    mod_expires_at: null,
  };
  const activeTimedMod = {
    id: 'user-3',
    username: 'bob',
    is_permanent_owner: false,
    mod_expires_at: new Date(NOW + 45 * 60_000).toISOString(),
  };
  const expiredTimedMod = {
    id: 'user-4',
    username: 'carol',
    is_permanent_owner: false,
    mod_expires_at: new Date(NOW - 60_000).toISOString(),
  };
  const regularMember = {
    id: 'user-5',
    username: 'dave',
    is_permanent_owner: false,
    mod_expires_at: null,
  };

  it('recognizes primary and permanently promoted owners with full owner powers', () => {
    for (const o of [primaryOwner, promotedOwner]) {
      assert.equal(isOwnerProfile(o), true);
      assert.equal(hasUnlimitedDopes(o), true);
      assert.equal(canAccessAllRooms(o), true);
      assert.equal(canManageRoles(o), true);
      assert.equal(canScheduleAdminAbuse(o), true);
      assert.equal(canModerateChat(o, NOW), true);
    }
  });

  it('gives timed mod chat moderation ONLY—no unlimited dopes, no All Created Rooms, no role/event admin', () => {
    assert.equal(isTimedModActive(activeTimedMod, NOW), true);
    assert.equal(getTimedModRemainingMs(activeTimedMod, NOW), 45 * 60_000);
    assert.equal(canModerateChat(activeTimedMod, NOW), true);

    assert.equal(isOwnerProfile(activeTimedMod), false);
    assert.equal(hasUnlimitedDopes(activeTimedMod), false);
    assert.equal(canAccessAllRooms(activeTimedMod), false);
    assert.equal(canManageRoles(activeTimedMod), false);
    assert.equal(canScheduleAdminAbuse(activeTimedMod), false);
    assert.equal(getRoleBadge(activeTimedMod, NOW).kind, 'timed-mod');
    assert.equal(getRoleBadge(activeTimedMod, NOW).label, 'Mod · 45m left');
  });

  it('automatically revokes timed mod access once expired', () => {
    assert.equal(isTimedModActive(expiredTimedMod, NOW), false);
    assert.equal(canModerateChat(expiredTimedMod, NOW), false);
    assert.equal(getRoleBadge(expiredTimedMod, NOW).kind, 'member');
  });

  it('allows room creators to delete their own rooms, blocks others & timed mods, allows owners to delete any created room', () => {
    const generalRoom = { id: GENERAL_ROOM_ID, owner_id: primaryOwner.id };
    const bobsRoom = { id: 'room-bob', owner_id: activeTimedMod.id };
    const davesRoom = { id: 'room-dave', owner_id: regularMember.id };

    // System General room stays protected
    assert.equal(canDeleteRoom(primaryOwner, generalRoom), false);
    assert.equal(canDeleteRoom(promotedOwner, generalRoom), false);

    // Creator can delete their own room
    assert.equal(canDeleteRoom(activeTimedMod, bobsRoom), true);
    assert.equal(canDeleteRoom(regularMember, davesRoom), true);

    // Other users and Timed Mods cannot delete another user's room
    assert.equal(canDeleteRoom(regularMember, bobsRoom), false);
    assert.equal(canDeleteRoom(activeTimedMod, davesRoom), false);

    // Owners can delete ALL created rooms
    assert.equal(canDeleteRoom(primaryOwner, bobsRoom), true);
    assert.equal(canDeleteRoom(primaryOwner, davesRoom), true);
    assert.equal(canDeleteRoom(promotedOwner, davesRoom), true);
  });

  it('formats remaining mod duration cleanly', () => {
    assert.equal(formatModRemaining(0), 'Expired');
    assert.equal(formatModRemaining(15 * 60_000), '15m left');
    assert.equal(formatModRemaining(90 * 60_000), '1h 30m left');
    assert.equal(formatModRemaining(26 * 3600_000), '1d 2h left');
  });
});
