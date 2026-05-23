import { Platform } from 'react-native';
import * as LocalAuthentication from 'expo-local-authentication';
import {
  AuthenticationType,
  SecurityLevel,
  type LocalAuthenticationOptions,
  type LocalAuthenticationResult,
} from 'expo-local-authentication';

import { APP_LOG_PREFIX, APP_NAME } from '../constants/app';

const LOG = APP_LOG_PREFIX;

export type BiometricGateResult =
  | { kind: 'unlocked' }
  | { kind: 'need_pin'; reason: string };

export const VAULT_BIOMETRIC_PROMPT = 'Authenticate to open Private Vault';
export const VAULT_APP_PIN_TITLE = `Enter ${APP_NAME} PIN`;

/** Never pass disableDeviceFallback: false — device passcode must stay disabled. */
function biometricOnlyOptions(): LocalAuthenticationOptions {
  return {
    promptMessage: VAULT_BIOMETRIC_PROMPT,
    cancelLabel: 'Cancel',
    fallbackLabel: 'Use App PIN',
    disableDeviceFallback: true,
    requireConfirmation: false,
    biometricsSecurityLevel: Platform.OS === 'android' ? 'strong' : 'weak',
  };
}

function hasBiometricAuthenticator(types: AuthenticationType[]): boolean {
  return (
    types.includes(AuthenticationType.FINGERPRINT) ||
    types.includes(AuthenticationType.FACIAL_RECOGNITION) ||
    types.includes(AuthenticationType.IRIS)
  );
}

function isStrictBiometricSuccess(result: LocalAuthenticationResult): boolean {
  if (!result.success) {
    return false;
  }
  if ('warning' in result && result.warning) {
    return false;
  }
  return true;
}

export function logBiometricForceAppPin(reason: string): void {
  console.log(`${LOG} Biometric result: ${reason} → forcing app PIN`);
}

export async function dismissBiometricSession(): Promise<void> {
  if (Platform.OS !== 'android') {
    return;
  }
  try {
    await LocalAuthentication.cancelAuthenticate();
  } catch {
    // ignore
  }
}

/**
 * True only when real biometrics are enrolled — NOT device passcode-only (SECRET).
 * If false, we never call authenticateAsync (no system sheet, no device PIN UI).
 */
export async function canUseBiometricUnlock(): Promise<boolean> {
  try {
    const hasHardware = await LocalAuthentication.hasHardwareAsync();
    if (!hasHardware) {
      console.log(`${LOG} Biometrics skipped: no_hardware`);
      return false;
    }

    const isEnrolled = await LocalAuthentication.isEnrolledAsync();
    if (!isEnrolled) {
      console.log(`${LOG} Biometrics skipped: not_enrolled`);
      return false;
    }

    const supportedTypes = await LocalAuthentication.supportedAuthenticationTypesAsync();
    if (!hasBiometricAuthenticator(supportedTypes)) {
      console.log(`${LOG} Biometrics skipped: no_biometric_types`);
      return false;
    }

    const level = await LocalAuthentication.getEnrolledLevelAsync();
    if (level <= SecurityLevel.SECRET) {
      console.log(`${LOG} Biometrics skipped: device_passcode_only (SECRET level)`);
      return false;
    }

    if (level < SecurityLevel.BIOMETRIC_WEAK) {
      console.log(`${LOG} Biometrics skipped: security_level=${level}`);
      return false;
    }

    console.log(`${LOG} Biometrics available — will show Face ID / Touch ID only`);
    return true;
  } catch (e) {
    logBiometricForceAppPin(`check_error_${String(e)}`);
    return false;
  }
}

/**
 * Biometric-only prompt. Never accepts device passcode.
 * Caller must verify canUseBiometricUnlock() first.
 */
export async function tryBiometricUnlock(): Promise<BiometricGateResult> {
  const options = biometricOnlyOptions();
  console.log(`${LOG} authenticateAsync (disableDeviceFallback=${options.disableDeviceFallback})`);

  try {
    const result = await LocalAuthentication.authenticateAsync({
      ...options,
      disableDeviceFallback: true,
    });

    if (!result.success) {
      const err = 'error' in result ? result.error : 'failed';
      logBiometricForceAppPin(err);
      await dismissBiometricSession();
      return { kind: 'need_pin', reason: err };
    }

    if (isStrictBiometricSuccess(result)) {
      console.log(`${LOG} Biometric result: success → vault unlocked`);
      return { kind: 'unlocked' };
    }

    logBiometricForceAppPin('success_rejected_warning');
    await dismissBiometricSession();
    return { kind: 'need_pin', reason: 'success_rejected' };
  } catch (e) {
    logBiometricForceAppPin(`exception_${String(e)}`);
    await dismissBiometricSession();
    return { kind: 'need_pin', reason: 'exception' };
  }
}
