import type { Session, SupabaseClient } from '@supabase/supabase-js';
import type { LocalSupabaseBundle } from './localSupabase';
import {
  clearLegacyDeviceSessions,
  readDeviceSessionToken,
  writeDeviceSessionToken,
} from './deviceSession';

interface SerializedFilter {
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
  cb: () => void;
}

interface RemoteChannel {
  name: string;
  presenceKey: string;
  lastPresenceMeta: Record<string, unknown> | null;
  pgListeners: PgListener[];
  broadcastListeners: BroadcastListener[];
  presenceListeners: PresenceListener[];
  on: (
    type: 'postgres_changes' | 'broadcast' | 'presence',
    filterOpts: Record<string, unknown>,
    cb: (...args: any[]) => void,
  ) => RemoteChannel;
  subscribe: (cb?: (status: string) => void) => RemoteChannel;
  unsubscribe: () => Promise<'ok'>;
  send: (msg: { type: 'broadcast'; event: string; payload: unknown }) => Promise<'ok'>;
  track: (meta: Record<string, unknown>) => Promise<'ok'>;
  untrack: () => Promise<'ok'>;
  presenceState: () => Record<string, Record<string, unknown>[]>;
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

export function createRemoteLiveSupabase(): LocalSupabaseBundle {
  const authListeners = new Set<(event: string, session: Session | null) => void>();
  const channels = new Set<RemoteChannel>();
  const presenceByChannel = new Map<string, Record<string, Record<string, unknown>[]>>();
  const uploadedPublicUrls = new Map<string, string>();

  const getLocalStorage = () => {
    if (typeof window === 'undefined') return null;
    try {
      return window.localStorage;
    } catch {
      return null;
    }
  };

  const getSessionStorage = () => {
    if (typeof window === 'undefined') return null;
    try {
      return window.sessionStorage;
    } catch {
      return null;
    }
  };

  // Clear legacy pre-fix keys so old shared sessions can never auto-sign into Rohan's account
  clearLegacyDeviceSessions(getLocalStorage(), getSessionStorage());

  // Restore ONLY this device's own explicit session token (null on a fresh device/browser)
  let inMemoryToken: string | null = readDeviceSessionToken(getLocalStorage());

  const readToken = (): string | null => inMemoryToken;

  const writeToken = (token: string | null) => {
    inMemoryToken = token ? token.trim() : null;
    writeDeviceSessionToken(getLocalStorage(), inMemoryToken);
  };

  // --- Shared WebSocket Connection (live cross-device push) ---
  let ws: WebSocket | null = null;
  let wsAuthenticated = false;
  let wsReconnectTimer: number | null = null;
  let wsBackoffMs = 400;
  let wsHadDisconnect = false;
  const wsPendingQueue: Record<string, unknown>[] = [];
  const MAX_WS_QUEUE = 100;

  const sendWs = (payload: Record<string, unknown>) => {
    if (ws && ws.readyState === WebSocket.OPEN && (payload.type === 'auth' || wsAuthenticated)) {
      ws.send(JSON.stringify(payload));
      return;
    }
    if (payload.type === 'broadcast' || payload.type === 'presence_query' || payload.type === 'presence_track') {
      if (wsPendingQueue.length >= MAX_WS_QUEUE) {
        wsPendingQueue.shift();
      }
      wsPendingQueue.push(payload);
    }
  };

  const syncWsAuth = () => {
    wsAuthenticated = false;
    const token = readToken();
    if (ws && ws.readyState === WebSocket.OPEN) {
      ws.send(JSON.stringify({ type: 'auth', token }));
    }
  };

  const ensureWsConnected = () => {
    if (typeof window === 'undefined' || typeof WebSocket === 'undefined') return;
    if (ws && (ws.readyState === WebSocket.OPEN || ws.readyState === WebSocket.CONNECTING)) {
      return;
    }
    const proto = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
    const url = `${proto}//${window.location.host}/ws/live`;
    try {
      const socket = new WebSocket(url);
      ws = socket;

      socket.onopen = () => {
        wsBackoffMs = 400;
        syncWsAuth();
      };

      socket.onmessage = (event) => {
        let msg: Record<string, unknown> | null = null;
        try {
          msg = JSON.parse(String(event.data)) as Record<string, unknown>;
        } catch {
          return;
        }
        if (!msg || typeof msg.type !== 'string') return;

        if (msg.type === 'auth_ok' && msg.userId) {
          wsAuthenticated = true;
          channels.forEach((ch) => {
            if (ch.lastPresenceMeta) {
              sendWs({
                type: 'presence_track',
                channel: ch.name,
                presenceKey: ch.presenceKey,
                meta: ch.lastPresenceMeta,
              });
            } else {
              sendWs({ type: 'presence_query', channel: ch.name });
            }
          });
          if (wsPendingQueue.length > 0) {
            const queued = wsPendingQueue.splice(0, wsPendingQueue.length);
            for (const item of queued) {
              sendWs(item);
            }
          }
          if (wsHadDisconnect) {
            wsHadDisconnect = false;
            window.dispatchEvent(new CustomEvent('live-ws-reconnected'));
          }
          return;
        }

        if (msg.type === 'pg_change') {
          const table = String(msg.table || '');
          const eventType = String(msg.eventType || 'UPDATE') as 'INSERT' | 'UPDATE' | 'DELETE';
          const newRow = (msg.newRow as Record<string, unknown>) || {};
          const oldRow = (msg.oldRow as Record<string, unknown>) || {};
          const targetRow = eventType === 'DELETE' ? oldRow : newRow;

          channels.forEach((ch) => {
            ch.pgListeners.forEach((l) => {
              if (l.table !== table) return;
              if (l.event !== '*' && l.event !== eventType) return;
              if (!matchesRealtimeFilter(targetRow, l.filter)) return;
              l.cb({ eventType, new: newRow, old: oldRow });
            });
          });
          return;
        }

        if (msg.type === 'broadcast') {
          const channelName = String(msg.channel || '');
          const eventName = String(msg.event || '');
          channels.forEach((ch) => {
            if (ch.name !== channelName) return;
            ch.broadcastListeners.forEach((l) => {
              if (l.event === eventName || l.event === '*') {
                l.cb({ event: eventName, payload: msg!.payload });
              }
            });
          });
          return;
        }

        if (msg.type === 'presence_sync') {
          const channelName = String(msg.channel || '');
          const state =
            (msg.state as Record<string, Record<string, unknown>[]>) || {};
          presenceByChannel.set(channelName, state);
          channels.forEach((ch) => {
            if (ch.name !== channelName) return;
            if (ch.lastPresenceMeta && !state[ch.presenceKey] && wsAuthenticated) {
              sendWs({
                type: 'presence_track',
                channel: ch.name,
                presenceKey: ch.presenceKey,
                meta: ch.lastPresenceMeta,
              });
            }
            ch.presenceListeners
              .filter((l) => l.event === 'sync')
              .forEach((l) => l.cb());
          });
        }
      };

      socket.onclose = () => {
        wsAuthenticated = false;
        wsHadDisconnect = true;
        if (ws === socket) ws = null;
        if (wsReconnectTimer !== null) {
          window.clearTimeout(wsReconnectTimer);
        }
        const delay = wsBackoffMs;
        wsBackoffMs = Math.min(3500, Math.round(wsBackoffMs * 1.5));
        wsReconnectTimer = window.setTimeout(() => {
          wsReconnectTimer = null;
          ensureWsConnected();
        }, delay);
      };
    } catch {
      // Ignore connection setup failures and retry on demand
    }
  };

  if (typeof window !== 'undefined') {
    ensureWsConnected();
  }

  const notifyAuth = (event: string, session: Session | null) => {
    syncWsAuth();
    authListeners.forEach((cb) => {
      try {
        cb(event, session);
      } catch (err) {
        console.error('Auth listener error:', err);
      }
    });
  };

  const apiFetch = async <T = any>(path: string, init?: RequestInit): Promise<T> => {
    const token = readToken();
    const headers: Record<string, string> = {
      'Content-Type': 'application/json',
      ...(init?.headers as Record<string, string> | undefined),
    };
    if (token) {
      headers['Authorization'] = `Bearer ${token}`;
    }
    const res = await fetch(path, { ...init, headers });
    const json = (await res.json().catch(() => ({}))) as T;
    if (!res.ok && json && typeof json === 'object' && 'error' in json) {
      return json;
    }
    return json;
  };

  const makeQueryBuilder = (table: string) => {
    let op: 'select' | 'insert' | 'update' | 'upsert' | 'delete' = 'select';
    let selectClause = '*';
    let payload: unknown = null;
    let upsertOpts: { onConflict?: string; ignoreDuplicates?: boolean } = {};
    const filters: SerializedFilter[] = [];
    const orders: Array<{ col: string; ascending: boolean }> = [];
    let limitCount: number | null = null;
    let expectSingle = false;
    let expectMaybeSingle = false;
    let cachedPromise: Promise<{ data: any; error: any }> | null = null;

    const execute = async (): Promise<{ data: any; error: any }> => {
      const res = await apiFetch<{ data?: any; error?: { message: string; code?: string } | null }>(
        '/api/live/query',
        {
          method: 'POST',
          body: JSON.stringify({
            table,
            op,
            selectClause,
            payload,
            upsertOpts,
            filters,
            orders,
            limitCount,
            expectSingle,
            expectMaybeSingle,
          }),
        },
      );
      return {
        data: res?.data ?? null,
        error: res?.error ?? null,
      };
    };

    const getPromise = () => {
      if (!cachedPromise) cachedPromise = execute();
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
      upsert(data: unknown, opts?: { onConflict?: string; ignoreDuplicates?: boolean }) {
        op = 'upsert';
        payload = data;
        upsertOpts = opts || {};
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

  const rpc = async (fn: string, params: Record<string, any> = {}) => {
    const res = await apiFetch<{ data?: any; error?: { message: string } | null }>('/api/live/rpc', {
      method: 'POST',
      body: JSON.stringify({ fn, params }),
    });
    return {
      data: res?.data ?? null,
      error: res?.error ?? null,
    };
  };

  const signInById = async (loginId: string) => {
    const res = await apiFetch<{ session?: Session; user?: Session['user']; error?: string }>(
      '/api/live/auth/signin-by-id',
      {
        method: 'POST',
        body: JSON.stringify({ loginId }),
      },
    );
    if (res.error || !res.session) {
      throw new Error(res.error || 'Invalid login ID');
    }
    writeToken(res.session.access_token);
    ensureWsConnected();
    notifyAuth('SIGNED_IN', res.session);
    return { session: res.session, user: res.user! };
  };

  const signInVerifiedOwner = async (ownerToken?: string) => {
    const res = await apiFetch<{ session?: Session; user?: Session['user']; error?: string }>(
      '/api/live/auth/owner-signin',
      {
        method: 'POST',
        body: JSON.stringify({ ownerToken: ownerToken || '' }),
      },
    );
    if (res.error || !res.session) {
      throw new Error(res.error || 'Owner authentication failed');
    }
    writeToken(res.session.access_token);
    ensureWsConnected();
    notifyAuth('SIGNED_IN', res.session);
    return { session: res.session, user: res.user! };
  };

  const claimOwnerPassword = async (_password: string) => {
    throw new Error('Use owner claim endpoint');
  };

  const auth = {
    async getSession() {
      const token = readToken();
      if (!token) {
        return { data: { session: null }, error: null };
      }
      try {
        const res = await fetch('/api/live/auth/session', {
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${token}`,
          },
        });
        if (!res.ok) {
          if (res.status === 401 || res.status === 403) {
            writeToken(null);
            syncWsAuth();
          }
          return { data: { session: null }, error: null };
        }
        const json = (await res.json().catch(() => ({}))) as {
          data?: { session: Session | null };
          error: null;
        };
        const session = json?.data?.session ?? null;
        if (!session) {
          writeToken(null);
          syncWsAuth();
        } else {
          ensureWsConnected();
        }
        return { data: { session }, error: null };
      } catch {
        // Transient network hiccup — don't wipe the user's saved device token
        return { data: { session: null }, error: null };
      }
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
      const email = args.email.trim().toLowerCase();
      const rawUsername = (args.options?.data?.username || email.split('@')[0]).trim();
      const res = await apiFetch<{
        data?: { user: Session['user'] | null; session: Session | null };
        error?: { message: string } | null;
      }>('/api/live/auth/signup', {
        method: 'POST',
        body: JSON.stringify({ username: rawUsername, password: args.password }),
      });
      if (res.error || !res.data?.session) {
        return {
          data: { user: null, session: null },
          error: new Error(res.error?.message || 'Sign up failed'),
        };
      }
      writeToken(res.data.session.access_token);
      ensureWsConnected();
      notifyAuth('SIGNED_IN', res.data.session);
      return { data: res.data, error: null };
    },
    async signInWithPassword(args: { email: string; password: string }) {
      const res = await apiFetch<{
        data?: { user: Session['user'] | null; session: Session | null };
        error?: { message: string } | null;
      }>('/api/live/auth/signin', {
        method: 'POST',
        body: JSON.stringify({ email: args.email, password: args.password }),
      });
      if (res.error || !res.data?.session) {
        return {
          data: { user: null, session: null },
          error: new Error(res.error?.message || 'Invalid login credentials'),
        };
      }
      writeToken(res.data.session.access_token);
      ensureWsConnected();
      notifyAuth('SIGNED_IN', res.data.session);
      return { data: res.data, error: null };
    },
    async setSession(tokens: { access_token: string; refresh_token: string }) {
      writeToken(tokens.access_token);
      const { data } = await auth.getSession();
      if (!data.session) {
        return { data: { user: null, session: null }, error: new Error('Invalid session') };
      }
      notifyAuth('SIGNED_IN', data.session);
      return { data: { user: data.session.user, session: data.session }, error: null };
    },
    async signOut() {
      const token = readToken();
      if (token) {
        await apiFetch('/api/live/auth/signout', { method: 'POST' }).catch(() => {});
      }
      writeToken(null);
      notifyAuth('SIGNED_OUT', null);
      return { error: null };
    },
    async updateUser(attrs: { password?: string }) {
      if (!attrs.password) {
        return { data: { user: null }, error: null };
      }
      const res = await apiFetch<{
        data?: { user: Session['user'] | null };
        error?: { message: string } | null;
      }>('/api/live/auth/update-password', {
        method: 'POST',
        body: JSON.stringify({ password: attrs.password }),
      });
      if (res.error) {
        return { data: { user: null }, error: new Error(res.error.message) };
      }
      return { data: { user: res.data?.user ?? null }, error: null };
    },
  };

  const storageApi = {
    from(bucket: string) {
      return {
        async upload(filePath: string, file: Blob) {
          try {
            const bytesBase64 = await blobToBase64(file);
            const res = await apiFetch<{
              data?: { path: string; publicUrl: string };
              error?: string;
            }>('/api/live/upload', {
              method: 'POST',
              body: JSON.stringify({
                bucket,
                path: filePath,
                bytesBase64,
                mimeType: file.type || 'application/octet-stream',
              }),
            });
            if (res.error || !res.data) {
              return { data: null, error: { message: res.error || 'Upload failed' } };
            }
            uploadedPublicUrls.set(`${bucket}::${filePath}`, res.data.publicUrl);
            uploadedPublicUrls.set(`${bucket}::${res.data.path}`, res.data.publicUrl);
            return { data: { path: res.data.path }, error: null };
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

  const channel = (name: string, opts?: { config?: { broadcast?: { self?: boolean }; presence?: { key?: string } } }): RemoteChannel => {
    const presenceKey = opts?.config?.presence?.key || 'user';
    const broadcastSelf = opts?.config?.broadcast?.self === true;
    const ch: RemoteChannel = {
      name,
      presenceKey,
      lastPresenceMeta: null,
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
        ensureWsConnected();
        sendWs({ type: 'presence_query', channel: name });
        if (cb) queueMicrotask(() => cb('SUBSCRIBED'));
        return ch;
      },
      async unsubscribe() {
        await ch.untrack();
        channels.delete(ch);
        return 'ok';
      },
      async send(msg) {
        ensureWsConnected();
        sendWs({
          type: 'broadcast',
          channel: name,
          event: msg.event,
          payload: msg.payload,
        });
        channels.forEach((other) => {
          if (other.name !== name) return;
          if (other === ch && !broadcastSelf) return;
          other.broadcastListeners.forEach((l) => {
            if (l.event === msg.event || l.event === '*') {
              queueMicrotask(() => l.cb({ event: msg.event, payload: msg.payload }));
            }
          });
        });
        return 'ok';
      },
      async track(meta) {
        ch.lastPresenceMeta = { ...meta };
        ensureWsConnected();
        sendWs({
          type: 'presence_track',
          channel: name,
          presenceKey,
          meta: ch.lastPresenceMeta,
        });
        return 'ok';
      },
      async untrack() {
        if (ch.lastPresenceMeta) {
          ch.lastPresenceMeta = null;
          sendWs({ type: 'presence_untrack', channel: name });
        }
        return 'ok';
      },
      presenceState() {
        return { ...(presenceByChannel.get(name) ?? {}) };
      },
    };
    return ch;
  };

  const removeChannel = (ch: RemoteChannel) => {
    void ch.unsubscribe();
    return Promise.resolve('ok');
  };

  const client = {
    auth,
    from: (table: string) => makeQueryBuilder(table),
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
      writeToken(null);
      presenceByChannel.clear();
    },
  };
}
