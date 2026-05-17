import React, { useCallback, useRef, useState } from 'react';
import {
  Animated,
  Pressable,
  StyleSheet,
  Text,
  useColorScheme,
  View,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import type { NativeStackScreenProps } from '@react-navigation/native-stack';
import * as Haptics from 'expo-haptics';
import PinKeypad from '../components/PinKeypad';
import type { RootStackParamList } from '../navigation/types';
import { verifyVaultPin } from '../services/vaultPin';

const PIN_LEN = 6;

type Props = NativeStackScreenProps<RootStackParamList, 'PinEntry'>;

const PinEntryScreen = ({ navigation }: Props) => {
  const isDark = useColorScheme() === 'dark';
  const insets = useSafeAreaInsets();
  const [digits, setDigits] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const shake = useRef(new Animated.Value(0)).current;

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
    const ok = await verifyVaultPin(pin);
    setBusy(false);
    if (ok) {
      try {
        await Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
      } catch {
        // ignore
      }
      navigation.replace('VaultUnlocked');
      return;
    }
    try {
      await Haptics.notificationAsync(Haptics.NotificationFeedbackType.Error);
    } catch {
      // ignore
    }
    setError('Wrong PIN');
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

  return (
    <View style={[styles.container, { backgroundColor: bg, paddingTop: insets.top + 12 }]}>
      <Pressable
        hitSlop={12}
        onPress={() => navigation.goBack()}
        style={styles.backHit}
      >
        <Text style={[styles.back, { color: '#ff9500' }]}>Cancel</Text>
      </Pressable>

      <Text style={[styles.title, { color: titleColor }]}>Enter PIN</Text>
      <Text style={[styles.subtitle, { color: subColor }]}>
        Unlock your private vault with your 6-digit PIN.
      </Text>

      <Animated.View style={[styles.dotsRow, { transform: [{ translateX: shake }] }]}>
        {dots.map((filled, i) => (
          <View
            key={i}
            style={[
              styles.dot,
              {
                backgroundColor: filled
                  ? '#ff9500'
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
    marginBottom: 20,
    paddingVertical: 4,
  },
  back: {
    fontSize: 17,
    fontWeight: '600',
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
