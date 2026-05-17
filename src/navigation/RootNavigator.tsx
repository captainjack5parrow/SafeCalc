import React, { useEffect, useState } from 'react';
import { ActivityIndicator, useColorScheme, View } from 'react-native';
import { NavigationContainer, DarkTheme, DefaultTheme, Theme } from '@react-navigation/native';
import { createNativeStackNavigator } from '@react-navigation/native-stack';
import CalculatorScreen from '../screens/CalculatorScreen';
import PinEntryScreen from '../screens/PinEntryScreen';
import PinSetupScreen from '../screens/PinSetupScreen';
import VaultScreen from '../screens/VaultScreen';
import VaultUnlockedScreen from '../screens/VaultUnlockedScreen';
import { hasVaultPin } from '../services/vaultPin';
import { RootStackParamList } from './types';

const Stack = createNativeStackNavigator<RootStackParamList>();

const RootNavigator = () => {
  const isDarkMode = useColorScheme() === 'dark';
  const [ready, setReady] = useState(false);
  const [initialRoute, setInitialRoute] = useState<keyof RootStackParamList>('Calculator');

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
    let cancelled = false;
    (async () => {
      try {
        const has = await hasVaultPin();
        if (!cancelled) {
          setInitialRoute(has ? 'Calculator' : 'PinSetup');
        }
      } finally {
        if (!cancelled) {
          setReady(true);
        }
      }
    })();
    return () => {
      cancelled = true;
    };
  }, []);

  if (!ready) {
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
    <NavigationContainer theme={theme}>
      <Stack.Navigator
        initialRouteName={initialRoute}
        screenOptions={{
          headerShown: false,
          animation: 'fade_from_bottom',
        }}
      >
        <Stack.Screen name="PinSetup" component={PinSetupScreen} />
        <Stack.Screen name="Calculator" component={CalculatorScreen} />
        <Stack.Screen
          name="PinEntry"
          component={PinEntryScreen}
          options={{ animation: 'slide_from_bottom' }}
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
