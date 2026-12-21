import type { Session, SupabaseClient } from '@supabase/supabase-js';
import type {
  AdminAbuseBroadcast,
  AdminAbuseEvent,
  Friend,
  Meeting,
  MeetingRsvp,
  Message,
  Poll,
  PollOption,
  Profile,
  Room,
  RoomInvite,
  RoomMember,
  SubRoom,
} from './types';
import { generateCode, isModerator, usernameToEmail } from './chatUtils';
import {
  GENERAL_ROOM_ID as ROLE_GENERAL_ROOM_ID,
  canDeleteRoom,
  canManageRoles,
  canModerateChat,
  canScheduleAdminAbuse,
  isOwnerProfile,
  isPrimaryOwnerUsername,
} from './roles';
import { getLocalDateKey, validateAndApplyDopeGift } from './dopesStore';
import { validateAdminAbuseSchedule } from './adminAbuse';
import {
  isSafeAudioUrl,
  isSafeHttpUrl,
  isSafeImageUrl,
  isValidLoginIdFormat,
  isValidUsername,
  normalizeLoginId,
  sanitizeStorageFilename,
} from './security';

export interface StorageLike {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
  removeItem(key: string): void;
}

interface AuthAccount {
  id: string;
  email: string;
  passwordHash: string | null;
  // Legacy plaintext field only parsed during automatic migration and immediately deleted
  password?: string;
}

interface LocalDB {
  accounts: AuthAccount[];
  sessionUserId: string | null;
  profiles: Profile[];
  rooms: Room[];
  room_members: RoomMember[];
  room_invites: RoomInvite[];
  sub_rooms: SubRoom[];
  messages: Message[];
  message_reads: { message_id: string; user_id: string }[];
  message_deletions: { message_id: string; user_id: string }[];
  room_reads: { user_id: string; room_id: string; last_read_at: string }[];
  polls: Omit<Poll, 'options'>[];
  poll_options: PollOption[];
  poll_votes: { id: string; poll_id: string; option_id: string; user_id: string }[];
  meetings: Omit<Meeting, 'rsvps'>[];
  meeting_rsvps: (MeetingRsvp & { updated_at?: string })[];
  friends: Friend[];
  admin_abuse_events: AdminAbuseEvent[];
  admin_abuse_broadcasts: AdminAbuseBroadcast[];
  dope_gifts: { id: string; sender_id: string; recipient_id: string; amount: number; created_at: string }[];
  uploads: Record<string, string>;
  bots_purged_v1?: boolean;
}

const STORAGE_KEY = 'the-change-local-db-v2';
const SESSION_STORAGE_KEY = 'the-change-session-user-id-v1';
const OWNER_USER_ID = '10000000-0000-0000-0000-000000000001';
const GENERAL_ROOM_ID = ROLE_GENERAL_ROOM_ID;
const HANGOUT_ROOM_ID = '00000000-0000-0000-0000-000000000002';

const SEEDED_BOT_IDS = new Set([
  '10000000-0000-0000-0000-000000000002', // aarav
  '10000000-0000-0000-0000-000000000003', // maya
  '10000000-0000-0000-0000-000000000004', // priya
  '10000000-0000-0000-0000-000000000005', // dev
]);
const SEEDED_BOT_POLL_ID = '30000000-0000-0000-0000-000000000001';
const SEEDED_BOT_MESSAGE_IDS = new Set(['m1', 'm2', 'm3', 'm6', 'm7']);

function bytesToHex(bytes: Uint8Array): string {
  return Array.from(bytes, (b) => b.toString(16).padStart(2, '0')).join('');
}

function hexToBytes(hex: string): Uint8Array | null {
  if (!hex || hex.length % 2 !== 0 || !/^[0-9a-f]+$/i.test(hex)) return null;
  const out = new Uint8Array(hex.length / 2);
  for (let i = 0; i < out.length; i++) {
    out[i] = parseInt(hex.slice(i * 2, i * 2 + 2), 16);
  }
  return out;
}

function constantTimeEqualBytes(a: Uint8Array, b: Uint8Array): boolean {
  if (a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i++) {
    diff |= a[i] ^ b[i];
  }
  return diff === 0;
}

async function hashPassword(password: string): Promise<string> {
  const salt = new Uint8Array(16);
  globalThis.crypto.getRandomValues(salt);
  const keyMaterial = await globalThis.crypto.subtle.importKey(
    'raw',
    new TextEncoder().encode(password),
    'PBKDF2',
    false,
    ['deriveBits'],
  );
  const derivedBits = await globalThis.crypto.subtle.deriveBits(
    { name: 'PBKDF2', salt, iterations: 100_000, hash: 'SHA-256' },
    keyMaterial,
    256,
  );
  return `${bytesToHex(salt)}:${bytesToHex(new Uint8Array(derivedBits))}`;
}

async function verifyPassword(password: string, storedHash: string | null | undefined): Promise<boolean> {
  if (!storedHash || typeof storedHash !== 'string') return false;
  const [saltHex, expectedHex] = storedHash.split(':');
  const salt = hexToBytes(saltHex);
  const expected = hexToBytes(expectedHex);
  if (!salt || !expected) return false;
  const keyMaterial = await globalThis.crypto.subtle.importKey(
    'raw',
    new TextEncoder().encode(password),
    'PBKDF2',
    false,
    ['deriveBits'],
  );
  const derivedBits = await globalThis.crypto.subtle.deriveBits(
    { name: 'PBKDF2', salt: salt.buffer as ArrayBuffer, iterations: 100_000, hash: 'SHA-256' },
    keyMaterial,
    256,
  );
  return constantTimeEqualBytes(new Uint8Array(derivedBits), expected);
}

function purgeSeededBots(db: LocalDB): boolean {
  let changed = false;

  if (db.sessionUserId && SEEDED_BOT_IDS.has(db.sessionUserId)) {
    db.sessionUserId = null;
    changed = true;
  }

  const prevAccLen = db.accounts.length;
  db.accounts = db.accounts.filter((a) => !SEEDED_BOT_IDS.has(a.id));
  if (db.accounts.length !== prevAccLen) changed = true;

  const prevProfLen = db.profiles.length;
  db.profiles = db.profiles.filter((p) => !SEEDED_BOT_IDS.has(p.id));
  if (db.profiles.length !== prevProfLen) changed = true;

  const botDmRoomIds = new Set(
    db.rooms
      .filter(
        (r) =>
          (r.dm_participant_a && SEEDED_BOT_IDS.has(r.dm_participant_a)) ||
          (r.dm_participant_b && SEEDED_BOT_IDS.has(r.dm_participant_b)),
      )
      .map((r) => r.id),
  );

  const hasRealHangoutMessages = db.messages.some(
    (m) =>
      m.room_id === HANGOUT_ROOM_ID &&
      !SEEDED_BOT_IDS.has(m.user_id) &&
      !SEEDED_BOT_MESSAGE_IDS.has(m.id),
  );
  if (!hasRealHangoutMessages && db.rooms.some((r) => r.id === HANGOUT_ROOM_ID)) {
    botDmRoomIds.add(HANGOUT_ROOM_ID);
  }

  if (botDmRoomIds.size > 0) {
    db.rooms = db.rooms.filter((r) => !botDmRoomIds.has(r.id));
    db.sub_rooms = db.sub_rooms.filter((sr) => !botDmRoomIds.has(sr.room_id));
    db.room_reads = db.room_reads.filter((rr) => !botDmRoomIds.has(rr.room_id));
    db.room_invites = db.room_invites.filter((inv) => !botDmRoomIds.has(inv.room_id));
    changed = true;
  }

  const prevMemberLen = db.room_members.length;
  db.room_members = db.room_members.filter(
    (m) => !SEEDED_BOT_IDS.has(m.user_id) && !botDmRoomIds.has(m.room_id),
  );
  if (db.room_members.length !== prevMemberLen) changed = true;

  const prevInvLen = db.room_invites.length;
  db.room_invites = db.room_invites.filter(
    (i) => !SEEDED_BOT_IDS.has(i.inviter_id) && !SEEDED_BOT_IDS.has(i.invitee_id),
  );
  if (db.room_invites.length !== prevInvLen) changed = true;

  const prevMsgLen = db.messages.length;
  db.messages = db.messages.filter(
    (m) =>
      !SEEDED_BOT_IDS.has(m.user_id) &&
      !SEEDED_BOT_MESSAGE_IDS.has(m.id) &&
      !botDmRoomIds.has(m.room_id),
  );
  if (db.messages.length !== prevMsgLen) changed = true;

  const prevReadsLen = db.message_reads.length;
  db.message_reads = db.message_reads.filter((mr) => !SEEDED_BOT_IDS.has(mr.user_id));
  if (db.message_reads.length !== prevReadsLen) changed = true;

  const prevDelLen = db.message_deletions.length;
  db.message_deletions = db.message_deletions.filter((md) => !SEEDED_BOT_IDS.has(md.user_id));
  if (db.message_deletions.length !== prevDelLen) changed = true;

  const botPollIds = new Set(
    db.polls
      .filter((p) => p.id === SEEDED_BOT_POLL_ID || SEEDED_BOT_IDS.has(p.created_by))
      .map((p) => p.id),
  );
  if (botPollIds.size > 0) {
    db.polls = db.polls.filter((p) => !botPollIds.has(p.id));
    db.poll_options = db.poll_options.filter((o) => !botPollIds.has(o.poll_id));
    db.poll_votes = db.poll_votes.filter(
      (v) => !botPollIds.has(v.poll_id) && !SEEDED_BOT_IDS.has(v.user_id),
    );
    changed = true;
  } else {
    const prevVotesLen = db.poll_votes.length;
    db.poll_votes = db.poll_votes.filter((v) => !SEEDED_BOT_IDS.has(v.user_id));
    if (db.poll_votes.length !== prevVotesLen) changed = true;
  }

  const prevRsvpLen = db.meeting_rsvps.length;
  db.meeting_rsvps = db.meeting_rsvps.filter((r) => !SEEDED_BOT_IDS.has(r.user_id));
  if (db.meeting_rsvps.length !== prevRsvpLen) changed = true;

  const prevFriendsLen = db.friends.length;
  db.friends = db.friends.filter(
    (f) => !SEEDED_BOT_IDS.has(f.requester_id) && !SEEDED_BOT_IDS.has(f.addressee_id),
  );
  if (db.friends.length !== prevFriendsLen) changed = true;

  if (!db.bots_purged_v1) {
    db.bots_purged_v1 = true;
    changed = true;
  }

  return changed;
}

