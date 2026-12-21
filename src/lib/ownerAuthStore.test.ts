import { describe, it, afterEach } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import {
  DEFAULT_OWNER_SCRYPT_HASH,
  createOwnerAuthStore,
  hashOwnerPasscode,
  isValidScryptHashFormat,
  verifyScryptHash,
} from './ownerAuthStore';

const tempDirs: string[] = [];

function makeTempStorePath(): string {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'owner-auth-test-'));
  tempDirs.push(dir);
  return path.join(dir, 'owner-auth.json');
}

afterEach(() => {
  while (tempDirs.length > 0) {
    const dir = tempDirs.pop();
    if (dir && fs.existsSync(dir)) {
      fs.rmSync(dir, { recursive: true, force: true });
    }
  }
});

describe('ownerAuthStore', () => {
  it('ships a valid default scrypt hash so owner login works immediately without claiming', () => {
    assert.equal(isValidScryptHashFormat(DEFAULT_OWNER_SCRYPT_HASH), true);
    const store = createOwnerAuthStore({
      storeFilePath: makeTempStorePath(),
      getEnvPasscode: () => '',
    });

    assert.deepEqual(store.getStatus(), { envConfigured: false, claimed: true });
    assert.deepEqual(store.verifyPassword('wrong-pass'), { ok: false, reason: 'invalid' });
    const claimRes = store.claimPassword('another-pass');
    assert.equal(claimRes.ok, false);
    if (!claimRes.ok) {
      assert.equal(claimRes.reason, 'already_configured');
    }
  });

  it('persists changed owner password across server store reloads', () => {
    const storeFilePath = makeTempStorePath();
    const initialPass = 'InitialFixture#9';
    const updatedPass = 'UpdatedFixture#2';

    const store1 = createOwnerAuthStore({
      storeFilePath,
      defaultHash: hashOwnerPasscode(initialPass),
      getEnvPasscode: () => '',
    });
    assert.deepEqual(store1.verifyPassword(initialPass), { ok: true });

    const changeRes = store1.changePassword(updatedPass);
    assert.deepEqual(changeRes, { ok: true });
    assert.deepEqual(store1.verifyPassword(initialPass), { ok: false, reason: 'invalid' });
    assert.deepEqual(store1.verifyPassword(updatedPass), { ok: true });

    // Simulate server restart by instantiating a fresh store reading the same file
    const store2 = createOwnerAuthStore({
      storeFilePath,
      defaultHash: hashOwnerPasscode(initialPass),
      getEnvPasscode: () => '',
    });
    assert.deepEqual(store2.verifyPassword(initialPass), { ok: false, reason: 'invalid' });
    assert.deepEqual(store2.verifyPassword(updatedPass), { ok: true });
  });

  it('lets env OWNER_PASSCODE override persisted hash and blocks client password mutation', () => {
    const storeFilePath = makeTempStorePath();
    let envSecret = 'EnvOverride#77';
    const store = createOwnerAuthStore({
      storeFilePath,
      getEnvPasscode: () => envSecret,
    });

    assert.deepEqual(store.getStatus(), { envConfigured: true, claimed: true });
    assert.deepEqual(store.verifyPassword(envSecret), { ok: true });
    assert.deepEqual(store.verifyPassword('wrong'), { ok: false, reason: 'invalid' });

    const changeRes = store.changePassword('AttemptedChange#1');
    assert.equal(changeRes.ok, false);
    if (!changeRes.ok) {
      assert.equal(changeRes.reason, 'env_managed');
    }

    envSecret = '';
    assert.deepEqual(store.getStatus(), { envConfigured: false, claimed: true });
  });

  it('supports unclaimed bootstrap mode when defaultHash is explicitly null', () => {
    const storeFilePath = makeTempStorePath();
    const store = createOwnerAuthStore({
      storeFilePath,
      defaultHash: null,
      getEnvPasscode: () => '',
    });

    assert.deepEqual(store.getStatus(), { envConfigured: false, claimed: false });
    assert.deepEqual(store.verifyPassword('anything'), { ok: false, reason: 'unclaimed' });

    const tooShort = store.claimPassword('123');
    assert.equal(tooShort.ok, false);

    assert.deepEqual(store.claimPassword('Bootstrapped#1'), { ok: true });
    assert.deepEqual(store.verifyPassword('Bootstrapped#1'), { ok: true });
    assert.equal(verifyScryptHash('Bootstrapped#1', JSON.parse(fs.readFileSync(storeFilePath, 'utf8')).hash), true);
  });
});
