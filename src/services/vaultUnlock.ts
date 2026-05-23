import { CommonActions, NavigationProp, ParamListBase } from '@react-navigation/native';
import type { VaultMode } from './vaultPhotos';
import {
  canUseBiometricUnlock,
  dismissBiometricSession,
  logBiometricForceAppPin,
  tryBiometricUnlock,
} from './vaultBiometrics';
import { hasMainPin } from './vaultPin';

import { APP_LOG_PREFIX } from '../constants/app';

const LOG = APP_LOG_PREFIX;

export type VaultUnlockResult =
  | { kind: 'unlocked'; vaultMode: VaultMode }
  | { kind: 'need_pin' }
  | { kind: 'setup_pin' };

export async function attemptMainVaultUnlock(): Promise<VaultUnlockResult> {
  try {
    const hasPin = await hasMainPin();
    if (!hasPin) {
      console.log(`${LOG} No main PIN → force PinSetup`);
      return { kind: 'setup_pin' };
    }

    const biometricsReady = await canUseBiometricUnlock();
    if (!biometricsReady) {
      logBiometricForceAppPin('unavailable');
      return { kind: 'need_pin' };
    }

    const gate = await tryBiometricUnlock();
    if (gate.kind === 'unlocked') {
      return { kind: 'unlocked', vaultMode: 'real' };
    }

    return { kind: 'need_pin' };
  } catch (e) {
    logBiometricForceAppPin(`unlock_error_${String(e)}`);
    return { kind: 'need_pin' };
  }
}

export function navigateToPinEntry(
  navigation: NavigationProp<ParamListBase>,
  pinMode: 'main' | 'decoy',
  fromBiometricFallback = false,
): void {
  console.log(`${LOG} Navigating → PinEntry (${pinMode})`);
  navigation.dispatch(
    CommonActions.reset({
      index: 1,
      routes: [
        { name: 'Calculator' },
        {
          name: 'PinEntry',
          params: { pinMode, fromBiometricFallback },
        },
      ],
    }),
  );
  void dismissBiometricSession();
}

export async function navigateAfterVaultUnlock(
  navigation: NavigationProp<ParamListBase>,
  result: VaultUnlockResult,
): Promise<void> {
  if (result.kind === 'unlocked') {
    console.log(`${LOG} Navigating → VaultUnlocked (${result.vaultMode})`);
    navigation.dispatch(
      CommonActions.reset({
        index: 0,
        routes: [{ name: 'VaultUnlocked', params: { vaultMode: result.vaultMode } }],
      }),
    );
    return;
  }

  if (result.kind === 'setup_pin') {
    console.log(`${LOG} Navigating → PinSetup (main)`);
    navigation.dispatch(
      CommonActions.reset({
        index: 0,
        routes: [{ name: 'PinSetup', params: { setupKind: 'main' } }],
      }),
    );
    return;
  }

  navigateToPinEntry(navigation, 'main', true);
}
