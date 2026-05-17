import * as LocalAuthentication from 'expo-local-authentication';

export type BiometricGateResult =
  | { kind: 'unlocked' }
  | { kind: 'need_pin' }
  | { kind: 'cancelled' };

/**
 * Presents the system biometric sheet as soon as possible.
 * Avoids extra async gates before `authenticateAsync` so iOS keeps a valid LAContext
 * (see invalid_context / missing prompt when other awaits run first).
 */
export async function tryBiometricUnlock(): Promise<BiometricGateResult> {
  try {
    const result = await LocalAuthentication.authenticateAsync({
      promptMessage: 'Unlock your vault',
      promptSubtitle: 'VaultCalc',
      promptDescription: 'Use Face ID, Touch ID, or your screen lock to continue.',
      cancelLabel: 'Cancel',
      fallbackLabel: 'Use PIN',
      disableDeviceFallback: false,
      requireConfirmation: false,
      biometricsSecurityLevel: 'weak',
    });

    if (result.success) {
      return { kind: 'unlocked' };
    }

    const err = result.error;

    if (err === 'user_cancel' || err === 'system_cancel' || err === 'app_cancel') {
      return { kind: 'cancelled' };
    }

    if (err === 'user_fallback') {
      return { kind: 'need_pin' };
    }

    return { kind: 'need_pin' };
  } catch {
    return { kind: 'need_pin' };
  }
}