function makeId(): string {
  return globalThis.crypto.randomUUID();
}

function createSeedDB(): LocalDB {
  const now = Date.now();
  const iso = (offsetMs: number) => new Date(now + offsetMs).toISOString();

  const srGenText = '20000000-0000-0000-0000-000000000001';
  const srGenAnn = '20000000-0000-0000-0000-000000000002';
  const srGenVoice = '20000000-0000-0000-0000-000000000003';

  return {
    bots_purged_v1: true,
    accounts: [
      { id: OWNER_USER_ID, email: 'owner@chat.local', passwordHash: null },
    ],
    sessionUserId: null,
    profiles: [
      {
        id: OWNER_USER_ID,
        username: 'owner',
        created_at: iso(-30 * 86400_000),
        avatar_url: null,
        status: 'online',
        display_name: 'Rohan',
        bio: 'Building The Change — welcome to the server!',
        banner_design: 'sunset',
        custom_status: 'Online & building',
        login_id: 'OWNER126',
        quote: 'Good conversations start right here.',
        profile_image_url: null,
        pronouns: 'he/him',
        location: 'Mumbai, IN',
        bg_design: 'default',
        dopes: 0,
        sent_messages_count: 0,
        owned_designs: [],
        equipped_design_id: null,
        equipped_island_id: null,
        equipped_nameplate_id: null,
        is_permanent_owner: true,
        mod_expires_at: null,
        dopes_gifted_today: 0,
        dopes_gift_date: null,
        disable_doomsday_animations: false,
      },
    ],
    rooms: [
      {
        id: GENERAL_ROOM_ID,
        name: 'General',
        join_code: 'PUBLIC',
        is_public: true,
        owner_id: OWNER_USER_ID,
        created_at: iso(-30 * 86400_000),
        dm_participant_a: null,
        dm_participant_b: null,
        icon_url: null,
      },
    ],
    room_members: [
      { room_id: GENERAL_ROOM_ID, user_id: OWNER_USER_ID, joined_at: iso(-30 * 86400_000) },
    ],
    room_invites: [],
    sub_rooms: [
      { id: srGenText, room_id: GENERAL_ROOM_ID, name: 'general', type: 'text', ordinal: 0, created_at: iso(-30 * 86400_000) },
      { id: srGenAnn, room_id: GENERAL_ROOM_ID, name: 'announcements', type: 'text', ordinal: 1, created_at: iso(-29 * 86400_000) },
      { id: srGenVoice, room_id: GENERAL_ROOM_ID, name: 'Lounge', type: 'voice', ordinal: 0, created_at: iso(-29 * 86400_000) },
    ],
    polls: [],
    poll_options: [],
    poll_votes: [],
    meetings: [],
    meeting_rsvps: [],
    messages: [
      {
        id: 'm5',
        room_id: GENERAL_ROOM_ID,
        sub_room_id: srGenAnn,
        user_id: OWNER_USER_ID,
        username: 'owner',
        content: 'Welcome to The Change! Customize your banner and chat wallpaper inside your profile.',
        created_at: iso(-180 * 60_000),
        image_url: null,
        voice_url: null,
        voice_duration: null,
        poll_id: null,
        meeting_id: null,
        reply_to: null,
      },
    ],
    message_reads: [],
    message_deletions: [],
    room_reads: [
      { user_id: OWNER_USER_ID, room_id: GENERAL_ROOM_ID, last_read_at: iso(-10 * 60_000) },
    ],
    friends: [],
    admin_abuse_events: [],
    admin_abuse_broadcasts: [],
    dope_gifts: [],
    uploads: {},
  };
}

function makeMemoryStorage(): StorageLike {
  const mem = new Map<string, string>();
  return {
    getItem: (k) => mem.get(k) ?? null,
    setItem: (k, v) => { mem.set(k, v); },
    removeItem: (k) => { mem.delete(k); },
  };
}

function getDefaultStorage(): StorageLike {
  if (typeof window !== 'undefined' && window.localStorage) {
    return window.localStorage;
  }
  return makeMemoryStorage();
}

function getDefaultSessionStorage(): StorageLike {
  if (typeof window !== 'undefined' && window.sessionStorage) {
    return window.sessionStorage;
  }
  return makeMemoryStorage();
}

function matchFilter(row: Record<string, unknown>, filter?: string): boolean {
  if (!filter) return true;
  const eqMatch = filter.match(/^([^=]+)=eq\.(.+)$/);
  if (eqMatch) {
    const [, col, val] = eqMatch;
    return String(row[col]) === val;
  }
  return true;
}

function toDataUrl(file: Blob): Promise<string> {
  if (typeof FileReader !== 'undefined') {
    return new Promise((resolve, reject) => {
      const reader = new FileReader();
      reader.onload = () => resolve(String(reader.result));
      reader.onerror = () => reject(new Error('Could not read uploaded file.'));
      reader.readAsDataURL(file);
    });
  }
  return Promise.resolve(`data:${file.type || 'application/octet-stream'};base64,`);
}

function makeSession(account: AuthAccount): Session {
  return {
    access_token: `local-token-${account.id}`,
    refresh_token: `local-refresh-${account.id}`,
    expires_in: 3600 * 24,
    token_type: 'bearer',
    user: {
      id: account.id,
      email: account.email,
      aud: 'authenticated',
      role: 'authenticated',
      app_metadata: {},
      user_metadata: {},
      created_at: new Date().toISOString(),
    },
  } as Session;
}

type TableName =
  | 'profiles'
  | 'rooms'
  | 'room_members'
  | 'room_invites'
  | 'sub_rooms'
  | 'messages'
  | 'message_reads'
  | 'message_deletions'
  | 'room_reads'
  | 'polls'
  | 'poll_options'
  | 'poll_votes'
  | 'meetings'
  | 'meeting_rsvps'
  | 'friends'
  | 'admin_abuse_events'
  | 'admin_abuse_broadcasts'
  | 'dope_gifts';

interface PgListener {
  event: 'INSERT' | 'UPDATE' | 'DELETE' | '*';
  table: string;
  filter?: string;
  cb: (payload: { eventType: string; new: Record<string, unknown>; old: Record<string, unknown> }) => void;
}

interface BroadcastListener {
  event: string;
  cb: (payload: { event: string; payload: unknown }) => void;
}

interface PresenceListener {
  event: string;
  cb: (payload?: unknown) => void;
}

interface LocalChannel {
  name: string;
  presenceKey: string;
  pgListeners: PgListener[];
  broadcastListeners: BroadcastListener[];
  presenceListeners: PresenceListener[];
  on: (type: string, opts: Record<string, unknown>, cb: (...args: any[]) => void) => LocalChannel;
  subscribe: (cb?: (status: string) => void) => LocalChannel;
  unsubscribe: () => Promise<string>;
  send: (msg: { type: string; event: string; payload?: unknown }) => Promise<string>;
  track: (meta: Record<string, unknown>) => Promise<string>;
  untrack: () => Promise<string>;
  presenceState: () => Record<string, Record<string, unknown>[]>;
}

export interface LocalSupabaseBundle {
  client: SupabaseClient;
  signInById: (loginId: string) => Promise<{ session: Session; user: Session['user'] }>;
  signInVerifiedOwner: (ownerToken?: string) => Promise<{ session: Session; user: Session['user'] }>;
  claimOwnerPassword: (password: string) => Promise<{ session: Session; user: Session['user'] }>;
  reset: () => void;
}

