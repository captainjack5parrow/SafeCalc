import * as Crypto from 'expo-crypto';
import * as SecureStore from 'expo-secure-store';

const VAULT_PIN_HASH_KEY = 'vault_pin_hash';
const VAULT_PIN_SALT_KEY = 'vault_pin_salt';

async function getOrCreateSalt(): Promise<string> {
  let salt = await SecureStore.getItemAsync(VAULT_PIN_SALT_KEY);
  if (!salt) {
    salt = Crypto.randomUUID();
    await SecureStore.setItemAsync(VAULT_PIN_SALT_KEY, salt);
  }
  return salt;
}

export async function hasVaultPin(): Promise<boolean> {
  const hash = await SecureStore.getItemAsync(VAULT_PIN_HASH_KEY);
  return hash != null && hash.length > 0;
}

export async function saveVaultPin(pin: string): Promise<void> {
  const salt = await getOrCreateSalt();
  const hash = await Crypto.digestStringAsync(
    Crypto.CryptoDigestAlgorithm.SHA256,
    `${salt}:${pin}`,
  );
  await SecureStore.setItemAsync(VAULT_PIN_HASH_KEY, hash);
}

export async function verifyVaultPin(pin: string): Promise<boolean> {
  const stored = await SecureStore.getItemAsync(VAULT_PIN_HASH_KEY);
  if (!stored) {
    return false;
  }
  const salt = await SecureStore.getItemAsync(VAULT_PIN_SALT_KEY);
  if (!salt) {
    return false;
  }
  const hash = await Crypto.digestStringAsync(
    Crypto.CryptoDigestAlgorithm.SHA256,
    `${salt}:${pin}`,
  );
  return hash === stored;
}
