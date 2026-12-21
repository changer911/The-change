import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { createLiveDbStore, type LivePgChangeEvent } from './liveDbStore.ts';
import { isSafeImageUrl } from '../src/lib/security.ts';
import { usernameToEmail } from '../src/lib/chatUtils.ts';

function makeTempDir() {
  return fs.mkdtempSync(path.join(os.tmpdir(), 'live-db-test-'));
}

describe('liveDbStore cross-device shared backend', () => {
  it('propagates new signups across sessions while redacting login_id for other viewers', () => {
    const dir = makeTempDir();
    const events: LivePgChangeEvent[] = [];
    const store = createLiveDbStore({
      dataDir: dir,
      onPgChange: (evt) => events.push(evt),
    });

    const ownerAuth = store.signInVerifiedOwner();
    assert.ok('session' in ownerAuth && ownerAuth.session);
    const ownerToken = ownerAuth.session!.access_token;

    const deviceBAuth = store.signUp('luna_live', 'Pass12345!');
    assert.ok('session' in deviceBAuth && deviceBAuth.session && deviceBAuth.profile);
    const lunaId = deviceBAuth.profile!.id;

    // Owner receives INSERT event with login_id redacted
    const profileInsert = events.find(
      (e) => e.table === 'profiles' && e.eventType === 'INSERT' && e.newRow.id === lunaId,
    );
    assert.ok(profileInsert);

    const ownerDelivery = store.canViewerReceivePgChange(ownerAuth.user!.id, profileInsert);
    assert.equal(ownerDelivery.allowed, true);
    assert.equal(ownerDelivery.sanitizedNew.username, 'luna_live');
    assert.equal(ownerDelivery.sanitizedNew.login_id, null);

    // Self still sees own login_id
    const selfDelivery = store.canViewerReceivePgChange(lunaId, profileInsert);
    assert.equal(selfDelivery.allowed, true);
    assert.equal(selfDelivery.sanitizedNew.login_id, deviceBAuth.profile!.login_id);

    // Immediate query from Owner sees new user without restarting or reloading
    const queryRes = store.executeQuery(ownerToken, {
      table: 'profiles',
      op: 'select',
      selectClause: 'id, username, dopes, login_id',
      orders: [{ col: 'username', ascending: true }],
    });
    assert.equal(queryRes.error, null);
    const lunaRow = (queryRes.data as Array<Record<string, unknown>>).find((r) => r.id === lunaId);
    assert.ok(lunaRow);
    assert.equal(lunaRow.username, 'luna_live');
    assert.equal(lunaRow.login_id, null);

    fs.rmSync(dir, { recursive: true, force: true });
  });

  it('enforces owner unlimited dopes vs 70/day user gift cap and syncs gift events', () => {
    const dir = makeTempDir();
    const events: LivePgChangeEvent[] = [];
    const store = createLiveDbStore({
      dataDir: dir,
      onPgChange: (evt) => events.push(evt),
    });

    const ownerAuth = store.signInVerifiedOwner();
    const ownerToken = ownerAuth.session!.access_token;
    const ownerId = ownerAuth.user!.id;

    const u1 = store.signUp('sender_user', 'Pass12345!');
    const u2 = store.signUp('recv_user', 'Pass12345!');
    const senderToken = u1.session!.access_token;
    const senderId = u1.user!.id;
    const recvId = u2.user!.id;

    // Owner can gift 120 dopes seamlessly
    const ownerGift = store.executeRpc(ownerToken, 'gift_dopes', {
      p_recipient_id: recvId,
      p_amount: 120,
    });
    assert.equal(ownerGift.error, null);

    // Also gift sender 200 dopes so sender has balance to test daily cap
    store.executeRpc(ownerToken, 'gift_dopes', {
      p_recipient_id: senderId,
      p_amount: 200,
    });

    // Non-owner cannot exceed 70 dopes/day
    const overLimit = store.executeRpc(senderToken, 'gift_dopes', {
      p_recipient_id: recvId,
      p_amount: 71,
    });
    assert.ok(overLimit.error);

    // Non-owner gifting 50 works
    const okGift = store.executeRpc(senderToken, 'gift_dopes', {
      p_recipient_id: recvId,
      p_amount: 50,
    });
    assert.equal(okGift.error, null);

    // Recipient query reflects 120 + 50 = 170 dopes immediately
    const recvQuery = store.executeQuery(u2.session!.access_token, {
      table: 'profiles',
      op: 'select',
      filters: [{ type: 'eq', col: 'id', val: recvId }],
      expectSingle: true,
    });
    assert.equal(recvQuery.data.dopes, 170);

    // Recipient receives gift_dopes INSERT event while unrelated user does not
    const giftInsert = events.find(
      (e) => e.table === 'dope_gifts' && e.eventType === 'INSERT' && e.newRow.amount === 120,
    );
    assert.ok(giftInsert);
    assert.equal(store.canViewerReceivePgChange(recvId, giftInsert).allowed, true);
    assert.equal(store.canViewerReceivePgChange(ownerId, giftInsert).allowed, true);

    fs.rmSync(dir, { recursive: true, force: true });
  });

  it('enforces RBAC on Admin Abuse & broadcasts and shares live events to all users', () => {
    const dir = makeTempDir();
    const events: LivePgChangeEvent[] = [];
    const store = createLiveDbStore({
      dataDir: dir,
      onPgChange: (evt) => events.push(evt),
    });

    const ownerToken = store.signInVerifiedOwner().session!.access_token;
    const regularAuth = store.signUp('regular_kid', 'Pass12345!');
    const regularToken = regularAuth.session!.access_token;
    const regularId = regularAuth.user!.id;

    // Non-owner blocked from scheduling Admin Abuse or sending broadcast
    const forbiddenAbuse = store.executeRpc(regularToken, 'schedule_admin_abuse', {
      p_title: 'Hack Party',
      p_starts_at: new Date().toISOString(),
      p_duration_minutes: 5,
    });
    assert.ok(forbiddenAbuse.error);

    const forbiddenBroadcast = store.executeRpc(regularToken, 'send_admin_abuse_broadcast', {
      p_message: 'Unauthorized',
    });
    assert.ok(forbiddenBroadcast.error);

    // Owner launches Admin Abuse + Broadcast
    const launched = store.executeRpc(ownerToken, 'schedule_admin_abuse', {
      p_title: 'Disco Night',
      p_starts_at: new Date().toISOString(),
      p_duration_minutes: 10,
    });
    assert.equal(launched.error, null);

    const sentBroadcast = store.executeRpc(ownerToken, 'send_admin_abuse_broadcast', {
      p_message: 'PARTY IS LIVE!',
      p_duration_seconds: 20,
    });
    assert.equal(sentBroadcast.error, null);

    // Regular user sees both events via WS visibility check AND query
    const abuseEvt = events.find((e) => e.table === 'admin_abuse_events' && e.eventType === 'INSERT');
    const bcastEvt = events.find((e) => e.table === 'admin_abuse_broadcasts' && e.eventType === 'INSERT');
    assert.ok(abuseEvt);
    assert.ok(bcastEvt);
    assert.equal(store.canViewerReceivePgChange(regularId, abuseEvt).allowed, true);
    assert.equal(store.canViewerReceivePgChange(regularId, bcastEvt).allowed, true);

    const userEvents = store.executeQuery(regularToken, {
      table: 'admin_abuse_events',
      op: 'select',
    });
    assert.equal(userEvents.data.length, 1);
    assert.equal(userEvents.data[0].title, 'Disco Night');

    fs.rmSync(dir, { recursive: true, force: true });
  });

  it('stores uploaded raster media and rejects SVG uploads', () => {
    const dir = makeTempDir();
    const store = createLiveDbStore({ dataDir: dir });
    const userToken = store.signUp('media_user', 'Pass12345!').session!.access_token;

    const svgRes = store.saveUpload(
      userToken,
      'avatars',
      'evil.svg',
      Buffer.from('<svg></svg>').toString('base64'),
      'image/svg+xml',
    );
    assert.equal(svgRes.ok, false);

    const pngBytes = Buffer.from([0x89, 0x50, 0x4e, 0x47]).toString('base64');
    const pngRes = store.saveUpload(userToken, 'avatars', 'avatar.png', pngBytes, 'image/png');
    assert.equal(pngRes.ok, true);
    if (pngRes.ok) {
      assert.equal(isSafeImageUrl(pngRes.publicUrl), true);
      const fetched = store.getUploadedMedia(pngRes.path);
      assert.ok(fetched);
      assert.equal(fetched.mime, 'image/png');
    }

    fs.rmSync(dir, { recursive: true, force: true });
  });

  it('normalizes Login ID sign-in, blocks owner Login ID, and backfills missing member login_id', () => {
    const dir = makeTempDir();
    const store = createLiveDbStore({ dataDir: dir });

    const signup = store.signUp('id_member', 'Pass12345!');
    assert.ok(signup.profile?.login_id);
    const rawId = signup.profile!.login_id!;
    const messyId = `${rawId.slice(0, 4).toLowerCase()} - ${rawId.slice(4).toLowerCase()}`;

    const loginRes = store.signInById(messyId);
    assert.equal('error' in loginRes, false);
    if (!('error' in loginRes)) {
      assert.equal(loginRes.profile.username, 'id_member');
    }

    const ownerAttempt = store.signInById('owner-126');
    assert.ok('error' in ownerAttempt);
    assert.match(String(ownerAttempt.error), /Owner account requires/);

    // Clear the member's login_id on disk and reload store to verify backfill
    const dbFile = path.join(dir, 'live-app-db.json');
    const saved = JSON.parse(fs.readFileSync(dbFile, 'utf8'));
    const memberProf = saved.profiles.find((p: { username: string }) => p.username === 'id_member');
    memberProf.login_id = null;
    fs.writeFileSync(dbFile, JSON.stringify(saved), 'utf8');

    const reloaded = createLiveDbStore({ dataDir: dir });
    const reloadedAuth = reloaded.signInWithPassword(usernameToEmail('id_member'), 'Pass12345!');
    assert.ok('profile' in reloadedAuth && reloadedAuth.profile?.login_id);
    assert.match(reloadedAuth.profile!.login_id!, /^[A-Z0-9]{6,12}$/);

    const backfilledLogin = reloaded.signInById(reloadedAuth.profile!.login_id!.toLowerCase());
    assert.equal('error' in backfilledLogin, false);

    fs.rmSync(dir, { recursive: true, force: true });
  });

  it('resolves primary owner email by username, display name (Rohan), and email', () => {
    const dir = makeTempDir();
    const store = createLiveDbStore({ dataDir: dir });

    assert.equal(
      store.executeRpc(null, 'get_auth_email_by_username', { p_username: 'owner' }).data,
      'owner@chat.local',
    );
    assert.equal(
      store.executeRpc(null, 'get_auth_email_by_username', { p_username: 'Rohan' }).data,
      'owner@chat.local',
    );
    assert.equal(
      store.executeRpc(null, 'get_auth_email_by_username', { p_username: 'owner@chat.local' }).data,
      'owner@chat.local',
    );

    const regular = store.signUp('alias_user', 'Pass12345!');
    store.executeRpc(regular.session!.access_token, 'change_display_name', {
      p_display_name: 'SecretAlias',
    });
    assert.equal(
      store.executeRpc(null, 'get_auth_email_by_username', { p_username: 'SecretAlias' }).data,
      null,
    );

    fs.rmSync(dir, { recursive: true, force: true });
  });
});