export function createLocalSupabase(
  storage: StorageLike = getDefaultStorage(),
  options?: { sessionStorage?: StorageLike },
): LocalSupabaseBundle {
  const sessionStorage = options?.sessionStorage ?? getDefaultSessionStorage();
  const legacyPlaintextToHash: { id: string; password: string }[] = [];

  const readTabSessionUserId = (): string | null => {
    try {
      const val = sessionStorage.getItem(SESSION_STORAGE_KEY);
      return val && val.trim().length > 0 ? val.trim() : null;
    } catch {
      return null;
    }
  };

  const writeTabSessionUserId = (userId: string | null) => {
    try {
      if (userId) {
        sessionStorage.setItem(SESSION_STORAGE_KEY, userId);
      } else {
        sessionStorage.removeItem(SESSION_STORAGE_KEY);
      }
    } catch {
      // ignore storage quota / privacy errors
    }
  };

  const loadDB = (): LocalDB => {
    const tabSessionUserId = readTabSessionUserId();
    try {
      const raw = storage.getItem(STORAGE_KEY);
      if (raw) {
        const parsed = JSON.parse(raw) as LocalDB;
        if (parsed && Array.isArray(parsed.profiles) && Array.isArray(parsed.rooms)) {
          let dirty = false;
          // Never auto-sign-in from shared localStorage (e.g. Rohan's account synced across devices)
          if (parsed.sessionUserId !== null) {
            parsed.sessionUserId = null;
            dirty = true;
          }
          if (Array.isArray(parsed.accounts)) {
            parsed.accounts = parsed.accounts.map((acc) => {
              const next: AuthAccount = {
                id: acc.id,
                email: acc.email,
                passwordHash: typeof acc.passwordHash === 'string' ? acc.passwordHash : null,
              };
              if (typeof acc.password === 'string' && acc.password.length > 0) {
                dirty = true;
                if (acc.id !== OWNER_USER_ID && !next.passwordHash) {
                  legacyPlaintextToHash.push({ id: acc.id, password: acc.password });
                }
              }
              return next;
            });
          }
          parsed.profiles = parsed.profiles.map((p) => ({
            ...p,
            dopes: typeof p.dopes === 'number' ? p.dopes : 0,
            sent_messages_count: typeof p.sent_messages_count === 'number' ? p.sent_messages_count : 0,
            owned_designs: Array.isArray(p.owned_designs) ? p.owned_designs : [],
            equipped_design_id: p.equipped_design_id ?? null,
            equipped_island_id: p.equipped_island_id ?? null,
            equipped_nameplate_id: p.equipped_nameplate_id ?? null,
            is_permanent_owner: p.is_permanent_owner === true || isPrimaryOwnerUsername(p.username),
            mod_expires_at: p.mod_expires_at ?? null,
            dopes_gifted_today: typeof p.dopes_gifted_today === 'number' ? p.dopes_gifted_today : 0,
            dopes_gift_date: p.dopes_gift_date ?? null,
            disable_doomsday_animations: p.disable_doomsday_animations === true,
          }));
          if (!Array.isArray(parsed.admin_abuse_events)) {
            parsed.admin_abuse_events = [];
            dirty = true;
          }
          if (!Array.isArray(parsed.admin_abuse_broadcasts)) {
            parsed.admin_abuse_broadcasts = [];
            dirty = true;
          }
          if (!Array.isArray(parsed.dope_gifts)) {
            parsed.dope_gifts = [];
            dirty = true;
          }
          if (purgeSeededBots(parsed) || dirty) {
            try {
              storage.setItem(STORAGE_KEY, JSON.stringify({ ...parsed, sessionUserId: null }));
            } catch {
              // ignore quota errors
            }
          }
          const validTabUser =
            tabSessionUserId && parsed.accounts?.some((a) => a.id === tabSessionUserId)
              ? tabSessionUserId
              : null;
          parsed.sessionUserId = validTabUser;
          return parsed;
        }
      }
    } catch {
      // fall through to seed
    }
    const seeded = createSeedDB();
    try {
      storage.setItem(STORAGE_KEY, JSON.stringify({ ...seeded, sessionUserId: null }));
    } catch {
      // ignore quota errors
    }
    seeded.sessionUserId = null;
    return seeded;
  };

  let db: LocalDB = loadDB();

  const saveDB = () => {
    writeTabSessionUserId(db.sessionUserId);
    const sharedSnapshot: LocalDB = { ...db, sessionUserId: null };
    try {
      storage.setItem(STORAGE_KEY, JSON.stringify(sharedSnapshot));
    } catch {
      try {
        storage.setItem(STORAGE_KEY, JSON.stringify({ ...sharedSnapshot, uploads: {} }));
      } catch {
        // ignore quota errors
      }
    }
  };

  const migrateLegacyPromise: Promise<void> = (async () => {
    if (legacyPlaintextToHash.length === 0) return;
    for (const entry of legacyPlaintextToHash) {
      const acc = db.accounts.find((a) => a.id === entry.id);
      if (acc && !acc.passwordHash) {
        acc.passwordHash = await hashPassword(entry.password);
      }
    }
    legacyPlaintextToHash.length = 0;
    saveDB();
  })();

  const authListeners = new Set<(event: string, session: Session | null) => void>();
  const channels = new Set<LocalChannel>();
  const presenceByChannel = new Map<string, Record<string, Record<string, unknown>[]>>();
  const tabId = makeId();

  const reloadDbFromStorage = () => {
    try {
      const raw = storage.getItem(STORAGE_KEY);
      if (!raw) return;
      const parsed = JSON.parse(raw) as LocalDB;
      if (parsed && Array.isArray(parsed.profiles) && Array.isArray(parsed.rooms)) {
        const mySessionUserId = db.sessionUserId;
        parsed.admin_abuse_events = Array.isArray(parsed.admin_abuse_events) ? parsed.admin_abuse_events : [];
        parsed.admin_abuse_broadcasts = Array.isArray(parsed.admin_abuse_broadcasts)
          ? parsed.admin_abuse_broadcasts
          : [];
        parsed.dope_gifts = Array.isArray(parsed.dope_gifts) ? parsed.dope_gifts : [];
        db = parsed;
        db.sessionUserId = mySessionUserId;
      }
    } catch {
      // Ignore storage sync parse errors
    }
  };

  let bc: BroadcastChannel | null = null;
  if (typeof BroadcastChannel !== 'undefined') {
    try {
      bc = new BroadcastChannel('the-change-local-realtime-v1');
      (bc as unknown as { unref?: () => void }).unref?.();
      bc.onmessage = (ev) => {
        const data = ev.data as
          | { kind: 'broadcast'; fromTab: string; name: string; event: string; payload: unknown }
          | { kind: 'presence'; fromTab: string; name: string; presenceKey: string; meta: Record<string, unknown> | null }
          | { kind: 'pg'; fromTab: string; table: TableName; eventType: 'INSERT' | 'UPDATE' | 'DELETE'; newRow: Record<string, unknown>; oldRow: Record<string, unknown> }
          | null;
        if (!data || data.fromTab === tabId) return;

        if (data.kind === 'broadcast') {
          channels.forEach((other) => {
            if (other.name !== data.name) return;
            other.broadcastListeners.forEach((l) => {
              if (l.event === data.event || l.event === '*') {
                queueMicrotask(() => l.cb({ event: data.event, payload: data.payload }));
              }
            });
          });
        } else if (data.kind === 'presence') {
          const state = presenceByChannel.get(data.name) ?? {};
          if (data.meta) {
            state[data.presenceKey] = [{ ...data.meta }];
          } else {
            delete state[data.presenceKey];
          }
          presenceByChannel.set(data.name, state);
          channels.forEach((other) => {
            if (other.name !== data.name) return;
            other.presenceListeners
              .filter((l) => l.event === 'sync')
              .forEach((l) => queueMicrotask(() => l.cb()));
          });
        } else if (data.kind === 'pg') {
          reloadDbFromStorage();
          const targetRow = data.eventType === 'DELETE' ? data.oldRow : data.newRow;
          channels.forEach((ch) => {
            ch.pgListeners.forEach((l) => {
              if (l.table !== data.table) return;
              if (l.event !== '*' && l.event !== data.eventType) return;
              if (!matchFilter(targetRow, l.filter)) return;
              queueMicrotask(() => l.cb({ eventType: data.eventType, new: data.newRow, old: data.oldRow }));
            });
          });
        }
      };
    } catch {
      bc = null;
    }
  }

  if (typeof window !== 'undefined' && typeof window.addEventListener === 'function') {
    window.addEventListener('storage', (ev) => {
      if (ev.key === STORAGE_KEY) {
        reloadDbFromStorage();
      }
    });
  }

  const notifyAuth = (event: string, session: Session | null) => {
    authListeners.forEach((cb) => {
      try {
        cb(event, session);
      } catch (err) {
        console.error('Auth listener error:', err);
      }
    });
  };

  const emitPgChange = (
    table: TableName,
    eventType: 'INSERT' | 'UPDATE' | 'DELETE',
    newRow: Record<string, unknown>,
    oldRow: Record<string, unknown>,
  ) => {
    const targetRow = eventType === 'DELETE' ? oldRow : newRow;
    channels.forEach((ch) => {
      ch.pgListeners.forEach((l) => {
        if (l.table !== table) return;
        if (l.event !== '*' && l.event !== eventType) return;
        if (!matchFilter(targetRow, l.filter)) return;
        queueMicrotask(() => l.cb({ eventType, new: newRow, old: oldRow }));
      });
    });
    bc?.postMessage({ kind: 'pg', fromTab: tabId, table, eventType, newRow, oldRow });
  };

  const getCurrentAccount = (): AuthAccount | null => {
    if (!db.sessionUserId) return null;
    return db.accounts.find((a) => a.id === db.sessionUserId) ?? null;
  };

  const getCurrentProfile = (): Profile | null => {
    if (!db.sessionUserId) return null;
    return db.profiles.find((p) => p.id === db.sessionUserId) ?? null;
  };

  const isOwnerId = (uid: string): boolean => {
    const prof = db.profiles.find((p) => p.id === uid);
    return isOwnerProfile(prof);
  };

  const getPersonalRoomIds = (uid: string): Set<string> => {
    const memberRoomIds = new Set(
      db.room_members.filter((m) => m.user_id === uid).map((m) => m.room_id),
    );
    const personal = new Set<string>();
    for (const r of db.rooms) {
      if (
        r.is_public ||
        memberRoomIds.has(r.id) ||
        r.dm_participant_a === uid ||
        r.dm_participant_b === uid
      ) {
        personal.add(r.id);
      }
    }
    return personal;
  };

  const getVisibleRoomIds = (uid: string): Set<string> => {
    // Only Owners (not Timed Mods) have visibility into all created rooms
    if (isOwnerId(uid)) {
      return new Set(db.rooms.map((r) => r.id));
    }
    return getPersonalRoomIds(uid);
  };

  const canAccessRoom = (uid: string, roomId: string): boolean => {
    const room = db.rooms.find((r) => r.id === roomId);
    if (!room) return false;
    if (isOwnerId(uid)) return true;
    if (room.is_public || room.dm_participant_a === uid || room.dm_participant_b === uid) {
      return true;
    }
    return db.room_members.some((m) => m.room_id === roomId && m.user_id === uid);
  };

  const canManageRoom = (prof: Profile, roomId: string): boolean => {
    const room = db.rooms.find((r) => r.id === roomId);
    if (!room) return false;
    return room.owner_id === prof.id || isOwnerProfile(prof);
  };

  const hydrateRow = (table: TableName, row: Record<string, unknown>, selectClause: string): Record<string, unknown> => {
    const clone: Record<string, unknown> = { ...row };
    if (table === 'profiles') {
      if (row.id !== db.sessionUserId) {
        clone.login_id = null;
      }
    }
    if (table === 'room_members' && selectClause.includes('profiles')) {
      const p = db.profiles.find((u) => u.id === row.user_id);
      clone.profiles = p
        ? {
            username: p.username,
            display_name: p.display_name,
            avatar_url: p.avatar_url,
            status: p.status,
            equipped_design_id: p.equipped_design_id ?? null,
            equipped_nameplate_id: p.equipped_nameplate_id ?? null,
            is_permanent_owner: p.is_permanent_owner ?? false,
            mod_expires_at: p.mod_expires_at ?? null,
          }
        : null;
    }
    if (table === 'room_invites' && selectClause.includes('room:rooms')) {
      const r = db.rooms.find((rm) => rm.id === row.room_id);
      clone.room = r ? { ...r } : null;
    }
    return clone;
  };

  const getVisibleTableRows = (table: TableName): Record<string, unknown>[] => {
    const uid = db.sessionUserId;
    if (!uid) return [];
    const rows = db[table] as unknown as Record<string, unknown>[];
    const visibleRoomIds = getVisibleRoomIds(uid);

    switch (table) {
      case 'rooms':
        return rows.filter((r) => visibleRoomIds.has(String(r.id)));
      case 'room_members':
      case 'sub_rooms':
      case 'messages':
      case 'polls':
      case 'meetings':
        return rows.filter((r) => visibleRoomIds.has(String(r.room_id)));
      case 'poll_options':
      case 'poll_votes': {
        const visiblePollIds = new Set(
          db.polls.filter((p) => visibleRoomIds.has(p.room_id)).map((p) => p.id),
        );
        return rows.filter((r) => visiblePollIds.has(String(r.poll_id)));
      }
      case 'meeting_rsvps': {
        const visibleMeetingIds = new Set(
          db.meetings.filter((m) => visibleRoomIds.has(m.room_id)).map((m) => m.id),
        );
        return rows.filter((r) => visibleMeetingIds.has(String(r.meeting_id)));
      }
      case 'message_reads': {
        const visibleMsgIds = new Set(
          db.messages.filter((m) => visibleRoomIds.has(m.room_id)).map((m) => m.id),
        );
        return rows.filter((r) => visibleMsgIds.has(String(r.message_id)));
      }
      case 'message_deletions':
      case 'room_reads':
        return rows.filter((r) => r.user_id === uid);
      case 'friends':
        return rows.filter((r) => r.requester_id === uid || r.addressee_id === uid);
      case 'room_invites':
        return rows.filter((r) => r.inviter_id === uid || r.invitee_id === uid);
      case 'dope_gifts':
        return isOwnerId(uid)
          ? rows
          : rows.filter((r) => r.sender_id === uid || r.recipient_id === uid);
      case 'admin_abuse_events':
      case 'admin_abuse_broadcasts':
      default:
        return rows;
    }
  };

  const makeQueryBuilder = (table: TableName) => {
    let op: 'select' | 'insert' | 'update' | 'upsert' | 'delete' = 'select';
    let selectClause = '*';
    let payload: unknown = null;
    let upsertOpts: { onConflict?: string; ignoreDuplicates?: boolean } = {};
    const filters: Array<(row: Record<string, unknown>) => boolean> = [];
    const orders: Array<{ col: string; ascending: boolean }> = [];
    let limitCount: number | null = null;
    let expectMaybeSingle = false;
    let expectSingle = false;

    const execute = async (): Promise<{ data: any; error: { message: string; code?: string } | null }> => {
      await migrateLegacyPromise;
      const tableArr = db[table] as unknown as Record<string, unknown>[];

      if (op === 'select') {
        let rows = getVisibleTableRows(table).filter((r) => filters.every((fn) => fn(r)));
        if (orders.length > 0) {
          rows = [...rows].sort((a, b) => {
            for (const o of orders) {
              const av = a[o.col];
              const bv = b[o.col];
              if (av === bv) continue;
              if (av == null) return o.ascending ? -1 : 1;
              if (bv == null) return o.ascending ? 1 : -1;
              if (typeof av === 'number' && typeof bv === 'number') {
                return o.ascending ? av - bv : bv - av;
              }
              return o.ascending
                ? String(av).localeCompare(String(bv))
                : String(bv).localeCompare(String(av));
            }
            return 0;
          });
        }
        if (limitCount !== null) rows = rows.slice(0, limitCount);
        const mapped = rows.map((r) => hydrateRow(table, r, selectClause));
        if (expectMaybeSingle) return { data: mapped[0] ?? null, error: null };
        if (expectSingle) {
          if (!mapped[0]) return { data: null, error: { message: 'Row not found' } };
          return { data: mapped[0], error: null };
        }
        return { data: mapped, error: null };
      }

      const me = getCurrentProfile();
      if (!me) {
        return { data: null, error: { message: 'Not authenticated' } };
      }

      if (op === 'insert') {
        if (
          table === 'profiles' ||
          table === 'rooms' ||
          table === 'room_members' ||
          table === 'admin_abuse_events' ||
          table === 'dope_gifts'
        ) {
          return { data: null, error: { message: 'Direct insert not permitted' } };
        }
        const items = (Array.isArray(payload) ? payload : [payload]) as Record<string, unknown>[];
        const inserted: Record<string, unknown>[] = [];
        for (const raw of items) {
          const item: Record<string, unknown> = { ...raw };
          if (!item.id && !['room_members', 'message_reads', 'message_deletions', 'room_reads', 'meeting_rsvps'].includes(table)) {
            item.id = makeId();
          }
          if (!item.created_at && ['profiles', 'rooms', 'room_invites', 'sub_rooms', 'messages', 'polls', 'meetings', 'friends'].includes(table)) {
            item.created_at = new Date().toISOString();
          }

          if (table === 'sub_rooms') {
            if (!canManageRoom(me, String(item.room_id || ''))) {
              return { data: null, error: { message: 'Forbidden' } };
            }
          }

          if (table === 'messages') {
            const targetRoomId = String(item.room_id || '');
            const targetRoom = db.rooms.find((r) => r.id === targetRoomId);
            if (!targetRoom || !canAccessRoom(me.id, targetRoomId)) {
              return { data: null, error: { message: 'Forbidden' } };
            }
            if (
              targetRoom.dm_participant_a !== null &&
              targetRoom.dm_participant_a !== me.id &&
              targetRoom.dm_participant_b !== me.id
            ) {
              return { data: null, error: { message: 'Owners can inspect but not message inside another pair DM' } };
            }
            if (targetRoom.is_public && !isOwnerProfile(me)) {
              return { data: null, error: { message: 'Only owners can post in public rooms' } };
            }
            if (item.image_url !== undefined && item.image_url !== null && !isSafeImageUrl(String(item.image_url))) {
              return { data: null, error: { message: 'Invalid image URL' } };
            }
            if (item.voice_url !== undefined && item.voice_url !== null && !isSafeAudioUrl(String(item.voice_url))) {
              return { data: null, error: { message: 'Invalid audio URL' } };
            }
            item.user_id = me.id;
            item.username = me.username;
            item.sub_room_id = item.sub_room_id ?? null;
            item.image_url = item.image_url ?? null;
            item.voice_url = item.voice_url ?? null;
            item.voice_duration = item.voice_duration ?? null;
            item.poll_id = item.poll_id ?? null;
            item.meeting_id = item.meeting_id ?? null;
            item.reply_to = item.reply_to ?? null;
          }

          if (table === 'polls') {
            const targetRoomId = String(item.room_id || '');
            const targetRoom = db.rooms.find((r) => r.id === targetRoomId);
            if (!targetRoom || !canAccessRoom(me.id, targetRoomId)) {
              return { data: null, error: { message: 'Forbidden' } };
            }
            item.created_by = me.id;
            item.closed_at = item.closed_at ?? null;
          }

          if (table === 'poll_options') {
            const poll = db.polls.find((p) => p.id === item.poll_id);
            if (!poll || poll.created_by !== me.id) {
              return { data: null, error: { message: 'Forbidden' } };
            }
          }

          if (table === 'meetings') {
            const targetRoomId = String(item.room_id || '');
            if (!canAccessRoom(me.id, targetRoomId)) {
              return { data: null, error: { message: 'Forbidden' } };
            }
            if (item.meeting_type === 'online' && !isSafeHttpUrl(String(item.location || ''))) {
              return { data: null, error: { message: 'Invalid meeting URL' } };
            }
            item.created_by = me.id;
            item.cover_url = item.cover_url ?? null;
            item.sub_room_id = item.sub_room_id ?? null;
          }

          if (table === 'friends') {
            item.requester_id = me.id;
            item.status = 'pending';
            item.responded_at = null;
            if (!item.addressee_id || item.addressee_id === me.id) {
              return { data: null, error: { message: 'Invalid friend request' } };
            }
            const dup = db.friends.some(
              (f) =>
                ((f.requester_id === item.requester_id && f.addressee_id === item.addressee_id) ||
                  (f.requester_id === item.addressee_id && f.addressee_id === item.requester_id)) &&
                f.status !== 'declined',
            );
            if (dup) return { data: null, error: { message: 'duplicate key', code: '23505' } };
          }

          if (table === 'room_invites') {
            const targetRoomId = String(item.room_id || '');
            if (!canAccessRoom(me.id, targetRoomId)) {
              return { data: null, error: { message: 'Forbidden' } };
            }
            item.inviter_id = me.id;
            item.status = 'pending';
            const dup = db.room_invites.some(
              (i) => i.room_id === item.room_id && i.invitee_id === item.invitee_id && i.status === 'pending',
            );
            if (dup) return { data: null, error: { message: 'duplicate key', code: '23505' } };
          }

          if (table === 'poll_votes') {
            const poll = db.polls.find((p) => p.id === item.poll_id);
            if (!poll || !canAccessRoom(me.id, poll.room_id)) {
              return { data: null, error: { message: 'Forbidden' } };
            }
            item.user_id = me.id;
            const dup = db.poll_votes.some(
              (v) => v.poll_id === item.poll_id && v.user_id === me.id,
            );
            if (dup) return { data: null, error: { message: 'Already voted', code: '23505' } };
          }

          if (table === 'message_deletions' || table === 'message_reads') {
            item.user_id = me.id;
          }

          tableArr.push(item);
          inserted.push(item);
          emitPgChange(table, 'INSERT', { ...item }, {});
        }
        saveDB();
        const mapped = inserted.map((r) => hydrateRow(table, r, selectClause));
        if (expectMaybeSingle) return { data: mapped[0] ?? null, error: null };
        if (expectSingle) return { data: mapped[0] ?? null, error: null };
        return { data: mapped, error: null };
      }

      if (op === 'upsert') {
        if (!['room_reads', 'message_reads', 'meeting_rsvps'].includes(table)) {
          return { data: null, error: { message: 'Upsert not permitted on table' } };
        }
        const items = (Array.isArray(payload) ? payload : [payload]) as Record<string, unknown>[];
        const conflictCols = upsertOpts.onConflict
          ? upsertOpts.onConflict.split(',').map((s) => s.trim())
          : table === 'room_reads'
            ? ['user_id', 'room_id']
            : table === 'message_reads'
              ? ['message_id', 'user_id']
              : ['meeting_id', 'user_id'];
        const results: Record<string, unknown>[] = [];
        for (const raw of items) {
          const item: Record<string, unknown> = { ...raw, user_id: me.id };
          if (table === 'meeting_rsvps') {
            const meeting = db.meetings.find((m) => m.id === item.meeting_id);
            if (!meeting || !canAccessRoom(me.id, meeting.room_id)) {
              return { data: null, error: { message: 'Forbidden' } };
            }
          }
          const existingIdx = tableArr.findIndex((row) =>
            conflictCols.every((c) => row[c] === item[c]),
          );
          if (existingIdx >= 0) {
            if (!upsertOpts.ignoreDuplicates) {
              const prev = { ...tableArr[existingIdx] };
              const next = { ...prev, ...item };
              tableArr[existingIdx] = next;
              results.push(next);
              emitPgChange(table, 'UPDATE', { ...next }, prev);
            } else {
              results.push(tableArr[existingIdx]);
            }
          } else {
            tableArr.push(item);
            results.push(item);
            emitPgChange(table, 'INSERT', { ...item }, {});
          }
        }
        saveDB();
        if (expectMaybeSingle || expectSingle) return { data: results[0] ?? null, error: null };
        return { data: results, error: null };
      }

      if (op === 'update') {
        if (table === 'admin_abuse_events' || table === 'dope_gifts') {
          return { data: null, error: { message: 'Direct update not permitted' } };
        }
        const patch = { ...(payload as Record<string, unknown>) };
        if (table === 'profiles') {
          delete patch.id;
          delete patch.username;
          delete patch.login_id;
          delete patch.created_at;
          delete patch.is_permanent_owner;
          delete patch.mod_expires_at;
          delete patch.dopes_gifted_today;
          delete patch.dopes_gift_date;
          if (patch.avatar_url !== undefined && patch.avatar_url !== null && !isSafeImageUrl(String(patch.avatar_url))) {
            return { data: null, error: { message: 'Invalid avatar URL' } };
          }
          if (patch.profile_image_url !== undefined && patch.profile_image_url !== null && !isSafeImageUrl(String(patch.profile_image_url))) {
            return { data: null, error: { message: 'Invalid profile image URL' } };
          }
        }
        if (table === 'rooms' && patch.icon_url !== undefined && patch.icon_url !== null && !isSafeImageUrl(String(patch.icon_url))) {
          return { data: null, error: { message: 'Invalid room icon URL' } };
        }

        const updated: Record<string, unknown>[] = [];
        for (let i = 0; i < tableArr.length; i++) {
          const row = tableArr[i];
          if (!filters.every((fn) => fn(row))) continue;

          if (table === 'profiles' && row.id !== me.id) {
            return { data: null, error: { message: 'Forbidden' } };
          }
          if (table === 'rooms' && row.owner_id !== me.id && !isOwnerProfile(me)) {
            return { data: null, error: { message: 'Forbidden' } };
          }
          if (table === 'sub_rooms' && !canManageRoom(me, String(row.room_id))) {
            return { data: null, error: { message: 'Forbidden' } };
          }
          if (table === 'friends' && row.addressee_id !== me.id) {
            return { data: null, error: { message: 'Forbidden' } };
          }
          if (table === 'room_invites' && row.invitee_id !== me.id) {
            return { data: null, error: { message: 'Forbidden' } };
          }

          const prev = { ...row };
          const next = { ...prev, ...patch };
          tableArr[i] = next;
          updated.push(next);
          emitPgChange(table, 'UPDATE', { ...next }, prev);
        }
        saveDB();
        if (expectMaybeSingle || expectSingle) return { data: updated[0] ?? null, error: null };
        return { data: updated, error: null };
      }

      if (op === 'delete') {
        if (
          table === 'profiles' ||
          table === 'rooms' ||
          table === 'admin_abuse_events' ||
          table === 'dope_gifts'
        ) {
          return { data: null, error: { message: 'Direct delete not permitted' } };
        }
        const deleted: Record<string, unknown>[] = [];
        for (let i = tableArr.length - 1; i >= 0; i--) {
          const row = tableArr[i];
          if (!filters.every((fn) => fn(row))) continue;

          if (table === 'messages' && row.user_id !== me.id && !canModerateChat(me)) {
            return { data: null, error: { message: 'Forbidden' } };
          }
          if (table === 'sub_rooms' && !canManageRoom(me, String(row.room_id))) {
            return { data: null, error: { message: 'Forbidden' } };
          }
          if (table === 'meetings' && row.created_by !== me.id && !canModerateChat(me)) {
            return { data: null, error: { message: 'Forbidden' } };
          }
          if (table === 'friends' && row.requester_id !== me.id && row.addressee_id !== me.id) {
            return { data: null, error: { message: 'Forbidden' } };
          }

          const [removed] = tableArr.splice(i, 1);
          deleted.push(removed);
          emitPgChange(table, 'DELETE', {}, { ...removed });
        }
        saveDB();
        return { data: deleted, error: null };
      }

      return { data: null, error: null };
    };

    const builder: any = {
      select(cols = '*') {
        selectClause = cols;
        return builder;
      },
      insert(rows: unknown) {
        op = 'insert';
        payload = rows;
        return builder;
      },
      update(patch: unknown) {
        op = 'update';
        payload = patch;
        return builder;
      },
      upsert(rows: unknown, opts: { onConflict?: string; ignoreDuplicates?: boolean } = {}) {
        op = 'upsert';
        payload = rows;
        upsertOpts = opts;
        return builder;
      },
      delete() {
        op = 'delete';
        return builder;
      },
      eq(col: string, val: unknown) {
        filters.push((r) => r[col] === val);
        return builder;
      },
      neq(col: string, val: unknown) {
        filters.push((r) => r[col] !== val);
        return builder;
      },
      in(col: string, vals: unknown[]) {
        const set = new Set(vals);
        filters.push((r) => set.has(r[col]));
        return builder;
      },
      ilike(col: string, pattern: string) {
        const needle = pattern.replace(/%/g, '').toLowerCase();
        filters.push((r) => String(r[col] ?? '').toLowerCase().includes(needle));
        return builder;
      },
      lt(col: string, val: unknown) {
        filters.push((r) => String(r[col] ?? '') < String(val ?? ''));
        return builder;
      },
      is(col: string, val: unknown) {
        filters.push((r) => (val === null ? r[col] === null || r[col] === undefined : r[col] === val));
        return builder;
      },
      order(col: string, opts: { ascending?: boolean } = {}) {
        orders.push({ col, ascending: opts.ascending !== false });
        return builder;
      },
      limit(n: number) {
        limitCount = n;
        return builder;
      },
      maybeSingle() {
        expectMaybeSingle = true;
        return execute();
      },
      single() {
        expectSingle = true;
        return execute();
      },
      then(onFulfilled: (v: any) => any, onRejected?: (e: any) => any) {
        return execute().then(onFulfilled, onRejected);
      },
    };
    return builder;
  };

  const rpc = async (fn: string, params: Record<string, any> = {}): Promise<{ data: any; error: { message: string } | null }> => {
    await migrateLegacyPromise;
    const me = getCurrentProfile();

    switch (fn) {
      case 'get_auth_email_by_username': {
        const target = String(params.p_username || '').trim().toLowerCase();
        const prof = db.profiles.find((p) => p.username.toLowerCase() === target);
        if (!prof) return { data: null, error: null };
        const acc = db.accounts.find((a) => a.id === prof.id);
        return { data: acc?.email ?? usernameToEmail(prof.username), error: null };
      }

      case 'create_room': {
        if (!me) return { data: null, error: { message: 'Not authenticated' } };
        const name = String(params.p_name || '').trim();
        if (!name || name.length > 50) return { data: null, error: { message: 'Room name required' } };
        const isPublic = Boolean(params.p_is_public) && isOwnerProfile(me);
        const room: Room = {
          id: makeId(),
          name,
          join_code: isPublic ? 'PUBLIC' : generateCode(6),
          is_public: isPublic,
          owner_id: me.id,
          created_at: new Date().toISOString(),
          dm_participant_a: null,
          dm_participant_b: null,
          icon_url: null,
        };
        db.rooms.push(room);
        db.room_members.push({ room_id: room.id, user_id: me.id, joined_at: room.created_at });
        const generalSr: SubRoom = {
          id: makeId(),
          room_id: room.id,
          name: 'general',
          type: 'text',
          ordinal: 0,
          created_at: room.created_at,
        };
        const voiceSr: SubRoom = {
          id: makeId(),
          room_id: room.id,
          name: 'Lounge',
          type: 'voice',
          ordinal: 0,
          created_at: room.created_at,
        };
        db.sub_rooms.push(generalSr, voiceSr);
        saveDB();
        emitPgChange('rooms', 'INSERT', { ...room }, {});
        emitPgChange('sub_rooms', 'INSERT', { ...generalSr }, {});
        return { data: room, error: null };
      }

      case 'join_room_by_code': {
        if (!me) return { data: null, error: { message: 'Not authenticated' } };
        const code = String(params.p_code || '').trim().toUpperCase();
        const room = db.rooms.find(
          (r) => r.dm_participant_a === null && r.join_code.toUpperCase() === code,
        );
        if (!room) return { data: null, error: { message: 'Room not found' } };
        const exists = db.room_members.some((m) => m.room_id === room.id && m.user_id === me.id);
        if (!exists) {
          const membership = { room_id: room.id, user_id: me.id, joined_at: new Date().toISOString() };
          db.room_members.push(membership);
          saveDB();
          emitPgChange('room_members', 'INSERT', membership, {});
        }
        return { data: room, error: null };
      }

      case 'start_dm': {
        if (!me) return { data: null, error: { message: 'Not authenticated' } };
        const otherId = String(params.p_other_user_id || '');
        if (!otherId || otherId === me.id) return { data: null, error: { message: 'Invalid user' } };
        const other = db.profiles.find((p) => p.id === otherId);
        if (!other) return { data: null, error: { message: 'User not found' } };
        const existing = db.rooms.find(
          (r) =>
            (r.dm_participant_a === me.id && r.dm_participant_b === otherId) ||
            (r.dm_participant_a === otherId && r.dm_participant_b === me.id),
        );
        if (existing) return { data: existing, error: null };
        const dmRoom: Room = {
          id: makeId(),
          name: other.username,
          join_code: `DM${generateCode(4)}`,
          is_public: false,
          owner_id: me.id,
          created_at: new Date().toISOString(),
          dm_participant_a: me.id,
          dm_participant_b: otherId,
          icon_url: null,
        };
        db.rooms.push(dmRoom);
        db.room_members.push(
          { room_id: dmRoom.id, user_id: me.id, joined_at: dmRoom.created_at },
          { room_id: dmRoom.id, user_id: otherId, joined_at: dmRoom.created_at },
        );
        saveDB();
        emitPgChange('rooms', 'INSERT', { ...dmRoom }, {});
        return { data: dmRoom, error: null };
      }

      case 'accept_room_invite': {
        if (!me) return { data: null, error: { message: 'Not authenticated' } };
        const inv = db.room_invites.find((i) => i.id === params.p_invite_id && i.invitee_id === me.id);
        if (!inv) return { data: null, error: { message: 'Invite not found' } };
        inv.status = 'accepted';
        const room = db.rooms.find((r) => r.id === inv.room_id);
        if (!room) return { data: null, error: { message: 'Room not found' } };
        if (!db.room_members.some((m) => m.room_id === room.id && m.user_id === me.id)) {
          db.room_members.push({ room_id: room.id, user_id: me.id, joined_at: new Date().toISOString() });
        }
        saveDB();
        emitPgChange('room_invites', 'UPDATE', { ...inv }, {});
        emitPgChange('room_members', 'INSERT', { room_id: room.id, user_id: me.id }, {});
        return { data: room, error: null };
      }

      case 'change_username': {
        if (!me) return { data: null, error: { message: 'Not authenticated' } };
        const next = String(params.p_new_username || '').trim();
        if (!isValidUsername(next)) return { data: null, error: { message: 'Invalid username format' } };
        if (isModerator(next) && !isModerator(me.username)) {
          return { data: null, error: { message: 'Username is reserved' } };
        }
        const taken = db.profiles.some(
          (p) => p.id !== me.id && p.username.toLowerCase() === next.toLowerCase(),
        );
        if (taken) return { data: null, error: { message: 'Username already taken' } };
        const prev = { ...me };
        me.username = next;
        db.messages.forEach((m) => {
          if (m.user_id === me.id) m.username = next;
        });
        saveDB();
        emitPgChange('profiles', 'UPDATE', { ...me }, prev);
        return { data: next, error: null };
      }

      case 'change_display_name': {
        if (!me) return { data: null, error: { message: 'Not authenticated' } };
        const next = String(params.p_display_name || '').trim() || null;
        const prev = { ...me };
        me.display_name = next;
        saveDB();
        emitPgChange('profiles', 'UPDATE', { ...me }, prev);
        return { data: next, error: null };
      }

      case 'get_unread_counts': {
        if (!me) return { data: [], error: null };
        const personalIds = getPersonalRoomIds(me.id);
        const visibleRooms = db.rooms.filter((r) => personalIds.has(r.id));
        const counts: { room_id: string; unread_count: number }[] = [];
        for (const r of visibleRooms) {
          const read = db.room_reads.find((rr) => rr.user_id === me.id && rr.room_id === r.id);
          const since = read?.last_read_at ?? '';
          const unread = db.messages.filter(
            (m) => m.room_id === r.id && m.user_id !== me.id && (!since || m.created_at > since),
          ).length;
          if (unread > 0) counts.push({ room_id: r.id, unread_count: unread });
        }
        return { data: counts, error: null };
      }

      case 'rename_server': {
        if (!me) return { data: null, error: { message: 'Not authenticated' } };
        const room = db.rooms.find((r) => r.id === params.p_room_id);
        if (!room) return { data: null, error: { message: 'Room not found' } };
        if (room.owner_id !== me.id && !isOwnerProfile(me)) {
          return { data: null, error: { message: 'Forbidden' } };
        }
        const prev = { ...room };
        room.name = String(params.p_new_name || '').trim() || room.name;
        saveDB();
        emitPgChange('rooms', 'UPDATE', { ...room }, prev);
        return { data: room.name, error: null };
      }

      case 'update_server_icon': {
        if (!me) return { data: null, error: { message: 'Not authenticated' } };
        const room = db.rooms.find((r) => r.id === params.p_room_id);
        if (!room) return { data: null, error: { message: 'Room not found' } };
        if (room.owner_id !== me.id && !isOwnerProfile(me)) {
          return { data: null, error: { message: 'Forbidden' } };
        }
        const nextUrl = params.p_icon_url ? String(params.p_icon_url).trim() : null;
        if (nextUrl && !isSafeImageUrl(nextUrl)) {
          return { data: null, error: { message: 'Invalid icon URL' } };
        }
        const prev = { ...room };
        room.icon_url = nextUrl;
        saveDB();
        emitPgChange('rooms', 'UPDATE', { ...room }, prev);
        return { data: room.icon_url, error: null };
      }

      case 'moderator_delete_message': {
        if (!me || !canModerateChat(me)) {
          return { data: null, error: { message: 'Forbidden' } };
        }
        const idx = db.messages.findIndex((m) => m.id === params.p_message_id);
        if (idx >= 0) {
          const [removed] = db.messages.splice(idx, 1);
          saveDB();
          emitPgChange('messages', 'DELETE', {}, { ...removed });
        }
        return { data: true, error: null };
      }

      case 'gift_dopes': {
        if (!me) return { data: null, error: { message: 'Not authenticated' } };
        const recipientId = String(params.p_recipient_id || '');
        const recipient = db.profiles.find((p) => p.id === recipientId);
        if (!recipient) return { data: null, error: { message: 'Recipient not found' } };
        const result = validateAndApplyDopeGift({
          sender: me,
          recipient,
          amount: Number(params.p_amount),
          dateKey: getLocalDateKey(),
        });
        if (!result.ok) {
          return { data: null, error: { message: result.message } };
        }
        const prevSender = { ...me };
        const prevRecipient = { ...recipient };
        Object.assign(me, result.nextSender);
        Object.assign(recipient, result.nextRecipient);
        const giftRow = {
          id: makeId(),
          sender_id: me.id,
          recipient_id: recipient.id,
          amount: Math.floor(Number(params.p_amount)),
          created_at: new Date().toISOString(),
        };
        db.dope_gifts.push(giftRow);
        saveDB();
        emitPgChange('profiles', 'UPDATE', { ...me }, prevSender);
        emitPgChange('profiles', 'UPDATE', { ...recipient }, prevRecipient);
        emitPgChange('dope_gifts', 'INSERT', { ...giftRow }, {});
        return {
          data: {
            message: result.message,
            sender: { ...me },
            recipient: { ...recipient },
          },
          error: null,
        };
      }

      case 'delete_room': {
        if (!me) return { data: null, error: { message: 'Not authenticated' } };
        const roomId = String(params.p_room_id || '');
        const room = db.rooms.find((r) => r.id === roomId);
        if (!room) return { data: null, error: { message: 'Room not found' } };
        if (room.id === GENERAL_ROOM_ID) {
          return { data: null, error: { message: 'The General room cannot be deleted.' } };
        }
        if (!canDeleteRoom(me, room)) {
          return { data: null, error: { message: 'Only the room creator or an owner can delete this room.' } };
        }
        const deletedRoom = { ...room };
        const removedMsgIds = new Set(db.messages.filter((m) => m.room_id === roomId).map((m) => m.id));
        const removedPollIds = new Set(db.polls.filter((p) => p.room_id === roomId).map((p) => p.id));
        const removedMeetingIds = new Set(db.meetings.filter((mt) => mt.room_id === roomId).map((mt) => mt.id));
        db.rooms = db.rooms.filter((r) => r.id !== roomId);
        db.room_members = db.room_members.filter((m) => m.room_id !== roomId);
        db.room_invites = db.room_invites.filter((i) => i.room_id !== roomId);
        db.sub_rooms = db.sub_rooms.filter((sr) => sr.room_id !== roomId);
        db.messages = db.messages.filter((m) => m.room_id !== roomId);
        db.message_reads = db.message_reads.filter((mr) => !removedMsgIds.has(mr.message_id));
        db.message_deletions = db.message_deletions.filter((md) => !removedMsgIds.has(md.message_id));
        db.room_reads = db.room_reads.filter((rr) => rr.room_id !== roomId);
        db.polls = db.polls.filter((p) => p.room_id !== roomId);
        db.poll_options = db.poll_options.filter((po) => !removedPollIds.has(po.poll_id));
        db.poll_votes = db.poll_votes.filter((pv) => !removedPollIds.has(pv.poll_id));
        db.meetings = db.meetings.filter((mt) => mt.room_id !== roomId);
        db.meeting_rsvps = db.meeting_rsvps.filter((mr) => !removedMeetingIds.has(mr.meeting_id));
        saveDB();
        emitPgChange('rooms', 'DELETE', {}, deletedRoom);
        return { data: true, error: null };
      }

      case 'set_user_role': {
        if (!me || !canManageRoles(me)) {
          return { data: null, error: { message: 'Only owners can manage roles.' } };
        }
        const targetId = String(params.p_target_user_id || '');
        const target = db.profiles.find((p) => p.id === targetId);
        if (!target) return { data: null, error: { message: 'User not found' } };
        if (isPrimaryOwnerUsername(target.username)) {
          return { data: null, error: { message: 'Cannot modify the primary owner account.' } };
        }
        const prev = { ...target };
        if (params.p_permanent_owner !== undefined && params.p_permanent_owner !== null) {
          target.is_permanent_owner = Boolean(params.p_permanent_owner);
        }
        if (params.p_mod_duration_minutes !== undefined) {
          if (params.p_mod_duration_minutes === null || Number(params.p_mod_duration_minutes) <= 0) {
            target.mod_expires_at = null;
          } else {
            const mins = Math.min(43200, Math.max(1, Math.round(Number(params.p_mod_duration_minutes))));
            target.mod_expires_at = new Date(Date.now() + mins * 60_000).toISOString();
          }
        }
        saveDB();
        emitPgChange('profiles', 'UPDATE', { ...target }, prev);
        return { data: { ...target }, error: null };
      }

      case 'schedule_admin_abuse': {
        if (!me || !canScheduleAdminAbuse(me)) {
          return { data: null, error: { message: 'Only owners can schedule Admin Abuse events.' } };
        }
        const startsAtMs = params.p_starts_at ? Date.parse(String(params.p_starts_at)) : Date.now();
        const checked = validateAdminAbuseSchedule({
          title: String(params.p_title || 'Admin Abuse Party'),
          startsAtMs,
          durationMinutes: Number(params.p_duration_minutes ?? 10),
        });
        if (!checked.ok) {
          return { data: null, error: { message: checked.message } };
        }
        const eventRow: AdminAbuseEvent = {
          id: makeId(),
          title: checked.title,
          starts_at: checked.startsAtIso,
          ends_at: checked.endsAtIso,
          created_by: me.id,
          created_at: new Date().toISOString(),
          cancelled_at: null,
        };
        db.admin_abuse_events.push(eventRow);
        saveDB();
        emitPgChange('admin_abuse_events', 'INSERT', { ...eventRow }, {});
        return { data: eventRow, error: null };
      }

      case 'stop_admin_abuse': {
        if (!me || !canScheduleAdminAbuse(me)) {
          return { data: null, error: { message: 'Only owners can stop Admin Abuse events.' } };
        }
        const nowIso = new Date().toISOString();
        const eventId = params.p_event_id ? String(params.p_event_id) : null;
        for (const ev of db.admin_abuse_events) {
          if (ev.cancelled_at) continue;
          if ((eventId && ev.id === eventId) || (!eventId && ev.ends_at > nowIso)) {
            const prev = { ...ev };
            ev.cancelled_at = nowIso;
            emitPgChange('admin_abuse_events', 'UPDATE', { ...ev }, prev);
          }
        }
        saveDB();
        return { data: true, error: null };
      }

      case 'send_admin_abuse_broadcast': {
        if (!me || !canScheduleAdminAbuse(me)) {
          return { data: null, error: { message: 'Only owners can send Admin Abuse broadcasts.' } };
        }
        const message = String(params.p_message || '').trim().slice(0, 180);
        if (!message) {
          return { data: null, error: { message: 'Enter a message to broadcast.' } };
        }
        const durationSec = Math.min(60, Math.max(5, Math.round(Number(params.p_duration_seconds ?? 14))));
        const now = Date.now();
        const row: AdminAbuseBroadcast = {
          id: makeId(),
          message,
          sender_id: me.id,
          sender_name: me.display_name || me.username,
          created_at: new Date(now).toISOString(),
          expires_at: new Date(now + durationSec * 1000).toISOString(),
        };
        db.admin_abuse_broadcasts = [row, ...db.admin_abuse_broadcasts.slice(0, 9)];
        saveDB();
        emitPgChange('admin_abuse_broadcasts', 'INSERT', { ...row }, {});
        return { data: row, error: null };
      }

      case 'clear_admin_abuse_broadcast': {
        if (!me || !canScheduleAdminAbuse(me)) {
          return { data: null, error: { message: 'Only owners can clear Admin Abuse broadcasts.' } };
        }
        const prev = db.admin_abuse_broadcasts[0];
        db.admin_abuse_broadcasts = [];
        saveDB();
        emitPgChange('admin_abuse_broadcasts', 'DELETE', {}, prev ? { ...prev } : {});
        return { data: true, error: null };
      }

      default:
        return { data: null, error: { message: `Unknown RPC: ${fn}` } };
    }
  };

  const signInById = async (loginId: string) => {
    await migrateLegacyPromise;
    const clean = normalizeLoginId(loginId);
    if (!isValidLoginIdFormat(clean)) {
      throw new Error('Invalid login ID');
    }
    const prof = db.profiles.find((p) => normalizeLoginId(p.login_id ?? '') === clean);
    if (!prof) throw new Error('Invalid login ID');
    if (isModerator(prof.username)) {
      throw new Error('Owner account requires signing in with username and password.');
    }
    const acc = db.accounts.find((a) => a.id === prof.id);
    if (!acc) throw new Error('Invalid login ID');
    db.sessionUserId = acc.id;
    prof.status = 'online';
    saveDB();
    const session = makeSession(acc);
    notifyAuth('SIGNED_IN', session);
    return { session, user: session.user };
  };

  const signInVerifiedOwner = async () => {
    await migrateLegacyPromise;
    const acc = db.accounts.find((a) => a.id === OWNER_USER_ID);
    if (!acc) throw new Error('Owner account unavailable');
    db.sessionUserId = acc.id;
    const prof = db.profiles.find((p) => p.id === acc.id);
    if (prof) prof.status = 'online';
    saveDB();
    const session = makeSession(acc);
    notifyAuth('SIGNED_IN', session);
    return { session, user: session.user };
  };

  const claimOwnerPassword = async (password: string) => {
    await migrateLegacyPromise;
    if (password.length < 6) {
      throw new Error('Password should be at least 6 characters');
    }
    const acc = db.accounts.find((a) => a.id === OWNER_USER_ID);
    if (!acc) throw new Error('Owner account unavailable');
    if (acc.passwordHash) {
      throw new Error('Owner account is already configured');
    }
    acc.passwordHash = await hashPassword(password);
    db.sessionUserId = acc.id;
    const prof = db.profiles.find((p) => p.id === acc.id);
    if (prof) prof.status = 'online';
    saveDB();
    const session = makeSession(acc);
    notifyAuth('SIGNED_IN', session);
    return { session, user: session.user };
  };

  const auth = {
    async getSession() {
      await migrateLegacyPromise;
      const acc = getCurrentAccount();
      return { data: { session: acc ? makeSession(acc) : null }, error: null };
    },
    onAuthStateChange(cb: (event: string, session: Session | null) => void) {
      authListeners.add(cb);
      return {
        data: {
          subscription: {
            unsubscribe: () => {
              authListeners.delete(cb);
            },
          },
        },
      };
    },
    async signUp(args: { email: string; password: string; options?: { data?: { username?: string } } }) {
      await migrateLegacyPromise;
      const email = args.email.trim().toLowerCase();
      const rawUsername = (args.options?.data?.username || email.split('@')[0]).trim();
      if (!isValidUsername(rawUsername)) {
        return { data: { user: null, session: null }, error: new Error('Email address is invalid') };
      }
      if (args.password.length < 6) {
        return {
          data: { user: null, session: null },
          error: new Error('Password should be at least 6 characters'),
        };
      }
      if (isModerator(rawUsername)) {
        return { data: { user: null, session: null }, error: new Error('Username is reserved') };
      }
      const dup =
        db.accounts.some((a) => a.email.toLowerCase() === email) ||
        db.profiles.some((p) => p.username.toLowerCase() === rawUsername.toLowerCase());
      if (dup) {
        return { data: { user: null, session: null }, error: new Error('User already registered') };
      }
      const id = makeId();
      const nowIso = new Date().toISOString();
      const passwordHash = await hashPassword(args.password);
      const account: AuthAccount = { id, email, passwordHash };
      const profile: Profile = {
        id,
        username: rawUsername,
        created_at: nowIso,
        avatar_url: null,
        status: 'online',
        display_name: null,
        bio: null,
        banner_design: 'sunset',
        custom_status: null,
        login_id: generateCode(8),
        quote: null,
        profile_image_url: null,
        pronouns: null,
        location: null,
        bg_design: 'default',
        dopes: 0,
        sent_messages_count: 0,
        owned_designs: [],
        equipped_design_id: null,
        equipped_island_id: null,
        equipped_nameplate_id: null,
        is_permanent_owner: false,
        mod_expires_at: null,
        dopes_gifted_today: 0,
        dopes_gift_date: null,
        disable_doomsday_animations: false,
      };
      db.accounts.push(account);
      db.profiles.push(profile);
      db.room_members.push({ room_id: GENERAL_ROOM_ID, user_id: id, joined_at: nowIso });
      db.sessionUserId = id;
      saveDB();
      const session = makeSession(account);
      notifyAuth('SIGNED_IN', session);
      return { data: { user: session.user, session }, error: null };
    },
    async signInWithPassword(args: { email: string; password: string }) {
      await migrateLegacyPromise;
      const email = args.email.trim().toLowerCase();
      const acc = db.accounts.find((a) => a.email.toLowerCase() === email);
      if (!acc) {
        return { data: { user: null, session: null }, error: new Error('Invalid login credentials') };
      }
      const ok = await verifyPassword(args.password, acc.passwordHash);
      if (!ok) {
        return { data: { user: null, session: null }, error: new Error('Invalid login credentials') };
      }
      db.sessionUserId = acc.id;
      const prof = db.profiles.find((p) => p.id === acc.id);
      if (prof) prof.status = 'online';
      saveDB();
      const session = makeSession(acc);
      notifyAuth('SIGNED_IN', session);
      return { data: { user: session.user, session }, error: null };
    },
    async setSession(tokens: { access_token: string; refresh_token: string }) {
      await migrateLegacyPromise;
      const id = tokens.access_token.replace(/^local-token-/, '');
      const acc = db.accounts.find((a) => a.id === id);
      if (!acc) return { data: { user: null, session: null }, error: new Error('Invalid session') };
      db.sessionUserId = acc.id;
      saveDB();
      const session = makeSession(acc);
      notifyAuth('SIGNED_IN', session);
      return { data: { user: session.user, session }, error: null };
    },
    async signOut() {
      const prof = getCurrentProfile();
      if (prof) prof.status = 'offline';
      db.sessionUserId = null;
      saveDB();
      notifyAuth('SIGNED_OUT', null);
      return { error: null };
    },
    async updateUser(attrs: { password?: string }) {
      await migrateLegacyPromise;
      const acc = getCurrentAccount();
      if (!acc) return { data: { user: null }, error: new Error('Not authenticated') };
      if (attrs.password) {
        if (attrs.password.length < 6) {
          return { data: { user: null }, error: new Error('Password should be at least 6 characters') };
        }
        acc.passwordHash = await hashPassword(attrs.password);
        saveDB();
      }
      return { data: { user: makeSession(acc).user }, error: null };
    },
  };

  const storageApi = {
    from(bucket: string) {
      return {
        async upload(filePath: string, file: Blob) {
          if (!db.sessionUserId) {
            return { data: null, error: { message: 'Not authenticated' } };
          }
          const safePath = sanitizeStorageFilename(filePath);
          try {
            const url = await toDataUrl(file);
            db.uploads[`${bucket}/${safePath}`] = url;
            saveDB();
            return { data: { path: safePath }, error: null };
          } catch (err) {
            return { data: null, error: { message: err instanceof Error ? err.message : 'Upload failed' } };
          }
        },
        getPublicUrl(filePath: string) {
          const safePath = sanitizeStorageFilename(filePath);
          const url = db.uploads[`${bucket}/${safePath}`] || db.uploads[`${bucket}/${filePath}`] || '';
          return { data: { publicUrl: url } };
        },
      };
    },
  };

  const channel = (name: string, opts?: { config?: { presence?: { key?: string } } }): LocalChannel => {
    const presenceKey = opts?.config?.presence?.key || db.sessionUserId || 'anon';
    const ch: LocalChannel = {
      name,
      presenceKey,
      pgListeners: [],
      broadcastListeners: [],
      presenceListeners: [],
      on(type, filterOpts, cb) {
        if (type === 'postgres_changes') {
          ch.pgListeners.push({
            event: (filterOpts.event as PgListener['event']) || '*',
            table: String(filterOpts.table || ''),
            filter: filterOpts.filter ? String(filterOpts.filter) : undefined,
            cb,
          });
        } else if (type === 'broadcast') {
          ch.broadcastListeners.push({ event: String(filterOpts.event || '*'), cb });
        } else if (type === 'presence') {
          ch.presenceListeners.push({ event: String(filterOpts.event || 'sync'), cb });
        }
        return ch;
      },
      subscribe(cb) {
        channels.add(ch);
        if (cb) queueMicrotask(() => cb('SUBSCRIBED'));
        return ch;
      },
      async unsubscribe() {
        await ch.untrack();
        channels.delete(ch);
        return 'ok';
      },
      async send(msg) {
        channels.forEach((other) => {
          if (other.name !== name) return;
          other.broadcastListeners.forEach((l) => {
            if (l.event === msg.event || l.event === '*') {
              queueMicrotask(() => l.cb({ event: msg.event, payload: msg.payload }));
            }
          });
        });
        bc?.postMessage({
          kind: 'broadcast',
          fromTab: tabId,
          name,
          event: msg.event,
          payload: msg.payload,
        });
        return 'ok';
      },
      async track(meta) {
        const state = presenceByChannel.get(name) ?? {};
        state[presenceKey] = [{ ...meta }];
        presenceByChannel.set(name, state);
        channels.forEach((other) => {
          if (other.name !== name) return;
          other.presenceListeners
            .filter((l) => l.event === 'sync')
            .forEach((l) => queueMicrotask(() => l.cb()));
        });
        bc?.postMessage({
          kind: 'presence',
          fromTab: tabId,
          name,
          presenceKey,
          meta: { ...meta },
        });
        return 'ok';
      },
      async untrack() {
        const state = presenceByChannel.get(name);
        if (state && state[presenceKey]) {
          delete state[presenceKey];
          channels.forEach((other) => {
            if (other.name !== name) return;
            other.presenceListeners
              .filter((l) => l.event === 'sync')
              .forEach((l) => queueMicrotask(() => l.cb()));
          });
          bc?.postMessage({
            kind: 'presence',
            fromTab: tabId,
            name,
            presenceKey,
            meta: null,
          });
        }
        return 'ok';
      },
      presenceState() {
        return { ...(presenceByChannel.get(name) ?? {}) };
      },
    };
    return ch;
  };

  const removeChannel = (ch: LocalChannel) => {
    ch.unsubscribe();
    return Promise.resolve('ok');
  };

  const client = {
    auth,
    from: (table: TableName) => makeQueryBuilder(table),
    rpc,
    storage: storageApi,
    channel,
    removeChannel,
  } as unknown as SupabaseClient;

  return {
    client,
    signInById,
    signInVerifiedOwner,
    claimOwnerPassword,
    reset: () => {
      storage.removeItem(STORAGE_KEY);
      writeTabSessionUserId(null);
      presenceByChannel.clear();
      db = createSeedDB();
      saveDB();
    },
  };
}
