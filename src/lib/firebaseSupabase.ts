import type { Session, SupabaseClient } from '@supabase/supabase-js';
import {
  onAuthStateChanged,
  signInWithPopup,
  signOut as fbSignOut,
  type User as FirebaseUser,
} from 'firebase/auth';
import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  limit,
  onSnapshot,
  query,
  serverTimestamp,
  setDoc,
  Timestamp,
  updateDoc,
  where,
  type Unsubscribe,
} from 'firebase/firestore';
import type { LocalSupabaseBundle } from './localSupabase';
import { GENERAL_ROOM_ID } from './roles';
import {
  auth,
  db,
  googleProvider,
  handleFirestoreError,
  OperationType,
  OWNER_EMAIL,
} from './firebase';

const DEFAULT_SUB_ROOMS = [
  { id: '20000000-0000-0000-0000-000000000001', name: 'general', type: 'text' as const, ordinal: 0 },
  { id: '20000000-0000-0000-0000-000000000002', name: 'announcements', type: 'text' as const, ordinal: 1 },
  { id: '20000000-0000-0000-0000-000000000003', name: 'Lounge', type: 'voice' as const, ordinal: 2 },
];

const MAX_LIST_LIMIT = 150;
const PRESENCE_STALE_MS = 90_000;
const PRESENCE_HEARTBEAT_MS = 25_000;
const RING_MAX_AGE_MS = 45_000;
const SIGNAL_MAX_AGE_MS = 60_000;

interface FilterSpec {
  type: 'eq' | 'neq' | 'in' | 'ilike' | 'lt' | 'is';
  col: string;
  val: unknown;
}

interface PgListener {
  event: 'INSERT' | 'UPDATE' | 'DELETE' | '*';
  table: string;
  filter?: string;
  cb: (payload: {
    eventType: 'INSERT' | 'UPDATE' | 'DELETE';
    new: Record<string, unknown>;
    old: Record<string, unknown>;
  }) => void;
}

interface BroadcastListener {
  event: string;
  cb: (payload: { event: string; payload: unknown }) => void;
}

interface PresenceListener {
  event: string;
  cb: (meta?: Record<string, unknown>) => void;
}

interface FirebaseChannel {
  name: string;
  presenceKey: string;
  lastPresenceMeta: Record<string, unknown> | null;
  heartbeatTimer: number | null;
  pgListeners: PgListener[];
  broadcastListeners: BroadcastListener[];
  presenceListeners: PresenceListener[];
  unsubs: Unsubscribe[];
  on: (
    type: 'postgres_changes' | 'broadcast' | 'presence',
    filterOpts: Record<string, unknown>,
    cb: (...args: any[]) => void,
  ) => FirebaseChannel;
  subscribe: (cb?: (status: string) => void) => FirebaseChannel;
  unsubscribe: () => Promise<'ok'>;
  send: (msg: { type: 'broadcast'; event: string; payload: unknown }) => Promise<'ok'>;
  track: (meta: Record<string, unknown>) => Promise<'ok'>;
  untrack: () => Promise<'ok'>;
  presenceState: () => Record<string, Record<string, unknown>[]>;
}

function sanitizeId(raw: string): string {
  const cleaned = raw.replace(/[^a-zA-Z0-9_-]/g, '_').replace(/_+/g, '_').slice(0, 128);
  return cleaned.length > 0 ? cleaned : 'default';
}

function makeDocId(prefix: string): string {
  const rand =
    typeof globalThis.crypto?.randomUUID === 'function'
      ? globalThis.crypto.randomUUID()
      : `${Date.now()}_${Math.random().toString(36).slice(2, 10)}`;
  return sanitizeId(`${prefix}_${rand}`);
}

function makeLoginId(uid: string): string {
  const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  let hash = 0;
  for (let i = 0; i < uid.length; i++) {
    hash = (hash * 31 + uid.charCodeAt(i)) >>> 0;
  }
  let out = '';
  for (let i = 0; i < 8; i++) {
    out += chars[(hash + i * 7) % chars.length];
    hash = (hash * 17 + i) >>> 0;
  }
  return out;
}

function makeJoinCode(): string {
  const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  let out = '';
  for (let i = 0; i < 6; i++) {
    out += chars[Math.floor(Math.random() * chars.length)];
  }
  return out;
}

function deriveUsername(fbUser: FirebaseUser): string {
  const isOwner = (fbUser.email || '').toLowerCase() === OWNER_EMAIL.toLowerCase();
  const base =
    fbUser.displayName?.trim() ||
    fbUser.email?.split('@')[0]?.trim() ||
    (isOwner ? 'owner' : `user_${fbUser.uid.slice(0, 6)}`);
  const cleaned = base.replace(/[^\w .-]/g, '').trim().slice(0, 32);
  return cleaned.length > 0 ? cleaned : `user_${fbUser.uid.slice(0, 6)}`;
}

function normalizeValue(val: unknown): unknown {
  if (val instanceof Timestamp) {
    return val.toDate().toISOString();
  }
  if (Array.isArray(val)) {
    return val.map(normalizeValue);
  }
  if (val && typeof val === 'object') {
    const out: Record<string, unknown> = {};
    for (const [k, v] of Object.entries(val as Record<string, unknown>)) {
      out[k] = normalizeValue(v);
    }
    return out;
  }
  return val;
}

function normalizeDocData(id: string, raw: Record<string, unknown>): Record<string, unknown> {
  const out: Record<string, unknown> = { id };
  for (const [k, v] of Object.entries(raw)) {
    out[k] = normalizeValue(v);
  }
  return out;
}

function toTimestampMs(val: unknown): number {
  if (val instanceof Timestamp) return val.toMillis();
  if (typeof val === 'string') {
    const parsed = Date.parse(val);
    return Number.isFinite(parsed) ? parsed : 0;
  }
  if (typeof val === 'number') return val;
  return 0;
}

function matchesRealtimeFilter(row: Record<string, unknown>, filter?: string): boolean {
  if (!filter) return true;
  const eqMatch = filter.match(/^([^=]+)=eq\.(.+)$/);
  if (eqMatch) {
    const [, col, val] = eqMatch;
    return String(row[col]) === val;
  }
  const neqMatch = filter.match(/^([^=]+)=neq\.(.+)$/);
  if (neqMatch) {
    const [, col, val] = neqMatch;
    return String(row[col]) !== val;
  }
  const inMatch = filter.match(/^([^=]+)=in\.\(([^)]*)\)$/);
  if (inMatch) {
    const [, col, rawList] = inMatch;
    const set = new Set(rawList.split(',').map((s) => s.trim()));
    return set.has(String(row[col]));
  }
  return true;
}

function matchesFilter(row: Record<string, unknown>, f: FilterSpec): boolean {
  const val = row[f.col];
  switch (f.type) {
    case 'eq':
      return val === f.val || String(val) === String(f.val);
    case 'neq':
      return val !== f.val && String(val) !== String(f.val);
    case 'in':
      return Array.isArray(f.val) && f.val.some((x) => x === val || String(x) === String(val));
    case 'ilike': {
      const pattern = String(f.val || '')
        .replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
        .replace(/%/g, '.*');
      return new RegExp(`^${pattern}$`, 'i').test(String(val ?? ''));
    }
    case 'lt':
      return String(val ?? '') < String(f.val ?? '');
    case 'is':
      if (f.val === null) return val === null || val === undefined;
      return val === f.val;
    default:
      return true;
  }
}

function applyClientFiltersAndSort(
  rows: Record<string, unknown>[],
  filters: FilterSpec[],
  orders: Array<{ col: string; ascending: boolean }>,
  limitCount: number | null,
): Record<string, unknown>[] {
  let out = rows.filter((r) => filters.every((f) => matchesFilter(r, f)));
  if (orders.length > 0) {
    out = [...out].sort((a, b) => {
      for (const ord of orders) {
        const av = a[ord.col];
        const bv = b[ord.col];
        if (av === bv) continue;
        if (av === null || av === undefined) return ord.ascending ? -1 : 1;
        if (bv === null || bv === undefined) return ord.ascending ? 1 : -1;
        const cmp =
          typeof av === 'number' && typeof bv === 'number'
            ? av - bv
            : String(av).localeCompare(String(bv));
        if (cmp !== 0) return ord.ascending ? cmp : -cmp;
      }
      return 0;
    });
  }
  if (limitCount !== null && limitCount >= 0) {
    out = out.slice(0, limitCount);
  }
  return out;
}

function stripUndefined(obj: Record<string, unknown>): Record<string, unknown> {
  const out: Record<string, unknown> = {};
  for (const [k, v] of Object.entries(obj)) {
    if (v !== undefined) out[k] = v;
  }
  return out;
}

function blobToBase64(blob: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      const res = typeof reader.result === 'string' ? reader.result : '';
      const idx = res.indexOf(',');
      resolve(idx >= 0 ? res.slice(idx + 1) : res);
    };
    reader.onerror = () => reject(reader.error || new Error('Failed to read file'));
    reader.readAsDataURL(blob);
  });
}

function buildSupabaseSession(fbUser: FirebaseUser): Session {
  const email = fbUser.email || `${fbUser.uid}@google.local`;
  const username = deriveUsername(fbUser);
  const nowSec = Math.floor(Date.now() / 1000);
  const user: Session['user'] = {
    id: fbUser.uid,
    aud: 'authenticated',
    role: 'authenticated',
    email,
    email_confirmed_at: fbUser.metadata.creationTime || new Date().toISOString(),
    app_metadata: { provider: 'google', providers: ['google'] },
    user_metadata: { username, full_name: fbUser.displayName || username, avatar_url: fbUser.photoURL },
    created_at: fbUser.metadata.creationTime || new Date().toISOString(),
    updated_at: new Date().toISOString(),
  };
  return {
    access_token: `fb_${fbUser.uid}`,
    refresh_token: `fb_refresh_${fbUser.uid}`,
    expires_in: 3600,
    expires_at: nowSec + 3600,
    token_type: 'bearer',
    user,
  };
}

function safeOptString(val: unknown, maxLen: number): string | null {
  if (typeof val !== 'string') return null;
  const trimmed = val.trim();
  if (!trimmed) return null;
  return trimmed.slice(0, maxLen);
}

const ALLOWED_PUBLIC_PROFILE_UPDATE_KEYS = new Set([
  'username',
  'display_name',
  'avatar_url',
  'profile_image_url',
  'status',
  'custom_status',
  'bio',
  'banner_design',
  'quote',
  'pronouns',
  'location',
  'bg_design',
  'dopes',
  'sent_messages_count',
  'owned_designs',
  'equipped_design_id',
  'equipped_island_id',
  'equipped_nameplate_id',
  'disable_doomsday_animations',
]);

const ALLOWED_PRIVATE_PROFILE_KEYS = new Set([
  'dopes_gifted_today',
  'dopes_gift_date',
]);

