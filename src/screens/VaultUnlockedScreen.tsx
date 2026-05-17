import React, { useEffect, useRef } from 'react';
import { Animated, Easing, StyleSheet, Text, useColorScheme, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import type { NativeStackScreenProps } from '@react-navigation/native-stack';
import type { RootStackParamList } from '../navigation/types';

type Props = NativeStackScreenProps<RootStackParamList, 'VaultUnlocked'>;

const VaultUnlockedScreen = ({ navigation }: Props) => {
  const isDark = useColorScheme() === 'dark';
  const insets = useSafeAreaInsets();
  const opacity = useRef(new Animated.Value(0)).current;
  const scale = useRef(new Animated.Value(0.88)).current;
  const ring = useRef(new Animated.Value(0)).current;

  const bg = isDark ? '#050506' : '#f2f2f7';

  useEffect(() => {
    Animated.parallel([
      Animated.timing(opacity, {
        toValue: 1,
        duration: 420,
        easing: Easing.out(Easing.cubic),
        useNativeDriver: true,
      }),
      Animated.spring(scale, {
        toValue: 1,
        friction: 7,
        tension: 80,
        useNativeDriver: true,
      }),
      Animated.timing(ring, {
        toValue: 1,
        duration: 900,
        easing: Easing.out(Easing.quad),
        useNativeDriver: true,
      }),
    ]).start();

    const t = setTimeout(() => {
      navigation.replace('Vault');
    }, 1650);
    return () => clearTimeout(t);
  }, [navigation, opacity, scale, ring]);

  const ringScale = ring.interpolate({
    inputRange: [0, 1],
    outputRange: [0.85, 1.15],
  });
  const ringOpacity = ring.interpolate({
    inputRange: [0, 0.4, 1],
    outputRange: [0.5, 0.25, 0],
  });

  return (
    <View style={[styles.container, { backgroundColor: bg, paddingTop: insets.top }]}>
      <Animated.View
        style={[
          styles.ring,
          {
            opacity: ringOpacity,
            transform: [{ scale: ringScale }],
            borderColor: isDark ? 'rgba(255,149,0,0.35)' : 'rgba(255,149,0,0.45)',
          },
        ]}
      />
      <Animated.View style={[styles.card, { opacity, transform: [{ scale }] }]}>
        <View
          style={[
            styles.checkCircle,
            { backgroundColor: isDark ? 'rgba(255,149,0,0.15)' : 'rgba(255,149,0,0.2)' },
          ]}
        >
          <Text style={styles.checkMark}>✓</Text>
        </View>
        <Text style={[styles.title, { color: isDark ? '#fff' : '#111' }]}>Vault Unlocked</Text>
        <Text style={[styles.sub, { color: isDark ? 'rgba(255,255,255,0.5)' : 'rgba(0,0,0,0.45)' }]}>
          Your content is ready.
        </Text>
      </Animated.View>
    </View>
  );
};

const styles = StyleSheet.create({
  container: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  ring: {
    position: 'absolute',
    width: 200,
    height: 200,
    borderRadius: 100,
    borderWidth: 2,
  },
  card: {
    alignItems: 'center',
    paddingHorizontal: 32,
  },
  checkCircle: {
    width: 88,
    height: 88,
    borderRadius: 44,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 24,
  },
  checkMark: {
    fontSize: 40,
    color: '#ff9500',
    fontWeight: '700',
  },
  title: {
    fontSize: 26,
    fontWeight: '700',
    letterSpacing: -0.3,
    marginBottom: 8,
  },
  sub: {
    fontSize: 16,
    fontWeight: '500',
  },
});

export default VaultUnlockedScreen;
