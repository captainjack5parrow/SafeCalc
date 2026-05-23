import React, { useState } from 'react';
import {
  KeyboardAvoidingView,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { CommonActions } from '@react-navigation/native';
import type { NativeStackScreenProps } from '@react-navigation/native-stack';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import type { RootStackParamList } from '../navigation/types';
import { useAppTheme } from '../context/AppThemeContext';
import {
  DEFAULT_SECOND_VAULT_NAME,
  getSecondVaultNameSuggestions,
  setSecondVaultName,
} from '../services/vaultNaming';

type Props = NativeStackScreenProps<RootStackParamList, 'SecondVaultName'>;

const SecondVaultNameScreen = ({ navigation }: Props) => {
  const insets = useSafeAreaInsets();
  const { isDark } = useAppTheme();
  const [name, setName] = useState(DEFAULT_SECOND_VAULT_NAME);
  const suggestions = getSecondVaultNameSuggestions();

  const bg = isDark ? '#050506' : '#f2f2f7';
  const titleC = isDark ? '#fff' : '#111';
  const subC = isDark ? 'rgba(255,255,255,0.55)' : 'rgba(0,0,0,0.45)';
  const accent = '#5ac8fa';

  const continueToPinSetup = async () => {
    await setSecondVaultName(name);
    navigation.dispatch(
      CommonActions.reset({
        index: 0,
        routes: [{ name: 'PinSetup', params: { setupKind: 'second' } }],
      }),
    );
  };

  return (
    <KeyboardAvoidingView
      style={[styles.root, { backgroundColor: bg, paddingTop: insets.top + 16 }]}
      behavior={Platform.OS === 'ios' ? 'padding' : undefined}
    >
      <ScrollView contentContainerStyle={styles.scroll} keyboardShouldPersistTaps="handled">
        <Text style={[styles.title, { color: titleC }]}>Name your second vault</Text>
        <Text style={[styles.sub, { color: subC }]}>
          Choose a label that looks natural on this device — for example a photo album or
          project folder. This name appears in menus and PIN prompts.
        </Text>
        <TextInput
          value={name}
          onChangeText={setName}
          placeholder={DEFAULT_SECOND_VAULT_NAME}
          placeholderTextColor={subC}
          style={[
            styles.input,
            {
              color: titleC,
              borderColor: isDark ? 'rgba(255,255,255,0.15)' : 'rgba(0,0,0,0.12)',
              backgroundColor: isDark ? 'rgba(255,255,255,0.08)' : '#fff',
            },
          ]}
          maxLength={32}
          autoCapitalize="words"
          returnKeyType="done"
        />

        <Text style={[styles.suggestLabel, { color: subC }]}>Suggestions</Text>
        <View style={styles.chips}>
          {suggestions.map((s) => (
            <Pressable
              key={s}
              onPress={() => setName(s)}
              style={[
                styles.chip,
                name === s && { backgroundColor: 'rgba(90,200,250,0.22)', borderColor: accent },
              ]}
            >
              <Text style={[styles.chipText, name === s && { color: accent }]}>{s}</Text>
            </Pressable>
          ))}
        </View>

        <Pressable
          onPress={() => void continueToPinSetup()}
          style={({ pressed }) => [
            styles.primaryBtn,
            { backgroundColor: accent, opacity: pressed ? 0.92 : 1 },
          ]}
        >
          <Text style={styles.primaryBtnText}>Continue</Text>
        </Pressable>
      </ScrollView>
    </KeyboardAvoidingView>
  );
};

const styles = StyleSheet.create({
  root: { flex: 1 },
  scroll: { paddingHorizontal: 24, paddingBottom: 40 },
  title: { fontSize: 28, fontWeight: '800', letterSpacing: -0.6, marginBottom: 10 },
  sub: { fontSize: 16, lineHeight: 22, marginBottom: 24 },
  input: {
    fontSize: 18,
    fontWeight: '600',
    paddingHorizontal: 16,
    paddingVertical: 14,
    borderRadius: 12,
    borderWidth: 1.5,
    marginBottom: 20,
  },
  suggestLabel: { fontSize: 14, fontWeight: '600', marginBottom: 10 },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginBottom: 28 },
  chip: {
    paddingHorizontal: 14,
    paddingVertical: 8,
    borderRadius: 999,
    borderWidth: 1,
    borderColor: 'rgba(128,128,128,0.35)',
  },
  chipText: { fontSize: 15, fontWeight: '600', color: 'rgba(128,128,128,0.95)' },
  primaryBtn: {
    paddingVertical: 16,
    borderRadius: 14,
    alignItems: 'center',
  },
  primaryBtnText: { color: '#fff', fontSize: 17, fontWeight: '700' },
});

export default SecondVaultNameScreen;
