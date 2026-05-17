import React, { useEffect } from 'react';
import {
  Image,
  Modal,
  Platform,
  Pressable,
  ScrollView,
  StatusBar,
  StyleSheet,
  Text,
  useWindowDimensions,
  View,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Gesture, GestureDetector } from 'react-native-gesture-handler';
import Animated, {
  clamp,
  useAnimatedStyle,
  useSharedValue,
  withTiming,
} from 'react-native-reanimated';

type Props = {
  uri: string | null;
  visible: boolean;
  onClose: () => void;
};

const VaultPhotoLightbox = ({ uri, visible, onClose }: Props) => {
  const { width, height } = useWindowDimensions();
  const insets = useSafeAreaInsets();
  const scale = useSharedValue(1);
  const baseScale = useSharedValue(1);
  const translateX = useSharedValue(0);
  const translateY = useSharedValue(0);
  const panStartX = useSharedValue(0);
  const panStartY = useSharedValue(0);

  useEffect(() => {
    if (visible && uri) {
      scale.value = 1;
      baseScale.value = 1;
      translateX.value = 0;
      translateY.value = 0;
      panStartX.value = 0;
      panStartY.value = 0;
    }
  }, [visible, uri, scale, baseScale, translateX, translateY, panStartX, panStartY]);

  const pinch = Gesture.Pinch()
    .onBegin(() => {
      baseScale.value = scale.value;
    })
    .onUpdate((e) => {
      scale.value = clamp(baseScale.value * e.scale, 1, 5);
    })
    .onEnd(() => {
      if (scale.value < 1) {
        scale.value = withTiming(1);
      }
      if (scale.value <= 1.02) {
        translateX.value = withTiming(0);
        translateY.value = withTiming(0);
      }
    });

  const pan = Gesture.Pan()
    .onBegin(() => {
      panStartX.value = translateX.value;
      panStartY.value = translateY.value;
    })
    .onUpdate((e) => {
      if (scale.value > 1.02) {
        translateX.value = panStartX.value + e.translationX;
        translateY.value = panStartY.value + e.translationY;
      }
    })
    .onEnd(() => {
      if (scale.value <= 1.02) {
        translateX.value = withTiming(0);
        translateY.value = withTiming(0);
      }
    });

  const doubleTap = Gesture.Tap()
    .numberOfTaps(2)
    .onEnd(() => {
      if (scale.value > 1.05) {
        scale.value = withTiming(1);
        baseScale.value = 1;
        translateX.value = withTiming(0);
        translateY.value = withTiming(0);
      } else {
        scale.value = withTiming(2.75);
        baseScale.value = 2.75;
      }
    });

  const gesture = Gesture.Exclusive(doubleTap, Gesture.Simultaneous(pinch, pan));

  const animatedStyle = useAnimatedStyle(() => ({
    transform: [{ translateX: translateX.value }, { translateY: translateY.value }, { scale: scale.value }],
  }));

  const imgMaxW = width - 32;
  const imgMaxH = height - insets.top - insets.bottom - 120;

  const iosZoomScroll =
    Platform.OS === 'ios' && uri ? (
      <ScrollView
        style={styles.flex}
        contentContainerStyle={styles.scrollContent}
        maximumZoomScale={5}
        minimumZoomScale={1}
        centerContent
        bouncesZoom
        showsHorizontalScrollIndicator={false}
        showsVerticalScrollIndicator={false}
      >
        <Image
          source={{ uri }}
          style={{ width: imgMaxW, height: imgMaxH }}
          resizeMode="contain"
        />
      </ScrollView>
    ) : null;

  const gestureImage =
    uri && Platform.OS !== 'ios' ? (
      <GestureDetector gesture={gesture}>
        <Animated.View style={[styles.centerBox, animatedStyle]} collapsable={false}>
          <Image
            source={{ uri }}
            style={{ width: imgMaxW, height: imgMaxH }}
            resizeMode="contain"
          />
        </Animated.View>
      </GestureDetector>
    ) : null;

  return (
    <Modal
      visible={visible && !!uri}
      animationType="fade"
      transparent
      statusBarTranslucent
      onRequestClose={onClose}
    >
      <StatusBar barStyle="light-content" />
      <View style={styles.backdrop}>
        <View style={[styles.topBar, { paddingTop: insets.top + 8 }]}>
          <Pressable
            onPress={onClose}
            style={({ pressed }) => [styles.closeBtn, pressed && { opacity: 0.85 }]}
            hitSlop={12}
          >
            <Text style={styles.closeLabel}>Close</Text>
          </Pressable>
        </View>

        <View style={styles.flex}>
          {Platform.OS === 'ios' ? iosZoomScroll : gestureImage}
        </View>

        <Text style={[styles.hint, { paddingBottom: Math.max(insets.bottom, 16) }]}>
          {Platform.OS === 'ios'
            ? 'Pinch to zoom · scroll to pan'
            : 'Pinch to zoom · double-tap to toggle zoom'}
        </Text>
      </View>
    </Modal>
  );
};

const styles = StyleSheet.create({
  backdrop: {
    flex: 1,
    backgroundColor: 'rgba(0,0,0,0.94)',
  },
  flex: {
    flex: 1,
  },
  scrollContent: {
    flexGrow: 1,
    justifyContent: 'center',
    alignItems: 'center',
  },
  centerBox: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
  },
  topBar: {
    paddingHorizontal: 16,
    paddingBottom: 8,
    alignItems: 'flex-end',
  },
  closeBtn: {
    backgroundColor: 'rgba(255,255,255,0.14)',
    paddingHorizontal: 20,
    paddingVertical: 10,
    borderRadius: 999,
  },
  closeLabel: {
    color: '#fff',
    fontSize: 16,
    fontWeight: '700',
  },
  hint: {
    textAlign: 'center',
    color: 'rgba(255,255,255,0.45)',
    fontSize: 13,
    fontWeight: '500',
    paddingHorizontal: 24,
  },
});

export default VaultPhotoLightbox;
