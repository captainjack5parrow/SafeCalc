import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Alert,
  Platform,
  Pressable,
  StyleSheet,
  Text,
  useWindowDimensions,
  View,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import Decimal from 'decimal.js';
import * as Haptics from 'expo-haptics';
import { NativeStackScreenProps } from '@react-navigation/native-stack';
import { useAppTheme } from '../context/AppThemeContext';
import { wipeRealVault } from '../services/vaultPhotos';
import { panicWipeMessage } from '../services/vaultLabels';
import { getSecondVaultName } from '../services/vaultNaming';
import { hasDecoyPin, hasMainPin } from '../services/vaultPin';
import {
  attemptMainVaultUnlock,
  navigateAfterVaultUnlock,
  navigateToPinEntry,
} from '../services/vaultUnlock';
import { RootStackParamList } from '../navigation/types';

Decimal.set({ precision: 40, rounding: Decimal.ROUND_HALF_UP });

type Operator = '+' | '-' | 'x' | '÷' | null;

type CalcButton = {
  label: string;
  kind: 'digit' | 'utility' | 'operator' | 'equals';
  flex?: number;
};

const BUTTON_ROWS: CalcButton[][] = [
  [
    { label: 'AC', kind: 'utility' },
    { label: '+/-', kind: 'utility' },
    { label: '%', kind: 'utility' },
    { label: '÷', kind: 'operator' },
  ],
  [
    { label: '7', kind: 'digit' },
    { label: '8', kind: 'digit' },
    { label: '9', kind: 'digit' },
    { label: 'x', kind: 'operator' },
  ],
  [
    { label: '4', kind: 'digit' },
    { label: '5', kind: 'digit' },
    { label: '6', kind: 'digit' },
    { label: '-', kind: 'operator' },
  ],
  [
    { label: '1', kind: 'digit' },
    { label: '2', kind: 'digit' },
    { label: '3', kind: 'digit' },
    { label: '+', kind: 'operator' },
  ],
  [
    { label: '0', kind: 'digit', flex: 2 },
    { label: '.', kind: 'digit' },
    { label: '=', kind: 'equals' },
  ],
];

const MAX_INPUT_CHARS = 12;

/** iOS Calculator palette (light / dark) */
const IOS = {
  light: {
    bg: '#f2f2f7',
    number: '#d2d2d7',
    utility: '#c7c7cc',
    numberLabel: '#000000',
    utilityLabel: '#000000',
    display: '#000000',
  },
  dark: {
    bg: '#000000',
    number: '#333333',
    utility: '#a5a5a5',
    numberLabel: '#ffffff',
    utilityLabel: '#000000',
    display: '#ffffff',
  },
  orange: '#ff9500',
  orangeLabel: '#ffffff',
};

const formatDisplay = (value: Decimal): string => {
  if (!value.isFinite()) {
    return 'Error';
  }

  const neg = value.isNegative();
  const abs = value.abs();

  if (abs.gte(1e12) || (abs.gt(0) && abs.lt(1e-9))) {
    return value.toExponential(6);
  }

  let s = abs.toFixed(16);
  s = s.replace(/(\.\d*?[1-9])0+$/, '$1');
  s = s.replace(/\.0+$/, '');

  const parts = s.split('.');
  const intPart = parts[0] ?? '0';
  const decPart = parts[1];
  const intWithCommas = intPart.replace(/\B(?=(\d{3})+(?!\d))/g, ',');
  const body = decPart !== undefined ? `${intWithCommas}.${decPart}` : intWithCommas;
  return neg ? `-${body}` : body;
};

const parseDisplay = (text: string): Decimal => {
  let t = text.replace(/,/g, '').trim();
  if (t === '' || t === 'Error') {
    return new Decimal(0);
  }
  if (t.endsWith('.') && !t.slice(0, -1).includes('.')) {
    t = t.slice(0, -1);
  }
  if (t === '' || t === '-') {
    return new Decimal(0);
  }
  try {
    return new Decimal(t);
  } catch {
    return new Decimal(0);
  }
};

const runOperation = (left: Decimal, right: Decimal, operator: Exclude<Operator, null>): Decimal => {
  switch (operator) {
    case '+':
      return left.plus(right);
    case '-':
      return left.minus(right);
    case 'x':
      return left.times(right);
    case '÷':
      return right.isZero() ? new Decimal(Number.NaN) : left.dividedBy(right);
    default:
      return right;
  }
};

const inputCharCount = (display: string): number => display.replace(/,/g, '').replace(/^-/, '').length;

type Props = NativeStackScreenProps<RootStackParamList, 'Calculator'>;

