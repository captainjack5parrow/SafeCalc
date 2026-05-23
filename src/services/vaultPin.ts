import * as Crypto from 'expo-crypto';
import * as SecureStore from 'expo-secure-store';

import { APP_LOG_PREFIX } from '../constants/app';

const LOG = APP_LOG_PREFIX;

const MAIN_PIN_HASH_KEY = 'vault_main_pin_hash';
const MAIN_PIN_SALT_KEY = 'vault_main_pin_salt';
const MAIN_PIN_READY_KEY = 'vault_main_pin_ready_v1';

const DECOY_PIN_HASH_KEY = 'vault_decoy_pin_hash';
const DECOY_PIN_SALT_KEY = 'vault_decoy_pin_salt';
const DECOY_PIN_READY_KEY = 'vault_decoy_pin_ready_v1';

/** Legacy keys (migrated to main). */
const LEGACY_PIN_HASH_KEY = 'vault_pin_hash';
const LEGACY_PIN_SALT_KEY = 'vault_pin_salt';
const LEGACY_PIN_READY_KEY = 'vault_pin_ready_v1';

export type PinRole = 'main' | 'decoy';
export type PinVerifyResult = PinRole | null;

async function hashPin(pin: string, salt: string): Promise<string> {
  return Crypto.digestStringAsync(Crypto.CryptoDigestAlgorithm.SHA256, `${salt}:${pin}`);
}

async function getOrCreateSalt(saltKey: string): Promise<string> {
  let salt = await SecureStore.getItemAsync(saltKey);
  if (!salt) {
    salt = Crypto.randomUUID();
    await SecureStore.setItemAsync(saltKey, salt);
  }
  return salt;
}

async function clearRoleStorage(role: PinRole): Promise<void> {
  if (role === 'main') {
    await SecureStore.deleteItemAsync(MAIN_PIN_HASH_KEY);
    await SecureStore.deleteItemAsync(MAIN_PIN_SALT_KEY);
    await SecureStore.deleteItemAsync(MAIN_PIN_READY_KEY);
    return;
  }
  await SecureStore.deleteItemAsync(DECOY_PIN_HASH_KEY);
  await SecureStore.deleteItemAsync(DECOY_PIN_SALT_KEY);
  await SecureStore.deleteItemAsync(DECOY_PIN_READY_KEY);
}

async function isRolePinReady(role: PinRole): Promise<boolean> {
  const hashKey = role === 'main' ? MAIN_PIN_HASH_KEY : DECOY_PIN_HASH_KEY;
  const saltKey = role === 'main' ? MAIN_PIN_SALT_KEY : DECOY_PIN_SALT_KEY;
  const readyKey = role === 'main' ? MAIN_PIN_READY_KEY : DECOY_PIN_READY_KEY;

  const hash = await SecureStore.getItemAsync(hashKey);
  const salt = await SecureStore.getItemAsync(saltKey);
  const ready = await SecureStore.getItemAsync(readyKey);

  const valid =
    hash != null &&
    hash.length > 0 &&
    salt != null &&
    salt.length > 0 &&
    ready === '1';

  if (!valid && (hash || salt || ready != null)) {
    await clearRoleStorage(role);
    return false;
  }

  return valid;
}

/** Migrate pre-decoy PIN storage to main PIN keys. */
async function migrateLegacyMainPin(): Promise<void> {
  const legacyHash = await SecureStore.getItemAsync(LEGACY_PIN_HASH_KEY);
  if (!legacyHash) {
    return;
  }
  if (await isRolePinReady('main')) {
    await SecureStore.deleteItemAsync(LEGACY_PIN_HASH_KEY);
    await SecureStore.deleteItemAsync(LEGACY_PIN_SALT_KEY);
    await SecureStore.deleteItemAsync(LEGACY_PIN_READY_KEY);
    return;
  }
  const legacySalt = await SecureStore.getItemAsync(LEGACY_PIN_SALT_KEY);
  const legacyReady = await SecureStore.getItemAsync(LEGACY_PIN_READY_KEY);
  await SecureStore.setItemAsync(MAIN_PIN_HASH_KEY, legacyHash);
  if (legacySalt) {
    await SecureStore.setItemAsync(MAIN_PIN_SALT_KEY, legacySalt);
  }
  if (legacyReady) {
    await SecureStore.setItemAsync(MAIN_PIN_READY_KEY, legacyReady);
  } else {
    await SecureStore.setItemAsync(MAIN_PIN_READY_KEY, '1');
  }
  await SecureStore.deleteItemAsync(LEGACY_PIN_HASH_KEY);
  await SecureStore.deleteItemAsync(LEGACY_PIN_SALT_KEY);
  await SecureStore.deleteItemAsync(LEGACY_PIN_READY_KEY);
  console.log(`${LOG} Migrated legacy PIN → main PIN`);
}

