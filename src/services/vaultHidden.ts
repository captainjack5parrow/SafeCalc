import * as LocalAuthentication from 'expo-local-authentication';
import type { VaultMode } from './vaultPhotos';
import { verifyDecoyPin, verifyMainPin } from './vaultPin';

const unlocked: Record<VaultMode, boolean> = {
  real: false,
  decoy: false,
};

export function isHiddenFolderUnlocked(mode: VaultMode): boolean {
  return unlocked[mode];
}

export function lockHiddenFolder(mode: VaultMode): void {
  unlocked[mode] = false;
}

export function lockAllHiddenFolders(): void {
  unlocked.real = false;
  unlocked.decoy = false;
}

export function unlockHiddenFolder(mode: VaultMode): void {
  unlocked[mode] = true;
}

export async function verifyVaultPinForMode(mode: VaultMode, pin: string): Promise<boolean> {
  return mode === 'decoy' ? verifyDecoyPin(pin) : verifyMainPin(pin);
}

export async function tryBiometricHiddenUnlock(): Promise<boolean> {
  try {
    const compatible = await LocalAuthentication.hasHardwareAsync();
    const enrolled = await LocalAuthentication.isEnrolledAsync();
    if (!compatible || !enrolled) {
      return false;
    }
    const result = await LocalAuthentication.authenticateAsync({
      promptMessage: 'Unlock Hidden folder',
      cancelLabel: 'Use PIN',
      disableDeviceFallback: true,
    });
    return result.success;
  } catch {
    return false;
  }
}
