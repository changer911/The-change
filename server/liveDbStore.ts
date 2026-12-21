import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import type { Session } from '@supabase/supabase-js';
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
} from '../src/lib/types.ts';
import { generateCode, isModerator, usernameToEmail } from '../src/lib/chatUtils.ts';
import {
  GENERAL_ROOM_ID as ROLE_GENERAL_ROOM_ID,
  canDeleteRoom,
  canManageRoles,
  canModerateChat,
  canScheduleAdminAbuse,
  isOwnerProfile,
  isPrimaryOwnerUsername,
} from '../src/lib/roles.ts';
import { getLocalDateKey, validateAndApplyDopeGift } from '../src/lib/dopesStore.ts';
import { validateAdminAbuseSchedule } from '../src/lib/adminAbuse.ts';
import {
  isSafeAudioUrl,
  isSafeHttpUrl,
  isSafeImageUrl,
  isValidLoginIdFormat,
  isValidUsername,
  normalizeLoginId,
  sanitizeStorageFilename,
} from '../src/lib/security.ts';

export interface LiveAuthAccount {
  id: string;
  email: string;
  passwordHash: string | null;
}

export type LiveTableName =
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

export interface LiveDBState {
  accounts: LiveAuthAccount[];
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
}

export interface LiveSessionRecord {
  token: string;
  userId: string;
  expiresAt: number;
}

export interface SerializedFilter {
  type: 'eq' | 'neq' | 'in' | 'ilike' | 'lt' | 'is';
  col: string;
  val: unknown;
}

export interface SerializedQueryRequest {
  table: LiveTableName;
  op: 'select' | 'insert' | 'update' | 'upsert' | 'delete';
  selectClause?: string;
  payload?: unknown;
  upsertOpts?: { onConflict?: string; ignoreDuplicates?: boolean };
  filters?: SerializedFilter[];
  orders?: Array<{ col: string; ascending: boolean }>;
  limitCount?: number | null;
  expectSingle?: boolean;
  expectMaybeSingle?: boolean;
}

export interface LivePgChangeEvent {
  table: LiveTableName;
  eventType: 'INSERT' | 'UPDATE' | 'DELETE';
  newRow: Record<string, unknown>;
  oldRow: Record<string, unknown>;
}

export interface LiveDbStoreOptions {
  dataDir?: string;
  onPgChange?: (event: LivePgChangeEvent) => void;
}

const OWNER_USER_ID = '10000000-0000-0000-0000-000000000001';
const GENERAL_ROOM_ID = ROLE_GENERAL_ROOM_ID;
const SESSION_TTL_MS = 7 * 24 * 60 * 60 * 1000;
const MAX_UPLOAD_BYTES = 5 * 1024 * 1024;

function makeId(): string {
  return crypto.randomUUID();
}

function hashUserPassword(password: string): string {
  const salt = crypto.randomBytes(16).toString('hex');
  const derived = crypto.scryptSync(password, salt, 64).toString('hex');
  return `scrypt:${salt}:${derived}`;
}

function verifyUserPassword(password: string, storedHash: string | null | undefined): boolean {
  if (!storedHash || typeof storedHash !== 'string') return false;
  if (!storedHash.startsWith('scrypt:')) return false;
  const parts = storedHash.split(':');
  if (parts.length !== 3) return false;
  const [, salt, expectedHex] = parts;
  if (!salt || !expectedHex) return false;
  try {
    const derived = crypto.scryptSync(password, salt, 64);
    const expected = Buffer.from(expectedHex, 'hex');
    if (derived.length !== expected.length) return false;
    return crypto.timingSafeEqual(derived, expected);
  } catch {
    return false;
  }
}

