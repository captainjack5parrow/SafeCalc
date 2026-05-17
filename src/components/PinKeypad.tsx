import React from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import * as Haptics from 'expo-haptics';

const ROWS = [
  ['1', '2', '3'],
  ['4', '5', '6'],
  ['7', '8', '9'],
  ['', '0', 'del'],
];

type Props = {
  disabled?: boolean;
  isDark: boolean;
  onDigit: (digit: string) => void;
  onDelete: () => void;
};

const PinKeypad = ({ disabled, isDark, onDigit, onDelete }: Props) => {
  const keyBg = isDark ? 'rgba(255,255,255,0.08)' : 'rgba(0,0,0,0.06)';
  const keyText = isDark ? '#fff' : '#111';
  const delColor = isDark ? '#ff6b6b' : '#d63031';

  const tap = async (action: 'digit' | 'del') => {
    try {
      if (action === 'del') {
        await Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
      } else {
        await Haptics.selectionAsync();
      }
    } catch {
      // ignore
    }
  };

  return (
    <View style={styles.wrap}>
      {ROWS.map((row, ri) => (
        <View key={ri} style={styles.row}>
          {row.map((key) => {
            if (key === '') {
              return <View key="spacer" style={styles.keySpacer} />;
            }
            if (key === 'del') {
              return (
                <Pressable
                  key="del"
                  disabled={disabled}
                  onPress={() => {
                    void tap('del');
                    onDelete();
                  }}
                  style={({ pressed }) => [
                    styles.key,
                    { backgroundColor: keyBg },
                    pressed && styles.pressed,
                  ]}
                >
                  <Text style={[styles.delLabel, { color: delColor }]}>⌫</Text>
                </Pressable>
              );
            }
            return (
              <Pressable
                key={key}
                disabled={disabled}
                onPress={() => {
                  void tap('digit');
                  onDigit(key);
                }}
                style={({ pressed }) => [
                  styles.key,
                  { backgroundColor: keyBg },
                  pressed && styles.pressed,
                ]}
              >
                <Text style={[styles.keyLabel, { color: keyText }]}>{key}</Text>
              </Pressable>
            );
          })}
        </View>
      ))}
    </View>
  );
};

const styles = StyleSheet.create({
  wrap: {
    gap: 14,
    width: '100%',
    maxWidth: 340,
    alignSelf: 'center',
  },
  row: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    gap: 14,
  },
  key: {
    flex: 1,
    aspectRatio: 1,
    maxWidth: 96,
    borderRadius: 999,
    alignItems: 'center',
    justifyContent: 'center',
  },
  keySpacer: {
    flex: 1,
    maxWidth: 96,
  },
  keyLabel: {
    fontSize: 28,
    fontWeight: '400',
  },
  delLabel: {
    fontSize: 26,
    fontWeight: '500',
  },
  pressed: {
    opacity: 0.72,
    transform: [{ scale: 0.96 }],
  },
});

export default PinKeypad;
