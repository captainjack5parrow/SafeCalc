import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ActionSheetIOS,
  ActivityIndicator,
  Alert,
  AppState,
  FlatList,
  Image,
  Modal,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  useWindowDimensions,
  View,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { CommonActions, useFocusEffect } from '@react-navigation/native';
import type { NativeStackScreenProps } from '@react-navigation/native-stack';
import * as Haptics from 'expo-haptics';
import * as ImagePicker from 'expo-image-picker';
import type { RootStackParamList } from '../navigation/types';
import VaultCameraModal from '../components/VaultCameraModal';
import VaultDateRangeModal from '../components/VaultDateRangeModal';
import VaultHiddenUnlockModal from '../components/VaultHiddenUnlockModal';
import VaultMediaCarousel, { type GalleryItem } from '../components/VaultMediaCarousel';
import { useAppTheme } from '../context/AppThemeContext';
import {
  deleteVaultPhoto,
  deleteVaultPhotos,
  getVaultMediaType,
  importPhotoFromUri,
  listVaultPhotos,
  resolveVaultPhotoUri,
  resolveVaultThumbnailUri,
  setVaultItemsHidden,
  toggleVaultFavorite,
  type VaultMediaType,
  type VaultMode,
  type VaultPhotoEntry,
} from '../services/vaultPhotos';
import {
  countFavorites,
  countHidden,
  DATE_FILTER_OPTIONS,
  defaultCustomDateRange,
  filterVaultEntries,
  formatShortDate,
  getNoResultsSubtitle,
  hasActiveFilters,
  type VaultCustomDateRange,
  type VaultDateFilter,
  type VaultLibraryTab,
} from '../services/vaultFilter';
import {
  isHiddenFolderUnlocked,
  lockAllHiddenFolders,
  lockHiddenFolder,
} from '../services/vaultHidden';
import {
  changeSecondPinLabel,
  renameSecondVaultPrompt,
  resetSecondPinMessage,
  resetSecondPinTitle,
  vaultScreenTitle,
} from '../services/vaultLabels';
import {
  getSecondVaultName,
  setSecondVaultName as persistSecondVaultName,
} from '../services/vaultNaming';
import { useVaultPinGate } from '../context/VaultPinGateContext';
import { resetDecoyPin, resetMainPin } from '../services/vaultPin';
import {
  AUTO_LOCK_OPTIONS,
  autoLockLabel,
  getAutoLockTimeoutMs,
  setAutoLockTimeoutMs,
  type AutoLockTimeoutMs,
} from '../services/vaultSettings';

type Props = NativeStackScreenProps<RootStackParamList, 'Vault'>;

const GAP = 5;