export async function hasMainPin(): Promise<boolean> {
  try {
    await migrateLegacyMainPin();
    const valid = await isRolePinReady('main');
    console.log(`${LOG} hasMainPin=${valid}`);
    return valid;
  } catch (e) {
    console.log(`${LOG} hasMainPin error`, e);
    return false;
  }
}

export async function hasDecoyPin(): Promise<boolean> {
  try {
    const valid = await isRolePinReady('decoy');
    console.log(`${LOG} hasDecoyPin=${valid}`);
    return valid;
  } catch (e) {
    return false;
  }
}

/** Gate: main PIN required before using the app. */
export async function hasVaultPin(): Promise<boolean> {
  return hasMainPin();
}

export async function saveMainPin(pin: string): Promise<void> {
  const salt = await getOrCreateSalt(MAIN_PIN_SALT_KEY);
  const hash = await hashPin(pin, salt);
  await SecureStore.setItemAsync(MAIN_PIN_HASH_KEY, hash);
  await SecureStore.setItemAsync(MAIN_PIN_READY_KEY, '1');
  console.log(`${LOG} Main PIN saved`);
}

export async function saveDecoyPin(pin: string): Promise<void> {
  const salt = await getOrCreateSalt(DECOY_PIN_SALT_KEY);
  const hash = await hashPin(pin, salt);
  await SecureStore.setItemAsync(DECOY_PIN_HASH_KEY, hash);
  await SecureStore.setItemAsync(DECOY_PIN_READY_KEY, '1');
  console.log(`${LOG} Decoy PIN saved`);
}

async function verifyRolePin(pin: string, role: PinRole): Promise<boolean> {
  const hashKey = role === 'main' ? MAIN_PIN_HASH_KEY : DECOY_PIN_HASH_KEY;
  const saltKey = role === 'main' ? MAIN_PIN_SALT_KEY : DECOY_PIN_SALT_KEY;
  const readyKey = role === 'main' ? MAIN_PIN_READY_KEY : DECOY_PIN_READY_KEY;

  const stored = await SecureStore.getItemAsync(hashKey);
  if (!stored) {
    return false;
  }
  const salt = await SecureStore.getItemAsync(saltKey);
  if (!salt) {
    return false;
  }
  const ready = await SecureStore.getItemAsync(readyKey);
  if (ready !== '1') {
    return false;
  }
  const hash = await hashPin(pin, salt);
  return hash === stored;
}

export async function verifyMainPin(pin: string): Promise<boolean> {
  await migrateLegacyMainPin();
  const ok = await verifyRolePin(pin, 'main');
  console.log(`${LOG} verifyMainPin=${ok}`);
  return ok;
}

export async function verifyDecoyPin(pin: string): Promise<boolean> {
  const ok = await verifyRolePin(pin, 'decoy');
  console.log(`${LOG} verifyDecoyPin=${ok}`);
  return ok;
}

/** Returns which vault the PIN opens, or null if wrong. Main takes precedence if both match. */
export async function verifyAnyVaultPin(pin: string): Promise<PinVerifyResult> {
  if (await verifyMainPin(pin)) {
    return 'main';
  }
  if (await verifyDecoyPin(pin)) {
    return 'decoy';
  }
  return null;
}

export async function saveVaultPin(pin: string): Promise<void> {
  await saveMainPin(pin);
}

export async function verifyVaultPin(pin: string): Promise<boolean> {
  return verifyMainPin(pin);
}

export async function resetMainPin(): Promise<void> {
  await clearRoleStorage('main');
  console.log(`${LOG} Main PIN cleared`);
}

export async function resetDecoyPin(): Promise<void> {
  await clearRoleStorage('decoy');
  console.log(`${LOG} Decoy PIN cleared`);
}

export async function changeMainPin(oldPin: string, newPin: string): Promise<boolean> {
  if (!(await verifyMainPin(oldPin))) {
    return false;
  }
  await SecureStore.deleteItemAsync(MAIN_PIN_SALT_KEY);
  await saveMainPin(newPin);
  console.log(`${LOG} Main PIN changed`);
  return true;
}

export async function changeDecoyPin(oldPin: string, newPin: string): Promise<boolean> {
  if (!(await verifyDecoyPin(oldPin))) {
    return false;
  }
  await SecureStore.deleteItemAsync(DECOY_PIN_SALT_KEY);
  await saveDecoyPin(newPin);
  console.log(`${LOG} Second vault PIN changed`);
  return true;
}

export async function resetVaultPin(): Promise<void> {
  await resetMainPin();
}
