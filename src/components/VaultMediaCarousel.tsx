import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  Image,
  Modal,
  Platform,
  Pressable,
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
  runOnJS,
  useAnimatedStyle,
  useSharedValue,
  withTiming,
} from 'react-native-reanimated';
import { useEvent } from 'expo';
import { useVideoPlayer, VideoView } from 'expo-video';
import PagerView from 'react-native-pager-view';
import { exportVaultMediaToPhotos, VaultExportError } from '../services/vaultExport';
import type { VaultMediaType } from '../services/vaultPhotos';

export type GalleryItem = {
  id: string;
  uri: string;
  mediaType: VaultMediaType;
  favorite?: boolean;
};

type Props = {
  items: GalleryItem[];
  initialIndex: number;
  visible: boolean;
  accentColor?: string;
  onClose: () => void;
  onDelete: (item: GalleryItem, index: number) => void;
  onToggleFavorite: (item: GalleryItem, index: number) => void;
  onUserActivity?: () => void;
};

type ImagePageProps = {
  uri: string;
  pageWidth: number;
  pageHeight: number;
  isActive: boolean;
  onZoomChange: (zoomed: boolean) => void;
};

const CarouselImagePage = ({
  uri,
  pageWidth,
  pageHeight,
  isActive,
  onZoomChange,
}: ImagePageProps) => {
  const scale = useSharedValue(1);
  const baseScale = useSharedValue(1);
  const translateX = useSharedValue(0);
  const translateY = useSharedValue(0);
  const panStartX = useSharedValue(0);
  const panStartY = useSharedValue(0);

  const notifyZoom = useCallback(
    (zoomed: boolean) => {
      if (isActive) {
        onZoomChange(zoomed);
      }
    },
    [isActive, onZoomChange],
  );

  useEffect(() => {
    scale.value = 1;
    baseScale.value = 1;
    translateX.value = 0;
    translateY.value = 0;
    notifyZoom(false);
  }, [uri, scale, baseScale, translateX, translateY, notifyZoom]);

  useEffect(() => {
    if (!isActive) {
      scale.value = 1;
      baseScale.value = 1;
      translateX.value = 0;
      translateY.value = 0;
      notifyZoom(false);
    }
  }, [isActive, scale, baseScale, translateX, translateY, notifyZoom]);

  const setZoomed = (zoomed: boolean) => {
    runOnJS(notifyZoom)(zoomed);
  };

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
        setZoomed(false);
      } else {
        setZoomed(true);
      }
    });

  // Only capture pan when zoomed so horizontal swipes reach PagerView.
  const pan = Gesture.Pan()
    .manualActivation(true)
    .onTouchesMove((_, state) => {
      if (scale.value > 1.02) {
        state.activate();
      } else {
        state.fail();
      }
    })
    .onBegin(() => {
      panStartX.value = translateX.value;
      panStartY.value = translateY.value;
    })
    .onUpdate((e) => {
      translateX.value = panStartX.value + e.translationX;
      translateY.value = panStartY.value + e.translationY;
    })
    .onEnd(() => {
      if (scale.value <= 1.02) {
        translateX.value = withTiming(0);
        translateY.value = withTiming(0);
        setZoomed(false);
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
        setZoomed(false);
      } else {
        scale.value = withTiming(2.5);
        baseScale.value = 2.5;
        setZoomed(true);
      }
    });

  const gesture = Gesture.Exclusive(doubleTap, Gesture.Simultaneous(pinch, pan));
  const animatedStyle = useAnimatedStyle(() => ({
    transform: [
      { translateX: translateX.value },
      { translateY: translateY.value },
      { scale: scale.value },
    ],
  }));

  return (
    <View style={[styles.page, { width: pageWidth, height: pageHeight }]} collapsable={false}>
      <GestureDetector gesture={gesture}>
        <Animated.View style={[styles.pageCenter, animatedStyle]} collapsable={false}>
          <Image
            source={{ uri }}
            style={{ width: pageWidth, height: pageHeight }}
            resizeMode="contain"
          />
        </Animated.View>
      </GestureDetector>
    </View>
  );
};

type VideoPageProps = {
  uri: string;
  isActive: boolean;
  pageWidth: number;
  pageHeight: number;
};