const VaultScreen = ({ navigation, route }: Props) => {
  const vaultMode: VaultMode = route.params?.vaultMode ?? 'real';
  const isDecoy = vaultMode === 'decoy';
  const { recheckPin } = useVaultPinGate();
  const { isDark } = useAppTheme();
  const insets = useSafeAreaInsets();
  const { width } = useWindowDimensions();
  const [photos, setPhotos] = useState<VaultPhotoEntry[]>([]);
  const [loading, setLoading] = useState(true);
  const [importing, setImporting] = useState(false);
  const [cameraVisible, setCameraVisible] = useState(false);
  const [galleryVisible, setGalleryVisible] = useState(false);
  const [galleryIndex, setGalleryIndex] = useState(0);
  const [selectionMode, setSelectionMode] = useState(false);
  const [selectedIds, setSelectedIds] = useState<Set<string>>(new Set());
  const [bulkDeleting, setBulkDeleting] = useState(false);
  const [autoLockMs, setAutoLockMs] = useState<AutoLockTimeoutMs>(60000);
  const [libraryTab, setLibraryTab] = useState<VaultLibraryTab>('all');
  const [searchQuery, setSearchQuery] = useState('');
  const [dateFilter, setDateFilter] = useState<VaultDateFilter>('all');
  const [customRange, setCustomRange] = useState<VaultCustomDateRange>(defaultCustomDateRange);
  const [rangeModalVisible, setRangeModalVisible] = useState(false);
  const [secondVaultName, setSecondVaultName] = useState('Archive');
  const [hiddenUnlockVisible, setHiddenUnlockVisible] = useState(false);
  const [renameVisible, setRenameVisible] = useState(false);
  const [renameDraft, setRenameDraft] = useState('');
  const autoLockTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const blockAutoLockRef = useRef(false);

  const setBlockAutoLock = useCallback((block: boolean) => {
    blockAutoLockRef.current = block;
  }, []);

  const vaultTitle = isDecoy ? secondVaultName : 'Vault';

  const accentColor = isDecoy ? '#5ac8fa' : '#ff9500';
  const btnPrimary = isDecoy ? '#5ac8fa' : '#ff9500';
  const favColor = '#ffd60a';

  const filteredPhotos = useMemo(
    () =>
      filterVaultEntries(photos, {
        tab: libraryTab,
        query: searchQuery,
        dateFilter,
        customRange: dateFilter === 'custom' ? customRange : undefined,
      }),
    [photos, libraryTab, searchQuery, dateFilter, customRange],
  );

  const showNoResults = !loading && photos.length > 0 && filteredPhotos.length === 0;
  const filtersActive = hasActiveFilters({ tab: libraryTab, query: searchQuery, dateFilter });

  const favoriteCount = useMemo(() => countFavorites(photos), [photos]);

  const galleryItems: GalleryItem[] = useMemo(
    () =>
      filteredPhotos.map((item) => {
        const isVideo = getVaultMediaType(item) === 'video';
        return {
          id: item.id,
          uri: resolveVaultPhotoUri(vaultMode, item),
          mediaType: isVideo ? 'video' : 'image',
          favorite: item.favorite === true,
        };
      }),
    [filteredPhotos, vaultMode],
  );

  const pad = 16;
  const colW = (width - pad * 2 - GAP * 2) / 3;

  const bg = isDark ? '#050506' : '#f2f2f7';
  const titleC = isDark ? '#fff' : '#111';
  const subC = isDark ? 'rgba(255,255,255,0.5)' : 'rgba(0,0,0,0.45)';

  const refresh = useCallback(async () => {
    const list = await listVaultPhotos(vaultMode);
    setPhotos([...list].sort((a, b) => b.createdAt - a.createdAt));
    setLoading(false);
  }, [vaultMode]);

  useFocusEffect(
    useCallback(() => {
      void refresh();
      void getAutoLockTimeoutMs().then(setAutoLockMs);
      void getSecondVaultName().then(setSecondVaultName);
    }, [refresh, vaultMode]),
  );

  const exitSelectionMode = useCallback(() => {
    setSelectionMode(false);
    setSelectedIds(new Set());
  }, []);

  const lockVault = useCallback(() => {
    if (autoLockTimerRef.current) {
      clearTimeout(autoLockTimerRef.current);
      autoLockTimerRef.current = null;
    }
    exitSelectionMode();
    setGalleryVisible(false);
    setCameraVisible(false);
    lockAllHiddenFolders();
    navigation.dispatch(
      CommonActions.reset({
        index: 0,
        routes: [{ name: 'Calculator' }],
      }),
    );
  }, [navigation, exitSelectionMode]);

  const clearAutoLockTimer = useCallback(() => {
    if (autoLockTimerRef.current) {
      clearTimeout(autoLockTimerRef.current);
      autoLockTimerRef.current = null;
    }
  }, []);

  const scheduleAutoLock = useCallback(() => {
    clearAutoLockTimer();
    if (autoLockMs <= 0) {
      return;
    }
    autoLockTimerRef.current = setTimeout(() => {
      lockVault();
    }, autoLockMs);
  }, [autoLockMs, clearAutoLockTimer, lockVault]);

  const bumpActivity = useCallback(() => {
    scheduleAutoLock();
  }, [scheduleAutoLock]);

  useEffect(() => {
    scheduleAutoLock();
    return clearAutoLockTimer;
  }, [scheduleAutoLock, clearAutoLockTimer]);

  useEffect(() => {
    blockAutoLockRef.current =
      cameraVisible ||
      galleryVisible ||
      importing ||
      hiddenUnlockVisible ||
      renameVisible ||
      rangeModalVisible;
  }, [
    cameraVisible,
    galleryVisible,
    importing,
    hiddenUnlockVisible,
    renameVisible,
    rangeModalVisible,
  ]);

  useEffect(() => {
    const sub = AppState.addEventListener('change', (nextState) => {
      if (nextState === 'active') {
        scheduleAutoLock();
        return;
      }
      if (nextState === 'inactive') {
        clearAutoLockTimer();
        return;
      }
      if (nextState === 'background' && autoLockMs > 0 && !blockAutoLockRef.current) {
        lockVault();
      }
    });
    return () => sub.remove();
  }, [autoLockMs, scheduleAutoLock, clearAutoLockTimer, lockVault]);

  const applyAutoLock = useCallback(
    async (value: AutoLockTimeoutMs) => {
      await setAutoLockTimeoutMs(value);
      setAutoLockMs(value);
      scheduleAutoLock();
    },
    [scheduleAutoLock],
  );

  const showAutoLockPicker = () => {
    bumpActivity();
    const labels = AUTO_LOCK_OPTIONS.map((o) => o.label);
    if (Platform.OS === 'ios') {
      ActionSheetIOS.showActionSheetWithOptions(
        {
          title: 'Auto-lock after',
          message: 'Return to calculator after inactivity.',
          options: [...labels, 'Cancel'],
          cancelButtonIndex: labels.length,
        },
        (index) => {
          if (index == null || index >= AUTO_LOCK_OPTIONS.length) {
            return;
          }
          void applyAutoLock(AUTO_LOCK_OPTIONS[index].value);
        },
      );
      return;
    }
    Alert.alert(
      'Auto-lock after',
      'Return to calculator after inactivity.',
      [
        ...AUTO_LOCK_OPTIONS.map((opt) => ({
          text: opt.label,
          onPress: () => void applyAutoLock(opt.value),
        })),
        { text: 'Cancel', style: 'cancel' },
      ],
    );
  };

  const enterSelectionMode = (entry: VaultPhotoEntry) => {
    try {
      void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium);
    } catch {
      // ignore
    }
    setSelectionMode(true);
    setSelectedIds(new Set([entry.id]));
  };

  const toggleSelected = (id: string) => {
    setSelectedIds((prev) => {
      const next = new Set(prev);
      if (next.has(id)) {
        next.delete(id);
      } else {
        next.add(id);
      }
      return next;
    });
  };

  useEffect(() => {
    if (galleryVisible || cameraVisible) {
      bumpActivity();
    }
  }, [galleryVisible, cameraVisible, bumpActivity]);

  const onItemPress = (item: VaultPhotoEntry) => {
    bumpActivity();
    if (selectionMode) {
      toggleSelected(item.id);
      try {
        void Haptics.selectionAsync();
      } catch {
        // ignore
      }
      return;
    }
    openGallery(item);
  };

  const onItemLongPress = (item: VaultPhotoEntry) => {
    if (selectionMode) {
      toggleSelected(item.id);
      return;
    }
    enterSelectionMode(item);
  };

  const saveCapturedMedia = async (uri: string, mediaType: VaultMediaType) => {
    try {
      await importPhotoFromUri(uri, vaultMode, { mediaType });
      try {
        await Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
      } catch {
        // ignore
      }
      await refresh();
    } catch {
      Alert.alert('Save failed', 'Could not save media to the vault.');
    }
  };

  const onImport = async () => {
    if (selectionMode) {
      return;
    }
    setBlockAutoLock(true);
    setImporting(true);
    try {
      const perm = await ImagePicker.requestMediaLibraryPermissionsAsync();
      if (!perm.granted) {
        Alert.alert(
          'Photos',
          'Allow photo access to import photos and videos into your vault.',
        );
        return;
      }
      const res = await ImagePicker.launchImageLibraryAsync({
        mediaTypes: ['images', 'videos'],
        allowsMultipleSelection: true,
        quality: 0.95,
        videoExportPreset: ImagePicker.VideoExportPreset.Passthrough,
      });
      if (res.canceled || !res.assets?.length) {
        setImporting(false);
        return;
      }
      for (const asset of res.assets) {
        if (asset.uri) {
          const mediaType: VaultMediaType =
            asset.type === 'video' || asset.mimeType?.startsWith('video/')
              ? 'video'
              : 'image';
          await importPhotoFromUri(asset.uri, vaultMode, { mediaType });
        }
      }
      try {
        await Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
      } catch {
        // ignore
      }
      await refresh();
    } catch {
      Alert.alert('Import failed', 'Could not save media to the vault.');
    } finally {
      setImporting(false);
      setBlockAutoLock(false);
    }
  };

  const confirmDelete = (item: VaultPhotoEntry) => {
    const label = getVaultMediaType(item) === 'video' ? 'video' : 'photo';
    Alert.alert(`Remove ${label}`, `Delete this ${label} from your vault?`, [
      { text: 'Cancel', style: 'cancel' },
      {
        text: 'Delete',
        style: 'destructive',
        onPress: () => void removePhoto(item),
      },
    ]);
  };

  const removePhoto = async (item: VaultPhotoEntry) => {
    try {
      await deleteVaultPhoto(vaultMode, item);
      try {
        await Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium);
      } catch {
        // ignore
      }
      await refresh();
    } catch {
      Alert.alert('Error', 'Could not delete the file.');
    }
  };

  const confirmBulkDelete = () => {
    const count = selectedIds.size;
    if (count === 0) {
      return;
    }
    Alert.alert(
      `Delete ${count} ${count === 1 ? 'item' : 'items'}?`,
      'This permanently removes the selected media from your vault.',
      [
        { text: 'Cancel', style: 'cancel' },
        {
          text: 'Delete',
          style: 'destructive',
          onPress: () => void performBulkDelete(),
        },
      ],
    );
  };

  const performBulkDelete = async () => {
    const toDelete = photos.filter((p) => selectedIds.has(p.id));
    if (toDelete.length === 0) {
      exitSelectionMode();
      return;
    }
    setBulkDeleting(true);
    try {
      await deleteVaultPhotos(vaultMode, toDelete);
      try {
        await Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
      } catch {
        // ignore
      }
      exitSelectionMode();
      await refresh();
    } catch {
      Alert.alert('Error', 'Could not delete selected items.');
    } finally {
      setBulkDeleting(false);
    }
  };

  const openGallery = (entry: VaultPhotoEntry) => {
    const idx = filteredPhotos.findIndex((p) => p.id === entry.id);
    setGalleryIndex(idx >= 0 ? idx : 0);
    setGalleryVisible(true);
  };

  const handleToggleFavorite = (item: GalleryItem) => {
    const entry = photos.find((p) => p.id === item.id);
    if (!entry) {
      return;
    }
    bumpActivity();
    const nextFavorite = !entry.favorite;
    setPhotos((prev) =>
      prev.map((p) => (p.id === entry.id ? { ...p, favorite: nextFavorite } : p)),
    );
    void (async () => {
      try {
        await toggleVaultFavorite(vaultMode, entry);
        try {
          await Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
        } catch {
          // ignore
        }
      } catch {
        setPhotos((prev) =>
          prev.map((p) => (p.id === entry.id ? { ...p, favorite: entry.favorite } : p)),
        );
        Alert.alert('Error', 'Could not update favorite.');
      }
    })();
  };

  const handleGalleryDelete = (item: GalleryItem, index: number) => {
    const entry = photos.find((p) => p.id === item.id);
    if (!entry) {
      return;
    }
    const label = item.mediaType === 'video' ? 'video' : 'photo';
    Alert.alert(`Delete ${label}?`, `Remove this ${label} from your vault permanently?`, [
      { text: 'Cancel', style: 'cancel' },
      {
        text: 'Delete',
        style: 'destructive',
        onPress: () => {
          void (async () => {
            await removePhoto(entry);
            const list = await listVaultPhotos(vaultMode);
            if (list.length <= 0) {
              setGalleryVisible(false);
              return;
            }
            const nextIndex = Math.min(index, list.length - 1);
            setGalleryIndex(Math.max(0, nextIndex));
          })();
        },
      },
    ]);
  };

  const confirmResetPin = () => {
    const title = isDecoy ? resetSecondPinTitle(secondVaultName) : 'Reset Main PIN?';
    const message = isDecoy
      ? resetSecondPinMessage(secondVaultName)
      : 'Removes your main PIN. You must create a new one. Main vault photos stay on this device.';
    Alert.alert(title, message, [
      { text: 'Cancel', style: 'cancel' },
      {
        text: 'Reset PIN',
        style: 'destructive',
        onPress: () => void performResetPin(),
      },
    ]);
  };

  const performResetPin = async () => {
    try {
      if (isDecoy) {
        await resetDecoyPin();
      } else {
        await resetMainPin();
      }
      try {
        await Haptics.notificationAsync(Haptics.NotificationFeedbackType.Warning);
      } catch {
        // ignore
      }
      if (isDecoy) {
        navigation.dispatch(
          CommonActions.reset({
            index: 0,
            routes: [{ name: 'Calculator' }],
          }),
        );
        return;
      }
      await recheckPin();
      navigation.dispatch(
        CommonActions.reset({
          index: 0,
          routes: [{ name: 'PinSetup', params: { setupKind: 'main' } }],
        }),
      );
    } catch {
      Alert.alert('Error', 'Could not reset PIN. Try again.');
    }
  };

  const selectedCount = selectedIds.size;

  const onDateFilterPress = (id: VaultDateFilter) => {
    bumpActivity();
    if (id === 'custom') {
      setDateFilter('custom');
      setRangeModalVisible(true);
      return;
    }
    setDateFilter(id);
  };

  const onLibraryTabPress = (tab: VaultLibraryTab) => {
    bumpActivity();
    if (tab === 'hidden' && !isHiddenFolderUnlocked(vaultMode)) {
      setHiddenUnlockVisible(true);
      return;
    }
    setLibraryTab(tab);
  };

  const showItemActions = (item: VaultPhotoEntry) => {
    bumpActivity();
    const isHidden = item.hidden === true;
    const openLabel = 'Open';
    const hideLabel = isHidden ? 'Remove from Hidden' : 'Move to Hidden';
    const deleteLabel = 'Delete';

    const run = (index: number) => {
      if (index === 0) {
        onItemPress(item);
        return;
      }
      if (index === 1) {
        void (async () => {
          await setVaultItemsHidden(vaultMode, [item], !isHidden);
          await refresh();
        })();
        return;
      }
      if (index === 2) {
        confirmDelete(item);
      }
    };

    if (Platform.OS === 'ios') {
      ActionSheetIOS.showActionSheetWithOptions(
        {
          options: [openLabel, hideLabel, deleteLabel, 'Cancel'],
          cancelButtonIndex: 3,
          destructiveButtonIndex: 2,
        },
        (idx) => {
          if (idx == null || idx === 3) return;
          run(idx);
        },
      );
      return;
    }
    Alert.alert('Item options', undefined, [
      { text: openLabel, onPress: () => run(0) },
      { text: hideLabel, onPress: () => run(1) },
      { text: deleteLabel, style: 'destructive', onPress: () => run(2) },
      { text: 'Cancel', style: 'cancel' },
    ]);
  };

  const performBulkHide = (hidden: boolean) => {
    const entries = photos.filter((p) => selectedIds.has(p.id));
    if (entries.length === 0) return;
    void (async () => {
      await setVaultItemsHidden(vaultMode, entries, hidden);
      exitSelectionMode();
      await refresh();
    })();
  };

  const hiddenCount = useMemo(() => countHidden(photos), [photos]);

  const renderItem = ({ item }: { item: VaultPhotoEntry }) => {
    const uri = resolveVaultPhotoUri(vaultMode, item);
    const isVideo = getVaultMediaType(item) === 'video';
    const thumbUri = isVideo ? resolveVaultThumbnailUri(vaultMode, item) ?? null : uri;
    const isSelected = selectedIds.has(item.id);

    return (
      <View style={[styles.cell, { width: colW, marginBottom: GAP }]}>
        <Pressable
          accessibilityRole="imagebutton"
          accessibilityLabel={
            selectionMode
              ? isSelected
                ? 'Deselect item'
                : 'Select item'
              : isVideo
                ? 'Play video'
                : 'View photo'
          }
          onPress={() => onItemPress(item)}
          onLongPress={() => {
            if (selectionMode) {
              onItemLongPress(item);
            } else {
              showItemActions(item);
            }
          }}
          delayLongPress={400}
          style={styles.thumbPress}
        >
          {thumbUri ? (
            <Image source={{ uri: thumbUri }} style={[styles.thumb, { height: colW }]} />
          ) : (
            <View style={[styles.thumb, styles.videoPlaceholder, { height: colW }]}>
              <Text style={styles.videoPlaceholderIcon}>▶</Text>
            </View>
          )}
          {selectionMode ? (
            <View
              style={[
                styles.selectOverlay,
                isSelected && { backgroundColor: `${accentColor}44` },
              ]}
              pointerEvents="none"
            >
              <View
                style={[
                  styles.checkCircle,
                  isSelected && { backgroundColor: accentColor, borderColor: accentColor },
                ]}
              >
                {isSelected ? <Text style={styles.checkMark}>✓</Text> : null}
              </View>
            </View>
          ) : null}
          {!selectionMode && isVideo ? (
            <View style={styles.playOverlay} pointerEvents="none">
              <View style={styles.playBadge}>
                <Text style={styles.playBadgeIcon}>▶</Text>
              </View>
            </View>
          ) : null}
          {!selectionMode && item.favorite ? (
            <View style={styles.favBadge} pointerEvents="none">
              <Text style={styles.favBadgeIcon}>★</Text>
            </View>
          ) : null}
          {!selectionMode && item.hidden ? (
            <View style={styles.hiddenBadge} pointerEvents="none">
              <Text style={styles.hiddenBadgeText}>Hidden</Text>
            </View>
          ) : null}
        </Pressable>
        {!selectionMode ? (
          <Pressable
            style={({ pressed }) => [styles.trash, pressed && { opacity: 0.85 }]}
            onPress={() => confirmDelete(item)}
            hitSlop={8}
          >
            <Text style={styles.trashText}>×</Text>
          </Pressable>
        ) : null}
      </View>
    );
  };

  return (
    <View
      style={[styles.root, { backgroundColor: bg, paddingTop: insets.top + 8 }]}
      onStartShouldSetResponder={() => {
        bumpActivity();
        return false;
      }}
    >
      {selectionMode ? (
        <View style={[styles.selectBarWrap, { paddingHorizontal: pad }]}>
          <View style={styles.selectBar}>
            <Pressable onPress={exitSelectionMode} hitSlop={8} style={styles.selectCancel}>
              <Text style={[styles.selectCancelText, { color: accentColor }]}>Cancel</Text>
            </Pressable>
            <Text style={[styles.selectTitle, { color: titleC }]}>
              {selectedCount} selected
            </Text>
          </View>
          <View style={styles.selectActions}>
            <Pressable
              onPress={() => performBulkHide(libraryTab !== 'hidden')}
              disabled={selectedCount === 0}
              style={({ pressed }) => [
                styles.selectActionBtn,
                { borderColor: accentColor },
                selectedCount === 0 && styles.selectDeleteDisabled,
                pressed && selectedCount > 0 && { opacity: 0.88 },
              ]}
            >
              <Text style={[styles.selectActionText, { color: accentColor }]}>
                {libraryTab === 'hidden' ? 'Unhide' : 'Hide'}
              </Text>
            </Pressable>
            <Pressable
              onPress={confirmBulkDelete}
              disabled={selectedCount === 0 || bulkDeleting}
              style={({ pressed }) => [
                styles.selectDeleteBtn,
                (selectedCount === 0 || bulkDeleting) && styles.selectDeleteDisabled,
                pressed && selectedCount > 0 && { opacity: 0.88 },
              ]}
            >
              {bulkDeleting ? (
                <ActivityIndicator color="#fff" size="small" />
              ) : (
                <Text style={styles.selectDeleteText}>Delete</Text>
              )}
            </Pressable>
          </View>
        </View>
      ) : (
        <View style={[styles.header, { paddingHorizontal: pad }]}>
          <View style={styles.headerTitles}>
            <View style={styles.titleRow}>
              <Text style={[styles.title, { color: titleC }]}>
                {vaultScreenTitle(vaultMode, secondVaultName)}
              </Text>
              {isDecoy ? (
                <View style={styles.secondPill}>
                  <Text style={styles.secondPillText}>{secondVaultName}</Text>
                </View>
              ) : null}
            </View>
            <Text style={[styles.sub, { color: subC }]}>
              {filteredPhotos.length === photos.length
                ? `${photos.length} ${photos.length === 1 ? 'item' : 'items'}`
                : `${filteredPhotos.length} of ${photos.length} items`}
              {favoriteCount > 0 ? ` · ${favoriteCount} starred` : ''}
              {hiddenCount > 0 ? ` · ${hiddenCount} hidden` : ''}
            </Text>
          </View>
          <Pressable
            onPress={lockVault}
            style={({ pressed }) => [styles.lockPill, { opacity: pressed ? 0.8 : 1 }]}
          >
            <Text style={styles.lockPillText}>Lock</Text>
          </Pressable>
        </View>
      )}

      {!selectionMode ? (
        <>
          <View style={[styles.libraryTabs, { marginHorizontal: pad }]}>
            <Pressable
              onPress={() => onLibraryTabPress('all')}
              style={[
                styles.libraryTab,
                libraryTab === 'all' && { backgroundColor: btnPrimary },
              ]}
            >
              <Text
                style={[
                  styles.libraryTabText,
                  libraryTab === 'all' && styles.libraryTabTextActive,
                ]}
              >
                All
              </Text>
            </Pressable>
            <Pressable
              onPress={() => onLibraryTabPress('favorites')}
              style={[
                styles.libraryTab,
                libraryTab === 'favorites' && { backgroundColor: favColor },
              ]}
            >
              <Text style={styles.libraryTabStar}>★</Text>
              <Text
                style={[
                  styles.libraryTabText,
                  libraryTab === 'favorites' && styles.libraryTabTextActive,
                ]}
              >
                Favorites
              </Text>
            </Pressable>
            <Pressable
              onPress={() => onLibraryTabPress('hidden')}
              style={[
                styles.libraryTab,
                libraryTab === 'hidden' && { backgroundColor: 'rgba(128,128,128,0.35)' },
              ]}
            >
              <Text style={styles.libraryTabLock}>🔒</Text>
              <Text
                style={[
                  styles.libraryTabText,
                  libraryTab === 'hidden' && styles.libraryTabTextActive,
                ]}
              >
                Hidden
              </Text>
            </Pressable>
          </View>

          <View
            style={[
              styles.searchWrap,
              {
                marginHorizontal: pad,
                backgroundColor: isDark ? 'rgba(255,255,255,0.08)' : 'rgba(0,0,0,0.06)',
              },
            ]}
          >
            <Text style={styles.searchIcon}>⌕</Text>
            <TextInput
              value={searchQuery}
              onChangeText={(text) => {
                bumpActivity();
                setSearchQuery(text);
              }}
              placeholder="Search filename or date (e.g. march 2024)"
              placeholderTextColor={subC}
              style={[styles.searchInput, { color: titleC }]}
              autoCapitalize="none"
              autoCorrect={false}
              returnKeyType="search"
            />
            {searchQuery.length > 0 ? (
              <Pressable
                onPress={() => {
                  bumpActivity();
                  setSearchQuery('');
                }}
                style={styles.searchClear}
                hitSlop={10}
                accessibilityLabel="Clear search"
              >
                <Text style={styles.searchClearText}>✕</Text>
              </Pressable>
            ) : null}
          </View>

          <ScrollView
            horizontal
            showsHorizontalScrollIndicator={false}
            contentContainerStyle={[styles.dateFilters, { paddingHorizontal: pad }]}
            style={styles.dateFiltersScroll}
          >
            {DATE_FILTER_OPTIONS.map((opt) => {
              const active = dateFilter === opt.id;
              const label =
                opt.id === 'custom' && active
                  ? `${formatShortDate(customRange.fromMs)} – ${formatShortDate(customRange.toMs)}`
                  : opt.label;
              return (
                <Pressable
                  key={opt.id}
                  onPress={() => onDateFilterPress(opt.id)}
                  style={[
                    styles.dateFilterPill,
                    opt.id === 'custom' && active && styles.dateFilterPillWide,
                    {
                      borderColor: active ? btnPrimary : isDark ? 'rgba(255,255,255,0.15)' : 'rgba(0,0,0,0.1)',
                      backgroundColor: active
                        ? isDecoy
                          ? 'rgba(90,200,250,0.18)'
                          : 'rgba(255,149,0,0.18)'
                        : isDark
                          ? 'rgba(255,255,255,0.06)'
                          : 'rgba(0,0,0,0.04)',
                    },
                  ]}
                >
                  <Text
                    style={[
                      styles.dateFilterText,
                      opt.id === 'custom' && active && styles.dateFilterTextSmall,
                      { color: active ? btnPrimary : subC },
                    ]}
                    numberOfLines={1}
                  >
                    {label}
                  </Text>
                </Pressable>
              );
            })}
          </ScrollView>

          <View style={[styles.actionRow, { marginHorizontal: pad }]}>
          <Pressable
            onPress={() => setCameraVisible(true)}
            style={({ pressed }) => [
              styles.actionBtn,
              styles.cameraBtn,
              { borderColor: btnPrimary, opacity: pressed ? 0.92 : 1 },
            ]}
          >
            <Text style={[styles.cameraBtnLabel, { color: btnPrimary }]}>Take Photo/Video</Text>
          </Pressable>
          <Pressable
            onPress={() => void onImport()}
            disabled={importing}
            style={({ pressed }) => [
              styles.actionBtn,
              styles.importBtn,
              { backgroundColor: btnPrimary, opacity: importing ? 0.65 : pressed ? 0.92 : 1 },
            ]}
          >
            {importing ? (
              <ActivityIndicator color="#fff" />
            ) : (
              <Text style={styles.importLabel}>Import</Text>
            )}
          </Pressable>
        </View>
        </>
      ) : null}

      {loading ? (
        <View style={styles.centered}>
          <ActivityIndicator color={btnPrimary} size="large" />
        </View>
      ) : (
        <FlatList
          data={filteredPhotos}
          keyExtractor={(p) => p.id}
          numColumns={3}
          renderItem={renderItem}
          style={styles.list}
          contentContainerStyle={{
            paddingHorizontal: pad,
            paddingTop: 12,
            paddingBottom: 12,
          }}
          columnWrapperStyle={{ gap: GAP }}
          ListEmptyComponent={
            showNoResults ? (
              <View style={styles.emptyWrap}>
                <Text style={[styles.emptyTitle, { color: titleC }]}>No results found</Text>
                <Text style={[styles.empty, { color: subC }]}>
                  {getNoResultsSubtitle({
                    tab: libraryTab,
                    query: searchQuery,
                    dateFilter,
                    customRange: dateFilter === 'custom' ? customRange : undefined,
                  })}
                </Text>
                {filtersActive ? (
                  <Pressable
                    onPress={() => {
                      bumpActivity();
                      setLibraryTab('all');
                      setSearchQuery('');
                      setDateFilter('all');
                    }}
                    style={[styles.clearFiltersBtn, { borderColor: btnPrimary }]}
                  >
                    <Text style={[styles.clearFiltersText, { color: btnPrimary }]}>
                      Clear filters
                    </Text>
                  </Pressable>
                ) : null}
              </View>
            ) : (
              <Text style={[styles.empty, { color: subC }]}>
                {photos.length === 0
                  ? 'No media yet. Take a photo or import files — everything stays in private app storage.'
                  : libraryTab === 'favorites'
                    ? 'No favorites yet. Open any item and tap ☆ to star it.'
                    : libraryTab === 'hidden'
                      ? 'No hidden items yet.'
                      : searchQuery.trim()
                        ? 'No results found.'
                        : 'No items match the selected date filter.'}
              </Text>
            )
          }
        />
      )}

      <View
        style={[
          styles.footer,
          {
            paddingHorizontal: pad,
            paddingBottom: Math.max(insets.bottom, 16),
            borderTopColor: isDark ? 'rgba(255,255,255,0.12)' : 'rgba(0,0,0,0.08)',
          },
        ]}
      >
        {isDecoy ? (
          <Pressable
            onPress={() => {
              bumpActivity();
              setRenameDraft(secondVaultName);
              setRenameVisible(true);
            }}
            style={({ pressed }) => [
              styles.settingsRow,
              {
                borderColor: isDark ? 'rgba(255,255,255,0.12)' : 'rgba(0,0,0,0.08)',
                backgroundColor: isDark ? 'rgba(255,255,255,0.06)' : 'rgba(0,0,0,0.04)',
              },
              pressed && { opacity: 0.88 },
            ]}
          >
            <Text style={[styles.autoLockLabel, { color: titleC }]}>
              {renameSecondVaultPrompt(secondVaultName)}
            </Text>
            <Text style={[styles.autoLockValue, { color: accentColor }]}>Edit ›</Text>
          </Pressable>
        ) : null}

        <Pressable
          onPress={() => {
            bumpActivity();
            navigation.navigate('PinChange', { pinRole: isDecoy ? 'decoy' : 'main' });
          }}
          style={({ pressed }) => [
            styles.settingsRow,
            {
              borderColor: isDark ? 'rgba(255,255,255,0.12)' : 'rgba(0,0,0,0.08)',
              backgroundColor: isDark ? 'rgba(255,255,255,0.06)' : 'rgba(0,0,0,0.04)',
            },
            pressed && { opacity: 0.88 },
          ]}
        >
          <Text style={[styles.autoLockLabel, { color: titleC }]}>
            {isDecoy ? changeSecondPinLabel(secondVaultName) : 'Change Main PIN'}
          </Text>
          <Text style={[styles.autoLockValue, { color: accentColor }]}>›</Text>
        </Pressable>

        <Pressable
          onPress={showAutoLockPicker}
          style={({ pressed }) => [
            styles.autoLockRow,
            {
              borderColor: isDark ? 'rgba(255,255,255,0.12)' : 'rgba(0,0,0,0.08)',
              backgroundColor: isDark ? 'rgba(255,255,255,0.06)' : 'rgba(0,0,0,0.04)',
            },
            pressed && { opacity: 0.88 },
          ]}
          accessibilityRole="button"
          accessibilityLabel="Auto-lock timeout"
        >
          <Text style={[styles.autoLockLabel, { color: titleC }]}>Auto-lock after</Text>
          <Text style={[styles.autoLockValue, { color: accentColor }]}>
            {autoLockLabel(autoLockMs)} ›
          </Text>
        </Pressable>

        <Pressable
          onPress={confirmResetPin}
          style={({ pressed }) => [styles.resetPinBtn, pressed && { opacity: 0.88 }]}
          accessibilityRole="button"
          accessibilityLabel="Reset Vault PIN"
        >
          <Text style={styles.resetPinLabel}>
            {isDecoy ? `Reset ${secondVaultName} PIN` : 'Reset Main PIN'}
          </Text>
        </Pressable>
      </View>

      <VaultMediaCarousel
        items={galleryItems}
        initialIndex={galleryIndex}
        visible={galleryVisible && galleryItems.length > 0 && !selectionMode}
        accentColor={accentColor}
        onClose={() => setGalleryVisible(false)}
        onDelete={handleGalleryDelete}
        onToggleFavorite={handleToggleFavorite}
        onUserActivity={bumpActivity}
      />

      <VaultCameraModal
        visible={cameraVisible}
        accentColor={accentColor}
        onClose={() => setCameraVisible(false)}
        onCaptured={(uri, mediaType) => void saveCapturedMedia(uri, mediaType)}
        onPermissionFlowStart={() => setBlockAutoLock(true)}
        onPermissionFlowEnd={() => setBlockAutoLock(false)}
      />

      <VaultDateRangeModal
        visible={rangeModalVisible}
        accentColor={accentColor}
        initialRange={customRange}
        onClose={() => setRangeModalVisible(false)}
        onApply={(range) => {
          setCustomRange(range);
          setDateFilter('custom');
          bumpActivity();
        }}
      />

      <VaultHiddenUnlockModal
        visible={hiddenUnlockVisible}
        vaultMode={vaultMode}
        accentColor={accentColor}
        vaultTitle={vaultTitle}
        onClose={() => setHiddenUnlockVisible(false)}
        onUnlocked={() => {
          setLibraryTab('hidden');
        }}
      />

      <Modal visible={renameVisible} transparent animationType="fade">
        <View style={styles.modalBackdrop}>
          <View style={[styles.modalSheet, { backgroundColor: isDark ? '#1c1c1e' : '#fff' }]}>
            <Text style={[styles.modalTitle, { color: titleC }]}>
              {renameSecondVaultPrompt(secondVaultName)}
            </Text>
            <TextInput
              value={renameDraft}
              onChangeText={setRenameDraft}
              style={[styles.modalInput, { color: titleC, borderColor: subC }]}
              maxLength={32}
            />
            <View style={styles.modalActions}>
              <Pressable onPress={() => setRenameVisible(false)} style={styles.modalCancel}>
                <Text style={styles.modalCancelText}>Cancel</Text>
              </Pressable>
              <Pressable
                onPress={() => {
                  void (async () => {
                    const name = await persistSecondVaultName(renameDraft);
                    setSecondVaultName(name);
                    setRenameVisible(false);
                  })();
                }}
                style={[styles.modalApply, { backgroundColor: accentColor }]}
              >
                <Text style={styles.modalApplyText}>Save</Text>
              </Pressable>
            </View>
          </View>
        </View>
      </Modal>
    </View>
  );
};

