import type { VaultMode } from '../services/vaultPhotos';

export type PinEntryMode = 'main' | 'decoy';

export type PinSetupKind = 'main' | 'second';

export type RootStackParamList = {
  PinSetup: {
    setupKind?: PinSetupKind;
  };
  SecondVaultName: undefined;
  Calculator: undefined;
  PinEntry: {
    pinMode?: PinEntryMode;
    fromBiometricFallback?: boolean;
  };
  PinChange: {
    pinRole: PinEntryMode;
  };
  VaultUnlocked: { vaultMode: VaultMode };
  Vault: { vaultMode: VaultMode };
};
