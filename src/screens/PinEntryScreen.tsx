import React, { useCallback, useEffect, useRef, useState } from 'react';
import { Animated, Pressable, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import type { NativeStackScreenProps } from '@react-navigation/native-stack';
import * as Haptics from 'expo-haptics';
import PinKeypad from '../components/PinKeypad';
import { useAppTheme } from '../context/AppThemeContext';
import type { RootStackParamList } from '../navigation/types';
import {
  dismissBiometricSession,
  logBiometricForceAppPin,
  VAULT_APP_PIN_TITLE,
} from '../services/vaultBiometrics';
import {
  enterPinTitle,
  enterPinSubtitle,
  wrongPinMessage,
} from '../services/vaultLabels';
import { getSecondVaultName } from '../services/vaultNaming';
import { verifyDecoyPin, verifyMainPin } from '../services/vaultPin';

import { APP_LOG_PREFIX, APP_NAME } from '../constants/app';

const LOG = APP_LOG_PREFIX;
const PIN_LEN = 6;

type Props = NativeStackScreenProps<RootStackParamList, 'PinEntry'>;

const PinEntryScreen = ({ navigation, route }: Props) => {
  const pinMode = route.params?.pinMode ?? 'main';
  const isDecoy = pinMode === 'decoy';
  const { isDark } = useAppTheme();
  const insets = useSafeAreaInsets();
  const [digits, setDigits] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [secondVaultName, setSecondVaultName] = useState('Archive');
  const shake = useRef(new Animated.Value(0)).current;

  useEffect(() => {
    void getSecondVaultName().then(setSecondVaultName);
  }, []);

  useEffect(() => {
    void dismissBiometricSession();
    if (route.params?.fromBiometricFallback) {
      logBiometricForceAppPin('pin_entry_opened');
    }
    console.log(`${LOG} PinEntry (${pinMode}) — app PIN only`);
  }, [pinMode, route.params?.fromBiometricFallback]);

  const bg = isDark ? '#050506' : '#f2f2f7';
  const titleColor = isDark ? '#fff' : '#111';
  const subColor = isDark ? 'rgba(255,255,255,0.55)' : 'rgba(0,0,0,0.45)';

  const runShake = useCallback(() => {
    shake.setValue(0);
    Animated.sequence([
      Animated.timing(shake, { toValue: 10, duration: 45, useNativeDriver: true }),
      Animated.timing(shake, { toValue: -10, duration: 45, useNativeDriver: true }),
      Animated.timing(shake, { toValue: 6, duration: 45, useNativeDriver: true }),
      Animated.timing(shake, { toValue: 0, duration: 45, useNativeDriver: true }),
    ]).start();
  }, [shake]);

  const tryPin = async (pin: string) => {
    setBusy(true);
    let ok = false;
    if (isDecoy) {
      ok = await verifyDecoyPin(pin);
    } else {
      ok = await verifyMainPin(pin);
    }
    setBusy(false);

    if (ok) {
      try {
        await Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
      } catch {
        // ignore
      }
      const vaultMode = isDecoy ? 'decoy' : 'real';
      console.log(`${LOG} PIN verified → ${vaultMode} vault`);
      navigation.replace('VaultUnlocked', { vaultMode });
      return;
    }

    try {
      await Haptics.notificationAsync(Haptics.NotificationFeedbackType.Error);
    } catch {
      // ignore
    }
    setError(wrongPinMessage(isDecoy ? 'decoy' : 'real', secondVaultName));
    runShake();
    setDigits('');
  };

  const onDigit = (d: string) => {
    if (busy || digits.length >= PIN_LEN) {
      return;
    }
    setError(null);
    const next = digits + d;
    setDigits(next);
    if (next.length === PIN_LEN) {
      void tryPin(next);
    }
  };

  const onDelete = () => {
    if (busy) {
      return;
    }
    setError(null);
    setDigits((x) => x.slice(0, -1));
  };

  const dots = Array.from({ length: PIN_LEN }, (_, i) => i < digits.length);

  const title = isDecoy
    ? enterPinTitle('decoy', secondVaultName)
    : VAULT_APP_PIN_TITLE;

  return (
    <View style={[styles.container, { backgroundColor: bg, paddingTop: insets.top + 12 }]}>
      <Pressable hitSlop={12} onPress={() => navigation.goBack()} style={styles.backHit}>
        <Text style={[styles.back, { color: isDecoy ? '#5ac8fa' : '#ff9500' }]}>Cancel</Text>
      </Pressable>

      {isDecoy ? (
        <View style={[styles.secondBadge, { backgroundColor: 'rgba(90,200,250,0.15)' }]}>
          <Text style={styles.secondBadgeText}>{secondVaultName}</Text>
        </View>
      ) : null}

      <Text style={[styles.title, { color: titleColor }]}>{title}</Text>
      <Text style={[styles.subtitle, { color: subColor }]}>
        {isDecoy
          ? enterPinSubtitle('decoy', secondVaultName)
          : `Your 6-digit ${APP_NAME} PIN. Not your iPhone passcode.`}
      </Text>

      <Animated.View style={[styles.dotsRow, { transform: [{ translateX: shake }] }]}>
        {dots.map((filled, i) => (
          <View
            key={i}
            style={[
              styles.dot,
              {
                backgroundColor: filled
                  ? isDecoy
                    ? '#5ac8fa'
                    : '#ff9500'
                  : isDark
                    ? 'rgba(255,255,255,0.2)'
                    : 'rgba(0,0,0,0.12)',
              },
            ]}
          />
        ))}
      </Animated.View>

      {error ? <Text style={styles.error}>{error}</Text> : <View style={styles.errorSpacer} />}

      <View style={styles.flex} />

      <PinKeypad disabled={busy} isDark={isDark} onDigit={onDigit} onDelete={onDelete} />

      <View style={{ height: Math.max(insets.bottom, 20) }} />
    </View>
  );
};

const styles = StyleSheet.create({
  container: {
    flex: 1,
    paddingHorizontal: 24,
  },
  backHit: {
    alignSelf: 'flex-start',
    marginBottom: 12,
    paddingVertical: 4,
  },
  back: {
    fontSize: 17,
    fontWeight: '600',
  },
  secondBadge: {
    alignSelf: 'flex-start',
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: 999,
    marginBottom: 12,
  },
  secondBadgeText: {
    color: '#5ac8fa',
    fontSize: 13,
    fontWeight: '700',
  },
  title: {
    fontSize: 28,
    fontWeight: '700',
    letterSpacing: -0.5,
    marginBottom: 8,
  },
  subtitle: {
    fontSize: 16,
    lineHeight: 22,
    marginBottom: 36,
  },
  dotsRow: {
    flexDirection: 'row',
    justifyContent: 'center',
    gap: 14,
    marginBottom: 8,
  },
  dot: {
    width: 14,
    height: 14,
    borderRadius: 7,
  },
  error: {
    color: '#ff453a',
    textAlign: 'center',
    fontSize: 15,
    fontWeight: '600',
    minHeight: 22,
  },
  errorSpacer: {
    minHeight: 22,
  },
  flex: {
    flex: 1,
    minHeight: 24,
  },
});

export default PinEntryScreen;
