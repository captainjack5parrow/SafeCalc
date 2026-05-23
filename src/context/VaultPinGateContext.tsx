import React, { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import { AppState } from 'react-native';
import { APP_LOG_PREFIX } from '../constants/app';
import { hasMainPin } from '../services/vaultPin';

const LOG = APP_LOG_PREFIX;

type VaultPinGateContextValue = {
  requiresSetup: boolean;
  pinCheckDone: boolean;
  recheckPin: () => Promise<void>;
};

const VaultPinGateContext = createContext<VaultPinGateContextValue | null>(null);

export function VaultPinGateProvider({ children }: { children: React.ReactNode }) {
  const [requiresSetup, setRequiresSetup] = useState(true);
  const [pinCheckDone, setPinCheckDone] = useState(false);

  const recheckPin = useCallback(async () => {
    const has = await hasMainPin();
    setRequiresSetup(!has);
    setPinCheckDone(true);
  }, []);

  useEffect(() => {
    void recheckPin();
    const sub = AppState.addEventListener('change', (state) => {
      if (state === 'active') {
        void recheckPin();
      }
    });
    return () => sub.remove();
  }, [recheckPin]);

  const value = useMemo(
    () => ({ requiresSetup, pinCheckDone, recheckPin }),
    [requiresSetup, pinCheckDone, recheckPin],
  );

  return <VaultPinGateContext.Provider value={value}>{children}</VaultPinGateContext.Provider>;
}

export function useVaultPinGate(): VaultPinGateContextValue {
  const ctx = useContext(VaultPinGateContext);
  if (!ctx) {
    throw new Error('useVaultPinGate must be used within VaultPinGateProvider');
  }
  return ctx;
}
