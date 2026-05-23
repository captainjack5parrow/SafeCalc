import * as SecureStore from 'expo-secure-store';

const AUTO_LOCK_KEY = 'vault_auto_lock_ms';

export type AutoLockTimeoutMs = 0 | 30000 | 60000 | 300000 | 900000;

export const AUTO_LOCK_OPTIONS: { label: string; value: AutoLockTimeoutMs }[] = [
  { label: '30 seconds', value: 30000 },
  { label: '1 minute', value: 60000 },
  { label: '5 minutes', value: 300000 },
  { label: '15 minutes', value: 900000 },
  { label: 'Never', value: 0 },
];

const VALID_VALUES = new Set<number>(AUTO_LOCK_OPTIONS.map((o) => o.value));

const DEFAULT_AUTO_LOCK_MS: AutoLockTimeoutMs = 60000;

export function autoLockLabel(ms: AutoLockTimeoutMs): string {
  return AUTO_LOCK_OPTIONS.find((o) => o.value === ms)?.label ?? '1 minute';
}

export async function getAutoLockTimeoutMs(): Promise<AutoLockTimeoutMs> {
  try {
    const raw = await SecureStore.getItemAsync(AUTO_LOCK_KEY);
    if (raw == null) {
      return DEFAULT_AUTO_LOCK_MS;
    }
    const parsed = parseInt(raw, 10);
    if (VALID_VALUES.has(parsed)) {
      return parsed as AutoLockTimeoutMs;
    }
  } catch {
    // ignore
  }
  return DEFAULT_AUTO_LOCK_MS;
}

export async function setAutoLockTimeoutMs(ms: AutoLockTimeoutMs): Promise<void> {
  if (!VALID_VALUES.has(ms)) {
    throw new Error('Invalid auto-lock timeout');
  }
  await SecureStore.setItemAsync(AUTO_LOCK_KEY, String(ms));
}