const ALLOWED_MESSAGE_OPTIONAL_KEYS = [
  'sub_room_id',
  'image_url',
  'voice_url',
  'voice_duration',
  'poll_id',
  'meeting_id',
  'reply_to',
] as const;

export function createFirebaseLiveSupabase(): LocalSupabaseBundle & {
  signInWithGoogle: () => Promise<{ user: Session['user']; session: Session }>;
} {
  const authListeners = new Set<(event: string, session: Session | null) => void>();
  const channels = new Set<FirebaseChannel>();
  const presenceByChannel = new Map<string, Record<string, Record<string, unknown>[]>>();
  const roomCache = new Map<string, Record<string, unknown>>();
  const joinedPrivateRoomIds = new Set<string>();
  const uploadedPublicUrls = new Map<string, string>();
  const bootstrappedUsers = new Set<string>();
  const inFlightBootstrap = new Map<string, Promise<void>>();
  const messageRoomUnsubs = new Map<string, Unsubscribe>();
  const messageRoomInitialized = new Set<string>();

  let currentFbUser: FirebaseUser | null = auth.currentUser;
  let currentSession: Session | null = currentFbUser ? buildSupabaseSession(currentFbUser) : null;
  let authInitialized = false;
  let initWaiters: Array<(s: Session | null) => void> = [];
  let cachedBroadcastFallback = new Map<string, Record<string, unknown>>();

  const emitPgChange = (
    table: string,
    eventType: 'INSERT' | 'UPDATE' | 'DELETE',
    newRow: Record<string, unknown>,
    oldRow: Record<string, unknown>,
  ) => {
    const targetRow = eventType === 'DELETE' ? oldRow : newRow;
    channels.forEach((ch) => {
      ch.pgListeners.forEach((l) => {
        if (l.table !== table) return;
        if (l.event !== '*' && l.event !== eventType) return;
        if (!matchesRealtimeFilter(targetRow, l.filter)) return;
        l.cb({ eventType, new: newRow, old: oldRow });
      });
    });
  };

  const emitBroadcast = (channelName: string, eventName: string, payload: unknown, excludeChannel?: FirebaseChannel) => {
    channels.forEach((ch) => {
      if (ch.name !== channelName) return;
      if (excludeChannel && ch === excludeChannel) return;
      ch.broadcastListeners.forEach((l) => {
        if (l.event === eventName || l.event === '*') {
          l.cb({ event: eventName, payload });
        }
      });
    });
  };

  const notifyAuth = (event: string, session: Session | null) => {
    authListeners.forEach((cb) => {
      try {
        cb(event, session);
      } catch (err) {
        console.error('Auth listener error:', err);
      }
    });
  };

  const resolveJoinedStorageKey = (uid: string) => `the-change-fb-joined-rooms-${uid}`;

  const loadJoinedPrivateRooms = (uid: string) => {
    joinedPrivateRoomIds.clear();
    try {
      const raw = localStorage.getItem(resolveJoinedStorageKey(uid));
      if (!raw) return;
      const arr = JSON.parse(raw) as unknown;
      if (Array.isArray(arr)) {
        for (const id of arr) {
          if (typeof id === 'string' && id.trim()) joinedPrivateRoomIds.add(id.trim());
        }
      }
    } catch {
      // Ignore storage error
    }
  };

  const rememberJoinedPrivateRoom = (uid: string, roomId: string) => {
    joinedPrivateRoomIds.add(roomId);
    try {
      localStorage.setItem(resolveJoinedStorageKey(uid), JSON.stringify([...joinedPrivateRoomIds]));
    } catch {
      // Ignore storage error
    }
  };

  const ensureCanonicalGeneralRoom = async (uid: string) => {
    const generalRef = doc(db, 'rooms', GENERAL_ROOM_ID);
    try {
      const generalSnap = await getDoc(generalRef);
      if (!generalSnap.exists()) {
        await setDoc(generalRef, {
          id: GENERAL_ROOM_ID,
          name: 'General',
          join_code: 'PUBLIC',
          is_public: true,
          owner_id: uid,
          dm_participant_a: null,
          dm_participant_b: null,
          icon_url: null,
          created_at: serverTimestamp(),
        });
      }
    } catch (err) {
      console.warn('Canonical room check:', err instanceof Error ? err.message : String(err));
    }

    for (const sr of DEFAULT_SUB_ROOMS) {
      try {
        const srRef = doc(db, 'rooms', GENERAL_ROOM_ID, 'sub_rooms', sr.id);
        const srSnap = await getDoc(srRef);
        if (!srSnap.exists()) {
          await setDoc(srRef, {
            id: sr.id,
            room_id: GENERAL_ROOM_ID,
            name: sr.name,
            type: sr.type,
            ordinal: sr.ordinal,
            created_at: serverTimestamp(),
          });
        }
      } catch (err) {
        console.warn('Default sub-room check:', err instanceof Error ? err.message : String(err));
      }
    }

    try {
      const memberRef = doc(db, 'rooms', GENERAL_ROOM_ID, 'members', uid);
      const memberSnap = await getDoc(memberRef);
      if (!memberSnap.exists()) {
        await setDoc(memberRef, {
          room_id: GENERAL_ROOM_ID,
          user_id: uid,
          joined_at: serverTimestamp(),
        });
      }
    } catch (err) {
      handleFirestoreError(err, OperationType.WRITE, `rooms/${GENERAL_ROOM_ID}/members/${uid}`);
    }
  };

  const ensureUserBootstrap = async (fbUser: FirebaseUser): Promise<void> => {
    const uid = fbUser.uid;
    if (bootstrappedUsers.has(uid)) return;
    const existingPromise = inFlightBootstrap.get(uid);
    if (existingPromise) return existingPromise;

    const task = (async () => {
      try {
        loadJoinedPrivateRooms(uid);
        const email = (fbUser.email || '').toLowerCase();
        const isOwnerEmail = email === OWNER_EMAIL.toLowerCase() && fbUser.emailVerified;

        const pubRef = doc(db, 'public_profiles', uid);
        const pubSnap = await getDoc(pubRef);
        if (!pubSnap.exists()) {
          const username = deriveUsername(fbUser);
          const photoUrl = safeOptString(fbUser.photoURL, 2048);
          await setDoc(pubRef, {
            id: uid,
            username,
            display_name: safeOptString(fbUser.displayName, 60) || username,
            avatar_url: photoUrl,
            profile_image_url: null,
            status: 'online',
            custom_status: null,
            bio: null,
            banner_design: null,
            quote: null,
            pronouns: null,
            location: null,
            bg_design: null,
            dopes: isOwnerEmail ? 999999 : 0,
            sent_messages_count: 0,
            owned_designs: [],
            equipped_design_id: null,
            equipped_island_id: null,
            equipped_nameplate_id: null,
            is_permanent_owner: isOwnerEmail,
            mod_expires_at: null,
            disable_doomsday_animations: false,
            created_at: serverTimestamp(),
            updated_at: serverTimestamp(),
          });
        } else if (isOwnerEmail && pubSnap.data()?.is_permanent_owner !== true) {
          await updateDoc(pubRef, {
            is_permanent_owner: true,
            updated_at: serverTimestamp(),
          });
        }

        const privRef = doc(db, 'users', uid, 'private', 'info');
        const privSnap = await getDoc(privRef);
        if (!privSnap.exists()) {
          await setDoc(privRef, {
            userId: uid,
            email: (fbUser.email || '').slice(0, 254),
            login_id: makeLoginId(uid),
            dopes_gifted_today: 0,
            dopes_gift_date: new Date().toISOString().slice(0, 10),
            updated_at: serverTimestamp(),
          });
        }

        if (isOwnerEmail) {
          try {
            const adminRef = doc(db, 'admins', uid);
            const adminSnap = await getDoc(adminRef);
            if (!adminSnap.exists()) {
              await setDoc(adminRef, {
                userId: uid,
                createdAt: serverTimestamp(),
              });
            }
          } catch {
            // Owner email already satisfies isAdmin() in firestore.rules
          }
        }

        await ensureCanonicalGeneralRoom(uid);
        bootstrappedUsers.add(uid);
      } catch (err) {
        handleFirestoreError(err, OperationType.WRITE, `bootstrap/${uid}`);
      } finally {
        inFlightBootstrap.delete(uid);
      }
    })();

    inFlightBootstrap.set(uid, task);
    return task;
  };

  const isCurrentUserAdmin = async (): Promise<boolean> => {
    const u = auth.currentUser;
    if (!u || !u.emailVerified) return false;
    if ((u.email || '').toLowerCase() === OWNER_EMAIL.toLowerCase()) return true;
    try {
      const snap = await getDoc(doc(db, 'admins', u.uid));
      return snap.exists();
    } catch {
      return false;
    }
  };

  const listAccessibleRooms = async (): Promise<Record<string, unknown>[]> => {
    const uid = auth.currentUser?.uid;
    if (!uid) return [];
    const byId = new Map<string, Record<string, unknown>>();
    const addSnap = (snap: { docs: Array<{ id: string; data: () => Record<string, unknown> }> }) => {
      for (const d of snap.docs) {
        const row = normalizeDocData(d.id, d.data());
        byId.set(d.id, row);
        roomCache.set(d.id, row);
      }
    };

    const queries = [
      query(collection(db, 'rooms'), where('is_public', '==', true), limit(50)),
      query(collection(db, 'rooms'), where('owner_id', '==', uid), limit(50)),
      query(collection(db, 'rooms'), where('dm_participant_a', '==', uid), limit(50)),
      query(collection(db, 'rooms'), where('dm_participant_b', '==', uid), limit(50)),
    ];

    try {
      const snaps = await Promise.all(queries.map((q) => getDocs(q)));
      snaps.forEach(addSnap);
    } catch (err) {
      handleFirestoreError(err, OperationType.LIST, 'rooms');
    }

    for (const roomId of joinedPrivateRoomIds) {
      if (byId.has(roomId)) continue;
      try {
        const snap = await getDoc(doc(db, 'rooms', roomId));
        if (snap.exists()) {
          const row = normalizeDocData(snap.id, snap.data());
          byId.set(snap.id, row);
          roomCache.set(snap.id, row);
        }
      } catch {
        // Ignore stale room reference
      }
    }

    if (!byId.has(GENERAL_ROOM_ID)) {
      try {
        const genSnap = await getDoc(doc(db, 'rooms', GENERAL_ROOM_ID));
        if (genSnap.exists()) {
          const row = normalizeDocData(genSnap.id, genSnap.data());
          byId.set(genSnap.id, row);
          roomCache.set(genSnap.id, row);
        }
      } catch {
        // Ignore if not yet created
      }
    }

    return [...byId.values()].sort((a, b) =>
      String(a.created_at || '').localeCompare(String(b.created_at || '')),
    );
  };

  const getMergedProfile = async (uid: string): Promise<Record<string, unknown> | null> => {
    const pubSnap = await getDoc(doc(db, 'public_profiles', uid));
    if (!pubSnap.exists()) return null;
    const row = normalizeDocData(pubSnap.id, pubSnap.data());
    if (auth.currentUser?.uid === uid) {
      try {
        const privSnap = await getDoc(doc(db, 'users', uid, 'private', 'info'));
        if (privSnap.exists()) {
          const priv = normalizeDocData(privSnap.id, privSnap.data());
          row.login_id = priv.login_id ?? null;
          row.dopes_gifted_today = priv.dopes_gifted_today ?? 0;
          row.dopes_gift_date = priv.dopes_gift_date ?? null;
        }
      } catch {
        // Ignore if private info unavailable
      }
    }
    return row;
  };

  const mapBroadcastRow = (id: string, raw: Record<string, unknown>): Record<string, unknown> => {
    const row = normalizeDocData(id, raw);
    const cached = cachedBroadcastFallback.get(id);
    const createdMs = toTimestampMs(raw.created_at) || Date.now();
    const cleared = Boolean(raw.cleared_at);
    return {
      id,
      message: String(row.message || ''),
      sender_id: String(cached?.sender_id || row.created_by || ''),
      sender_name: String(cached?.sender_name || 'Owner'),
      created_at: String(row.created_at || new Date(createdMs).toISOString()),
      expires_at: cleared
        ? new Date(0).toISOString()
        : String(cached?.expires_at || new Date(createdMs + 20_000).toISOString()),
    };
  };

  const ensureMessageNotificationListener = (roomId: string) => {
    if (messageRoomUnsubs.has(roomId)) return;
    const q = query(collection(db, 'rooms', roomId, 'messages'), limit(50));
    const unsub = onSnapshot(
      q,
      (snap) => {
        const isFirst = !messageRoomInitialized.has(roomId);
        messageRoomInitialized.add(roomId);
        if (isFirst) return;
        for (const change of snap.docChanges()) {
          const row = normalizeDocData(change.doc.id, change.doc.data());
          if (change.type === 'added') {
            emitPgChange('messages', 'INSERT', row, {});
          } else if (change.type === 'modified') {
            emitPgChange('messages', 'UPDATE', row, row);
          } else if (change.type === 'removed') {
            emitPgChange('messages', 'DELETE', {}, row);
          }
        }
      },
      (err) => {
        console.warn(`Message listener skipped for ${roomId}:`, err.message);
      },
    );
    messageRoomUnsubs.set(roomId, unsub);
  };

  const cleanupAllMessageListeners = () => {
    messageRoomUnsubs.forEach((unsub) => unsub());
    messageRoomUnsubs.clear();
    messageRoomInitialized.clear();
  };

  const findRoomIdForSubRoom = async (subRoomId: string): Promise<string | null> => {
    const rooms = await listAccessibleRooms();
    for (const r of rooms) {
      const rid = String(r.id);
      const snap = await getDoc(doc(db, 'rooms', rid, 'sub_rooms', subRoomId)).catch(() => null);
      if (snap && snap.exists()) return rid;
    }
    return null;
  };

  onAuthStateChanged(auth, (fbUser) => {
    void (async () => {
      currentFbUser = fbUser;
      if (fbUser) {
        try {
          await ensureUserBootstrap(fbUser);
        } catch (err) {
          console.error('Bootstrap error:', err);
        }
        currentSession = buildSupabaseSession(fbUser);
      } else {
        currentSession = null;
        roomCache.clear();
        joinedPrivateRoomIds.clear();
        cleanupAllMessageListeners();
      }
      if (!authInitialized) {
        authInitialized = true;
        const waiters = initWaiters;
        initWaiters = [];
        waiters.forEach((fn) => fn(currentSession));
      } else {
        notifyAuth(currentSession ? 'SIGNED_IN' : 'SIGNED_OUT', currentSession);
      }
    })();
  });

  const signInWithGoogle = async (): Promise<{ user: Session['user']; session: Session }> => {
    const cred = await signInWithPopup(auth, googleProvider);
    const fbUser = cred.user;
    if (!fbUser.emailVerified) {
      await fbSignOut(auth);
      throw new Error('Please use a verified Google account to sign in.');
    }
    await ensureUserBootstrap(fbUser);
    currentFbUser = fbUser;
    currentSession = buildSupabaseSession(fbUser);
    notifyAuth('SIGNED_IN', currentSession);
    return { user: currentSession.user, session: currentSession };
  };

  const executeQuery = async (
    table: string,
    op: 'select' | 'insert' | 'update' | 'upsert' | 'delete',
    selectClause: string,
    payload: unknown,
    filters: FilterSpec[],
    orders: Array<{ col: string; ascending: boolean }>,
    limitCount: number | null,
    expectSingle: boolean,
    expectMaybeSingle: boolean,
  ): Promise<{ data: any; error: any }> => {
    const uid = auth.currentUser?.uid;
    if (!uid) {
      if (op === 'select') {
        return { data: expectSingle || expectMaybeSingle ? null : [], error: null };
      }
      return { data: null, error: { message: 'Not authenticated' } };
    }

    const wrapResult = (rows: Record<string, unknown>[]) => {
      if (expectSingle) {
        if (rows.length === 0) return { data: null, error: { message: 'Row not found' } };
        return { data: rows[0], error: null };
      }
      if (expectMaybeSingle) {
        return { data: rows[0] ?? null, error: null };
      }
      return { data: rows, error: null };
    };

    try {
      if (
        table === 'polls' ||
        table === 'poll_options' ||
        table === 'poll_votes' ||
        table === 'meetings' ||
        table === 'meeting_rsvps' ||
        table === 'message_reads' ||
        table === 'message_deletions'
      ) {
        return wrapResult([]);
      }

      if (table === 'profiles') {
        if (op === 'select') {
          const idEq = filters.find((f) => f.type === 'eq' && f.col === 'id');
          if (idEq && typeof idEq.val === 'string') {
            const row = await getMergedProfile(idEq.val);
            const filtered = row ? applyClientFiltersAndSort([row], filters, orders, limitCount) : [];
            return wrapResult(filtered);
          }
          const snap = await getDocs(query(collection(db, 'public_profiles'), limit(MAX_LIST_LIMIT)));
          const rows = snap.docs.map((d) => normalizeDocData(d.id, d.data()));
          return wrapResult(applyClientFiltersAndSort(rows, filters, orders, limitCount));
        }

        if (op === 'update') {
          const raw = (payload as Record<string, unknown>) || {};
          const targetId = String(filters.find((f) => f.type === 'eq' && f.col === 'id')?.val || uid);
          const pubUpdates: Record<string, unknown> = {};
          const privUpdates: Record<string, unknown> = {};
          for (const [k, v] of Object.entries(raw)) {
            if (ALLOWED_PUBLIC_PROFILE_UPDATE_KEYS.has(k) && v !== undefined) {
              pubUpdates[k] = v;
            } else if (ALLOWED_PRIVATE_PROFILE_KEYS.has(k) && v !== undefined) {
              privUpdates[k] = v;
            }
          }
          if (Object.keys(pubUpdates).length > 0) {
            pubUpdates.updated_at = serverTimestamp();
            await updateDoc(doc(db, 'public_profiles', targetId), pubUpdates);
          }
          if (Object.keys(privUpdates).length > 0 && targetId === uid) {
            privUpdates.updated_at = serverTimestamp();
            await updateDoc(doc(db, 'users', uid, 'private', 'info'), privUpdates);
          }
          const merged = await getMergedProfile(targetId);
          return wrapResult(merged ? [merged] : []);
        }

        return wrapResult([]);
      }

      if (table === 'rooms') {
        if (op === 'select') {
          const idEq = filters.find((f) => f.type === 'eq' && f.col === 'id');
          if (idEq && typeof idEq.val === 'string') {
            const snap = await getDoc(doc(db, 'rooms', idEq.val));
            const row = snap.exists() ? normalizeDocData(snap.id, snap.data()) : null;
            if (row) roomCache.set(snap.id, row);
            return wrapResult(row ? applyClientFiltersAndSort([row], filters, orders, limitCount) : []);
          }
          const rows = await listAccessibleRooms();
          return wrapResult(applyClientFiltersAndSort(rows, filters, orders, limitCount));
        }

        if (op === 'update') {
          const raw = (payload as Record<string, unknown>) || {};
          const roomId = String(filters.find((f) => f.type === 'eq' && f.col === 'id')?.val || '');
          if (!roomId) return { data: null, error: { message: 'Missing room id' } };
          const updates: Record<string, unknown> = {};
          if (typeof raw.name === 'string') updates.name = raw.name.trim().slice(0, 80);
          if (raw.icon_url !== undefined) updates.icon_url = safeOptString(raw.icon_url, 2048);
          await updateDoc(doc(db, 'rooms', roomId), updates);
          const snap = await getDoc(doc(db, 'rooms', roomId));
          return wrapResult(snap.exists() ? [normalizeDocData(snap.id, snap.data())] : []);
        }

        if (op === 'delete') {
          const roomId = String(filters.find((f) => f.type === 'eq' && f.col === 'id')?.val || '');
          if (!roomId || roomId === GENERAL_ROOM_ID) {
            return { data: null, error: { message: 'Cannot delete General room' } };
          }
          await deleteDoc(doc(db, 'rooms', roomId));
          roomCache.delete(roomId);
          return wrapResult([]);
        }
      }

      if (table === 'room_members') {
        if (op === 'select') {
          const roomIdEq = filters.find((f) => f.type === 'eq' && f.col === 'room_id');
          const userIdEq = filters.find((f) => f.type === 'eq' && f.col === 'user_id');
          if (roomIdEq && typeof roomIdEq.val === 'string') {
            const snap = await getDocs(query(collection(db, 'rooms', roomIdEq.val, 'members'), limit(MAX_LIST_LIMIT)));
            const rows = snap.docs.map((d) => normalizeDocData(d.id, d.data()));
            return wrapResult(applyClientFiltersAndSort(rows, filters, orders, limitCount));
          }
          const rooms = await listAccessibleRooms();
          const targetUid = typeof userIdEq?.val === 'string' ? userIdEq.val : uid;
          const results: Record<string, unknown>[] = [];
          await Promise.all(
            rooms.map(async (r) => {
              const rid = String(r.id);
              try {
                if (userIdEq) {
                  const snap = await getDoc(doc(db, 'rooms', rid, 'members', targetUid));
                  if (snap.exists()) results.push(normalizeDocData(snap.id, snap.data()));
                } else {
                  const snap = await getDocs(query(collection(db, 'rooms', rid, 'members'), limit(MAX_LIST_LIMIT)));
                  snap.docs.forEach((d) => results.push(normalizeDocData(d.id, d.data())));
                }
              } catch {
                // Skip rooms without member read permission
              }
            }),
          );
          return wrapResult(applyClientFiltersAndSort(results, filters, orders, limitCount));
        }

        if (op === 'insert' || op === 'upsert') {
          const items = Array.isArray(payload) ? payload : [payload];
          const inserted: Record<string, unknown>[] = [];
          for (const raw of items as Record<string, unknown>[]) {
            const roomId = String(raw.room_id || '');
            const memberUid = String(raw.user_id || uid);
            if (!roomId) continue;
            await setDoc(doc(db, 'rooms', roomId, 'members', memberUid), {
              room_id: roomId,
              user_id: memberUid,
              joined_at: serverTimestamp(),
            });
            inserted.push({ room_id: roomId, user_id: memberUid, joined_at: new Date().toISOString() });
          }
          return wrapResult(inserted);
        }
      }

      if (table === 'sub_rooms') {
        if (op === 'select') {
          const roomIdEq = filters.find((f) => f.type === 'eq' && f.col === 'room_id');
          const idEq = filters.find((f) => f.type === 'eq' && f.col === 'id');
          if (roomIdEq && typeof roomIdEq.val === 'string') {
            const snap = await getDocs(query(collection(db, 'rooms', roomIdEq.val, 'sub_rooms'), limit(100)));
            const rows = snap.docs.map((d) => normalizeDocData(d.id, d.data()));
            return wrapResult(applyClientFiltersAndSort(rows, filters, orders, limitCount));
          }
          if (idEq && typeof idEq.val === 'string') {
            const rid = await findRoomIdForSubRoom(idEq.val);
            if (!rid) return wrapResult([]);
            const snap = await getDoc(doc(db, 'rooms', rid, 'sub_rooms', idEq.val));
            return wrapResult(snap.exists() ? [normalizeDocData(snap.id, snap.data())] : []);
          }
          return wrapResult([]);
        }

        if (op === 'insert') {
          const raw = (Array.isArray(payload) ? payload[0] : payload) as Record<string, unknown>;
          const roomId = String(raw.room_id || '');
          if (!roomId) return { data: null, error: { message: 'Missing room_id' } };
          const id = typeof raw.id === 'string' && raw.id.trim() ? sanitizeId(raw.id) : makeDocId('sr');
          const docData = {
            id,
            room_id: roomId,
            name: String(raw.name || 'channel').trim().slice(0, 60),
            type: raw.type === 'voice' ? 'voice' : 'text',
            ordinal: typeof raw.ordinal === 'number' ? Math.max(0, Math.min(1000, Math.round(raw.ordinal))) : 0,
            created_at: serverTimestamp(),
          };
          await setDoc(doc(db, 'rooms', roomId, 'sub_rooms', id), docData);
          return wrapResult([{ ...docData, created_at: new Date().toISOString() }]);
        }

        if (op === 'update') {
          const raw = (payload as Record<string, unknown>) || {};
          const subRoomId = String(filters.find((f) => f.type === 'eq' && f.col === 'id')?.val || '');
          if (!subRoomId) return { data: null, error: { message: 'Missing sub_room id' } };
          const roomId =
            String(filters.find((f) => f.type === 'eq' && f.col === 'room_id')?.val || '') ||
            (await findRoomIdForSubRoom(subRoomId));
          if (!roomId) return { data: null, error: { message: 'Sub-room not found' } };
          const updates: Record<string, unknown> = {};
          if (typeof raw.name === 'string') updates.name = raw.name.trim().slice(0, 60);
          if (typeof raw.ordinal === 'number') updates.ordinal = Math.round(raw.ordinal);
          await updateDoc(doc(db, 'rooms', roomId, 'sub_rooms', subRoomId), updates);
          const snap = await getDoc(doc(db, 'rooms', roomId, 'sub_rooms', subRoomId));
          return wrapResult(snap.exists() ? [normalizeDocData(snap.id, snap.data())] : []);
        }

        if (op === 'delete') {
          const subRoomId = String(filters.find((f) => f.type === 'eq' && f.col === 'id')?.val || '');
          if (!subRoomId) return wrapResult([]);
          const roomId =
            String(filters.find((f) => f.type === 'eq' && f.col === 'room_id')?.val || '') ||
            (await findRoomIdForSubRoom(subRoomId));
          if (roomId) {
            await deleteDoc(doc(db, 'rooms', roomId, 'sub_rooms', subRoomId));
          }
          return wrapResult([]);
        }
      }

      if (table === 'messages') {
        if (op === 'select') {
          const roomIdEq = filters.find((f) => f.type === 'eq' && f.col === 'room_id');
          if (!roomIdEq || typeof roomIdEq.val !== 'string') {
            return wrapResult([]);
          }
          const subRoomEq = filters.find((f) => f.type === 'eq' && f.col === 'sub_room_id');
          const msgCol = collection(db, 'rooms', roomIdEq.val, 'messages');
          const q =
            subRoomEq && typeof subRoomEq.val === 'string'
              ? query(msgCol, where('sub_room_id', '==', subRoomEq.val), limit(Math.min(limitCount ?? 150, 200)))
              : query(msgCol, limit(Math.min(limitCount ?? 150, 200)));
          const snap = await getDocs(q);
          const rows = snap.docs.map((d) => normalizeDocData(d.id, d.data()));
          return wrapResult(applyClientFiltersAndSort(rows, filters, orders, limitCount));
        }

        if (op === 'insert') {
          const raw = (Array.isArray(payload) ? payload[0] : payload) as Record<string, unknown>;
          const roomId = String(raw.room_id || '');
          if (!roomId) return { data: null, error: { message: 'Missing room_id' } };
          const id = typeof raw.id === 'string' && raw.id.trim() ? sanitizeId(raw.id) : makeDocId('msg');
          const docData: Record<string, unknown> = {
            id,
            room_id: roomId,
            user_id: uid,
            username: String(raw.username || deriveUsername(auth.currentUser!)).slice(0, 60),
            content: String(raw.content ?? '').slice(0, 4000),
            created_at: serverTimestamp(),
          };
          for (const key of ALLOWED_MESSAGE_OPTIONAL_KEYS) {
            if (raw[key] !== undefined && raw[key] !== null) {
              if (key === 'voice_duration') {
                if (typeof raw[key] === 'number' && Number.isFinite(raw[key])) {
                  docData[key] = raw[key];
                }
              } else {
                const s = safeOptString(raw[key], key === 'image_url' || key === 'voice_url' ? 2048 : 128);
                if (s !== null) docData[key] = s;
              }
            }
          }
          await setDoc(doc(db, 'rooms', roomId, 'messages', id), docData);
          return wrapResult([{ ...docData, created_at: new Date().toISOString() }]);
        }

        if (op === 'update') {
          const raw = (payload as Record<string, unknown>) || {};
          const msgId = String(filters.find((f) => f.type === 'eq' && f.col === 'id')?.val || '');
          const roomId = String(filters.find((f) => f.type === 'eq' && f.col === 'room_id')?.val || '');
          if (!msgId || !roomId) return { data: null, error: { message: 'Missing message or room id' } };
          await updateDoc(doc(db, 'rooms', roomId, 'messages', msgId), {
            content: String(raw.content ?? '').slice(0, 4000),
          });
          const snap = await getDoc(doc(db, 'rooms', roomId, 'messages', msgId));
          return wrapResult(snap.exists() ? [normalizeDocData(snap.id, snap.data())] : []);
        }

        if (op === 'delete') {
          const msgId = String(filters.find((f) => f.type === 'eq' && f.col === 'id')?.val || '');
          let roomId = String(filters.find((f) => f.type === 'eq' && f.col === 'room_id')?.val || '');
          if (!msgId) return wrapResult([]);
          if (!roomId) {
            const rooms = await listAccessibleRooms();
            for (const r of rooms) {
              const rid = String(r.id);
              const snap = await getDoc(doc(db, 'rooms', rid, 'messages', msgId)).catch(() => null);
              if (snap && snap.exists()) {
                roomId = rid;
                break;
              }
            }
          }
          if (roomId) {
            await deleteDoc(doc(db, 'rooms', roomId, 'messages', msgId));
          }
          return wrapResult([]);
        }
      }

      if (table === 'friends') {
        if (op === 'select') {
          const [reqSnap, addSnap] = await Promise.all([
            getDocs(query(collection(db, 'friends'), where('requester_id', '==', uid), limit(100))),
            getDocs(query(collection(db, 'friends'), where('addressee_id', '==', uid), limit(100))),
          ]);
          const byId = new Map<string, Record<string, unknown>>();
          reqSnap.docs.forEach((d) => byId.set(d.id, normalizeDocData(d.id, d.data())));
          addSnap.docs.forEach((d) => byId.set(d.id, normalizeDocData(d.id, d.data())));
          return wrapResult(applyClientFiltersAndSort([...byId.values()], filters, orders, limitCount));
        }

        if (op === 'insert') {
          const raw = (Array.isArray(payload) ? payload[0] : payload) as Record<string, unknown>;
          const addresseeId = String(raw.addressee_id || '');
          if (!addresseeId || addresseeId === uid) {
            return { data: null, error: { message: 'Invalid friend target' } };
          }
          const pairId = sanitizeId(`fr_${[uid, addresseeId].sort().join('_')}`);
          const docData = {
            id: pairId,
            requester_id: uid,
            addressee_id: addresseeId,
            status: 'pending',
            created_at: serverTimestamp(),
          };
          await setDoc(doc(db, 'friends', pairId), docData);
          return wrapResult([{ ...docData, created_at: new Date().toISOString() }]);
        }

        if (op === 'update') {
          const raw = (payload as Record<string, unknown>) || {};
          const friendId = String(filters.find((f) => f.type === 'eq' && f.col === 'id')?.val || '');
          if (!friendId) return { data: null, error: { message: 'Missing friendship id' } };
          const updates: Record<string, unknown> = {
            status: raw.status === 'accepted' ? 'accepted' : 'declined',
            responded_at: typeof raw.responded_at === 'string' ? raw.responded_at : new Date().toISOString(),
          };
          await updateDoc(doc(db, 'friends', friendId), updates);
          const snap = await getDoc(doc(db, 'friends', friendId));
          return wrapResult(snap.exists() ? [normalizeDocData(snap.id, snap.data())] : []);
        }

        if (op === 'delete') {
          const friendId = String(filters.find((f) => f.type === 'eq' && f.col === 'id')?.val || '');
          if (friendId) await deleteDoc(doc(db, 'friends', friendId));
          return wrapResult([]);
        }
      }

      if (table === 'room_invites') {
        if (op === 'select') {
          const [inSnap, outSnap] = await Promise.all([
            getDocs(query(collection(db, 'room_invites'), where('invitee_id', '==', uid), limit(100))),
            getDocs(query(collection(db, 'room_invites'), where('inviter_id', '==', uid), limit(100))),
          ]);
          const byId = new Map<string, Record<string, unknown>>();
          inSnap.docs.forEach((d) => byId.set(d.id, normalizeDocData(d.id, d.data())));
          outSnap.docs.forEach((d) => byId.set(d.id, normalizeDocData(d.id, d.data())));
          let rows = applyClientFiltersAndSort([...byId.values()], filters, orders, limitCount);
          if (selectClause.includes('room:rooms')) {
            rows = await Promise.all(
              rows.map(async (inv) => {
                const rid = String(inv.room_id || '');
                let roomRow = roomCache.get(rid) ?? null;
                if (!roomRow && rid) {
                  const snap = await getDoc(doc(db, 'rooms', rid)).catch(() => null);
                  if (snap && snap.exists()) roomRow = normalizeDocData(snap.id, snap.data());
                }
                return { ...inv, room: roomRow };
              }),
            );
          }
          return wrapResult(rows);
        }

        if (op === 'insert') {
          const raw = (Array.isArray(payload) ? payload[0] : payload) as Record<string, unknown>;
          const roomId = String(raw.room_id || '');
          const inviteeId = String(raw.invitee_id || '');
          const id = makeDocId('inv');
          const docData = {
            id,
            room_id: roomId,
            inviter_id: uid,
            invitee_id: inviteeId,
            status: 'pending',
            created_at: serverTimestamp(),
          };
          await setDoc(doc(db, 'room_invites', id), docData);
          return wrapResult([{ ...docData, created_at: new Date().toISOString() }]);
        }

        if (op === 'update') {
          const raw = (payload as Record<string, unknown>) || {};
          const inviteId = String(filters.find((f) => f.type === 'eq' && f.col === 'id')?.val || '');
          if (!inviteId) return { data: null, error: { message: 'Missing invite id' } };
          await updateDoc(doc(db, 'room_invites', inviteId), {
            status: raw.status === 'accepted' ? 'accepted' : 'declined',
          });
          const snap = await getDoc(doc(db, 'room_invites', inviteId));
          return wrapResult(snap.exists() ? [normalizeDocData(snap.id, snap.data())] : []);
        }
      }

      if (table === 'room_reads') {
        if (op === 'select') {
          const snap = await getDocs(query(collection(db, 'room_reads'), where('user_id', '==', uid), limit(100)));
          const rows = snap.docs.map((d) => normalizeDocData(d.id, d.data()));
          return wrapResult(applyClientFiltersAndSort(rows, filters, orders, limitCount));
        }
        if (op === 'upsert' || op === 'insert') {
          const raw = (Array.isArray(payload) ? payload[0] : payload) as Record<string, unknown>;
          const roomId = String(raw.room_id || '');
          if (!roomId) return wrapResult([]);
          const readId = sanitizeId(`${uid}_${roomId}`);
          const docData = {
            id: readId,
            user_id: uid,
            room_id: roomId,
            last_read_at: typeof raw.last_read_at === 'string' ? raw.last_read_at : new Date().toISOString(),
          };
          await setDoc(doc(db, 'room_reads', readId), docData);
          return wrapResult([docData]);
        }
      }

      if (table === 'admin_abuse_events') {
        if (op === 'select') {
          const snap = await getDocs(query(collection(db, 'admin_abuse_events'), limit(50)));
          const rows = snap.docs.map((d) => normalizeDocData(d.id, d.data()));
          return wrapResult(applyClientFiltersAndSort(rows, filters, orders, limitCount));
        }
      }

      if (table === 'admin_abuse_broadcasts') {
        if (op === 'select') {
          const snap = await getDocs(query(collection(db, 'admin_abuse_broadcasts'), limit(25)));
          const rows = snap.docs.map((d) => mapBroadcastRow(d.id, d.data()));
          return wrapResult(applyClientFiltersAndSort(rows, filters, orders, limitCount));
        }
      }

      if (table === 'dope_gifts') {
        if (op === 'select') {
          const [inSnap, outSnap] = await Promise.all([
            getDocs(query(collection(db, 'dope_gifts'), where('recipient_id', '==', uid), limit(50))),
            getDocs(query(collection(db, 'dope_gifts'), where('sender_id', '==', uid), limit(50))),
          ]);
          const byId = new Map<string, Record<string, unknown>>();
          inSnap.docs.forEach((d) => byId.set(d.id, normalizeDocData(d.id, d.data())));
          outSnap.docs.forEach((d) => byId.set(d.id, normalizeDocData(d.id, d.data())));
          return wrapResult(applyClientFiltersAndSort([...byId.values()], filters, orders, limitCount));
        }
      }

      return wrapResult([]);
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err);
      if (msg.includes('permission-denied') || msg.includes('Missing or insufficient permissions')) {
        console.error(`Firestore query error [${table}/${op}]:`, msg);
      }
      return { data: null, error: { message: msg } };
    }
  };

  const makeQueryBuilder = (table: string) => {
    let op: 'select' | 'insert' | 'update' | 'upsert' | 'delete' = 'select';
    let selectClause = '*';
    let payload: unknown = null;
    const filters: FilterSpec[] = [];
    const orders: Array<{ col: string; ascending: boolean }> = [];
    let limitCount: number | null = null;
    let expectSingle = false;
    let expectMaybeSingle = false;
    let cachedPromise: Promise<{ data: any; error: any }> | null = null;

    const getPromise = () => {
      if (!cachedPromise) {
        cachedPromise = executeQuery(
          table,
          op,
          selectClause,
          payload,
          filters,
          orders,
          limitCount,
          expectSingle,
          expectMaybeSingle,
        );
      }
      return cachedPromise;
    };

    const builder: Record<string, any> = {
      select(cols = '*') {
        selectClause = cols;
        return builder;
      },
      insert(data: unknown) {
        op = 'insert';
        payload = data;
        return builder;
      },
      update(data: unknown) {
        op = 'update';
        payload = data;
        return builder;
      },
      upsert(data: unknown) {
        op = 'upsert';
        payload = data;
        return builder;
      },
      delete() {
        op = 'delete';
        return builder;
      },
      eq(col: string, val: unknown) {
        filters.push({ type: 'eq', col, val });
        return builder;
      },
      neq(col: string, val: unknown) {
        filters.push({ type: 'neq', col, val });
        return builder;
      },
      in(col: string, vals: unknown[]) {
        filters.push({ type: 'in', col, val: vals });
        return builder;
      },
      ilike(col: string, val: string) {
        filters.push({ type: 'ilike', col, val });
        return builder;
      },
      lt(col: string, val: unknown) {
        filters.push({ type: 'lt', col, val });
        return builder;
      },
      is(col: string, val: unknown) {
        filters.push({ type: 'is', col, val });
        return builder;
      },
      order(col: string, opts?: { ascending?: boolean }) {
        orders.push({ col, ascending: opts?.ascending !== false });
        return builder;
      },
      limit(n: number) {
        limitCount = n;
        return builder;
      },
      single() {
        expectSingle = true;
        return getPromise();
      },
      maybeSingle() {
        expectMaybeSingle = true;
        return getPromise();
      },
      then<TResult1 = any, TResult2 = never>(
        onfulfilled?: ((value: { data: any; error: any }) => TResult1 | PromiseLike<TResult1>) | null,
        onrejected?: ((reason: unknown) => TResult2 | PromiseLike<TResult2>) | null,
      ) {
        return getPromise().then(onfulfilled, onrejected);
      },
      catch<TResult = never>(
        onrejected?: ((reason: unknown) => TResult | PromiseLike<TResult>) | null,
      ) {
        return getPromise().catch(onrejected);
      },
      finally(onfinally?: (() => void) | null) {
        return getPromise().finally(onfinally);
      },
    };
    return builder;
  };

  const rpc = async (fn: string, params: Record<string, any> = {}): Promise<{ data: any; error: any }> => {
    const uid = auth.currentUser?.uid;
    if (!uid) {
      return { data: null, error: { message: 'Not authenticated' } };
    }

    try {
      if (fn === 'get_unread_counts') {
        const rooms = await listAccessibleRooms();
        const readSnap = await getDocs(query(collection(db, 'room_reads'), where('user_id', '==', uid), limit(100)));
        const readMap = new Map<string, string>();
        readSnap.docs.forEach((d) => {
          const data = d.data();
          if (typeof data.room_id === 'string' && typeof data.last_read_at === 'string') {
            readMap.set(data.room_id, data.last_read_at);
          }
        });
        const counts: Array<{ room_id: string; unread_count: number }> = [];
        await Promise.all(
          rooms.map(async (r) => {
            const rid = String(r.id);
            const lastRead = readMap.get(rid) || '';
            try {
              const snap = await getDocs(query(collection(db, 'rooms', rid, 'messages'), limit(50)));
              let unread = 0;
              snap.docs.forEach((d) => {
                const m = normalizeDocData(d.id, d.data());
                if (m.user_id === uid) return;
                if (!lastRead || String(m.created_at || '') > lastRead) {
                  unread += 1;
                }
              });
              if (unread > 0) counts.push({ room_id: rid, unread_count: unread });
            } catch {
              // Skip if unread count unavailable
            }
          }),
        );
        return { data: counts, error: null };
      }

      if (fn === 'start_dm') {
        const otherId = String(params.p_other_user_id || '').trim();
        if (!otherId || otherId === uid) {
          return { data: null, error: { message: 'Invalid DM target' } };
        }
        const sorted = [uid, otherId].sort();
        const dmId = sanitizeId(`dm_${sorted[0]}_${sorted[1]}`);
        const roomRef = doc(db, 'rooms', dmId);
        const existing = await getDoc(roomRef).catch(() => null);
        if (existing && existing.exists()) {
          const row = normalizeDocData(existing.id, existing.data());
          roomCache.set(dmId, row);
          return { data: row, error: null };
        }
        const otherProf = await getMergedProfile(otherId);
        const dmName = String(otherProf?.display_name || otherProf?.username || 'Direct Message').slice(0, 80);
        const roomData = {
          id: dmId,
          name: dmName,
          join_code: makeJoinCode(),
          is_public: false,
          owner_id: uid,
          dm_participant_a: sorted[0],
          dm_participant_b: sorted[1],
          icon_url: null,
          created_at: serverTimestamp(),
        };
        await setDoc(roomRef, roomData);
        await Promise.all([
          setDoc(doc(db, 'rooms', dmId, 'members', sorted[0]), {
            room_id: dmId,
            user_id: sorted[0],
            joined_at: serverTimestamp(),
          }),
          setDoc(doc(db, 'rooms', dmId, 'members', sorted[1]), {
            room_id: dmId,
            user_id: sorted[1],
            joined_at: serverTimestamp(),
          }),
        ]);
        const out = { ...roomData, created_at: new Date().toISOString() };
        roomCache.set(dmId, out);
        ensureMessageNotificationListener(dmId);
        return { data: out, error: null };
      }

      if (fn === 'create_room') {
        const name = String(params.p_name || '').trim().slice(0, 80);
        if (!name) return { data: null, error: { message: 'Room name is required' } };
        const admin = await isCurrentUserAdmin();
        const isPublic = admin ? Boolean(params.p_is_public) : false;
        const roomId = makeDocId('room');
        const roomData = {
          id: roomId,
          name,
          join_code: makeJoinCode(),
          is_public: isPublic,
          owner_id: uid,
          dm_participant_a: null,
          dm_participant_b: null,
          icon_url: null,
          created_at: serverTimestamp(),
        };
        await setDoc(doc(db, 'rooms', roomId), roomData);
        await setDoc(doc(db, 'rooms', roomId, 'members', uid), {
          room_id: roomId,
          user_id: uid,
          joined_at: serverTimestamp(),
        });
        const srId = makeDocId('sr');
        await setDoc(doc(db, 'rooms', roomId, 'sub_rooms', srId), {
          id: srId,
          room_id: roomId,
          name: 'general',
          type: 'text',
          ordinal: 0,
          created_at: serverTimestamp(),
        });
        const out = { ...roomData, created_at: new Date().toISOString() };
        roomCache.set(roomId, out);
        ensureMessageNotificationListener(roomId);
        return { data: out, error: null };
      }

      if (fn === 'join_room_by_code') {
        const code = String(params.p_code || '').trim().toUpperCase();
        if (!code) return { data: null, error: { message: 'Code required' } };
        const snap = await getDocs(
          query(collection(db, 'rooms'), where('is_public', '==', true), limit(50)),
        );
        const match = snap.docs.find((d) => String(d.data().join_code || '').toUpperCase() === code);
        if (!match) {
          return { data: null, error: { message: 'Room not found for that code' } };
        }
        await setDoc(doc(db, 'rooms', match.id, 'members', uid), {
          room_id: match.id,
          user_id: uid,
          joined_at: serverTimestamp(),
        });
        rememberJoinedPrivateRoom(uid, match.id);
        const row = normalizeDocData(match.id, match.data());
        roomCache.set(match.id, row);
        return { data: row, error: null };
      }

      if (fn === 'accept_room_invite') {
        const inviteId = String(params.p_invite_id || '');
        const invRef = doc(db, 'room_invites', inviteId);
        const invSnap = await getDoc(invRef);
        if (!invSnap.exists()) return { data: null, error: { message: 'Invite not found' } };
        const inv = invSnap.data();
        const roomId = String(inv.room_id || '');
        await updateDoc(invRef, { status: 'accepted' });
        await setDoc(doc(db, 'rooms', roomId, 'members', uid), {
          room_id: roomId,
          user_id: uid,
          joined_at: serverTimestamp(),
        });
        rememberJoinedPrivateRoom(uid, roomId);
        const roomSnap = await getDoc(doc(db, 'rooms', roomId));
        if (!roomSnap.exists()) return { data: null, error: { message: 'Room not found' } };
        const row = normalizeDocData(roomSnap.id, roomSnap.data());
        roomCache.set(roomId, row);
        ensureMessageNotificationListener(roomId);
        return { data: row, error: null };
      }

      if (fn === 'rename_server') {
        const roomId = String(params.p_room_id || '');
        const newName = String(params.p_new_name || '').trim().slice(0, 80);
        if (!roomId || !newName) return { data: null, error: { message: 'Invalid room name' } };
        await updateDoc(doc(db, 'rooms', roomId), { name: newName });
        return { data: true, error: null };
      }

      if (fn === 'update_server_icon') {
        const roomId = String(params.p_room_id || '');
        const iconUrl = safeOptString(params.p_icon_url, 2048);
        await updateDoc(doc(db, 'rooms', roomId), { icon_url: iconUrl });
        return { data: true, error: null };
      }

      if (fn === 'delete_room') {
        const roomId = String(params.p_room_id || '');
        if (!roomId || roomId === GENERAL_ROOM_ID) {
          return { data: null, error: { message: 'The General room cannot be deleted.' } };
        }
        await deleteDoc(doc(db, 'rooms', roomId));
        roomCache.delete(roomId);
        return { data: true, error: null };
      }

      if (fn === 'moderator_delete_message') {
        const msgId = String(params.p_message_id || '');
        const rooms = await listAccessibleRooms();
        for (const r of rooms) {
          const rid = String(r.id);
          const snap = await getDoc(doc(db, 'rooms', rid, 'messages', msgId)).catch(() => null);
          if (snap && snap.exists()) {
            await deleteDoc(doc(db, 'rooms', rid, 'messages', msgId));
            return { data: true, error: null };
          }
        }
        return { data: null, error: { message: 'Message not found' } };
      }

      if (fn === 'change_username') {
        const nextName = String(params.p_new_username || '').trim().slice(0, 40);
        if (!nextName) return { data: null, error: { message: 'Username required' } };
        await updateDoc(doc(db, 'public_profiles', uid), {
          username: nextName,
          updated_at: serverTimestamp(),
        });
        return { data: nextName, error: null };
      }

      if (fn === 'change_display_name') {
        const nextDisplay = safeOptString(params.p_display_name, 60);
        await updateDoc(doc(db, 'public_profiles', uid), {
          display_name: nextDisplay,
          updated_at: serverTimestamp(),
        });
        return { data: nextDisplay, error: null };
      }

      if (fn === 'gift_dopes') {
        const recipientId = String(params.p_recipient_id || '');
        const amount = Math.round(Number(params.p_amount || 0));
        if (!recipientId || amount < 1 || amount > 100000) {
          return { data: null, error: { message: 'Invalid gift amount' } };
        }
        const giftId = makeDocId('gift');
        await setDoc(doc(db, 'dope_gifts', giftId), {
          id: giftId,
          sender_id: uid,
          recipient_id: recipientId,
          amount,
          note: null,
          created_at: serverTimestamp(),
        });
        const sender = await getMergedProfile(uid);
        return {
          data: { message: `Gifted ${amount} Dopes!`, sender },
          error: null,
        };
      }

      if (fn === 'set_user_role') {
        const targetUid = String(params.p_target_user_id || '');
        if (!targetUid) return { data: null, error: { message: 'Target user required' } };
        const updates: Record<string, unknown> = { updated_at: serverTimestamp() };
        if (typeof params.p_permanent_owner === 'boolean') {
          updates.is_permanent_owner = params.p_permanent_owner;
        }
        if (params.p_mod_duration_minutes === null) {
          updates.mod_expires_at = null;
        } else if (typeof params.p_mod_duration_minutes === 'number' && params.p_mod_duration_minutes > 0) {
          updates.mod_expires_at = new Date(
            Date.now() + params.p_mod_duration_minutes * 60_000,
          ).toISOString();
        }
        await updateDoc(doc(db, 'public_profiles', targetUid), updates);
        const prof = await getMergedProfile(targetUid);
        return { data: prof, error: null };
      }

      if (fn === 'schedule_admin_abuse') {
        const title = String(params.p_title || 'Admin Abuse').trim().slice(0, 120);
        const startsAt = String(params.p_starts_at || new Date().toISOString());
        const durationMin = Math.max(1, Math.min(240, Math.round(Number(params.p_duration_minutes || 10))));
        const startMs = Date.parse(startsAt) || Date.now();
        const endsAt = new Date(startMs + durationMin * 60_000).toISOString();
        const eventId = makeDocId('abuse');
        const docData = {
          id: eventId,
          title,
          starts_at: startsAt,
          ends_at: endsAt,
          created_by: uid,
          created_at: serverTimestamp(),
          cancelled_at: null,
        };
        await setDoc(doc(db, 'admin_abuse_events', eventId), docData);
        return {
          data: { ...docData, created_at: new Date().toISOString() },
          error: null,
        };
      }

      if (fn === 'stop_admin_abuse') {
        const eventId = typeof params.p_event_id === 'string' && params.p_event_id ? params.p_event_id : null;
        const cancelledAt = new Date().toISOString();
        if (eventId) {
          await updateDoc(doc(db, 'admin_abuse_events', eventId), { cancelled_at: cancelledAt });
        } else {
          const snap = await getDocs(query(collection(db, 'admin_abuse_events'), limit(25)));
          await Promise.all(
            snap.docs
              .filter((d) => !d.data().cancelled_at)
              .map((d) => updateDoc(doc(db, 'admin_abuse_events', d.id), { cancelled_at: cancelledAt })),
          );
        }
        return { data: true, error: null };
      }

      if (fn === 'send_admin_abuse_broadcast') {
        const message = String(params.p_message || '').trim().slice(0, 500);
        const durationSec = Math.min(60, Math.max(5, Math.round(Number(params.p_duration_seconds || 15))));
        const broadcastId = makeDocId('bcast');
        const me = await getMergedProfile(uid);
        const expiresAt = new Date(Date.now() + durationSec * 1000).toISOString();
        await setDoc(doc(db, 'admin_abuse_broadcasts', broadcastId), {
          id: broadcastId,
          message,
          created_by: uid,
          created_at: serverTimestamp(),
          cleared_at: null,
        });
        const out = {
          id: broadcastId,
          message,
          sender_id: uid,
          sender_name: String(me?.display_name || me?.username || 'Owner'),
          created_at: new Date().toISOString(),
          expires_at: expiresAt,
        };
        cachedBroadcastFallback.set(broadcastId, out);
        return { data: out, error: null };
      }

      if (fn === 'clear_admin_abuse_broadcast') {
        const snap = await getDocs(query(collection(db, 'admin_abuse_broadcasts'), limit(25)));
        const clearedAt = new Date().toISOString();
        await Promise.all(
          snap.docs
            .filter((d) => !d.data().cleared_at)
            .map((d) => updateDoc(doc(db, 'admin_abuse_broadcasts', d.id), { cleared_at: clearedAt })),
        );
        cachedBroadcastFallback = new Map();
        return { data: true, error: null };
      }

      if (fn === 'get_auth_email_by_username') {
        return { data: null, error: null };
      }

      return { data: null, error: null };
    } catch (err) {
      return { data: null, error: { message: err instanceof Error ? err.message : String(err) } };
    }
  };

  const authApi = {
    async getSession() {
      if (!authInitialized) {
        const session = await new Promise<Session | null>((resolve) => {
          initWaiters.push(resolve);
        });
        return { data: { session }, error: null };
      }
      return { data: { session: currentSession }, error: null };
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
    async signUp() {
      return {
        data: { user: null, session: null },
        error: new Error('Please use Continue with Google to create your cloud-synced account.'),
      };
    },
    async signInWithPassword() {
      return {
        data: { user: null, session: null },
        error: new Error('Please use Continue with Google to sign in.'),
      };
    },
    async setSession() {
      return {
        data: { user: null, session: null },
        error: new Error('Please use Continue with Google to sign in.'),
      };
    },
    async signOut() {
      const uid = auth.currentUser?.uid;
      if (uid) {
        await updateDoc(doc(db, 'public_profiles', uid), {
          status: 'offline',
          updated_at: serverTimestamp(),
        }).catch(() => {});
        bootstrappedUsers.delete(uid);
      }
      cleanupAllMessageListeners();
      await fbSignOut(auth);
      currentFbUser = null;
      currentSession = null;
      notifyAuth('SIGNED_OUT', null);
      return { error: null };
    },
    async updateUser() {
      return {
        data: { user: null },
        error: new Error('Password changes are managed by your Google account.'),
      };
    },
  };

  const storageApi = {
    from(bucket: string) {
      return {
        async upload(filePath: string, file: Blob) {
          try {
            const bytesBase64 = await blobToBase64(file);
            const res = await fetch('/api/live/upload', {
              method: 'POST',
              headers: { 'Content-Type': 'application/json' },
              body: JSON.stringify({
                bucket,
                path: filePath,
                bytesBase64,
                mimeType: file.type || 'application/octet-stream',
              }),
            });
            const json = (await res.json().catch(() => ({}))) as {
              data?: { path: string; publicUrl: string };
              error?: string;
            };
            if (!res.ok || json.error || !json.data) {
              return { data: null, error: { message: json.error || 'Upload failed' } };
            }
            uploadedPublicUrls.set(`${bucket}::${filePath}`, json.data.publicUrl);
            uploadedPublicUrls.set(`${bucket}::${json.data.path}`, json.data.publicUrl);
            return { data: { path: json.data.path }, error: null };
          } catch (err) {
            return {
              data: null,
              error: { message: err instanceof Error ? err.message : 'Upload failed' },
            };
          }
        },
        getPublicUrl(filePath: string) {
          const url =
            uploadedPublicUrls.get(`${bucket}::${filePath}`) ||
            `/api/live/media/${encodeURIComponent(`${bucket}/${filePath}`)}`;
          return { data: { publicUrl: url } };
        },
      };
    },
  };

  const channel = (
    name: string,
    opts?: { config?: { broadcast?: { self?: boolean }; presence?: { key?: string } } },
  ): FirebaseChannel => {
    const safeName = sanitizeId(name);
    const presenceKey = opts?.config?.presence?.key || auth.currentUser?.uid || 'user';
    const broadcastSelf = opts?.config?.broadcast?.self === true;

    const mapPresenceDocToClient = (raw: Record<string, unknown>): Record<string, unknown> => ({
      username: raw.username || 'Member',
      avatarUrl: raw.avatar_url ?? null,
      muted: Boolean(raw.muted),
      cameraEnabled: Boolean(raw.cameraEnabled),
      screenSharing: Boolean(raw.screenSharing),
      channelId: raw.channel_id ?? safeName,
    });

    const writePresenceDoc = async (meta: Record<string, unknown>) => {
      const uid = auth.currentUser?.uid;
      if (!uid) return;
      const docRef = doc(db, 'voice_presence', safeName, 'participants', uid);
      const data = stripUndefined({
        user_id: uid,
        channel_id: safeName,
        username: String(meta.username || deriveUsername(auth.currentUser!)).slice(0, 60),
        avatar_url: safeOptString(meta.avatarUrl ?? meta.avatar_url, 2048),
        muted: Boolean(meta.muted),
        cameraEnabled: Boolean(meta.cameraEnabled),
        screenSharing: Boolean(meta.screenSharing),
        updated_at: serverTimestamp(),
      });
      try {
        await setDoc(docRef, data);
      } catch (err) {
        handleFirestoreError(err, OperationType.WRITE, `voice_presence/${safeName}/participants/${uid}`);
      }
    };

    const deletePresenceDoc = async () => {
      const uid = auth.currentUser?.uid;
      if (!uid) return;
      await deleteDoc(doc(db, 'voice_presence', safeName, 'participants', uid)).catch(() => {});
    };

    const ch: FirebaseChannel = {
      name,
      presenceKey,
      lastPresenceMeta: null,
      heartbeatTimer: null,
      pgListeners: [],
      broadcastListeners: [],
      presenceListeners: [],
      unsubs: [],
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
        const uid = auth.currentUser?.uid;

        if (uid) {
          const subscribedTables = new Set(ch.pgListeners.map((l) => l.table));

          if (subscribedTables.has('profiles')) {
            let initialized = false;
            const unsub = onSnapshot(
              query(collection(db, 'public_profiles'), limit(MAX_LIST_LIMIT)),
              (snap) => {
                if (!initialized) {
                  initialized = true;
                  return;
                }
                for (const change of snap.docChanges()) {
                  const row = normalizeDocData(change.doc.id, change.doc.data());
                  const ev =
                    change.type === 'added' ? 'INSERT' : change.type === 'modified' ? 'UPDATE' : 'DELETE';
                  ch.pgListeners
                    .filter((l) => l.table === 'profiles' && (l.event === '*' || l.event === ev))
                    .filter((l) => matchesRealtimeFilter(row, l.filter))
                    .forEach((l) => l.cb({ eventType: ev, new: ev === 'DELETE' ? {} : row, old: row }));
                }
              },
              (err) => {
                console.warn('profiles listener error:', err.message);
              },
            );
            ch.unsubs.push(unsub);
          }

          if (subscribedTables.has('rooms')) {
            const roomQueries = [
              query(collection(db, 'rooms'), where('is_public', '==', true), limit(50)),
              query(collection(db, 'rooms'), where('owner_id', '==', uid), limit(50)),
              query(collection(db, 'rooms'), where('dm_participant_a', '==', uid), limit(50)),
              query(collection(db, 'rooms'), where('dm_participant_b', '==', uid), limit(50)),
            ];
            for (const q of roomQueries) {
              let initialized = false;
              const unsub = onSnapshot(
                q,
                (snap) => {
                  snap.docs.forEach((d) => {
                    const row = normalizeDocData(d.id, d.data());
                    roomCache.set(d.id, row);
                    if (ch.name === 'notifications') {
                      ensureMessageNotificationListener(d.id);
                    }
                  });
                  if (!initialized) {
                    initialized = true;
                    return;
                  }
                  for (const change of snap.docChanges()) {
                    const row = normalizeDocData(change.doc.id, change.doc.data());
                    const ev =
                      change.type === 'added' ? 'INSERT' : change.type === 'modified' ? 'UPDATE' : 'DELETE';
                    ch.pgListeners
                      .filter((l) => l.table === 'rooms' && (l.event === '*' || l.event === ev))
                      .forEach((l) => l.cb({ eventType: ev, new: ev === 'DELETE' ? {} : row, old: row }));
                  }
                },
                (err) => {
                  console.warn('rooms listener error:', err.message);
                },
              );
              ch.unsubs.push(unsub);
            }
          }

          if (subscribedTables.has('sub_rooms')) {
            const roomFilter = ch.pgListeners.find((l) => l.table === 'sub_rooms')?.filter;
            const m = roomFilter?.match(/^room_id=eq\.(.+)$/);
            if (m) {
              const roomId = m[1];
              let initialized = false;
              const unsub = onSnapshot(
                query(collection(db, 'rooms', roomId, 'sub_rooms'), limit(100)),
                (snap) => {
                  if (!initialized) {
                    initialized = true;
                    return;
                  }
                  for (const change of snap.docChanges()) {
                    const row = normalizeDocData(change.doc.id, change.doc.data());
                    const ev =
                      change.type === 'added' ? 'INSERT' : change.type === 'modified' ? 'UPDATE' : 'DELETE';
                    ch.pgListeners
                      .filter((l) => l.table === 'sub_rooms' && (l.event === '*' || l.event === ev))
                      .forEach((l) => l.cb({ eventType: ev, new: ev === 'DELETE' ? {} : row, old: row }));
                  }
                },
                (err) => {
                  console.warn('sub_rooms listener error:', err.message);
                },
              );
              ch.unsubs.push(unsub);
            }
          }

          if (subscribedTables.has('messages')) {
            const msgFilter = ch.pgListeners.find((l) => l.table === 'messages')?.filter;
            const m = msgFilter?.match(/^room_id=eq\.(.+)$/);
            if (m) {
              const roomId = m[1];
              let initialized = false;
              const unsub = onSnapshot(
                query(collection(db, 'rooms', roomId, 'messages'), limit(200)),
                (snap) => {
                  if (!initialized) {
                    initialized = true;
                    return;
                  }
                  for (const change of snap.docChanges()) {
                    const row = normalizeDocData(change.doc.id, change.doc.data());
                    const ev =
                      change.type === 'added' ? 'INSERT' : change.type === 'modified' ? 'UPDATE' : 'DELETE';
                    ch.pgListeners
                      .filter((l) => l.table === 'messages' && (l.event === '*' || l.event === ev))
                      .forEach((l) => l.cb({ eventType: ev, new: ev === 'DELETE' ? {} : row, old: row }));
                  }
                },
                (err) => {
                  console.warn('messages listener error:', err.message);
                },
              );
              ch.unsubs.push(unsub);
            } else {
              void listAccessibleRooms().then((rooms) => {
                rooms.forEach((r) => ensureMessageNotificationListener(String(r.id)));
              });
              for (const q of [
                query(collection(db, 'rooms'), where('is_public', '==', true), limit(50)),
                query(collection(db, 'rooms'), where('dm_participant_a', '==', uid), limit(50)),
                query(collection(db, 'rooms'), where('dm_participant_b', '==', uid), limit(50)),
              ]) {
                const unsub = onSnapshot(
                  q,
                  (snap) => {
                    snap.docs.forEach((d) => ensureMessageNotificationListener(d.id));
                  },
                  () => {},
                );
                ch.unsubs.push(unsub);
              }
            }
          }

          if (subscribedTables.has('friends')) {
            for (const field of ['requester_id', 'addressee_id'] as const) {
              let initialized = false;
              const unsub = onSnapshot(
                query(collection(db, 'friends'), where(field, '==', uid), limit(100)),
                (snap) => {
                  if (!initialized) {
                    initialized = true;
                    return;
                  }
                  for (const change of snap.docChanges()) {
                    const row = normalizeDocData(change.doc.id, change.doc.data());
                    const ev =
                      change.type === 'added' ? 'INSERT' : change.type === 'modified' ? 'UPDATE' : 'DELETE';
                    ch.pgListeners
                      .filter((l) => l.table === 'friends' && (l.event === '*' || l.event === ev))
                      .forEach((l) => l.cb({ eventType: ev, new: ev === 'DELETE' ? {} : row, old: row }));
                  }
                },
                () => {},
              );
              ch.unsubs.push(unsub);
            }
          }

          if (subscribedTables.has('room_invites')) {
            let initialized = false;
            const unsub = onSnapshot(
              query(collection(db, 'room_invites'), where('invitee_id', '==', uid), limit(50)),
              (snap) => {
                if (!initialized) {
                  initialized = true;
                  return;
                }
                for (const change of snap.docChanges()) {
                  const row = normalizeDocData(change.doc.id, change.doc.data());
                  const ev =
                    change.type === 'added' ? 'INSERT' : change.type === 'modified' ? 'UPDATE' : 'DELETE';
                  ch.pgListeners
                    .filter((l) => l.table === 'room_invites' && (l.event === '*' || l.event === ev))
                    .forEach((l) => l.cb({ eventType: ev, new: ev === 'DELETE' ? {} : row, old: row }));
                }
              },
              () => {},
            );
            ch.unsubs.push(unsub);
          }

          if (subscribedTables.has('admin_abuse_events')) {
            let initialized = false;
            const unsub = onSnapshot(
              query(collection(db, 'admin_abuse_events'), limit(50)),
              (snap) => {
                if (!initialized) {
                  initialized = true;
                  return;
                }
                for (const change of snap.docChanges()) {
                  const row = normalizeDocData(change.doc.id, change.doc.data());
                  const ev =
                    change.type === 'added' ? 'INSERT' : change.type === 'modified' ? 'UPDATE' : 'DELETE';
                  ch.pgListeners
                    .filter((l) => l.table === 'admin_abuse_events')
                    .forEach((l) => l.cb({ eventType: ev, new: ev === 'DELETE' ? {} : row, old: row }));
                }
              },
              () => {},
            );
            ch.unsubs.push(unsub);
          }

          if (subscribedTables.has('admin_abuse_broadcasts')) {
            let initialized = false;
            const unsub = onSnapshot(
              query(collection(db, 'admin_abuse_broadcasts'), limit(25)),
              (snap) => {
                if (!initialized) {
                  initialized = true;
                  return;
                }
                for (const change of snap.docChanges()) {
                  const row = mapBroadcastRow(change.doc.id, change.doc.data());
                  const ev =
                    change.type === 'added' ? 'INSERT' : change.type === 'modified' ? 'UPDATE' : 'DELETE';
                  ch.pgListeners
                    .filter((l) => l.table === 'admin_abuse_broadcasts')
                    .forEach((l) => l.cb({ eventType: ev, new: ev === 'DELETE' ? {} : row, old: row }));
                }
              },
              () => {},
            );
            ch.unsubs.push(unsub);
          }

          if (subscribedTables.has('dope_gifts')) {
            let initialized = false;
            const unsub = onSnapshot(
              query(collection(db, 'dope_gifts'), where('recipient_id', '==', uid), limit(50)),
              (snap) => {
                if (!initialized) {
                  initialized = true;
                  return;
                }
                for (const change of snap.docChanges()) {
                  if (change.type !== 'added') continue;
                  const row = normalizeDocData(change.doc.id, change.doc.data());
                  ch.pgListeners
                    .filter((l) => l.table === 'dope_gifts')
                    .forEach((l) => l.cb({ eventType: 'INSERT', new: row, old: {} }));
                }
              },
              () => {},
            );
            ch.unsubs.push(unsub);
          }

          if (ch.presenceListeners.length > 0) {
            const prevKeys = new Set(Object.keys(presenceByChannel.get(name) ?? {}));
            const unsub = onSnapshot(
              query(
                collection(db, 'voice_presence', safeName, 'participants'),
                where('channel_id', '==', safeName),
                limit(100),
              ),
              (snap) => {
                const now = Date.now();
                const nextState: Record<string, Record<string, unknown>[]> = {};
                snap.docs.forEach((d) => {
                  const raw = d.data();
                  const updatedMs = toTimestampMs(raw.updated_at);
                  if (updatedMs > 0 && now - updatedMs > PRESENCE_STALE_MS && d.id !== uid) {
                    return;
                  }
                  const key = String(raw.user_id || d.id);
                  nextState[key] = [mapPresenceDocToClient(raw)];
                });
                const oldKeys = new Set(prevKeys);
                prevKeys.clear();
                Object.keys(nextState).forEach((k) => prevKeys.add(k));
                presenceByChannel.set(name, nextState);

                oldKeys.forEach((oldKey) => {
                  if (!nextState[oldKey]) {
                    ch.presenceListeners
                      .filter((l) => l.event === 'leave')
                      .forEach((l) => l.cb({ key: oldKey }));
                  }
                });
                ch.presenceListeners
                  .filter((l) => l.event === 'sync')
                  .forEach((l) => l.cb());
              },
              (err) => {
                console.warn(`Presence listener error [${name}]:`, err.message);
              },
            );
            ch.unsubs.push(unsub);
          }

          if (name.startsWith('voice-signal-') && ch.broadcastListeners.length > 0) {
            const unsub = onSnapshot(
              query(
                collection(db, 'voice_signals', safeName, 'messages'),
                where('to', '==', uid),
                limit(50),
              ),
              (snap) => {
                const now = Date.now();
                for (const change of snap.docChanges()) {
                  if (change.type !== 'added') continue;
                  const data = change.doc.data();
                  const createdMs = toTimestampMs(data.created_at);
                  const docRef = change.doc.ref;
                  if (createdMs > 0 && now - createdMs > SIGNAL_MAX_AGE_MS) {
                    void deleteDoc(docRef).catch(() => {});
                    continue;
                  }
                  const rawPayload = (data.payload as { raw?: unknown } | undefined)?.raw ?? data.payload;
                  ch.broadcastListeners
                    .filter((l) => l.event === 'signal' || l.event === '*')
                    .forEach((l) => l.cb({ event: 'signal', payload: rawPayload }));
                  void deleteDoc(docRef).catch(() => {});
                }
              },
              (err) => {
                console.warn(`Voice signal listener error [${name}]:`, err.message);
              },
            );
            ch.unsubs.push(unsub);
          }

          if (name === `incoming-calls-${uid}` && ch.broadcastListeners.length > 0) {
            const unsub = onSnapshot(
              query(collection(db, 'call_rings'), where('to', '==', uid), limit(25)),
              (snap) => {
                const now = Date.now();
                for (const change of snap.docChanges()) {
                  if (change.type !== 'added') continue;
                  const data = change.doc.data();
                  const createdMs = toTimestampMs(data.created_at);
                  const docRef = change.doc.ref;
                  if (createdMs > 0 && now - createdMs > RING_MAX_AGE_MS) {
                    void deleteDoc(docRef).catch(() => {});
                    continue;
                  }
                  const rawPayload = (data.payload as { raw?: unknown } | undefined)?.raw ?? data.payload;
                  ch.broadcastListeners
                    .filter((l) => l.event === 'signal' || l.event === '*')
                    .forEach((l) => l.cb({ event: 'signal', payload: rawPayload }));
                  void deleteDoc(docRef).catch(() => {});
                }
              },
              (err) => {
                console.warn('Call ring listener error:', err.message);
              },
            );
            ch.unsubs.push(unsub);
          }
        }

        if (cb) queueMicrotask(() => cb('SUBSCRIBED'));
        return ch;
      },
      async unsubscribe() {
        await ch.untrack();
        ch.unsubs.forEach((u) => u());
        ch.unsubs = [];
        channels.delete(ch);
        return 'ok';
      },
      async send(msg) {
        const uid = auth.currentUser?.uid;
        const payload = msg.payload as Record<string, unknown> | undefined;

        if (uid && name.startsWith('voice-signal-') && payload && typeof payload.to === 'string') {
          const sigId = makeDocId('sig');
          await setDoc(doc(db, 'voice_signals', safeName, 'messages', sigId), {
            id: sigId,
            channel_id: safeName,
            from: uid,
            to: String(payload.to),
            type: String(payload.type || 'signal').slice(0, 40),
            payload: { raw: JSON.parse(JSON.stringify(payload)) },
            created_at: serverTimestamp(),
          }).catch((err) => {
            console.warn('Voice signal write failed:', err instanceof Error ? err.message : String(err));
          });
          return 'ok';
        }

        if (uid && name.startsWith('incoming-calls-') && payload) {
          const toId = name.slice('incoming-calls-'.length);
          const rawType = String(payload.type || 'ring');
          const allowedTypes = new Set(['ring', 'accept', 'reject', 'dnd', 'cancel', 'end']);
          const safeType = allowedTypes.has(rawType) ? rawType : 'reject';
          const ringId = makeDocId('ring');
          await setDoc(doc(db, 'call_rings', ringId), {
            id: ringId,
            from: uid,
            to: toId,
            room_id: sanitizeId(String(payload.roomId || GENERAL_ROOM_ID)),
            type: safeType,
            payload: { raw: JSON.parse(JSON.stringify(payload)) },
            created_at: serverTimestamp(),
          }).catch((err) => {
            console.warn('Call ring write failed:', err instanceof Error ? err.message : String(err));
          });
          return 'ok';
        }

        emitBroadcast(name, msg.event, msg.payload, broadcastSelf ? undefined : ch);
        return 'ok';
      },
      async track(meta) {
        ch.lastPresenceMeta = { ...meta };
        await writePresenceDoc(meta);
        if (ch.heartbeatTimer !== null) window.clearInterval(ch.heartbeatTimer);
        ch.heartbeatTimer = window.setInterval(() => {
          if (ch.lastPresenceMeta) {
            void writePresenceDoc(ch.lastPresenceMeta);
          }
        }, PRESENCE_HEARTBEAT_MS);
        return 'ok';
      },
      async untrack() {
        if (ch.heartbeatTimer !== null) {
          window.clearInterval(ch.heartbeatTimer);
          ch.heartbeatTimer = null;
        }
        if (ch.lastPresenceMeta) {
          ch.lastPresenceMeta = null;
          await deletePresenceDoc();
        }
        return 'ok';
      },
      presenceState() {
        return { ...(presenceByChannel.get(name) ?? {}) };
      },
    };
    return ch;
  };

  if (typeof window !== 'undefined') {
    const cleanupPresenceOnUnload = () => {
      const uid = auth.currentUser?.uid;
      if (!uid) return;
      channels.forEach((ch) => {
        if (ch.lastPresenceMeta) {
          const safe = sanitizeId(ch.name);
          void deleteDoc(doc(db, 'voice_presence', safe, 'participants', uid)).catch(() => {});
        }
      });
    };
    window.addEventListener('beforeunload', cleanupPresenceOnUnload);
    window.addEventListener('pagehide', cleanupPresenceOnUnload);
  }

  const removeChannel = (ch: FirebaseChannel) => {
    void ch.unsubscribe();
    return Promise.resolve('ok');
  };

  const client = {
    auth: authApi,
    from: (table: string) => makeQueryBuilder(table),
    rpc,
    storage: storageApi,
    channel,
    removeChannel,
  } as unknown as SupabaseClient;

  return {
    client,
    signInWithGoogle,
    signInById: async () => {
      throw new Error('Please use Continue with Google to sign in.');
    },
    signInVerifiedOwner: async () => {
      throw new Error('Please sign in with your owner Google account.');
    },
    claimOwnerPassword: async () => {
      throw new Error('Owner access is linked automatically to your verified Google account.');
    },
    reset: () => {
      presenceByChannel.clear();
      roomCache.clear();
      joinedPrivateRoomIds.clear();
      cleanupAllMessageListeners();
    },
  };
}
