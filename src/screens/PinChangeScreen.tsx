import React, { useCallback, useRef, useState } from 'react';
import { Alert, Animated, Pressable, StyleSheet, Text, View } from 'react-native';
import { CommonActions } from '@react-navigation/native';
import type { NativeStackScreenProps } from '@react-navigation/native-stack';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import * as Haptics from 'expo-haptics';
import PinKeypad from '../components/PinKeypad';
import type { RootStackParamList } from '../navigation/types';
import { useAppTheme } from '../context/AppThemeContext';
import {
  changeDecoyPin,
  changeMainPin,
  verifyDecoyPin,
  verifyMainPin,
} from '../services/vaultPin';
import { getSecondVaultName } from '../services/vaultNaming';
import { changeSecondPinLabel } from '../services/vaultLabels';

const PIN_LEN = 6;

type Step = 'current' | 'new' | 'confirm';

type Props = NativeStackScreenProps<RootStackParamList, 'PinChange'>;

const PinChangeScreen = ({ navigation, route }: Props) => {
  const pinRole = route.params.pinRole;
  const isSecond = pinRole === 'decoy';
  const { isDark } = useAppTheme();
  const insets = useSafeAreaInsets();
  const [step, setStep] = useState<Step>('current');
  const [currentPin, setCurrentPin] = useState('');
  const [newPin, setNewPin] = useState('');
  const [digits, setDigits] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [secondName, setSecondName] = useState('Archive');
  const shake = useRef(new Animated.Value(0)).current;

  const accent = isSecond ? '#5ac8fa' : '#ff9500';
  const bg = isDark ? '#050506' : '#f2f2f7';
  const titleC = isDark ? '#fff' : '#111';

  React.useEffect(() => {
    void getSecondVaultName().then(setSecondName);
  }, []);

  const runShake = useCallback(() => {
    shake.setValue(0);
    Animated.sequence([
      Animated.timing(shake, { toValue: 10, duration: 40, useNativeDriver: true }),
      Animated.timing(shake, { toValue: -10, duration: 40, useNativeDriver: true }),
      Animated.timing(shake, { toValue: 0, duration: 40, useNativeDriver: true }),
    ]).start();
  }, [shake]);

  const fail = (msg: string) => {
    setError(msg);
    setDigits('');
    runShake();
    try {
      void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Error);
    } catch {
      // ignore
    }
  };

  const onPinComplete = async (pin: string) => {
    setError(null);
    if (step === 'current') {
      const ok = isSecond ? await verifyDecoyPin(pin) : await verifyMainPin(pin);
      if (!ok) {
        fail('Current PIN is incorrect');
        return;
      }
      setCurrentPin(pin);
      setDigits('');
      setStep('new');
      return;
    }
    if (step === 'new') {
      setNewPin(pin);
      setDigits('');
      setStep('confirm');
      return;
    }
    if (pin !== newPin) {
      fail('PINs do not match');
      setStep('new');
      setNewPin('');
      return;
    }
    const changed = isSecond
      ? await changeDecoyPin(currentPin, pin)
      : await changeMainPin(currentPin, pin);
    if (!changed) {
      fail('Could not update PIN');
      return;
    }
    try {
      await Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
    } catch {
      // ignore
    }

    const successTitle = 'PIN updated';
    const successMessage = isSecond
      ? `Your ${secondName} PIN has been changed.`
      : 'Your main vault PIN has been changed.';

    Alert.alert(successTitle, successMessage, [
      {
        text: 'OK',
        onPress: () => {
          navigation.dispatch(
            CommonActions.reset({
              index: 0,
              routes: [{ name: 'Calculator' }],
            }),
          );
        },
      },
    ]);
  };

  const titles: Record<Step, string> = {
    current: 'Enter current PIN',
    new: 'Enter new PIN',
    confirm: 'Confirm new PIN',
  };

  return (
    <View style={[styles.root, { backgroundColor: bg, paddingTop: insets.top + 12 }]}>
      <Pressable onPress={() => navigation.goBack()} style={styles.back}>
        <Text style={[styles.backText, { color: accent }]}>Cancel</Text>
      </Pressable>
      <Text style={[styles.title, { color: titleC }]}>
        {isSecond ? changeSecondPinLabel(secondName) : 'Change Main PIN'}
      </Text>
      <Text style={styles.stepLabel}>{titles[step]}</Text>
      {error ? <Text style={styles.error}>{error}</Text> : null}
      <Animated.View style={[styles.dots, { transform: [{ translateX: shake }] }]}>
        {Array.from({ length: PIN_LEN }).map((_, i) => (
          <View
            key={i}
            style={[styles.dot, i < digits.length && { backgroundColor: accent, borderColor: accent }]}
          />
        ))}
      </Animated.View>
      <PinKeypad
        isDark={isDark}
        onDigit={(d) => {
          if (digits.length >= PIN_LEN) return;
          const next = digits + d;
          setDigits(next);
          if (next.length === PIN_LEN) void onPinComplete(next);
        }}
        onDelete={() => setDigits((d) => d.slice(0, -1))}
      />
    </View>
  );
};

const styles = StyleSheet.create({
  root: { flex: 1, paddingHorizontal: 24 },
  back: { alignSelf: 'flex-start', paddingVertical: 8 },
  backText: { fontSize: 17, fontWeight: '600' },
  title: { fontSize: 26, fontWeight: '800', marginTop: 8, marginBottom: 4 },
  stepLabel: { fontSize: 16, color: 'rgba(128,128,128,0.9)', marginBottom: 8 },
  error: { color: '#ff453a', fontSize: 15, marginBottom: 8, textAlign: 'center' },
  dots: { flexDirection: 'row', justifyContent: 'center', gap: 14, marginVertical: 24 },
  dot: {
    width: 14,
    height: 14,
    borderRadius: 7,
    borderWidth: 2,
    borderColor: 'rgba(128,128,128,0.4)',
  },
});

export default PinChangeScreen;
