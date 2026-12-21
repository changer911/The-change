import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  displayName,
  extractJoinCodes,
  friendlyAuthError,
  generateCode,
  getPasswordStrength,
  isModerator,
  isRealSupabaseConfig,
  usernameToEmail,
} from './chatUtils';
import { createLocalSupabase, type StorageLike } from './localSupabase';

function makeMemoryStorage(): StorageLike {
  const map = new Map<string, string>();
  return {
    getItem: (k) => map.get(k) ?? null,
    setItem: (k, v) => { map.set(k, v); },
    removeItem: (k) => { map.delete(k); },
  };
}

describe('chatUtils pure logic', () => {
  it('identifies moderators case-insensitively', () => {
    assert.equal(isModerator('owner'), true);
    assert.equal(isModerator('OWNER'), true);
    assert.equal(isModerator('u00t'), true);
    assert.equal(isModerator('Prygz_24'), true);
    assert.equal(isModerator('aarav'), false);
    assert.equal(isModerator(''), false);
  });

  it('formats displayName falling back to username', () => {
    assert.equal(displayName({ username: 'owner', display_name: 'Rohan' }), 'Rohan');
    assert.equal(displayName({ username: 'aarav', display_name: null }), 'aarav');
    assert.equal(displayName({ username: 'maya', display_name: '' }), 'maya');
  });

  it('converts usernames to normalized local emails', () => {
    assert.equal(usernameToEmail('  RoHan '), 'rohan@chat.local');
  });

  it('maps Supabase auth errors to friendly user messages', () => {
    assert.match(friendlyAuthError('User already registered'), /already taken/i);
    assert.match(friendlyAuthError('Invalid login credentials'), /Wrong username or password/i);
    assert.match(friendlyAuthError('Invalid login ID'), /login ID was not found/i);
    assert.match(friendlyAuthError('Password should be at least 8 characters'), /at least 8/i);
    assert.match(friendlyAuthError('Unknown database glitch'), /Something went wrong/i);
  });

  it('scores password strength accurately', () => {
    assert.equal(getPasswordStrength('abc').score, 0);
    assert.equal(getPasswordStrength('abcdef').score, 1);
    assert.equal(getPasswordStrength('Abcdef12').score, 3);
    assert.equal(getPasswordStrength('Abcdef1234!').score, 5);
  });

  it('extracts 6-8 character uppercase alphanumeric join codes', () => {
    assert.deepEqual(extractJoinCodes('Join HANG26 or OWNER126 now!'), ['HANG26', 'OWNER126']);
    assert.deepEqual(extractJoinCodes('short ABC and lowercase hang26 ignored'), []);
  });

  it('generates codes of requested length without ambiguous characters', () => {
    const code = generateCode(8);
    assert.equal(code.length, 8);
    assert.doesNotMatch(code, /[01IO]/);
  });

  it('detects placeholder vs real Supabase config values', () => {
    assert.equal(isRealSupabaseConfig(undefined, undefined), false);
    assert.equal(isRealSupabaseConfig('https://your-project.supabase.co', 'your-supabase-anon-key'), false);
    assert.equal(isRealSupabaseConfig('not-a-url', 'key'), false);
    assert.equal(isRealSupabaseConfig('https://abcxyz.supabase.co', 'eyJhbGciOiJIUzI1NiJ9.real'), true);
  });
});

