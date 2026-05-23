import React, { useCallback, useEffect, useRef, useState } from 'react';
import { Platform, StatusBar, View } from 'react-native';
import { GestureHandlerRootView } from 'react-native-gesture-handler';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import * as SplashScreen from 'expo-splash-screen';
import { AppThemeProvider, useAppTheme } from './src/context/AppThemeContext';
import { VaultPinGateProvider } from './src/context/VaultPinGateContext';
import RootNavigator from './src/navigation/RootNavigator';

const SPLASH_BG = '#050506';

SplashScreen.preventAutoHideAsync().catch(() => {
  // Splash may already be hidden during dev reloads.
});

if (Platform.OS === 'ios') {
  SplashScreen.setOptions({ fade: true, duration: 350 });
}

function AppShell() {
  const { isDark } = useAppTheme();
  const [appReady, setAppReady] = useState(false);
  const hideStartedRef = useRef(false);

  const onAppReady = useCallback(() => {
    setAppReady(true);
  }, []);

  useEffect(() => {
    if (!appReady || hideStartedRef.current) {
      return;
    }
    hideStartedRef.current = true;

    const hideSplash = async () => {
      await new Promise<void>((resolve) => {
        requestAnimationFrame(() => {
          requestAnimationFrame(() => resolve());
        });
      });
      await SplashScreen.hideAsync();
    };

    void hideSplash();
  }, [appReady]);

  return (
    <View style={{ flex: 1, backgroundColor: SPLASH_BG }}>
      <StatusBar
        translucent={Platform.OS === 'android'}
        backgroundColor="transparent"
        barStyle={isDark ? 'light-content' : 'dark-content'}
      />
      <RootNavigator onAppReady={onAppReady} />
    </View>
  );
}

const App = () => (
  <GestureHandlerRootView style={{ flex: 1 }}>
    <SafeAreaProvider>
      <AppThemeProvider>
        <VaultPinGateProvider>
          <AppShell />
        </VaultPinGateProvider>
      </AppThemeProvider>
    </SafeAreaProvider>
  </GestureHandlerRootView>
);

export default App;
