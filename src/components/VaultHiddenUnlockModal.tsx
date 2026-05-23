import React, { useState } from 'react';
import { ActivityIndicator, Modal, Pressable, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import * as Haptics from 'expo-haptics';
import PinKeypad from './PinKeypad';
import { useAppTheme } from '../context/AppThemeContext';
import type { VaultMode } from '../services/vaultPhotos';
import {
  tryBiometricHiddenUnlock,
  unlockHiddenFolder,
  verifyVaultPinForMode,
} from '../services/vaultHidden';

const PIN_LEN = 6;

type Props = {
  visible: boolean;
  vaultMode: VaultMode;
  accentColor: string;
  vaultTitle: string;
  onClose: () => void;
  onUnlocked: () => void;
};

const VaultHiddenUnlockModal = ({
  visible,
  vaultMode,
  accentColor,
  vaultTitle,
  onClose,
  onUnlocked,
}: Props) => {
  const { isDark } = useAppTheme();
  const insets = useSafeAreaInsets();
  const [digits, setDigits] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const tryBiometric = async () => {
    setBusy(true);
    setError(null);
    const ok = await tryBiometricHiddenUnlock();
    setBusy(false);
    if (ok) {
      unlockHiddenFolder(vaultMode);
      setDigits('');
      onUnlocked();
      onClose();
      return;
    }
    setError('Biometric unlock failed. Enter your PIN.');
  };

  const onPinComplete = async (pin: string) => {
    setBusy(true);
    setError(null);
    const ok = await verifyVaultPinForMode(vaultMode, pin);
    setBusy(false);
    if (!ok) {
      setError(`Wrong ${vaultTitle} PIN`);
      setDigits('');
      try {
        await Haptics.notificationAsync(Haptics.NotificationFeedbackType.Error);
      } catch {
        // ignore
      }
      return;
    }
    unlockHiddenFolder(vaultMode);
    setDigits('');
    try {
      await Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
    } catch {
      // ignore
    }
    onUnlocked();
    onClose();
  };

  if (!visible) {
    return null;
  }

  return (
    <Modal visible={visible} animationType="fade" transparent onRequestClose={onClose}>
      <View style={styles.backdrop}>
        <View style={[styles.sheet, { paddingBottom: Math.max(insets.bottom, 20) }]}>
          <Text style={styles.title}>Unlock Hidden</Text>
          <Text style={styles.sub}>
            Confirm with Face ID or your {vaultTitle} PIN to view hidden items.
          </Text>

          <Pressable
            onPress={() => void tryBiometric()}
            disabled={busy}
            style={[styles.bioBtn, { borderColor: accentColor }]}
          >
            {busy ? (
              <ActivityIndicator color={accentColor} />
            ) : (
              <Text style={[styles.bioText, { color: accentColor }]}>Use Face ID</Text>
            )}
          </Pressable>

          <Text style={styles.or}>or enter PIN</Text>
          {error ? <Text style={styles.error}>{error}</Text> : null}

          <View style={styles.dots}>
            {Array.from({ length: PIN_LEN }).map((_, i) => (
              <View
                key={i}
                style={[
                  styles.dot,
                  i < digits.length && { backgroundColor: accentColor, borderColor: accentColor },
                ]}
              />
            ))}
          </View>

          <PinKeypad
            isDark={isDark}
            onDigit={(d) => {
              if (digits.length >= PIN_LEN || busy) return;
              const next = digits + d;
              setDigits(next);
              if (next.length === PIN_LEN) void onPinComplete(next);
            }}
            onDelete={() => setDigits((d) => d.slice(0, -1))}
          />

          <Pressable onPress={onClose} style={styles.cancel}>
            <Text style={styles.cancelText}>Cancel</Text>
          </Pressable>
        </View>
      </View>
    </Modal>
  );
};

const styles = StyleSheet.create({
  backdrop: {
    flex: 1,
    backgroundColor: 'rgba(0,0,0,0.65)',
    justifyContent: 'flex-end',
  },
  sheet: {
    backgroundColor: '#1c1c1e',
    borderTopLeftRadius: 20,
    borderTopRightRadius: 20,
    paddingHorizontal: 20,
    paddingTop: 20,
  },
  title: { color: '#fff', fontSize: 22, fontWeight: '700', textAlign: 'center' },
  sub: {
    color: 'rgba(255,255,255,0.6)',
    fontSize: 15,
    textAlign: 'center',
    marginTop: 8,
    marginBottom: 16,
    lineHeight: 20,
  },
  bioBtn: {
    paddingVertical: 14,
    borderRadius: 12,
    borderWidth: 1.5,
    alignItems: 'center',
    marginBottom: 12,
  },
  bioText: { fontSize: 17, fontWeight: '700' },
  or: { color: 'rgba(255,255,255,0.45)', textAlign: 'center', marginBottom: 8, fontSize: 14 },
  error: { color: '#ff453a', textAlign: 'center', marginBottom: 8 },
  dots: { flexDirection: 'row', justifyContent: 'center', gap: 12, marginVertical: 12 },
  dot: {
    width: 12,
    height: 12,
    borderRadius: 6,
    borderWidth: 2,
    borderColor: 'rgba(255,255,255,0.25)',
  },
  cancel: { alignItems: 'center', paddingVertical: 16 },
  cancelText: { color: 'rgba(255,255,255,0.5)', fontSize: 16, fontWeight: '600' },
});

export default VaultHiddenUnlockModal;