const CarouselVideoPage = ({ uri, isActive, pageWidth, pageHeight }: VideoPageProps) => {
  const player = useVideoPlayer(uri, (p) => {
    p.loop = false;
  });
  const { isPlaying } = useEvent(player, 'playingChange', { isPlaying: player.playing });

  useEffect(() => {
    if (!isActive) {
      player.pause();
      player.currentTime = 0;
    }
  }, [isActive, player]);

  const videoH = pageHeight - 88;
  const videoW = pageWidth;

  const togglePlayback = () => {
    if (player.playing) {
      player.pause();
    } else {
      player.play();
    }
  };

  return (
    <View
      style={[styles.page, styles.pageCenter, { width: pageWidth, height: pageHeight }]}
      collapsable={false}
      pointerEvents="box-none"
    >
      <VideoView
        style={{ width: videoW, height: videoH }}
        player={player}
        contentFit="contain"
        nativeControls={false}
        surfaceType={Platform.OS === 'android' ? 'textureView' : undefined}
      />
      <Pressable
        onPress={togglePlayback}
        style={({ pressed }) => [styles.playFab, pressed && { opacity: 0.85 }]}
        hitSlop={16}
      >
        <Text style={styles.playFabIcon}>{isPlaying ? '❚❚' : '▶'}</Text>
      </Pressable>
    </View>
  );
};

const VaultMediaCarousel = ({
  items,
  initialIndex,
  visible,
  accentColor = '#ff9500',
  onClose,
  onDelete,
  onToggleFavorite,
  onUserActivity,
}: Props) => {
  const { width, height } = useWindowDimensions();
  const insets = useSafeAreaInsets();
  const pagerRef = useRef<PagerView>(null);
  const [currentIndex, setCurrentIndex] = useState(0);
  const [pagerScrollEnabled, setPagerScrollEnabled] = useState(true);
  const [exporting, setExporting] = useState(false);

  const topBarH = insets.top + 56;
  const bottomBarH = Math.max(insets.bottom, 12) + 44;
  const pagerHeight = height - topBarH - bottomBarH;

  const safeInitial = Math.min(
    Math.max(0, initialIndex),
    Math.max(0, items.length - 1),
  );

  useEffect(() => {
    if (!visible || items.length === 0) {
      return;
    }
    const idx = Math.min(Math.max(0, initialIndex), items.length - 1);
    setCurrentIndex(idx);
    setPagerScrollEnabled(true);
    requestAnimationFrame(() => {
      pagerRef.current?.setPageWithoutAnimation(idx);
    });
  }, [visible, initialIndex, items.length]);

  const onZoomChange = useCallback((zoomed: boolean) => {
    setPagerScrollEnabled(!zoomed);
  }, []);

  const onPageSelected = useCallback(
    (e: { nativeEvent: { position: number } }) => {
      const idx = e.nativeEvent.position;
      if (idx >= 0 && idx < items.length) {
        setCurrentIndex(idx);
        setPagerScrollEnabled(true);
        onUserActivity?.();
      }
    },
    [items.length, onUserActivity],
  );

  const handleDelete = () => {
    const item = items[currentIndex];
    if (item) {
      onDelete(item, currentIndex);
    }
  };

  const handleToggleFavorite = () => {
    const item = items[currentIndex];
    if (!item) {
      return;
    }
    onUserActivity?.();
    onToggleFavorite(item, currentIndex);
  };

  const currentItem = items[currentIndex];
  const isFavorited = currentItem?.favorite === true;

  const handleExport = async () => {
    const item = items[currentIndex];
    if (!item || exporting) {
      return;
    }
    onUserActivity?.();
    setExporting(true);
    try {
      await exportVaultMediaToPhotos(item.uri);
      const label = item.mediaType === 'video' ? 'Video' : 'Photo';
      Alert.alert('Exported', `${label} saved to your Photos library.`);
    } catch (e) {
      const message =
        e instanceof VaultExportError
          ? e.message
          : 'Could not export to Photos. Try again.';
      Alert.alert('Export failed', message);
    } finally {
      setExporting(false);
    }
  };

  const total = items.length;
  const positionLabel = total > 0 ? `${currentIndex + 1} of ${total}` : '';

  if (!visible || total === 0) {
    return null;
  }

  return (
    <Modal
      visible={visible}
      animationType="fade"
      transparent
      statusBarTranslucent
      onRequestClose={onClose}
    >
      <StatusBar barStyle="light-content" />
      <View style={styles.backdrop}>
        <View style={[styles.topBar, { paddingTop: insets.top + 6 }]}>
          <Pressable
            onPress={onClose}
            style={({ pressed }) => [styles.iconBtn, pressed && styles.iconBtnPressed]}
            hitSlop={12}
            accessibilityLabel="Close"
          >
            <Text style={styles.closeIcon}>✕</Text>
          </Pressable>

          <Text style={styles.positionText}>{positionLabel}</Text>

          <View style={styles.topBarActions}>
            <Pressable
              onPress={handleToggleFavorite}
              style={({ pressed }) => [
                styles.iconBtn,
                styles.starBtn,
                isFavorited && styles.starBtnActive,
                pressed && styles.iconBtnPressed,
              ]}
              hitSlop={12}
              accessibilityLabel={isFavorited ? 'Remove from favorites' : 'Add to favorites'}
            >
              <Text style={[styles.starIcon, isFavorited && styles.starIconActive]}>
                {isFavorited ? '★' : '☆'}
              </Text>
            </Pressable>
            <Pressable
              onPress={handleDelete}
              style={({ pressed }) => [
                styles.iconBtn,
                styles.deleteBtn,
                pressed && styles.iconBtnPressed,
              ]}
              hitSlop={12}
              accessibilityLabel="Delete"
            >
              <Text style={styles.deleteIcon}>🗑</Text>
            </Pressable>
          </View>
        </View>

        <PagerView
          ref={pagerRef}
          style={[styles.pager, { height: pagerHeight }]}
          initialPage={safeInitial}
          scrollEnabled={pagerScrollEnabled}
          onPageSelected={onPageSelected}
          overdrag
        >
          {items.map((item, index) => (
            <View key={item.id} style={[styles.pageWrap, { width }]} collapsable={false}>
              {item.mediaType === 'video' ? (
                <CarouselVideoPage
                  uri={item.uri}
                  isActive={index === currentIndex && visible}
                  pageWidth={width}
                  pageHeight={pagerHeight}
                />
              ) : (
                <CarouselImagePage
                  uri={item.uri}
                  pageWidth={width}
                  pageHeight={pagerHeight}
                  isActive={index === currentIndex}
                  onZoomChange={onZoomChange}
                />
              )}
            </View>
          ))}
        </PagerView>

        <View style={[styles.bottomBar, { paddingBottom: Math.max(insets.bottom, 12) }]}>
          <Pressable
            onPress={() => void handleExport()}
            disabled={exporting}
            style={({ pressed }) => [
              styles.exportBtn,
              { borderColor: accentColor },
              exporting && styles.exportBtnDisabled,
              pressed && !exporting && { opacity: 0.9 },
            ]}
            accessibilityRole="button"
            accessibilityLabel="Export to Photos"
          >
            {exporting ? (
              <ActivityIndicator color={accentColor} size="small" />
            ) : (
              <Text style={[styles.exportBtnText, { color: accentColor }]}>
                Export to Photos
              </Text>
            )}
          </Pressable>
          <Text style={styles.hintText}>
            {items[currentIndex]?.mediaType === 'video'
              ? 'Swipe · Tap ▶ to play'
              : 'Swipe · Pinch or double-tap to zoom'}
          </Text>
        </View>
      </View>
    </Modal>
  );
};

