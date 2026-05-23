import React, { useCallback, useEffect, useRef, useState } from 'react';
import { Animated, Easing, Pressable, StyleSheet, Text, View } from 'react-native';
import { CommonActions } from '@react-navigation/native';
import { useAppTheme } from '../context/AppThemeContext';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import type { NativeStackScreenProps } from '@react-navigation/native-stack';
import * as Haptics from 'expo-haptics';
import PinKeypad from '../components/PinKeypad';
import type { RootStackParamList } from '../navigation/types';
import { useVaultPinGate } from '../context/VaultPinGateContext';
import {
  createSecondPinTitle,
  confirmSecondPinTitle,
  secondPinSetTitle,
} from '../services/vaultLabels';
import { getSecondVaultName } from '../services/vaultNaming';
import { saveDecoyPin, saveMainPin } from '../services/vaultPin';

import { APP_LOG_PREFIX } from '../constants/app';

const LOG = APP_LOG_PREFIX;
const PIN_LEN = 6;
const SUCCESS_DELAY_MS = 1000;

type SetupStep = 'enter' | 'confirm' | 'success';

type Props = NativeStackScreenProps<RootStackParamList, 'PinSetup'>;

const PinSetupScreen = ({ navigation, route }: Props) => {
  const setupKind = route.params?.setupKind ?? 'main';
  const isSecond = setupKind === 'second';
  const [secondVaultName, setSecondVaultName] = React.useState('Archive');
  const { recheckPin } = useVaultPinGate();
  const { isDark } = useAppTheme();
  const insets = useSafeAreaInsets();
  const [step, setStep] = useState<SetupStep>('enter');
  const [firstPin, setFirstPin] = useState('');
  const [digits, setDigits] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const shake = useRef(new Animated.Value(0)).current;
  const checkScale = useRef(new Animated.Value(0)).current;
  const checkOpacity = useRef(new Animated.Value(0)).current;
  const navigatedRef = useRef(false);

  const accent = isSecond ? '#5ac8fa' : '#ff9500';

  React.useEffect(() => {
    if (isSecond) {
      void getSecondVaultName().then(setSecondVaultName);
    }
  }, [isSecond]);

  const runShake = useCallback(() => {
    shake.setValue(0);
    Animated.sequence([
      Animated.timing(shake, { toValue: 10, duration: 40, useNativeDriver: true }),
      Animated.timing(shake, { toValue: -10, duration: 40, useNativeDriver: true }),
      Animated.timing(shake, { toValue: 8, duration: 40, useNativeDriver: true }),
      Animated.timing(shake, { toValue: 0, duration: 40, useNativeDriver: true }),
    ]).start();
  }, [shake]);

  const runSuccessAnimation = useCallback(() => {
    checkScale.setValue(0.6);
    checkOpacity.setValue(0);
    Animated.parallel([
      Animated.spring(checkScale, {
        toValue: 1,
        friction: 6,
        tension: 80,
        useNativeDriver: true,
      }),
      Animated.timing(checkOpacity, {
        toValue: 1,
        duration: 280,
        easing: Easing.out(Easing.cubic),
        useNativeDriver: true,
      }),
    ]).start();
  }, [checkScale, checkOpacity]);

  const goToCalculator = useCallback(() => {
    if (navigatedRef.current) {
      return;
    }
    navigatedRef.current = true;
    navigation.dispatch(
      CommonActions.reset({
        index: 0,
        routes: [{ name: 'Calculator' }],
      }),
    );
  }, [navigation]);

  const goToNameSecondVault = useCallback(() => {
    if (navigatedRef.current) {
      return;
    }
    navigatedRef.current = true;
    navigation.dispatch(
      CommonActions.reset({
        index: 0,
        routes: [{ name: 'SecondVaultName' }],
      }),
    );
  }, [navigation]);

  const navigateAfterSuccess = useCallback(async () => {
    if (isSecond) {
      goToCalculator();
      return;
    }
    goToNameSecondVault();
  }, [goToCalculator, goToNameSecondVault, isSecond]);

  const finishSetup = useCallback(
    async (complete: string) => {
      setBusy(true);
      setError(null);
      try {
        if (isSecond) {
          await saveDecoyPin(complete);
        } else {
          await saveMainPin(complete);
        }
        try {
          await Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
        } catch {
          // ignore
        }

        setStep('success');
        setDigits('');
        runSuccessAnimation();

        await new Promise((resolve) => setTimeout(resolve, SUCCESS_DELAY_MS));
        await recheckPin();
        await navigateAfterSuccess();
      } catch (e) {
        console.log(`${LOG} PIN save failed`, e);
        setError("Couldn't save PIN. Try again.");
        runShake();
        setStep('confirm');
        setBusy(false);
        navigatedRef.current = false;
      }
    },
    [isSecond, navigateAfterSuccess, recheckPin, runShake, runSuccessAnimation],
  );

  const commitPin = async (complete: string) => {
    if (step === 'success' || busy) {
      return;
    }

    if (step === 'enter') {
      setFirstPin(complete);
      setDigits('');
      setStep('confirm');
      return;
    }

    if (complete !== firstPin) {
      try {
        await Haptics.notificationAsync(Haptics.NotificationFeedbackType.Error);
      } catch {
        // ignore
      }
      setError("PINs don't match. Try again.");
      runShake();
      setDigits('');
      setStep('enter');
      setFirstPin('');
      return;
    }

    await finishSetup(complete);
  };

  const onDigit = (d: string) => {
    if (busy || step === 'success' || digits.length >= PIN_LEN) {
      return;
    }
    setError(null);
    const next = digits + d;
    setDigits(next);
    if (next.length === PIN_LEN) {
      void commitPin(next);
    }
  };

  const onDelete = () => {
    if (busy || step === 'success') {
      return;
    }
    setError(null);
    setDigits((d) => d.slice(0, -1));
  };

  const skipSecondPinSetup = () => {
    goToCalculator();
  };

  useEffect(() => {
    navigatedRef.current = false;
  }, [setupKind]);

  const bg = isDark ? '#050506' : '#f2f2f7';
  const titleColor = isDark ? '#fff' : '#111';
  const subColor = isDark ? 'rgba(255,255,255,0.55)' : 'rgba(0,0,0,0.45)';

  const dots = Array.from({ length: PIN_LEN }, (_, i) => i < digits.length);

  if (step === 'success') {
    return (
      <View style={[styles.container, styles.centered, { backgroundColor: bg, paddingTop: insets.top }]}>
        <Animated.View
          style={[
            styles.successCircle,
            {
              opacity: checkOpacity,
              transform: [{ scale: checkScale }],
              backgroundColor: isDark ? 'rgba(52,199,89,0.18)' : 'rgba(52,199,89,0.15)',
            },
          ]}
        >
          <Text style={styles.successCheck}>✓</Text>
        </Animated.View>
        <Animated.Text style={[styles.successTitle, { color: titleColor, opacity: checkOpacity }]}>
          {isSecond ? secondPinSetTitle(secondVaultName) : 'Main PIN Set'}
        </Animated.Text>
        <Animated.Text style={[styles.successSub, { color: subColor, opacity: checkOpacity }]}>
          {isSecond ? 'Opening calculator…' : 'Next: name your second vault…'}
        </Animated.Text>
      </View>
    );
  }

  const enterTitle = isSecond ? createSecondPinTitle(secondVaultName) : 'Create Main PIN';
  const confirmTitle = isSecond ? confirmSecondPinTitle(secondVaultName) : 'Confirm Main PIN';

  return (
    <View style={[styles.container, { backgroundColor: bg, paddingTop: insets.top + 12 }]}>
      {isSecond ? (
        <Pressable onPress={skipSecondPinSetup} style={styles.skipHit}>
          <Text style={[styles.skipText, { color: subColor }]}>Skip</Text>
        </Pressable>
      ) : null}

      {isSecond ? (
        <View style={[styles.secondBadge, { backgroundColor: 'rgba(90,200,250,0.15)' }]}>
          <Text style={styles.secondBadgeText}>{secondVaultName}</Text>
        </View>
      ) : null}

      <Text style={[styles.title, { color: titleColor }]}>
        {step === 'enter' ? enterTitle : confirmTitle}
      </Text>
      <Text style={[styles.subtitle, { color: subColor }]}>
        {step === 'enter'
          ? isSecond
            ? `PIN for your ${secondVaultName} vault. Skip if you only need the main vault.`
            : 'Choose a 6-digit PIN for your private vault.'
          : 'Enter the same PIN again to confirm.'}
      </Text>

      <Animated.View style={[styles.dotsRow, { transform: [{ translateX: shake }] }]}>
        {dots.map((filled, i) => (
          <View
            key={i}
            style={[
              styles.dot,
              {
                backgroundColor: filled
                  ? accent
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

      {isSecond && step === 'enter' ? (
        <Pressable onPress={skipSecondPinSetup} style={styles.skipBottom}>
          <Text style={[styles.skipBottomText, { color: subColor }]}>
            Skip second vault PIN for now
          </Text>
        </Pressable>
      ) : null}

      <View style={{ height: Math.max(insets.bottom, 20) }} />
    </View>
  );
};

const styles = StyleSheet.create({
  container: {
    flex: 1,
    paddingHorizontal: 24,
  },
  centered: {
    alignItems: 'center',
    justifyContent: 'center',
  },
  skipHit: {
    alignSelf: 'flex-end',
    paddingVertical: 4,
    marginBottom: 8,
  },
  skipText: {
    fontSize: 16,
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
  skipBottom: {
    alignItems: 'center',
    paddingVertical: 12,
  },
  skipBottomText: {
    fontSize: 15,
    fontWeight: '600',
  },
  successCircle: {
    width: 96,
    height: 96,
    borderRadius: 48,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 24,
  },
  successCheck: {
    fontSize: 48,
    color: '#34c759',
    fontWeight: '700',
  },
  successTitle: {
    fontSize: 26,
    fontWeight: '700',
    letterSpacing: -0.4,
    marginBottom: 8,
  },
  successSub: {
    fontSize: 16,
    fontWeight: '500',
  },
});

export default PinSetupScreen;
