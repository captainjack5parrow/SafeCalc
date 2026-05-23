import React, { useEffect, useRef, useState } from 'react';
import { ActivityIndicator, View } from 'react-native';
import { useAppTheme } from '../context/AppThemeContext';
import { useVaultPinGate } from '../context/VaultPinGateContext';
import {
  NavigationContainer,
  DarkTheme,
  DefaultTheme,
  Theme,
  createNavigationContainerRef,
} from '@react-navigation/native';
import { createNativeStackNavigator } from '@react-navigation/native-stack';
import CalculatorScreen from '../screens/CalculatorScreen';
import PinEntryScreen from '../screens/PinEntryScreen';
import PinChangeScreen from '../screens/PinChangeScreen';
import PinSetupScreen from '../screens/PinSetupScreen';
import SecondVaultNameScreen from '../screens/SecondVaultNameScreen';
import VaultScreen from '../screens/VaultScreen';
import VaultUnlockedScreen from '../screens/VaultUnlockedScreen';
import { APP_LOG_PREFIX } from '../constants/app';
import { RootStackParamList } from './types';

const Stack = createNativeStackNavigator<RootStackParamList>();
const navigationRef = createNavigationContainerRef<RootStackParamList>();

type Props = {
  onAppReady?: () => void;
};

const RootNavigator = ({ onAppReady }: Props) => {
  const { isDark: isDarkMode } = useAppTheme();
  const { requiresSetup, pinCheckDone } = useVaultPinGate();
  const prevRequiresSetup = useRef<boolean | null>(null);
  const [navReady, setNavReady] = useState(false);

  const baseTheme = isDarkMode ? DarkTheme : DefaultTheme;
  const theme: Theme = {
    ...baseTheme,
    colors: {
      ...baseTheme.colors,
      background: isDarkMode ? '#000000' : '#f2f2f7',
      card: isDarkMode ? '#000000' : '#f2f2f7',
      border: 'transparent',
    },
  };

  useEffect(() => {
    if (!pinCheckDone || !navReady || !navigationRef.isReady()) {
      return;
    }

    if (requiresSetup && prevRequiresSetup.current !== true) {
      console.log(`${APP_LOG_PREFIX} Navigator reset → PinSetup`);
      navigationRef.reset({
        index: 0,
        routes: [{ name: 'PinSetup', params: { setupKind: 'main' } }],
      });
    }

    prevRequiresSetup.current = requiresSetup;
  }, [requiresSetup, pinCheckDone, navReady]);

  useEffect(() => {
    if (pinCheckDone && navReady) {
      onAppReady?.();
    }
  }, [pinCheckDone, navReady, onAppReady]);

  if (!pinCheckDone) {
    return (
      <View
        style={{
          flex: 1,
          backgroundColor: isDarkMode ? '#050506' : '#f2f2f7',
          alignItems: 'center',
          justifyContent: 'center',
        }}
      >
        <ActivityIndicator size="large" color="#ff9500" />
      </View>
    );
  }

  return (
    <NavigationContainer ref={navigationRef} theme={theme} onReady={() => setNavReady(true)}>
      <Stack.Navigator
        initialRouteName={requiresSetup ? 'PinSetup' : 'Calculator'}
        screenOptions={{
          headerShown: false,
          animation: 'fade_from_bottom',
        }}
      >
        <Stack.Screen
          name="PinSetup"
          component={PinSetupScreen}
          options={{ gestureEnabled: false }}
        />
        <Stack.Screen
          name="SecondVaultName"
          component={SecondVaultNameScreen}
          options={{ gestureEnabled: false }}
        />
        <Stack.Screen name="Calculator" component={CalculatorScreen} />
        <Stack.Screen name="PinChange" component={PinChangeScreen} />
        <Stack.Screen
          name="PinEntry"
          component={PinEntryScreen}
          options={{
            presentation: 'fullScreenModal',
            animation: 'slide_from_bottom',
            gestureEnabled: true,
          }}
        />
        <Stack.Screen
          name="VaultUnlocked"
          component={VaultUnlockedScreen}
          options={{ animation: 'fade' }}
        />
        <Stack.Screen name="Vault" component={VaultScreen} />
      </Stack.Navigator>
    </NavigationContainer>
  );
};

export default RootNavigator;