const styles = StyleSheet.create({
  backdrop: {
    flex: 1,
    backgroundColor: '#000000',
  },
  pager: {
    flex: 1,
    width: '100%',
  },
  pageWrap: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
  },
  topBar: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 12,
    paddingBottom: 10,
    zIndex: 10,
  },
  topBarActions: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  iconBtn: {
    width: 44,
    height: 44,
    borderRadius: 22,
    backgroundColor: 'rgba(255,255,255,0.12)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  starBtn: {
    backgroundColor: 'rgba(255,255,255,0.12)',
  },
  starBtnActive: {
    backgroundColor: 'rgba(255,214,10,0.28)',
  },
  starIcon: {
    color: 'rgba(255,255,255,0.85)',
    fontSize: 24,
    fontWeight: '600',
    marginTop: -1,
  },
  starIconActive: {
    color: '#ffd60a',
  },
  deleteBtn: {
    backgroundColor: 'rgba(255,59,48,0.22)',
  },
  iconBtnPressed: {
    opacity: 0.75,
  },
  closeIcon: {
    color: '#fff',
    fontSize: 20,
    fontWeight: '600',
  },
  deleteIcon: {
    fontSize: 20,
  },
  positionText: {
    color: '#fff',
    fontSize: 17,
    fontWeight: '600',
    letterSpacing: 0.2,
  },
  page: {
    justifyContent: 'center',
    alignItems: 'center',
  },
  pageCenter: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
  },
  playFab: {
    marginTop: 24,
    width: 64,
    height: 64,
    borderRadius: 32,
    backgroundColor: 'rgba(255,255,255,0.18)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  playFabIcon: {
    color: '#fff',
    fontSize: 22,
    fontWeight: '700',
  },
  bottomBar: {
    alignItems: 'center',
    justifyContent: 'center',
    paddingTop: 8,
    paddingHorizontal: 20,
    width: '100%',
  },
  exportBtn: {
    width: '100%',
    maxWidth: 320,
    paddingVertical: 12,
    paddingHorizontal: 20,
    borderRadius: 12,
    borderWidth: 1.5,
    backgroundColor: 'rgba(255,255,255,0.08)',
    alignItems: 'center',
    justifyContent: 'center',
    minHeight: 44,
    marginBottom: 10,
  },
  exportBtnDisabled: {
    opacity: 0.6,
  },
  exportBtnText: {
    fontSize: 16,
    fontWeight: '700',
  },
  hintText: {
    color: 'rgba(255,255,255,0.4)',
    fontSize: 13,
    fontWeight: '500',
  },
});

export default VaultMediaCarousel;