const styles = StyleSheet.create({
  root: {
    flex: 1,
  },
  header: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'flex-start',
    marginBottom: 16,
  },
  selectBarWrap: {
    marginBottom: 16,
    gap: 10,
  },
  selectBar: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
  },
  selectActions: {
    flexDirection: 'row',
    gap: 10,
  },
  selectActionBtn: {
    flex: 1,
    paddingVertical: 12,
    borderRadius: 10,
    borderWidth: 1.5,
    alignItems: 'center',
  },
  selectActionText: {
    fontSize: 15,
    fontWeight: '700',
  },
  selectCancel: {
    paddingVertical: 8,
    paddingRight: 8,
    minWidth: 72,
  },
  selectCancelText: {
    fontSize: 17,
    fontWeight: '600',
  },
  selectTitle: {
    fontSize: 17,
    fontWeight: '600',
    flex: 1,
    textAlign: 'center',
  },
  selectDeleteBtn: {
    backgroundColor: '#ff453a',
    paddingHorizontal: 14,
    paddingVertical: 10,
    borderRadius: 10,
    minWidth: 120,
    alignItems: 'center',
  },
  selectDeleteDisabled: {
    opacity: 0.45,
  },
  selectDeleteText: {
    color: '#fff',
    fontSize: 14,
    fontWeight: '700',
  },
  headerTitles: {
    flex: 1,
    marginRight: 8,
  },
  titleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    flexWrap: 'wrap',
  },
  secondPill: {
    backgroundColor: 'rgba(90,200,250,0.2)',
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: 999,
  },
  secondPillText: {
    color: '#5ac8fa',
    fontSize: 12,
    fontWeight: '700',
  },
  libraryTabLock: {
    fontSize: 12,
  },
  settingsRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingVertical: 14,
    paddingHorizontal: 16,
    borderRadius: 12,
    borderWidth: StyleSheet.hairlineWidth,
  },
  modalBackdrop: {
    flex: 1,
    backgroundColor: 'rgba(0,0,0,0.55)',
    justifyContent: 'center',
    padding: 24,
  },
  modalSheet: {
    borderRadius: 16,
    padding: 20,
  },
  modalTitle: {
    fontSize: 20,
    fontWeight: '700',
    marginBottom: 8,
  },
  modalInput: {
    borderWidth: 1,
    borderRadius: 10,
    paddingHorizontal: 14,
    paddingVertical: 12,
    fontSize: 16,
    marginBottom: 12,
  },
  modalActions: {
    flexDirection: 'row',
    gap: 12,
    marginTop: 8,
  },
  modalCancel: {
    flex: 1,
    paddingVertical: 14,
    borderRadius: 12,
    backgroundColor: 'rgba(128,128,128,0.15)',
    alignItems: 'center',
  },
  modalCancelText: {
    fontSize: 16,
    fontWeight: '600',
    color: 'rgba(128,128,128,0.9)',
  },
  modalApply: {
    flex: 1,
    paddingVertical: 14,
    borderRadius: 12,
    alignItems: 'center',
  },
  modalApplyText: {
    color: '#fff',
    fontSize: 16,
    fontWeight: '700',
  },
  title: {
    fontSize: 32,
    fontWeight: '800',
    letterSpacing: -0.8,
  },
  sub: {
    fontSize: 14,
    fontWeight: '500',
    marginTop: 4,
  },
  lockPill: {
    backgroundColor: 'rgba(255,59,48,0.15)',
    paddingHorizontal: 16,
    paddingVertical: 8,
    borderRadius: 999,
  },
  lockPillText: {
    color: '#ff453a',
    fontWeight: '700',
    fontSize: 15,
  },
  searchWrap: {
    flexDirection: 'row',
    alignItems: 'center',
    borderRadius: 12,
    paddingHorizontal: 12,
    paddingVertical: 10,
    marginBottom: 10,
    backgroundColor: 'rgba(128,128,128,0.12)',
    gap: 8,
  },
  searchIcon: {
    fontSize: 18,
    color: 'rgba(128,128,128,0.9)',
    fontWeight: '600',
  },
  searchInput: {
    flex: 1,
    fontSize: 16,
    fontWeight: '500',
    padding: 0,
    minHeight: 22,
  },
  searchClear: {
    width: 28,
    height: 28,
    borderRadius: 14,
    backgroundColor: 'rgba(128,128,128,0.25)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  searchClearText: {
    color: 'rgba(128,128,128,0.95)',
    fontSize: 14,
    fontWeight: '700',
  },
  libraryTabs: {
    flexDirection: 'row',
    gap: 8,
    marginBottom: 10,
  },
  libraryTab: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    paddingVertical: 10,
    borderRadius: 12,
    backgroundColor: 'rgba(128,128,128,0.12)',
  },
  libraryTabStar: {
    color: '#ffd60a',
    fontSize: 14,
    fontWeight: '700',
  },
  libraryTabText: {
    fontSize: 15,
    fontWeight: '700',
    color: 'rgba(128,128,128,0.95)',
  },
  libraryTabTextActive: {
    color: '#fff',
  },
  dateFiltersScroll: {
    marginBottom: 10,
    flexGrow: 0,
  },
  dateFilters: {
    flexDirection: 'row',
    gap: 8,
    paddingRight: 16,
  },
  dateFilterPill: {
    paddingHorizontal: 14,
    paddingVertical: 8,
    borderRadius: 999,
    borderWidth: 1,
  },
  dateFilterPillWide: {
    paddingHorizontal: 12,
    maxWidth: 220,
  },
  dateFilterText: {
    fontSize: 14,
    fontWeight: '600',
  },
  dateFilterTextSmall: {
    fontSize: 12,
  },
  actionRow: {
    flexDirection: 'row',
    gap: 10,
    marginBottom: 12,
  },
  actionBtn: {
    flex: 1,
    paddingVertical: 15,
    borderRadius: 14,
    alignItems: 'center',
    justifyContent: 'center',
    minHeight: 52,
  },
  cameraBtn: {
    backgroundColor: 'transparent',
    borderWidth: 2,
  },
  cameraBtnLabel: {
    fontSize: 15,
    fontWeight: '700',
  },
  importBtn: {
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 6 },
    shadowOpacity: 0.2,
    shadowRadius: 10,
    elevation: 4,
  },
  importLabel: {
    color: '#fff',
    fontSize: 16,
    fontWeight: '700',
  },
  list: {
    flex: 1,
  },
  footer: {
    borderTopWidth: StyleSheet.hairlineWidth,
    paddingTop: 12,
    gap: 10,
  },
  autoLockRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingVertical: 14,
    paddingHorizontal: 16,
    borderRadius: 12,
    borderWidth: StyleSheet.hairlineWidth,
  },
  autoLockLabel: {
    fontSize: 16,
    fontWeight: '600',
  },
  autoLockValue: {
    fontSize: 16,
    fontWeight: '700',
  },
  resetPinBtn: {
    backgroundColor: 'rgba(255,59,48,0.12)',
    borderWidth: 1.5,
    borderColor: '#ff453a',
    paddingVertical: 14,
    borderRadius: 12,
    alignItems: 'center',
    justifyContent: 'center',
  },
  resetPinLabel: {
    color: '#ff453a',
    fontSize: 16,
    fontWeight: '700',
  },
  cell: {
    position: 'relative',
    borderRadius: 10,
    overflow: 'hidden',
    backgroundColor: 'rgba(128,128,128,0.12)',
  },
  thumbPress: {
    width: '100%',
  },
  thumb: {
    width: '100%',
    borderRadius: 10,
    resizeMode: 'cover',
  },
  selectOverlay: {
    ...StyleSheet.absoluteFillObject,
    borderRadius: 10,
    alignItems: 'flex-end',
    justifyContent: 'flex-start',
    padding: 8,
  },
  checkCircle: {
    width: 26,
    height: 26,
    borderRadius: 13,
    borderWidth: 2,
    borderColor: 'rgba(255,255,255,0.9)',
    backgroundColor: 'rgba(0,0,0,0.35)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  checkMark: {
    color: '#fff',
    fontSize: 14,
    fontWeight: '800',
  },
  videoPlaceholder: {
    backgroundColor: 'rgba(0,0,0,0.35)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  videoPlaceholderIcon: {
    color: 'rgba(255,255,255,0.7)',
    fontSize: 28,
  },
  playOverlay: {
    ...StyleSheet.absoluteFillObject,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: 10,
    backgroundColor: 'rgba(0,0,0,0.22)',
  },
  playBadge: {
    width: 40,
    height: 40,
    borderRadius: 20,
    backgroundColor: 'rgba(0,0,0,0.55)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  playBadgeIcon: {
    color: '#fff',
    fontSize: 16,
    marginLeft: 3,
  },
  favBadge: {
    position: 'absolute',
    bottom: 6,
    left: 6,
    zIndex: 2,
    width: 26,
    height: 26,
    borderRadius: 13,
    backgroundColor: 'rgba(0,0,0,0.72)',
    borderWidth: 1.5,
    borderColor: '#ffd60a',
    alignItems: 'center',
    justifyContent: 'center',
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.35,
    shadowRadius: 3,
    elevation: 3,
  },
  favBadgeIcon: {
    color: '#ffd60a',
    fontSize: 15,
    fontWeight: '900',
    marginTop: -1,
  },
  hiddenBadge: {
    position: 'absolute',
    top: 6,
    right: 6,
    zIndex: 2,
    paddingHorizontal: 7,
    paddingVertical: 3,
    borderRadius: 6,
    backgroundColor: 'rgba(0,0,0,0.72)',
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: 'rgba(255,255,255,0.2)',
  },
  hiddenBadgeText: {
    color: 'rgba(255,255,255,0.88)',
    fontSize: 10,
    fontWeight: '700',
    letterSpacing: 0.3,
  },
  emptyWrap: {
    alignItems: 'center',
    paddingHorizontal: 28,
    marginTop: 40,
  },
  emptyTitle: {
    fontSize: 20,
    fontWeight: '700',
    marginBottom: 8,
    textAlign: 'center',
  },
  clearFiltersBtn: {
    marginTop: 20,
    paddingHorizontal: 20,
    paddingVertical: 12,
    borderRadius: 12,
    borderWidth: 1.5,
  },
  clearFiltersText: {
    fontSize: 16,
    fontWeight: '700',
  },
  trash: {
    position: 'absolute',
    top: 6,
    right: 6,
    zIndex: 2,
    width: 28,
    height: 28,
    borderRadius: 14,
    backgroundColor: 'rgba(0,0,0,0.55)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  trashText: {
    color: '#fff',
    fontSize: 22,
    fontWeight: '300',
    marginTop: -2,
  },
  centered: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
  },
  empty: {
    textAlign: 'center',
    marginTop: 48,
    paddingHorizontal: 24,
    fontSize: 16,
    lineHeight: 22,
  },
});

export default VaultScreen;
