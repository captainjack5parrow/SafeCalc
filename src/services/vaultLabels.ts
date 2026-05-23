import { APP_NAME } from '../constants/app';
import type { VaultMode } from './vaultPhotos';

/** User-facing copy only — never use "decoy" in UI strings. */
export function isSecondVault(mode: VaultMode): boolean {
  return mode === 'decoy';
}

export function vaultScreenTitle(mode: VaultMode, secondVaultName: string): string {
  return isSecondVault(mode) ? secondVaultName : 'Vault';
}

export function vaultUnlockedTitle(mode: VaultMode, secondVaultName: string): string {
  return isSecondVault(mode) ? `${secondVaultName} Unlocked` : 'Vault Unlocked';
}

export function vaultUnlockedSubtitle(mode: VaultMode): string {
  return isSecondVault(mode)
    ? 'Your separate library is ready.'
    : 'Your private content is ready.';
}

export function enterPinTitle(mode: VaultMode, secondVaultName: string): string {
  return isSecondVault(mode) ? `Enter ${secondVaultName} PIN` : `Enter ${APP_NAME} PIN`;
}

export function enterPinSubtitle(mode: VaultMode, secondVaultName: string): string {
  return isSecondVault(mode)
    ? `Opens your ${secondVaultName} vault — not your main vault.`
    : 'Unlocks your private main vault.';
}

export function wrongPinMessage(mode: VaultMode, secondVaultName: string): string {
  return isSecondVault(mode) ? `Wrong ${secondVaultName} PIN` : 'Wrong PIN';
}

export function createSecondPinTitle(secondVaultName: string): string {
  return `Create ${secondVaultName} PIN`;
}

export function confirmSecondPinTitle(secondVaultName: string): string {
  return `Confirm ${secondVaultName} PIN`;
}

export function secondPinSetTitle(secondVaultName: string): string {
  return `${secondVaultName} PIN Set`;
}

export function renameSecondVaultPrompt(secondVaultName: string): string {
  return `Rename "${secondVaultName}"`;
}

export function changeSecondPinLabel(secondVaultName: string): string {
  return `Change ${secondVaultName} PIN`;
}

export function resetSecondPinTitle(secondVaultName: string): string {
  return `Reset ${secondVaultName} PIN?`;
}

export function resetSecondPinMessage(secondVaultName: string): string {
  return `Removes your ${secondVaultName} PIN. Photos in that vault stay on this device until you delete them.`;
}

export function panicWipeMessage(secondVaultName: string): string {
  return `All private main vault content was permanently deleted. Your ${secondVaultName} vault is unchanged.`;
}
