import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';

/**
 * One-way salted scrypt digest for the initial owner password so fresh server
 * starts accept the configured owner password immediately without storing
 * plaintext credentials in source code or client bundles.
 */
export const DEFAULT_OWNER_SCRYPT_HASH =
  '7894c5efa11c8d089c10c4709a0b5263:35e804c37f2c8faacb2fcf219790ac42242cb0b294c1d48d5decc8b6bd501512ae04cc7540aa6887c17890f56699f6c228c12da7b21af6b46a159685a56ff90c';

const SCRYPT_HASH_RE = /^[a-f0-9]{32}:[a-f0-9]{128}$/;

export function isValidScryptHashFormat(stored: unknown): stored is string {
  return typeof stored === 'string' && SCRYPT_HASH_RE.test(stored);
}

export function hashOwnerPasscode(passcode: string): string {
  const salt = crypto.randomBytes(16).toString('hex');
  const derived = crypto.scryptSync(passcode, salt, 64).toString('hex');
  return `${salt}:${derived}`;
}

export function verifyScryptHash(passcode: string, stored: string): boolean {
  if (!isValidScryptHashFormat(stored)) return false;
  const [salt, expectedHex] = stored.split(':');
  try {
    const derived = crypto.scryptSync(passcode, salt, 64);
    const expected = Buffer.from(expectedHex, 'hex');
    if (derived.length !== expected.length) return false;
    return crypto.timingSafeEqual(derived, expected);
  } catch {
    return false;
  }
}

export function verifyTimingSafeString(candidate: string, expected: string): boolean {
  const a = crypto.createHash('sha256').update(candidate).digest();
  const b = crypto.createHash('sha256').update(expected).digest();
  return crypto.timingSafeEqual(a, b);
}

export interface OwnerAuthStoreOptions {
  storeFilePath?: string;
  defaultHash?: string | null;
  getEnvPasscode?: () => string;
}

export interface OwnerAuthStore {
  getStatus: () => { envConfigured: boolean; claimed: boolean };
  verifyPassword: (password: string) => { ok: true } | { ok: false; reason: 'invalid' | 'unclaimed' };
  claimPassword: (
    password: string,
  ) => { ok: true } | { ok: false; reason: 'already_configured' | 'invalid_length'; error: string };
  changePassword: (
    newPassword: string,
  ) => { ok: true } | { ok: false; reason: 'env_managed' | 'invalid_length'; error: string };
}

function loadPersistedHash(filePath: string): string | null {
  try {
    if (!fs.existsSync(filePath)) return null;
    const raw = fs.readFileSync(filePath, 'utf8');
    const parsed = JSON.parse(raw) as { hash?: unknown } | null;
    if (parsed && isValidScryptHashFormat(parsed.hash)) {
      return parsed.hash;
    }
    return null;
  } catch {
    return null;
  }
}

function persistHashAtomically(filePath: string, hash: string): void {
  const resolved = path.resolve(filePath);
  const dir = path.dirname(resolved);
  fs.mkdirSync(dir, { recursive: true, mode: 0o700 });
  const tempPath = path.join(dir, `.owner-auth-${process.pid}-${Date.now()}.tmp`);
  if (!tempPath.startsWith(dir + path.sep)) {
    throw new Error('Invalid owner auth storage path');
  }
  const payload = JSON.stringify({ hash, updatedAt: new Date().toISOString() }, null, 2);
  fs.writeFileSync(tempPath, payload, { encoding: 'utf8', mode: 0o600 });
  fs.renameSync(tempPath, resolved);
}

export function createOwnerAuthStore(options: OwnerAuthStoreOptions = {}): OwnerAuthStore {
  const storeFilePath = path.resolve(
    options.storeFilePath ?? path.resolve(process.cwd(), '.data', 'owner-auth.json'),
  );
  const defaultHash =
    options.defaultHash === undefined ? DEFAULT_OWNER_SCRYPT_HASH : options.defaultHash;
  const getEnvPasscode =
    options.getEnvPasscode ?? (() => (process.env.OWNER_PASSCODE || '').trim());

  let activeHash: string | null =
    loadPersistedHash(storeFilePath) ?? (isValidScryptHashFormat(defaultHash) ? defaultHash : null);

  return {
    getStatus() {
      const envConfigured = Boolean(getEnvPasscode());
      return {
        envConfigured,
        claimed: envConfigured || Boolean(activeHash),
      };
    },

    verifyPassword(password: string) {
      const envPasscode = getEnvPasscode();
      if (envPasscode) {
        return verifyTimingSafeString(password, envPasscode)
          ? { ok: true }
          : { ok: false, reason: 'invalid' };
      }
      if (!activeHash) {
        return { ok: false, reason: 'unclaimed' };
      }
      return verifyScryptHash(password, activeHash)
        ? { ok: true }
        : { ok: false, reason: 'invalid' };
    },

    claimPassword(password: string) {
      if (getEnvPasscode() || activeHash) {
        return {
          ok: false,
          reason: 'already_configured',
          error: 'Owner password is already configured.',
        };
      }
      if (password.length < 6 || password.length > 128) {
        return {
          ok: false,
          reason: 'invalid_length',
          error: 'Password must be between 6 and 128 characters.',
        };
      }
      const nextHash = hashOwnerPasscode(password);
      persistHashAtomically(storeFilePath, nextHash);
      activeHash = nextHash;
      return { ok: true };
    },

    changePassword(newPassword: string) {
      if (getEnvPasscode()) {
        return {
          ok: false,
          reason: 'env_managed',
          error: 'Owner password is managed by server environment configuration.',
        };
      }
      if (newPassword.length < 6 || newPassword.length > 128) {
        return {
          ok: false,
          reason: 'invalid_length',
          error: 'Password must be between 6 and 128 characters.',
        };
      }
      const nextHash = hashOwnerPasscode(newPassword);
      persistHashAtomically(storeFilePath, nextHash);
      activeHash = nextHash;
      return { ok: true };
    },
  };
}