describe('localSupabase adapter', () => {
  it('supports first-run owner claim, PBKDF2 hashing, user login by ID, and rejects invalid/reserved login IDs', async () => {
    const store = makeMemoryStorage();
    const local = createLocalSupabase(store);

    await assert.rejects(() => local.signInById('BADCODE1'), /Invalid login ID/);
    await assert.rejects(
      () => local.signInById('owner126'),
      /Owner account requires signing in with username and password/,
    );

    // Owner cannot sign in before claiming/configuring a password
    const { error: unclaimedErr } = await local.client.auth.signInWithPassword({
      email: 'owner@chat.local',
      password: 'wrong',
    });
    assert.ok(unclaimedErr);

    // Claim owner password via PBKDF2-SHA256 salted hashing
    const ownerFixturePass = 'OwnerTestPass#9';
    const claimed = await local.claimOwnerPassword(ownerFixturePass);
    assert.ok(claimed.session);

    // Duplicate claim must fail
    await assert.rejects(() => local.claimOwnerPassword('AnotherPass#9'), /already configured/);

    await local.client.auth.signOut();

    // Sign in with wrong owner password fails; correct claimed password succeeds
    const { error: badErr } = await local.client.auth.signInWithPassword({
      email: 'owner@chat.local',
      password: 'wrong-password',
    });
    assert.ok(badErr);

    const { data: okData, error: okErr } = await local.client.auth.signInWithPassword({
      email: 'owner@chat.local',
      password: ownerFixturePass,
    });
    assert.equal(okErr, null);
    assert.ok(okData.session);

    // Sign up a real user and verify they can sign in via their Login ID
    const { data: signUpData, error: signUpErr } = await local.client.auth.signUp({
      email: 'alex@chat.local',
      password: 'UserTestPass#9',
      options: { data: { username: 'alex' } },
    });
    assert.equal(signUpErr, null);
    const { data: alexProfile } = await local.client
      .from('profiles')
      .select('login_id')
      .eq('id', signUpData.user!.id)
      .single();
    await local.client.auth.signOut();

    assert.ok(alexProfile?.login_id);
    const idRes = await local.signInById(alexProfile!.login_id);
    assert.equal(idRes.user.email, 'alex@chat.local');
  });

  it('redacts other users login_id and enforces room membership and role access checks', async () => {
    const store = makeMemoryStorage();
    const local = createLocalSupabase(store);
    await local.claimOwnerPassword('OwnerTestPass#9');

    const { data: created } = await local.client.rpc('create_room', {
      p_name: 'Private Lab',
      p_is_public: false,
    });
    await local.client.auth.signOut();

    // Unauthenticated queries must be rejected
    const { error: unauthMsgErr } = await local.client
      .from('messages')
      .insert({ room_id: created.id, user_id: 'fake', username: 'fake', content: 'hi' });
    assert.ok(unauthMsgErr);

    // Sign up as a regular user
    const { data: userRes } = await local.client.auth.signUp({
      email: 'sam@chat.local',
      password: 'SamTestPass#9',
      options: { data: { username: 'sam' } },
    });
    const samId = userRes.user!.id;

    // Sam can read own login_id, but owner's login_id is redacted to null
    const { data: allProfiles } = await local.client
      .from('profiles')
      .select('id, username, login_id');
    const ownerRow = (allProfiles ?? []).find((p: any) => p.username === 'owner');
    const samRow = (allProfiles ?? []).find((p: any) => p.id === samId);
    assert.equal(ownerRow?.login_id, null);
    assert.ok(samRow?.login_id);

    // Non-member Sam cannot post in Private Lab or update owner profile
    const { error: nonMemberPostErr } = await local.client.from('messages').insert({
      room_id: created.id,
      user_id: samId,
      username: 'sam',
      content: 'sneak in',
    });
    assert.ok(nonMemberPostErr);

    const { error: hijackProfileErr } = await local.client
      .from('profiles')
      .update({ bio: 'hijacked' })
      .eq('id', ownerRow.id);
    assert.ok(hijackProfileErr);
  });

  it('creates rooms, posts messages, persists across reload, isolates sessions across devices, and joins by code without seeded bots', async () => {
    const store = makeMemoryStorage();
    const tabSession = makeMemoryStorage();
    const local1 = createLocalSupabase(store, { sessionStorage: tabSession });
    await local1.claimOwnerPassword('OwnerTestPass#9');

    const { data: profiles } = await local1.client.from('profiles').select('username');
    const usernames = (profiles ?? []).map((p: any) => p.username);
    assert.deepEqual(usernames, ['owner']);

    const { data: friends } = await local1.client.from('friends').select('*');
    assert.equal(friends?.length, 0);

    const { data: created, error: createErr } = await local1.client.rpc('create_room', {
      p_name: 'Study Club',
      p_is_public: false,
    });
    assert.equal(createErr, null);
    assert.equal(created.name, 'Study Club');
    assert.equal(created.join_code.length, 6);

    const { data: srs } = await local1.client
      .from('sub_rooms')
      .select('id, name, type')
      .eq('room_id', created.id);
    assert.ok((srs ?? []).some((s: any) => s.name === 'general' && s.type === 'text'));

    const textChannel = (srs ?? []).find((s: any) => s.type === 'text')!;
    const { data: msg } = await local1.client
      .from('messages')
      .insert({
        room_id: created.id,
        sub_room_id: textChannel.id,
        user_id: '10000000-0000-0000-0000-000000000001',
        username: 'owner',
        content: 'Hello everyone!',
      })
      .select('*')
      .maybeSingle();
    assert.equal(msg.content, 'Hello everyone!');

    // Simulate page reload in the same tab (shared tabSession) -> stays logged in
    const local2 = createLocalSupabase(store, { sessionStorage: tabSession });
    const { data: sessionRes } = await local2.client.auth.getSession();
    assert.equal(sessionRes.session?.user.email, 'owner@chat.local');

    // Simulate opening the app on a different device / fresh tab -> MUST NOT auto-sign into Rohan/owner
    const localOtherDevice = createLocalSupabase(store, { sessionStorage: makeMemoryStorage() });
    const { data: otherSessionRes } = await localOtherDevice.client.auth.getSession();
    assert.equal(otherSessionRes.session, null);
    const { data: msgs } = await local2.client
      .from('messages')
      .select('content')
      .eq('room_id', created.id)
      .eq('sub_room_id', textChannel.id);
    assert.equal(msgs?.length, 1);
    assert.equal(msgs?.[0].content, 'Hello everyone!');

    // New user joins by code
    const { error: signUpErr } = await local2.client.auth.signUp({
      email: 'kiran@chat.local',
      password: 'KiranTestPass#9',
      options: { data: { username: 'kiran' } },
    });
    assert.equal(signUpErr, null);
    const { data: joined, error: joinErr } = await local2.client.rpc('join_room_by_code', {
      p_code: created.join_code,
    });
    assert.equal(joinErr, null);
    assert.equal(joined.id, created.id);
  });

  it('prevents duplicate poll votes and upserts meeting RSVPs', async () => {
    const store = makeMemoryStorage();
    const local = createLocalSupabase(store);
    await local.claimOwnerPassword('OwnerTestPass#9');

    const uid = '10000000-0000-0000-0000-000000000001';
    const roomId = '00000000-0000-0000-0000-000000000001';

    const { data: poll } = await local.client
      .from('polls')
      .insert({ room_id: roomId, question: 'Next session?', created_by: uid })
      .select('*')
      .single();
    const { data: opt } = await local.client
      .from('poll_options')
      .insert({ poll_id: poll.id, text: 'Friday', ordinal: 0 })
      .select('*')
      .single();

    const { error: firstVoteErr } = await local.client
      .from('poll_votes')
      .insert({ poll_id: poll.id, option_id: opt.id, user_id: uid });
    assert.equal(firstVoteErr, null);

    const { error: dupVoteErr } = await local.client
      .from('poll_votes')
      .insert({ poll_id: poll.id, option_id: opt.id, user_id: uid });
    assert.equal(dupVoteErr?.code, '23505');

    const { data: meeting } = await local.client
      .from('meetings')
      .insert({
        room_id: roomId,
        created_by: uid,
        title: 'Team Sync',
        description: 'Weekly catch-up',
        meeting_type: 'online',
        location: 'https://meet.example.com/sync',
        starts_at: new Date(Date.now() + 3600_000).toISOString(),
      })
      .select('*')
      .single();

    await local.client
      .from('meeting_rsvps')
      .upsert({ meeting_id: meeting.id, user_id: uid, status: 'accepted' }, { onConflict: 'meeting_id,user_id' });
    await local.client
      .from('meeting_rsvps')
      .upsert({ meeting_id: meeting.id, user_id: uid, status: 'declined' }, { onConflict: 'meeting_id,user_id' });

    const { data: rsvps } = await local.client
      .from('meeting_rsvps')
      .select('user_id, status')
      .eq('meeting_id', meeting.id)
      .eq('user_id', uid);
    assert.equal(rsvps?.length, 1);
    assert.equal(rsvps?.[0].status, 'declined');
  });

  it('migrates legacy plaintext accounts, purges seeded bots, and supports username changes', async () => {
    const store = makeMemoryStorage();
    // Seed legacy DB containing plaintext passwords and bots
    store.setItem(
      'the-change-local-db-v2',
      JSON.stringify({
        accounts: [
          { id: '10000000-0000-0000-0000-000000000001', email: 'owner@chat.local', password: 'legacy-owner-secret' },
          { id: '10000000-0000-0000-0000-000000000002', email: 'aarav@chat.local', password: 'legacy-bot-secret' },
          { id: '10000000-0000-0000-0000-000000000099', email: 'maya_user@chat.local', password: 'legacyUserPass#1' },
        ],
        sessionUserId: null,
        profiles: [
          { id: '10000000-0000-0000-0000-000000000001', username: 'owner', status: 'online', display_name: 'Rohan', created_at: '2026-01-01T00:00:00Z' },
          { id: '10000000-0000-0000-0000-000000000002', username: 'aarav', status: 'online', display_name: 'Aarav Sharma', created_at: '2026-01-01T00:00:00Z' },
          { id: '10000000-0000-0000-0000-000000000099', username: 'maya_user', status: 'online', display_name: 'Maya', created_at: '2026-01-01T00:00:00Z' },
        ],
        rooms: [{ id: '00000000-0000-0000-0000-000000000001', name: 'General', join_code: 'PUBLIC', is_public: true, owner_id: '10000000-0000-0000-0000-000000000001', created_at: '2026-01-01T00:00:00Z', dm_participant_a: null, dm_participant_b: null, icon_url: null }],
        room_members: [
          { room_id: '00000000-0000-0000-0000-000000000001', user_id: '10000000-0000-0000-0000-000000000001', joined_at: '2026-01-01T00:00:00Z' },
          { room_id: '00000000-0000-0000-0000-000000000001', user_id: '10000000-0000-0000-0000-000000000002', joined_at: '2026-01-01T00:00:00Z' },
          { room_id: '00000000-0000-0000-0000-000000000001', user_id: '10000000-0000-0000-0000-000000000099', joined_at: '2026-01-01T00:00:00Z' },
        ],
        room_invites: [],
        sub_rooms: [{ id: '20000000-0000-0000-0000-000000000001', room_id: '00000000-0000-0000-0000-000000000001', name: 'general', type: 'text', ordinal: 0, created_at: '2026-01-01T00:00:00Z' }],
        messages: [{ id: 'm1', room_id: '00000000-0000-0000-0000-000000000001', sub_room_id: '20000000-0000-0000-0000-000000000001', user_id: '10000000-0000-0000-0000-000000000002', username: 'aarav', content: 'bot msg', created_at: '2026-01-01T00:00:00Z' }],
        message_reads: [],
        message_deletions: [],
        room_reads: [],
        polls: [],
        poll_options: [],
        poll_votes: [],
        meetings: [],
        meeting_rsvps: [],
        friends: [{ id: 'f1', requester_id: '10000000-0000-0000-0000-000000000001', addressee_id: '10000000-0000-0000-0000-000000000002', status: 'accepted', created_at: '2026-01-01T00:00:00Z', responded_at: '2026-01-01T00:00:00Z' }],
        uploads: {},
      }),
    );

    const local = createLocalSupabase(store);
    // Migrated non-owner user signs in with their password, and plaintext password is purged from storage
    const { error: userLoginErr } = await local.client.auth.signInWithPassword({
      email: 'maya_user@chat.local',
      password: 'legacyUserPass#1',
    });
    assert.equal(userLoginErr, null);
    const persistedJson = store.getItem('the-change-local-db-v2') || '';
    assert.doesNotMatch(persistedJson, /legacyUserPass#1/);
    assert.doesNotMatch(persistedJson, /legacy-owner-secret/);
    await local.client.auth.signOut();

    await local.claimOwnerPassword('OwnerTestPass#9');

    const { data: members } = await local.client
      .from('room_members')
      .select('room_id, user_id, joined_at, profiles!room_members_user_id_fkey(username, display_name, avatar_url, status)')
      .eq('room_id', '00000000-0000-0000-0000-000000000001');
    assert.equal(members?.length, 2);
    assert.ok((members ?? []).some((m: any) => m.profiles?.username === 'owner'));

    const { data: msgs } = await local.client.from('messages').select('id');
    assert.equal(msgs?.length, 0);

    const { data: updatedName } = await local.client.rpc('change_username', {
      p_new_username: 'rohan_owner',
    });
    assert.equal(updatedName, 'rohan_owner');
    const { data: email } = await local.client.rpc('get_auth_email_by_username', {
      p_username: 'rohan_owner',
    });
    assert.equal(email, 'owner@chat.local');
  });

  it('allows moderators to view every room created (including other users private rooms and DMs) while isolating non-moderators', async () => {
    const store = makeMemoryStorage();
    const local = createLocalSupabase(store);
    await local.claimOwnerPassword('OwnerTestPass#9');
    await local.client.auth.signOut();

    // Regular user Alice creates a private room and posts a message
    const { data: aliceAuth } = await local.client.auth.signUp({
      email: 'alice_m@chat.local',
      password: 'AlicePass#9',
      options: { data: { username: 'alice_m' } },
    });
    const aliceId = aliceAuth.user!.id;

    const { data: vaultRoom } = await local.client.rpc('create_room', {
      p_name: 'Alice Secret Vault',
      p_is_public: false,
    });
    const { data: vaultChannels } = await local.client
      .from('sub_rooms')
      .select('id')
      .eq('room_id', vaultRoom.id)
      .eq('type', 'text');
    await local.client.from('messages').insert({
      room_id: vaultRoom.id,
      sub_room_id: vaultChannels![0].id,
      user_id: aliceId,
      username: 'alice_m',
      content: 'Hidden inside vault',
    });
    await local.client.auth.signOut();

    // Regular user Bob signs up, starts a DM with Alice, and checks visible rooms
    const { data: bobAuth } = await local.client.auth.signUp({
      email: 'bob_m@chat.local',
      password: 'BobPass#9',
      options: { data: { username: 'bob_m' } },
    });
    const bobId = bobAuth.user!.id;

    const { data: bobVisibleRooms } = await local.client.from('rooms').select('id, name');
    assert.equal((bobVisibleRooms ?? []).some((r: any) => r.id === vaultRoom.id), false);

    const { data: dmRoom } = await local.client.rpc('start_dm', { p_other_user_id: aliceId });
    await local.client.from('messages').insert({
      room_id: dmRoom.id,
      sub_room_id: null,
      user_id: bobId,
      username: 'bob_m',
      content: 'Private DM hello',
    });
    await local.client.auth.signOut();

    // Regular user Charlie cannot see Alice's private room or Alice<->Bob DM
    await local.client.auth.signUp({
      email: 'charlie_m@chat.local',
      password: 'CharliePass#9',
      options: { data: { username: 'charlie_m' } },
    });
    const { data: charlieRooms } = await local.client.from('rooms').select('id, name');
    assert.equal((charlieRooms ?? []).some((r: any) => r.id === vaultRoom.id), false);
    assert.equal((charlieRooms ?? []).some((r: any) => r.id === dmRoom.id), false);
    await local.client.auth.signOut();

    // Moderator (owner) sees ALL rooms and can inspect channels & messages inside them
    await local.client.auth.signInWithPassword({
      email: 'owner@chat.local',
      password: 'OwnerTestPass#9',
    });
    const { data: modRooms } = await local.client.from('rooms').select('id, name');
    const modRoomIds = new Set((modRooms ?? []).map((r: any) => r.id));
    assert.equal(modRoomIds.has('00000000-0000-0000-0000-000000000001'), true);
    assert.equal(modRoomIds.has(vaultRoom.id), true);
    assert.equal(modRoomIds.has(dmRoom.id), true);

    const { data: modVaultMsgs } = await local.client
      .from('messages')
      .select('content')
      .eq('room_id', vaultRoom.id);
    assert.equal(modVaultMsgs?.length, 1);
    assert.equal(modVaultMsgs?.[0].content, 'Hidden inside vault');

    const { data: modDmMsgs } = await local.client
      .from('messages')
      .select('content')
      .eq('room_id', dmRoom.id);
    assert.equal(modDmMsgs?.length, 1);
    assert.equal(modDmMsgs?.[0].content, 'Private DM hello');

    // Moderator cannot impersonate a participant inside a third-party 1:1 DM
    const { error: modDmInsertErr } = await local.client.from('messages').insert({
      room_id: dmRoom.id,
      sub_room_id: null,
      user_id: '10000000-0000-0000-0000-000000000001',
      username: 'owner',
      content: 'Should be blocked',
    });
    assert.ok(modDmInsertErr);
  });

  it('allows owners to send and clear Admin Abuse center-screen broadcasts while blocking non-owners', async () => {
    const store = makeMemoryStorage();
    const local = createLocalSupabase(store, { sessionStorage: makeMemoryStorage() });
    await local.claimOwnerPassword('OwnerTestPass#9');

    const { data: sent, error: sendErr } = await local.client.rpc('send_admin_abuse_broadcast', {
      p_message: 'FREE DOPES DROP NOW!',
      p_duration_seconds: 15,
    });
    assert.equal(sendErr, null);
    assert.equal(sent.message, 'FREE DOPES DROP NOW!');
    assert.equal(sent.sender_name, 'Rohan');

    const { data: rowsAfterSend } = await local.client
      .from('admin_abuse_broadcasts')
      .select('id, message');
    assert.equal(rowsAfterSend?.length, 1);
    assert.equal(rowsAfterSend?.[0].message, 'FREE DOPES DROP NOW!');

    // Non-owner cannot send or clear broadcasts
    await local.client.auth.signOut();
    await local.client.auth.signUp({
      email: 'guest@chat.local',
      password: 'GuestPass#9',
      options: { data: { username: 'guest_u' } },
    });
    const { error: blockedSendErr } = await local.client.rpc('send_admin_abuse_broadcast', {
      p_message: 'Unauthorized',
      p_duration_seconds: 15,
    });
    assert.ok(blockedSendErr);
    const { error: blockedClearErr } = await local.client.rpc('clear_admin_abuse_broadcast');
    assert.ok(blockedClearErr);

    // Owner clears broadcast cleanly
    await local.client.auth.signOut();
    await local.client.auth.signInWithPassword({
      email: 'owner@chat.local',
      password: 'OwnerTestPass#9',
    });
    const { error: clearErr } = await local.client.rpc('clear_admin_abuse_broadcast');
    assert.equal(clearErr, null);
    const { data: rowsAfterClear } = await local.client
      .from('admin_abuse_broadcasts')
      .select('id');
    assert.equal(rowsAfterClear?.length, 0);
  });
});
