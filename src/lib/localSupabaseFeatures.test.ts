import test from 'node:test';
import assert from 'node:assert/strict';
import { createLocalSupabase, type StorageLike } from './localSupabase';
import { GENERAL_ROOM_ID, canAccessAllRooms, canModerateChat, hasUnlimitedDopes, isOwnerProfile } from './roles';
import type { Profile, Room } from './types';

function makeMemoryStorage(): StorageLike {
  const map = new Map<string, string>();
  return {
    getItem: (k) => map.get(k) ?? null,
    setItem: (k, v) => {
      map.set(k, v);
    },
    removeItem: (k) => {
      map.delete(k);
    },
  };
}

test('localSupabase supports Owner unlimited gifting, 70/day normal cap, roles, room deletion, and Admin Abuse', async () => {
  const bundle = createLocalSupabase(makeMemoryStorage());
  const sb = bundle.client;

  // 1. Create two regular users: alice and bob
  const aliceSign = await sb.auth.signUp({
    email: 'alice@chat.local',
    password: 'password123',
    options: { data: { username: 'alice' } },
  });
  assert.equal(aliceSign.error, null);
  const aliceId = aliceSign.data.user!.id;

  const bobSign = await sb.auth.signUp({
    email: 'bob@chat.local',
    password: 'password123',
    options: { data: { username: 'bob' } },
  });
  assert.equal(bobSign.error, null);
  const bobId = bobSign.data.user!.id;

  // Bob creates a private room
  const bobRoomRes = await sb.rpc('create_room', { p_name: 'Bob Secret Lab', p_is_public: false });
  assert.equal(bobRoomRes.error, null);
  const bobRoom = bobRoomRes.data as Room;

  // 2. Owner signs in and gifts 100 Dopes to Alice (Owners have unlimited gifting)
  await bundle.signInVerifiedOwner();
  const ownerGiftRes = await sb.rpc('gift_dopes', { p_recipient_id: aliceId, p_amount: 100 });
  assert.equal(ownerGiftRes.error, null);

  const { data: aliceAfterGift } = await sb.from('profiles').select('*').eq('id', aliceId).single();
  assert.equal((aliceAfterGift as Profile).dopes, 100);

  // Owner grants Timed Mod (30 mins) to Bob, and Permanent Owner to Carol? Wait let's test Bob as Timed Mod!
  const grantModRes = await sb.rpc('set_user_role', {
    p_target_user_id: bobId,
    p_mod_duration_minutes: 30,
  });
  assert.equal(grantModRes.error, null);

  // 3. Alice signs in and tests 70/day gifting cap
  await sb.auth.signInWithPassword({ email: 'alice@chat.local', password: 'password123' });
  const gift50 = await sb.rpc('gift_dopes', { p_recipient_id: bobId, p_amount: 50 });
  assert.equal(gift50.error, null);

  const gift25 = await sb.rpc('gift_dopes', { p_recipient_id: bobId, p_amount: 25 });
  assert.ok(gift25.error, 'Should reject exceeding 70/day limit');

  const gift20 = await sb.rpc('gift_dopes', { p_recipient_id: bobId, p_amount: 20 });
  assert.equal(gift20.error, null);

  // Alice creates a room and tests that Bob (Timed Mod) cannot delete it or see it
  const aliceRoomRes = await sb.rpc('create_room', { p_name: 'Alice Hideout', p_is_public: false });
  assert.equal(aliceRoomRes.error, null);
  const aliceRoom = aliceRoomRes.data as Room;

  // Alice schedules admin abuse -> should fail for normal member
  const aliceAbuse = await sb.rpc('schedule_admin_abuse', {
    p_title: 'Test',
    p_starts_at: new Date().toISOString(),
    p_duration_minutes: 5,
  });
  assert.ok(aliceAbuse.error);

  // 4. Bob signs in as Timed Mod
  await sb.auth.signInWithPassword({ email: 'bob@chat.local', password: 'password123' });
  const { data: bobProfData } = await sb.from('profiles').select('*').eq('id', bobId).single();
  const bobProf = bobProfData as Profile;
  assert.equal(canModerateChat(bobProf), true);
  assert.equal(isOwnerProfile(bobProf), false);
  assert.equal(hasUnlimitedDopes(bobProf), false);
  assert.equal(canAccessAllRooms(bobProf), false);

  // Timed Mod CANNOT see Alice's private room ("All Created Rooms" restricted to Owners)
  const { data: bobRooms } = await sb.from('rooms').select('*');
  assert.equal((bobRooms as Room[]).some((r) => r.id === aliceRoom.id), false);

  // Timed Mod CANNOT delete Alice's room
  const bobDeleteAliceRoom = await sb.rpc('delete_room', { p_room_id: aliceRoom.id });
  assert.ok(bobDeleteAliceRoom.error);

  // Bob CAN delete his own room
  const bobDeleteOwnRoom = await sb.rpc('delete_room', { p_room_id: bobRoom.id });
  assert.equal(bobDeleteOwnRoom.error, null);

  // Timed Mod CANNOT schedule Admin Abuse
  const bobAbuse = await sb.rpc('schedule_admin_abuse', {
    p_title: 'Disco',
    p_starts_at: new Date().toISOString(),
    p_duration_minutes: 5,
  });
  assert.ok(bobAbuse.error);

  // 5. Primary Owner promotes Bob to Permanent Owner -> Bob now sees Alice's room, can delete it, & schedule Admin Abuse
  await bundle.signInVerifiedOwner();
  const promoteRes = await sb.rpc('set_user_role', {
    p_target_user_id: bobId,
    p_permanent_owner: true,
    p_mod_duration_minutes: null,
  });
  assert.equal(promoteRes.error, null);

  // General room cannot be deleted even by Owner
  const delGen = await sb.rpc('delete_room', { p_room_id: GENERAL_ROOM_ID });
  assert.ok(delGen.error);

  // Owner can schedule & stop Admin Abuse
  const schedRes = await sb.rpc('schedule_admin_abuse', {
    p_title: 'Disco Party',
    p_starts_at: new Date().toISOString(),
    p_duration_minutes: 10,
  });
  assert.equal(schedRes.error, null);
  const { data: abuseRows } = await sb.from('admin_abuse_events').select('*');
  assert.equal((abuseRows as unknown[]).length, 1);

  const stopRes = await sb.rpc('stop_admin_abuse', { p_event_id: (schedRes.data as { id: string }).id });
  assert.equal(stopRes.error, null);

  await sb.auth.signInWithPassword({ email: 'bob@chat.local', password: 'password123' });
  const { data: bobPermRooms } = await sb.from('rooms').select('*');
  assert.equal((bobPermRooms as Room[]).some((r) => r.id === aliceRoom.id), true);

  const permOwnerDeleteAlice = await sb.rpc('delete_room', { p_room_id: aliceRoom.id });
  assert.equal(permOwnerDeleteAlice.error, null);
});