const CalculatorScreen = ({ navigation }: Props) => {
  const { isDark: isDarkMode, preference, cycleTheme } = useAppTheme();
  const { width: windowWidth } = useWindowDimensions();
  const insets = useSafeAreaInsets();
  const palette = isDarkMode ? IOS.dark : IOS.light;

  const layout = useMemo(() => {
    const hPad = 16;
    const gap = 10;
    const usable = Math.max(0, windowWidth - hPad * 2);
    const cell = (usable - gap * 3) / 4;
    return { hPad, gap, cell };
  }, [windowWidth]);

  const styles = useMemo(
    () =>
      StyleSheet.create({
        container: {
          flex: 1,
          backgroundColor: palette.bg,
          justifyContent: 'flex-end',
          paddingHorizontal: layout.hPad,
          paddingBottom: Math.max(insets.bottom, 12),
          paddingTop: insets.top + 8,
        },
        headerRow: {
          flexDirection: 'row',
          alignItems: 'center',
          justifyContent: 'space-between',
          marginBottom: 4,
          minHeight: 28,
        },
        headerSpacer: {
          flex: 1,
        },
        themeToggle: {
          paddingHorizontal: 10,
          paddingVertical: 4,
          borderRadius: 999,
          backgroundColor: isDarkMode ? 'rgba(255,255,255,0.1)' : 'rgba(0,0,0,0.06)',
        },
        themeToggleLabel: {
          fontSize: 13,
          fontWeight: '600',
          color: isDarkMode ? 'rgba(255,255,255,0.55)' : 'rgba(0,0,0,0.45)',
        },
        displayWrap: {
          alignItems: 'flex-end',
          marginBottom: layout.gap + 6,
          paddingHorizontal: 4,
          minHeight: layout.cell * 0.9,
          justifyContent: 'flex-end',
        },
        displayText: {
          color: palette.display,
          fontSize: Math.min(88, layout.cell * 1.05),
          fontWeight: '200',
          fontVariant: ['tabular-nums'],
          ...(Platform.OS === 'ios' && { fontFamily: 'System' }),
          letterSpacing: -1.5,
          width: '100%',
          textAlign: 'right',
        },
        keypad: {
          gap: layout.gap,
        },
        row: {
          flexDirection: 'row',
          gap: layout.gap,
        },
        labelBase: {
          fontSize: Math.min(38, layout.cell * 0.48),
          includeFontPadding: false,
          textAlignVertical: 'center',
          ...(Platform.OS === 'ios' && { fontFamily: 'System' }),
        },
        numberLabel: {
          color: palette.numberLabel,
          fontWeight: '400',
        },
        utilityLabel: {
          color: palette.utilityLabel,
          fontWeight: '500',
        },
        emphasisLabel: {
          color: IOS.orangeLabel,
          fontWeight: '500',
        },
        buttonPressed: {
          opacity: isDarkMode ? 0.55 : 0.65,
        },
      }),
    [palette, layout, insets.top, insets.bottom, isDarkMode],
  );

  /** Left operand for the pending binary operation */
  const [accumulator, setAccumulator] = useState<Decimal | null>(null);
  const [pendingOperator, setPendingOperator] = useState<Operator>(null);
  /** True after tapping an operator or = — next digit replaces the entry (iOS “fresh entry”) */
  const [freshEntry, setFreshEntry] = useState(false);
  const [display, setDisplay] = useState('0');
  const [secondVaultName, setSecondVaultName] = useState('Archive');

  useEffect(() => {
    void getSecondVaultName().then(setSecondVaultName);
  }, []);

  /** For repeated = (iOS: 5+5=10, = → 15) */
  const [repeatRight, setRepeatRight] = useState<Decimal | null>(null);
  const [repeatOperator, setRepeatOperator] = useState<Operator>(null);

  const equalsLongPressFiredRef = useRef(false);
  const acLongPressFiredRef = useRef(false);
  const panicTapTimesRef = useRef<number[]>([]);
  const panicBusyRef = useRef(false);

  const PANIC_TAP_COUNT = 5;
  const PANIC_WINDOW_MS = 2000;

  const triggerHaptic = async (kind: CalcButton['kind']) => {
    try {
      if (kind === 'operator' || kind === 'equals') {
        await Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium);
        return;
      }
      await Haptics.selectionAsync();
    } catch {
      // Simulators / unsupported hardware
    }
  };

  const resetAll = () => {
    setDisplay('0');
    setAccumulator(null);
    setPendingOperator(null);
    setFreshEntry(false);
    setRepeatRight(null);
    setRepeatOperator(null);
  };

  /**
   * iOS C: if we’re waiting for the right-hand operand (op set + fresh entry), only zero the entry.
   * Otherwise clear display and all internal state (same as starting over, without the AC label).
   */
  const clearEntry = () => {
    if (pendingOperator !== null && freshEntry) {
      setDisplay('0');
      return;
    }
    setDisplay('0');
    setAccumulator(null);
    setPendingOperator(null);
    setFreshEntry(false);
    setRepeatRight(null);
    setRepeatOperator(null);
  };

  const handleDigit = (input: string) => {
    if (display === 'Error') {
      resetAll();
      setDisplay(input === '.' ? '0.' : input);
      return;
    }

    if (freshEntry) {
      // Replace a completed result (=) with a new number; don’t wipe acc while entering RHS after + − × ÷
      if (pendingOperator === null) {
        setAccumulator(null);
        setRepeatRight(null);
        setRepeatOperator(null);
      }
      setDisplay(input === '.' ? '0.' : input);
      setFreshEntry(false);
      return;
    }

    if (input === '.') {
      const raw = display.replace(/,/g, '');
      if (!raw.includes('.')) {
        setDisplay(raw === '' || raw === '0' ? '0.' : `${formatDisplay(new Decimal(raw))}.`);
      }
      return;
    }

    if (display === '0') {
      setDisplay(input);
      return;
    }

    const nextRaw = `${display.replace(/,/g, '')}${input}`;
    if (inputCharCount(nextRaw) > MAX_INPUT_CHARS) {
      return;
    }
    setDisplay(formatDisplay(new Decimal(nextRaw)));
  };

  const applyBinaryResult = (result: Decimal): boolean => {
    if (!result.isFinite()) {
      setDisplay('Error');
      setAccumulator(null);
      setPendingOperator(null);
      setFreshEntry(false);
      setRepeatRight(null);
      setRepeatOperator(null);
      return false;
    }
    const text = formatDisplay(result);
    setDisplay(text);
    setAccumulator(parseDisplay(text));
    setPendingOperator(null);
    setFreshEntry(true);
    return true;
  };

  const handleOperator = (operator: Exclude<Operator, null>) => {
    if (display === 'Error') {
      resetAll();
      return;
    }

    const entry = parseDisplay(display);

    // Change pending operator only (e.g. 5 + then ×) — still waiting for the right operand
    if (freshEntry && pendingOperator !== null && accumulator !== null) {
      setPendingOperator(operator);
      return;
    }

    // Complete chained operation: acc op entry, then start a new op with the result
    if (pendingOperator !== null && accumulator !== null && !freshEntry) {
      const result = runOperation(accumulator, entry, pendingOperator);
      if (!applyBinaryResult(result)) {
        return;
      }
      setPendingOperator(operator);
      setFreshEntry(true);
      return;
    }

    // First operand
    setAccumulator(entry);
    setPendingOperator(operator);
    setFreshEntry(true);
  };

  const handleEquals = () => {
    if (display === 'Error') {
      resetAll();
      return;
    }

    const entry = parseDisplay(display);

    // Normal binary: RHS is always what’s on screen (covers 5 + = → 5 + 5, and 5 + 5 =)
    if (pendingOperator !== null && accumulator !== null) {
      const result = runOperation(accumulator, entry, pendingOperator);
      setRepeatRight(entry);
      setRepeatOperator(pendingOperator);
      applyBinaryResult(result);
      return;
    }

    // Repeated = using last operation
    if (repeatOperator !== null && repeatRight !== null) {
      const left = parseDisplay(display);
      const result = runOperation(left, repeatRight, repeatOperator);
      applyBinaryResult(result);
    }
  };

  const handlePercent = () => {
    const currentValue = parseDisplay(display);

    if (accumulator !== null && pendingOperator !== null && !freshEntry) {
      const percentValue = accumulator.times(currentValue.dividedBy(100));
      setDisplay(formatDisplay(percentValue));
      return;
    }

    setDisplay(formatDisplay(currentValue.dividedBy(100)));
  };

  const handleToggleSign = () => {
    const currentValue = parseDisplay(display);
    setDisplay(formatDisplay(currentValue.negated()));
  };

  const triggerPanicWipe = async () => {
    if (panicBusyRef.current) {
      return;
    }
    panicBusyRef.current = true;
    panicTapTimesRef.current = [];
    try {
      await wipeRealVault();
      try {
        await Haptics.notificationAsync(Haptics.NotificationFeedbackType.Warning);
      } catch {
        // ignore
      }
      Alert.alert(
        'Main vault wiped for safety',
        panicWipeMessage(secondVaultName),
        [{ text: 'OK' }],
      );
    } catch {
      Alert.alert('Error', 'Could not wipe the real vault. Try again.');
    } finally {
      panicBusyRef.current = false;
    }
  };

  const recordEqualsTapForPanic = (): boolean => {
    const now = Date.now();
    panicTapTimesRef.current = panicTapTimesRef.current.filter((t) => now - t < PANIC_WINDOW_MS);
    panicTapTimesRef.current.push(now);
    if (panicTapTimesRef.current.length >= PANIC_TAP_COUNT) {
      panicTapTimesRef.current = [];
      void triggerPanicWipe();
      return true;
    }
    return false;
  };

  const handleEqualsLongPress = () => {
    equalsLongPressFiredRef.current = true;
    void (async () => {
      let result: Awaited<ReturnType<typeof attemptMainVaultUnlock>> = { kind: 'need_pin' };
      try {
        result = await attemptMainVaultUnlock();
      } catch {
        result = { kind: 'need_pin' };
      }

      await navigateAfterVaultUnlock(navigation, result);

      try {
        if (result.kind === 'unlocked') {
          await Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
        } else {
          await Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
        }
      } catch {
        // ignore
      }
    })();
  };

  const handleAcLongPress = () => {
    acLongPressFiredRef.current = true;
    void (async () => {
      const hasMain = await hasMainPin();
      if (!hasMain) {
        Alert.alert('Setup required', 'Create your main PIN first.');
        return;
      }
      const hasDecoy = await hasDecoyPin();
      if (!hasDecoy) {
        navigation.navigate('PinSetup', { setupKind: 'second' });
        return;
      }
      navigateToPinEntry(navigation, 'decoy');
      try {
        await Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
      } catch {
        // ignore
      }
    })();
  };

  const themeToggleLabel =
    preference === 'system' ? 'Auto' : preference === 'dark' ? 'Dark' : 'Light';

  const acLabel =
    display === '0' && accumulator === null && pendingOperator === null ? 'AC' : 'C';

  const handlePress = async (button: CalcButton) => {
    if (button.kind === 'equals') {
      if (equalsLongPressFiredRef.current) {
        equalsLongPressFiredRef.current = false;
        return;
      }
      if (recordEqualsTapForPanic()) {
        return;
      }
      await triggerHaptic('equals');
      handleEquals();
      return;
    }

    await triggerHaptic(button.kind);

    if (button.kind === 'digit') {
      handleDigit(button.label);
      return;
    }

    if (button.kind === 'utility') {
      if (button.label === 'AC') {
        if (acLongPressFiredRef.current) {
          acLongPressFiredRef.current = false;
          return;
        }
        if (acLabel === 'C') {
          clearEntry();
        } else {
          resetAll();
        }
      } else if (button.label === '+/-') {
        handleToggleSign();
      } else if (button.label === '%') {
        handlePercent();
      }
      return;
    }

    if (button.kind === 'operator') {
      handleOperator(button.label as Exclude<Operator, null>);
    }
  };

  const getButtonColors = (kind: CalcButton['kind']) => {
    switch (kind) {
      case 'utility':
        return { bg: palette.utility, labelStyle: styles.utilityLabel };
      case 'operator':
      case 'equals':
        return { bg: IOS.orange, labelStyle: styles.emphasisLabel };
      default:
        return { bg: palette.number, labelStyle: styles.numberLabel };
    }
  };

  return (
    <View style={styles.container}>
      <View style={styles.headerRow}>
        <View style={styles.headerSpacer} />
        <Pressable
          onPress={cycleTheme}
          hitSlop={10}
          style={({ pressed }) => [styles.themeToggle, pressed && styles.buttonPressed]}
          accessibilityRole="button"
          accessibilityLabel={`Theme: ${themeToggleLabel}. Tap to change.`}
        >
          <Text style={styles.themeToggleLabel}>{themeToggleLabel}</Text>
        </Pressable>
      </View>
      <View style={styles.displayWrap}>
        <Text
          numberOfLines={1}
          adjustsFontSizeToFit
          minimumFontScale={0.35}
          style={styles.displayText}
        >
          {display}
        </Text>
      </View>

      <View style={styles.keypad}>
        {BUTTON_ROWS.map((row) => (
          <View key={row.map((item) => item.label).join('_')} style={styles.row}>
            {row.map((button) => {
              const label = button.label === 'AC' ? acLabel : button.label;
              const { bg, labelStyle } = getButtonColors(button.kind);
              const isZero = button.flex === 2;
              const sizeStyle = {
                width: isZero ? layout.cell * 2 + layout.gap : layout.cell,
                height: layout.cell,
                borderRadius: layout.cell / 2,
                backgroundColor: bg,
                alignItems: 'center' as const,
                justifyContent: 'center' as const,
              };

              return (
                <Pressable
                  key={button.label}
                  onPress={() => {
                    void handlePress(button);
                  }}
                  onLongPress={
                    button.label === '='
                      ? handleEqualsLongPress
                      : button.label === 'AC'
                        ? handleAcLongPress
                        : undefined
                  }
                  delayLongPress={800}
                  style={({ pressed }) => [sizeStyle, pressed ? styles.buttonPressed : null]}
                >
                  <Text style={[styles.labelBase, labelStyle]}>{label}</Text>
                </Pressable>
              );
            })}
          </View>
        ))}
      </View>
    </View>
  );
};

export default CalculatorScreen;
