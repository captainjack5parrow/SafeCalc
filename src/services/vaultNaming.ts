import * as SecureStore from 'expo-secure-store';

const SECOND_VAULT_NAME_KEY = 'vault_second_display_name_v1';
const SECOND_VAULT_NAME_CONFIGURED_KEY = 'vault_second_name_configured_v1';

export const DEFAULT_SECOND_VAULT_NAME = 'Archive';

const NAME_SUGGESTIONS = ['Family Photos', 'Work', 'Memories', 'Archive'] as const;

export function getSecondVaultNameSuggestions(): readonly string[] {
  return NAME_SUGGESTIONS;
}

export function sanitizeVaultDisplayName(raw: string): string {
  const trimmed = raw.trim().replace(/\s+/g, ' ');
  if (!trimmed) {
    return DEFAULT_SECOND_VAULT_NAME;
  }
  return trimmed.slice(0, 32);
}

export async function getSecondVaultName(): Promise<string> {
  try {
    const stored = await SecureStore.getItemAsync(SECOND_VAULT_NAME_KEY);
    if (stored?.trim()) {
      return sanitizeVaultDisplayName(stored);
    }
  } catch {
    // ignore
  }
  return DEFAULT_SECOND_VAULT_NAME;
}

export async function setSecondVaultName(name: string): Promise<string> {
  const safe = sanitizeVaultDisplayName(name);
  await SecureStore.setItemAsync(SECOND_VAULT_NAME_KEY, safe);
  await SecureStore.setItemAsync(SECOND_VAULT_NAME_CONFIGURED_KEY, '1');
  return safe;
}

export async function hasConfiguredSecondVaultName(): Promise<boolean> {
  try {
    const flag = await SecureStore.getItemAsync(SECOND_VAULT_NAME_CONFIGURED_KEY);
    return flag === '1';
  } catch {
    return false;
  }
}
