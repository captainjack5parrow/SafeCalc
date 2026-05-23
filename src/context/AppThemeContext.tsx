import React, { createContext, useCallback, useContext, useMemo, useState } from 'react';
import { useColorScheme } from 'react-native';

export type ThemePreference = 'system' | 'light' | 'dark';

type AppThemeContextValue = {
  preference: ThemePreference;
  isDark: boolean;
  cycleTheme: () => void;
  themeToggleLabel: string;
};

const AppThemeContext = createContext<AppThemeContextValue | null>(null);

export function AppThemeProvider({ children }: { children: React.ReactNode }) {
  const systemDark = useColorScheme() === 'dark';
  const [preference, setPreference] = useState<ThemePreference>('system');

  const isDark = preference === 'dark' || (preference === 'system' && systemDark);

  const cycleTheme = useCallback(() => {
    setPreference((p) => {
      if (p === 'system') {
        return systemDark ? 'light' : 'dark';
      }
      if (p === 'dark') {
        return 'light';
      }
      return 'dark';
    });
  }, [systemDark]);

  const themeToggleLabel =
    preference === 'system' ? 'Auto' : preference === 'dark' ? 'Dark' : 'Light';

  const value = useMemo(
    () => ({ preference, isDark, cycleTheme, themeToggleLabel }),
    [preference, isDark, cycleTheme, themeToggleLabel],
  );

  return <AppThemeContext.Provider value={value}>{children}</AppThemeContext.Provider>;
}

export function useAppTheme(): AppThemeContextValue {
  const ctx = useContext(AppThemeContext);
  if (!ctx) {
    throw new Error('useAppTheme must be used within AppThemeProvider');
  }
  return ctx;
}