function makeSeedState(): LiveDBState {
  const now = Date.now();
  const iso = (offsetMs: number) => new Date(now + offsetMs).toISOString();

  const srGenText = '20000000-0000-0000-0000-000000000001';
  const srGenAnn = '20000000-0000-0000-0000-000000000002';
  const srGenVoice = '20000000-0000-0000-0000-000000000003';

  return {
    accounts: [{ id: OWNER_USER_ID, email: 'owner@chat.local', passwordHash: null }],
    profiles: [
      {
        id: OWNER_USER_ID,
        username: 'owner',
        created_at: iso(-30 * 86400_000),
        avatar_url: null,
        status: 'offline',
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
    polls: [],
    poll_options: [],
    poll_votes: [],
    meetings: [],
    meeting_rsvps: [],
    friends: [],
    admin_abuse_events: [],
    admin_abuse_broadcasts: [],
    dope_gifts: [],
  };
}

function makeSupabaseSession(account: LiveAuthAccount, token: string): Session {
  return {
    access_token: token,
    refresh_token: `live-refresh-${account.id}`,
    expires_in: 3600 * 24 * 7,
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

function readJsonFile<T>(filePath: string): T | null {
  try {
    if (!fs.existsSync(filePath)) return null;
    const raw = fs.readFileSync(filePath, 'utf8');
    return JSON.parse(raw) as T;
  } catch {
    return null;
  }
}

function writeJsonAtomic(filePath: string, value: unknown): void {
  const resolved = path.resolve(filePath);
  const dir = path.dirname(resolved);
  fs.mkdirSync(dir, { recursive: true, mode: 0o700 });
  const tmp = path.join(dir, `.${path.basename(resolved)}.${process.pid}.${Date.now()}.tmp`);
  if (!tmp.startsWith(dir + path.sep)) {
    throw new Error('Invalid persistence path');
  }
  fs.writeFileSync(tmp, JSON.stringify(value), { encoding: 'utf8', mode: 0o600 });
  fs.renameSync(tmp, resolved);
}

const VALID_TABLES = new Set<LiveTableName>([
  'profiles',
  'rooms',
  'room_members',
  'room_invites',
  'sub_rooms',
  'messages',
  'message_reads',
  'message_deletions',
  'room_reads',
  'polls',
  'poll_options',
  'poll_votes',
  'meetings',
  'meeting_rsvps',
  'friends',
  'admin_abuse_events',
  'admin_abuse_broadcasts',
  'dope_gifts',
]);

export function createLiveDbStore(options: LiveDbStoreOptions = {}) {
  const dataDir = path.resolve(options.dataDir ?? path.resolve(process.cwd(), '.data'));
  const dbPath = path.join(dataDir, 'live-app-db.json');
  const sessionsPath = path.join(dataDir, 'live-sessions.json');
  const uploadsPath = path.join(dataDir, 'live-uploads.json');

  const pgListeners = new Set<(event: LivePgChangeEvent) => void>();
  if (options.onPgChange) {
    pgListeners.add(options.onPgChange);
  }

  const loadInitialDb = (): LiveDBState => {
    const parsed = readJsonFile<Partial<LiveDBState>>(dbPath);
    const seed = makeSeedState();
    if (!parsed || !Array.isArray(parsed.profiles) || !Array.isArray(parsed.rooms)) {
      writeJsonAtomic(dbPath, seed);
      return seed;
    }
    const usedLoginIds = new Set<string>(
      parsed.profiles
        .map((p) => normalizeLoginId(p.login_id ?? ''))
        .filter((id) => isValidLoginIdFormat(id)),
    );
    let backfilledLoginId = false;
    const normalizedProfiles = parsed.profiles.map((p) => {
      let loginId = normalizeLoginId(p.login_id ?? '');
      if (!isModerator(p.username) && !isValidLoginIdFormat(loginId)) {
        let candidate = generateCode(8);
        while (usedLoginIds.has(candidate)) {
          candidate = generateCode(8);
        }
        loginId = candidate;
        usedLoginIds.add(candidate);
        backfilledLoginId = true;
      } else if (loginId && loginId !== p.login_id) {
        backfilledLoginId = true;
      }
      return {
        ...p,
        login_id: loginId || p.login_id || null,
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
      };
    });
    const nextState: LiveDBState = {
      accounts: Array.isArray(parsed.accounts) ? parsed.accounts : seed.accounts,
      profiles: normalizedProfiles,
      rooms: parsed.rooms,
      room_members: Array.isArray(parsed.room_members) ? parsed.room_members : seed.room_members,
      room_invites: Array.isArray(parsed.room_invites) ? parsed.room_invites : [],
      sub_rooms: Array.isArray(parsed.sub_rooms) ? parsed.sub_rooms : seed.sub_rooms,
      messages: Array.isArray(parsed.messages) ? parsed.messages : seed.messages,
      message_reads: Array.isArray(parsed.message_reads) ? parsed.message_reads : [],
      message_deletions: Array.isArray(parsed.message_deletions) ? parsed.message_deletions : [],
      room_reads: Array.isArray(parsed.room_reads) ? parsed.room_reads : seed.room_reads,
      polls: Array.isArray(parsed.polls) ? parsed.polls : [],
      poll_options: Array.isArray(parsed.poll_options) ? parsed.poll_options : [],
      poll_votes: Array.isArray(parsed.poll_votes) ? parsed.poll_votes : [],
      meetings: Array.isArray(parsed.meetings) ? parsed.meetings : [],
      meeting_rsvps: Array.isArray(parsed.meeting_rsvps) ? parsed.meeting_rsvps : [],
      friends: Array.isArray(parsed.friends) ? parsed.friends : [],
      admin_abuse_events: Array.isArray(parsed.admin_abuse_events) ? parsed.admin_abuse_events : [],
      admin_abuse_broadcasts: Array.isArray(parsed.admin_abuse_broadcasts)
        ? parsed.admin_abuse_broadcasts
        : [],
      dope_gifts: Array.isArray(parsed.dope_gifts) ? parsed.dope_gifts : [],
    };
    if (backfilledLoginId) {
      writeJsonAtomic(dbPath, nextState);
    }
    return nextState;
  };

  const loadInitialSessions = (): Map<string, LiveSessionRecord> => {
    const raw = readJsonFile<LiveSessionRecord[]>(sessionsPath);
    const map = new Map<string, LiveSessionRecord>();
    const now = Date.now();
    if (Array.isArray(raw)) {
      for (const rec of raw) {
        if (rec && typeof rec.token === 'string' && typeof rec.userId === 'string' && rec.expiresAt > now) {
          map.set(rec.token, rec);
        }
      }
    }
    return map;
  };

  const db: LiveDBState = loadInitialDb();
  const sessions = loadInitialSessions();
  const uploads: Record<string, { dataUrl: string; mime: string }> =
    readJsonFile<Record<string, { dataUrl: string; mime: string }>>(uploadsPath) ?? {};

  const saveDB = () => writeJsonAtomic(dbPath, db);
  const saveSessions = () => writeJsonAtomic(sessionsPath, Array.from(sessions.values()));
  const saveUploads = () => writeJsonAtomic(uploadsPath, uploads);

  const emitPgChange = (
    table: LiveTableName,
    eventType: 'INSERT' | 'UPDATE' | 'DELETE',
    newRow: Record<string, unknown>,
    oldRow: Record<string, unknown>,
  ) => {
    const evt: LivePgChangeEvent = { table, eventType, newRow, oldRow };
    pgListeners.forEach((cb) => {
      try {
        cb(evt);
      } catch (err) {
        console.error('Live pgChange listener error:', err);
      }
    });
  };

  const issueSessionForUser = (userId: string): { session: Session; token: string } | null => {
    const account = db.accounts.find((a) => a.id === userId);
    if (!account) return null;
    const token = crypto.randomBytes(32).toString('hex');
    sessions.set(token, { token, userId, expiresAt: Date.now() + SESSION_TTL_MS });
    saveSessions();
    return { session: makeSupabaseSession(account, token), token };
  };

  const getUserIdByToken = (token?: string | null): string | null => {
    if (!token || typeof token !== 'string') return null;
    const rec = sessions.get(token.trim());
    if (!rec) return null;
    if (rec.expiresAt <= Date.now()) {
      sessions.delete(token.trim());
      saveSessions();
      return null;
    }
    return rec.userId;
  };

  const getProfileByToken = (token?: string | null): Profile | null => {
    const uid = getUserIdByToken(token);
    if (!uid) return null;
    return db.profiles.find((p) => p.id === uid) ?? null;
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

  const hydrateRow = (
    viewerId: string | null,
    table: LiveTableName,
    row: Record<string, unknown>,
    selectClause: string,
  ): Record<string, unknown> => {
    const clone: Record<string, unknown> = { ...row };
    if (table === 'profiles' && row.id !== viewerId) {
      clone.login_id = null;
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

  const canViewerReceivePgChange = (
    viewerId: string | null,
    event: LivePgChangeEvent,
  ): { allowed: boolean; sanitizedNew: Record<string, unknown>; sanitizedOld: Record<string, unknown> } => {
    if (!viewerId) {
      return { allowed: false, sanitizedNew: {}, sanitizedOld: {} };
    }
    const row = event.eventType === 'DELETE' ? event.oldRow : event.newRow;
    const sanitize = (r: Record<string, unknown>) =>
      event.table === 'profiles' && r.id && r.id !== viewerId ? { ...r, login_id: null } : r;

    let allowed = false;
    switch (event.table) {
      case 'profiles':
      case 'admin_abuse_events':
      case 'admin_abuse_broadcasts':
        allowed = true;
        break;
      case 'rooms':
        allowed = isOwnerId(viewerId) || getVisibleRoomIds(viewerId).has(String(row.id)) || canAccessRoom(viewerId, String(row.id));
        if (!allowed && event.eventType === 'INSERT') {
          allowed =
            Boolean(row.is_public) ||
            row.dm_participant_a === viewerId ||
            row.dm_participant_b === viewerId ||
            row.owner_id === viewerId;
        }
        break;
      case 'room_members':
      case 'sub_rooms':
      case 'messages':
      case 'polls':
      case 'meetings':
        allowed = canAccessRoom(viewerId, String(row.room_id)) || (event.table === 'room_members' && row.user_id === viewerId);
        break;
      case 'poll_options':
      case 'poll_votes': {
        const poll = db.polls.find((p) => p.id === row.poll_id);
        allowed = poll ? canAccessRoom(viewerId, poll.room_id) : false;
        break;
      }
      case 'meeting_rsvps': {
        const meeting = db.meetings.find((m) => m.id === row.meeting_id);
        allowed = meeting ? canAccessRoom(viewerId, meeting.room_id) : false;
        break;
      }
      case 'message_reads': {
        const msg = db.messages.find((m) => m.id === row.message_id);
        allowed = msg ? canAccessRoom(viewerId, msg.room_id) : false;
        break;
      }
      case 'message_deletions':
      case 'room_reads':
        allowed = row.user_id === viewerId;
        break;
      case 'friends':
        allowed = row.requester_id === viewerId || row.addressee_id === viewerId;
        break;
      case 'room_invites':
        allowed = row.inviter_id === viewerId || row.invitee_id === viewerId;
        break;
      case 'dope_gifts':
        allowed =
          isOwnerId(viewerId) || row.sender_id === viewerId || row.recipient_id === viewerId;
        break;
      default:
        allowed = false;
    }

    return {
      allowed,
      sanitizedNew: sanitize(event.newRow),
      sanitizedOld: sanitize(event.oldRow),
    };
  };

  const getVisibleTableRows = (uid: string, table: LiveTableName): Record<string, unknown>[] => {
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
      case 'profiles':
      case 'admin_abuse_events':
      case 'admin_abuse_broadcasts':
      default:
        return rows;
    }
  };

  const buildFilterPredicates = (filters: SerializedFilter[] = []) =>
    filters.map((f): ((r: Record<string, unknown>) => boolean) => {
      switch (f.type) {
        case 'eq':
          return (r) => r[f.col] === f.val;
        case 'neq':
          return (r) => r[f.col] !== f.val;
        case 'in': {
          const vals = Array.isArray(f.val) ? f.val : [];
          const set = new Set(vals);
          return (r) => set.has(r[f.col]);
        }
        case 'ilike': {
          const needle = String(f.val ?? '').replace(/%/g, '').toLowerCase();
          return (r) => String(r[f.col] ?? '').toLowerCase().includes(needle);
        }
        case 'lt':
          return (r) => String(r[f.col] ?? '') < String(f.val ?? '');
        case 'is':
          return (r) => (f.val === null ? r[f.col] === null || r[f.col] === undefined : r[f.col] === f.val);
        default:
          return () => true;
      }
    });

  const signUp = (usernameRaw: string, password: string) => {
    const cleanUsername = String(usernameRaw || '').trim();
    if (!isValidUsername(cleanUsername)) {
      return { error: 'Invalid username format. Use 3–24 letters, numbers, underscores, or periods.' };
    }
    if (isModerator(cleanUsername)) {
      return { error: 'This username is reserved. Please sign in or choose another username.' };
    }
    if (typeof password !== 'string' || password.length < 6 || password.length > 128) {
      return { error: 'Password should be at least 6 characters.' };
    }
    const email = usernameToEmail(cleanUsername);
    const dup =
      db.accounts.some((a) => a.email.toLowerCase() === email.toLowerCase()) ||
      db.profiles.some((p) => p.username.toLowerCase() === cleanUsername.toLowerCase());
    if (dup) {
      return { error: 'User already registered' };
    }
    const id = makeId();
    const nowIso = new Date().toISOString();
    const account: LiveAuthAccount = {
      id,
      email,
      passwordHash: hashUserPassword(password),
    };
    const profile: Profile = {
      id,
      username: cleanUsername,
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
    const membership: RoomMember = { room_id: GENERAL_ROOM_ID, user_id: id, joined_at: nowIso };
    db.accounts.push(account);
    db.profiles.push(profile);
    db.room_members.push(membership);
    saveDB();

    emitPgChange('profiles', 'INSERT', { ...profile }, {});
    emitPgChange('room_members', 'INSERT', { ...membership }, {});

    const issued = issueSessionForUser(id)!;
    return { session: issued.session, user: issued.session.user, profile };
  };

  const signInWithPassword = (emailOrUsername: string, password: string) => {
    const clean = String(emailOrUsername || '').trim().toLowerCase();
    const acc = db.accounts.find((a) => a.email.toLowerCase() === clean);
    if (!acc) {
      return { error: 'Invalid login credentials' };
    }
    if (acc.id === OWNER_USER_ID) {
      return { error: 'Owner account requires server passcode verification.' };
    }
    if (!verifyUserPassword(password, acc.passwordHash)) {
      return { error: 'Invalid login credentials' };
    }
    const prof = db.profiles.find((p) => p.id === acc.id);
    if (prof) {
      const prev = { ...prof };
      prof.status = 'online';
      saveDB();
      emitPgChange('profiles', 'UPDATE', { ...prof }, prev);
    }
    const issued = issueSessionForUser(acc.id)!;
    return { session: issued.session, user: issued.session.user, profile: prof ?? null };
  };

  const signInVerifiedOwner = () => {
    const acc = db.accounts.find((a) => a.id === OWNER_USER_ID);
    if (!acc) return { error: 'Owner account unavailable' };
    const prof = db.profiles.find((p) => p.id === acc.id);
    if (prof) {
      const prev = { ...prof };
      prof.status = 'online';
      saveDB();
      emitPgChange('profiles', 'UPDATE', { ...prof }, prev);
    }
    const issued = issueSessionForUser(acc.id)!;
    return { session: issued.session, user: issued.session.user, profile: prof ?? null };
  };

  const signInById = (loginId: string) => {
    const clean = normalizeLoginId(loginId);
    if (!isValidLoginIdFormat(clean)) {
      return { error: 'Invalid login ID' };
    }
    const prof = db.profiles.find((p) => normalizeLoginId(p.login_id ?? '') === clean);
    if (!prof) return { error: 'Invalid login ID' };
    if (isModerator(prof.username)) {
      return { error: 'Owner account requires signing in with username and password.' };
    }
    const acc = db.accounts.find((a) => a.id === prof.id);
    if (!acc) return { error: 'Invalid login ID' };
    const prev = { ...prof };
    prof.status = 'online';
    saveDB();
    emitPgChange('profiles', 'UPDATE', { ...prof }, prev);
    const issued = issueSessionForUser(acc.id)!;
    return { session: issued.session, user: issued.session.user, profile: prof };
  };

  const signOut = (token: string | null) => {
    const uid = getUserIdByToken(token);
    if (token) {
      sessions.delete(token);
      saveSessions();
    }
    if (uid) {
      const prof = db.profiles.find((p) => p.id === uid);
      if (prof) {
        const prev = { ...prof };
        prof.status = 'offline';
        saveDB();
        emitPgChange('profiles', 'UPDATE', { ...prof }, prev);
      }
    }
    return { ok: true };
  };

  const getSession = (token: string | null) => {
    const uid = getUserIdByToken(token);
    if (!uid || !token) return { session: null };
    const acc = db.accounts.find((a) => a.id === uid);
    if (!acc) return { session: null };
    return { session: makeSupabaseSession(acc, token) };
  };

  const updateUserPassword = (token: string | null, password: string) => {
    const me = getProfileByToken(token);
    if (!me) return { error: 'Not authenticated' };
    if (me.id === OWNER_USER_ID) {
      return { error: 'Owner password must be changed via verified owner endpoint.' };
    }
    if (typeof password !== 'string' || password.length < 6 || password.length > 128) {
      return { error: 'Password should be at least 6 characters' };
    }
    const acc = db.accounts.find((a) => a.id === me.id);
    if (!acc) return { error: 'Account not found' };
    acc.passwordHash = hashUserPassword(password);
    saveDB();
    const session = makeSupabaseSession(acc, token!);
    return { user: session.user };
  };

  const saveUpload = (
    token: string | null,
    bucket: string,
    filePath: string,
    bytesBase64: string,
    mimeType: string,
  ): { ok: true; publicUrl: string; path: string } | { ok: false; error: string } => {
    const me = getProfileByToken(token);
    if (!me) return { ok: false, error: 'Not authenticated' };
    const safePath = sanitizeStorageFilename(filePath);
    const cleanBucket = sanitizeStorageFilename(bucket);
    const buf = Buffer.from(bytesBase64, 'base64');
    if (buf.length === 0 || buf.length > MAX_UPLOAD_BYTES) {
      return { ok: false, error: 'Uploaded file is empty or exceeds 5 MB limit.' };
    }
    const key = `${cleanBucket}/${me.id}-${Date.now()}-${safePath}`;
    const safeMime = /^[a-z0-9.+-]+\/[a-z0-9.+-]+$/i.test(mimeType) ? mimeType : 'application/octet-stream';
    if (safeMime === 'image/svg+xml') {
      return { ok: false, error: 'SVG uploads are not allowed.' };
    }
    uploads[key] = {
      dataUrl: `data:${safeMime};base64,${buf.toString('base64')}`,
      mime: safeMime,
    };
    saveUploads();
    return {
      ok: true,
      path: key,
      publicUrl: `/api/live/media/${encodeURIComponent(key)}`,
    };
  };

  const getUploadedMedia = (key: string): { mime: string; buffer: Buffer } | null => {
    const rec = uploads[key];
    if (!rec) return null;
    const commaIdx = rec.dataUrl.indexOf(',');
    if (commaIdx === -1) return null;
    const b64 = rec.dataUrl.slice(commaIdx + 1);
    return { mime: rec.mime, buffer: Buffer.from(b64, 'base64') };
  };

  const executeQuery = (
    token: string | null,
    req: SerializedQueryRequest,
  ): { data: any; error: { message: string; code?: string } | null } => {
    if (!VALID_TABLES.has(req.table)) {
      return { data: null, error: { message: `Invalid table: ${req.table}` } };
    }
    const uid = getUserIdByToken(token);
    if (!uid) {
      if (req.op === 'select') return { data: [], error: null };
      return { data: null, error: { message: 'Not authenticated' } };
    }
    const me = db.profiles.find((p) => p.id === uid);
    if (!me) {
      return { data: null, error: { message: 'Not authenticated' } };
    }

    const tableArr = db[req.table] as unknown as Record<string, unknown>[];
    const filters = buildFilterPredicates(req.filters);
    const selectClause = req.selectClause || '*';

    if (req.op === 'select') {
      let rows = getVisibleTableRows(uid, req.table).filter((r) => filters.every((fn) => fn(r)));
      if (req.orders && req.orders.length > 0) {
        rows = [...rows].sort((a, b) => {
          for (const o of req.orders!) {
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
      if (typeof req.limitCount === 'number' && req.limitCount > 0) {
        rows = rows.slice(0, req.limitCount);
      }
      const mapped = rows.map((r) => hydrateRow(uid, req.table, r, selectClause));
      if (req.expectMaybeSingle) return { data: mapped[0] ?? null, error: null };
      if (req.expectSingle) {
        if (!mapped[0]) return { data: null, error: { message: 'Row not found' } };
        return { data: mapped[0], error: null };
      }
      return { data: mapped, error: null };
    }

    if (req.op === 'insert') {
      if (
        req.table === 'profiles' ||
        req.table === 'rooms' ||
        req.table === 'room_members' ||
        req.table === 'admin_abuse_events' ||
        req.table === 'admin_abuse_broadcasts' ||
        req.table === 'dope_gifts'
      ) {
        return { data: null, error: { message: 'Direct insert not permitted' } };
      }
      const items = (Array.isArray(req.payload) ? req.payload : [req.payload]) as Record<string, unknown>[];
      const inserted: Record<string, unknown>[] = [];
      for (const raw of items) {
        const item: Record<string, unknown> = { ...raw };
        if (!item.id && !['room_members', 'message_reads', 'message_deletions', 'room_reads', 'meeting_rsvps'].includes(req.table)) {
          item.id = makeId();
        }
        if (!item.created_at && ['profiles', 'rooms', 'room_invites', 'sub_rooms', 'messages', 'polls', 'meetings', 'friends'].includes(req.table)) {
          item.created_at = new Date().toISOString();
        }

        if (req.table === 'sub_rooms') {
          if (!canManageRoom(me, String(item.room_id || ''))) {
            return { data: null, error: { message: 'Forbidden' } };
          }
        }

        if (req.table === 'messages') {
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

        if (req.table === 'polls') {
          const targetRoomId = String(item.room_id || '');
          if (!canAccessRoom(me.id, targetRoomId)) {
            return { data: null, error: { message: 'Forbidden' } };
          }
          item.created_by = me.id;
          item.closed_at = item.closed_at ?? null;
        }

        if (req.table === 'poll_options') {
          const poll = db.polls.find((p) => p.id === item.poll_id);
          if (!poll || poll.created_by !== me.id) {
            return { data: null, error: { message: 'Forbidden' } };
          }
        }

        if (req.table === 'meetings') {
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

        if (req.table === 'friends') {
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

        if (req.table === 'room_invites') {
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

        if (req.table === 'poll_votes') {
          const poll = db.polls.find((p) => p.id === item.poll_id);
          if (!poll || !canAccessRoom(me.id, poll.room_id)) {
            return { data: null, error: { message: 'Forbidden' } };
          }
          item.user_id = me.id;
          const dup = db.poll_votes.some((v) => v.poll_id === item.poll_id && v.user_id === me.id);
          if (dup) return { data: null, error: { message: 'Already voted', code: '23505' } };
        }

        if (req.table === 'message_deletions' || req.table === 'message_reads') {
          item.user_id = me.id;
        }

        tableArr.push(item);
        inserted.push(item);
        emitPgChange(req.table, 'INSERT', { ...item }, {});
      }
      saveDB();
      const mapped = inserted.map((r) => hydrateRow(uid, req.table, r, selectClause));
      if (req.expectMaybeSingle || req.expectSingle) {
        return { data: mapped[0] ?? null, error: null };
      }
      return { data: mapped, error: null };
    }

    if (req.op === 'upsert') {
      if (!['room_reads', 'message_reads', 'meeting_rsvps'].includes(req.table)) {
        return { data: null, error: { message: 'Upsert not permitted on table' } };
      }
      const upsertOpts = req.upsertOpts || {};
      const items = (Array.isArray(req.payload) ? req.payload : [req.payload]) as Record<string, unknown>[];
      const conflictCols = upsertOpts.onConflict
        ? upsertOpts.onConflict.split(',').map((s) => s.trim())
        : req.table === 'room_reads'
          ? ['user_id', 'room_id']
          : req.table === 'message_reads'
            ? ['message_id', 'user_id']
            : ['meeting_id', 'user_id'];
      const results: Record<string, unknown>[] = [];
      for (const raw of items) {
        const item: Record<string, unknown> = { ...raw, user_id: me.id };
        if (req.table === 'meeting_rsvps') {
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
            emitPgChange(req.table, 'UPDATE', { ...next }, prev);
          } else {
            results.push(tableArr[existingIdx]);
          }
        } else {
          tableArr.push(item);
          results.push(item);
          emitPgChange(req.table, 'INSERT', { ...item }, {});
        }
      }
      saveDB();
      if (req.expectMaybeSingle || req.expectSingle) {
        return { data: results[0] ?? null, error: null };
      }
      return { data: results, error: null };
    }

    if (req.op === 'update') {
      if (
        req.table === 'admin_abuse_events' ||
        req.table === 'admin_abuse_broadcasts' ||
        req.table === 'dope_gifts'
      ) {
        return { data: null, error: { message: 'Direct update not permitted' } };
      }
      const patch = { ...(req.payload as Record<string, unknown>) };
      if (req.table === 'profiles') {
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
        if (
          patch.profile_image_url !== undefined &&
          patch.profile_image_url !== null &&
          !isSafeImageUrl(String(patch.profile_image_url))
        ) {
          return { data: null, error: { message: 'Invalid profile image URL' } };
        }
      }
      if (req.table === 'rooms' && patch.icon_url !== undefined && patch.icon_url !== null && !isSafeImageUrl(String(patch.icon_url))) {
        return { data: null, error: { message: 'Invalid room icon URL' } };
      }

      const updated: Record<string, unknown>[] = [];
      for (let i = 0; i < tableArr.length; i++) {
        const row = tableArr[i];
        if (!filters.every((fn) => fn(row))) continue;

        if (req.table === 'profiles' && row.id !== me.id) {
          return { data: null, error: { message: 'Forbidden' } };
        }
        if (req.table === 'rooms' && row.owner_id !== me.id && !isOwnerProfile(me)) {
          return { data: null, error: { message: 'Forbidden' } };
        }
        if (req.table === 'sub_rooms' && !canManageRoom(me, String(row.room_id))) {
          return { data: null, error: { message: 'Forbidden' } };
        }
        if (req.table === 'friends' && row.addressee_id !== me.id) {
          return { data: null, error: { message: 'Forbidden' } };
        }
        if (req.table === 'room_invites' && row.invitee_id !== me.id) {
          return { data: null, error: { message: 'Forbidden' } };
        }

        const prev = { ...row };
        const next = { ...prev, ...patch };
        tableArr[i] = next;
        updated.push(next);
        emitPgChange(req.table, 'UPDATE', { ...next }, prev);
      }
      saveDB();
      if (req.expectMaybeSingle || req.expectSingle) {
        return { data: updated[0] ?? null, error: null };
      }
      return { data: updated, error: null };
    }

    if (req.op === 'delete') {
      if (
        req.table === 'profiles' ||
        req.table === 'rooms' ||
        req.table === 'admin_abuse_events' ||
        req.table === 'admin_abuse_broadcasts' ||
        req.table === 'dope_gifts'
      ) {
        return { data: null, error: { message: 'Direct delete not permitted' } };
      }
      const deleted: Record<string, unknown>[] = [];
      for (let i = tableArr.length - 1; i >= 0; i--) {
        const row = tableArr[i];
        if (!filters.every((fn) => fn(row))) continue;

        if (req.table === 'messages' && row.user_id !== me.id && !canModerateChat(me)) {
          return { data: null, error: { message: 'Forbidden' } };
        }
        if (req.table === 'sub_rooms' && !canManageRoom(me, String(row.room_id))) {
          return { data: null, error: { message: 'Forbidden' } };
        }
        if (req.table === 'meetings' && row.created_by !== me.id && !canModerateChat(me)) {
          return { data: null, error: { message: 'Forbidden' } };
        }
        if (req.table === 'friends' && row.requester_id !== me.id && row.addressee_id !== me.id) {
          return { data: null, error: { message: 'Forbidden' } };
        }

        const [removed] = tableArr.splice(i, 1);
        deleted.push(removed);
        emitPgChange(req.table, 'DELETE', {}, { ...removed });
      }
      saveDB();
      return { data: deleted, error: null };
    }

    return { data: null, error: null };
  };

  const executeRpc = (
    token: string | null,
    fn: string,
    params: Record<string, any> = {},
  ): { data: any; error: { message: string } | null } => {
    const me = getProfileByToken(token);

    switch (fn) {
      case 'get_auth_email_by_username': {
        const target = String(params.p_username || '').trim().toLowerCase();
        if (!target) return { data: null, error: null };
        const prof = db.profiles.find((p) => p.username.toLowerCase() === target);
        if (prof) {
          const acc = db.accounts.find((a) => a.id === prof.id);
          return { data: acc?.email ?? usernameToEmail(prof.username), error: null };
        }
        // Allow primary owner sign-in via displayed name (e.g. "Rohan") or owner email
        const ownerProf = db.profiles.find((p) => isPrimaryOwnerUsername(p.username));
        if (ownerProf) {
          const ownerDisplay = (ownerProf.display_name || '').trim().toLowerCase();
          const ownerAcc = db.accounts.find((a) => a.id === ownerProf.id);
          const ownerEmail = (ownerAcc?.email ?? usernameToEmail(ownerProf.username)).toLowerCase();
          if ((ownerDisplay && target === ownerDisplay) || target === ownerEmail) {
            return { data: ownerAcc?.email ?? usernameToEmail(ownerProf.username), error: null };
          }
        }
        return { data: null, error: null };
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
        const member: RoomMember = { room_id: room.id, user_id: me.id, joined_at: room.created_at };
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
        db.rooms.push(room);
        db.room_members.push(member);
        db.sub_rooms.push(generalSr, voiceSr);
        saveDB();
        emitPgChange('rooms', 'INSERT', { ...room }, {});
        emitPgChange('room_members', 'INSERT', { ...member }, {});
        emitPgChange('sub_rooms', 'INSERT', { ...generalSr }, {});
        emitPgChange('sub_rooms', 'INSERT', { ...voiceSr }, {});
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
        const nowIso = new Date().toISOString();
        const dmRoom: Room = {
          id: makeId(),
          name: other.username,
          join_code: `DM${generateCode(4)}`,
          is_public: false,
          owner_id: me.id,
          created_at: nowIso,
          dm_participant_a: me.id,
          dm_participant_b: otherId,
          icon_url: null,
        };
        const mA: RoomMember = { room_id: dmRoom.id, user_id: me.id, joined_at: nowIso };
        const mB: RoomMember = { room_id: dmRoom.id, user_id: otherId, joined_at: nowIso };
        db.rooms.push(dmRoom);
        db.room_members.push(mA, mB);
        saveDB();
        emitPgChange('rooms', 'INSERT', { ...dmRoom }, {});
        emitPgChange('room_members', 'INSERT', { ...mA }, {});
        emitPgChange('room_members', 'INSERT', { ...mB }, {});
        return { data: dmRoom, error: null };
      }

      case 'accept_room_invite': {
        if (!me) return { data: null, error: { message: 'Not authenticated' } };
        const inv = db.room_invites.find((i) => i.id === params.p_invite_id && i.invitee_id === me.id);
        if (!inv) return { data: null, error: { message: 'Invite not found' } };
        const prevInv = { ...inv };
        inv.status = 'accepted';
        const room = db.rooms.find((r) => r.id === inv.room_id);
        if (!room) return { data: null, error: { message: 'Room not found' } };
        let membership: RoomMember | null = null;
        if (!db.room_members.some((m) => m.room_id === room.id && m.user_id === me.id)) {
          membership = { room_id: room.id, user_id: me.id, joined_at: new Date().toISOString() };
          db.room_members.push(membership);
        }
        saveDB();
        emitPgChange('room_invites', 'UPDATE', { ...inv }, prevInv);
        if (membership) emitPgChange('room_members', 'INSERT', { ...membership }, {});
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

  return {
    signUp,
    signInWithPassword,
    signInVerifiedOwner,
    signInById,
    signOut,
    getSession,
    updateUserPassword,
    getUserIdByToken,
    getProfileByToken,
    saveUpload,
    getUploadedMedia,
    executeQuery,
    executeRpc,
    canViewerReceivePgChange,
    onPgChange(cb: (event: LivePgChangeEvent) => void) {
      pgListeners.add(cb);
      return () => pgListeners.delete(cb);
    },
  };
}
