import React, { useCallback, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  FlatList,
  Image,
  Pressable,
  StyleSheet,
  Text,
  useColorScheme,
  useWindowDimensions,
  View,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { CommonActions, useFocusEffect } from '@react-navigation/native';
import type { NativeStackScreenProps } from '@react-navigation/native-stack';
import * as Haptics from 'expo-haptics';
import * as ImagePicker from 'expo-image-picker';
import type { RootStackParamList } from '../navigation/types';
import VaultPhotoLightbox from '../components/VaultPhotoLightbox';
import {
  deleteVaultPhoto,
  importPhotoFromUri,
  listVaultPhotos,
  resolveVaultPhotoUri,
  type VaultPhotoEntry,
} from '../services/vaultPhotos';

type Props = NativeStackScreenProps<RootStackParamList, 'Vault'>;

const GAP = 5;

const VaultScreen = ({ navigation }: Props) => {
  const isDark = useColorScheme() === 'dark';
  const insets = useSafeAreaInsets();
  const { width } = useWindowDimensions();
  const [photos, setPhotos] = useState<VaultPhotoEntry[]>([]);
  const [loading, setLoading] = useState(true);
  const [importing, setImporting] = useState(false);
  const [previewUri, setPreviewUri] = useState<string | null>(null);

  const pad = 16;
  const colW = (width - pad * 2 - GAP * 2) / 3;

  const bg = isDark ? '#050506' : '#f2f2f7';
  const titleC = isDark ? '#fff' : '#111';
  const subC = isDark ? 'rgba(255,255,255,0.5)' : 'rgba(0,0,0,0.45)';

  const refresh = useCallback(async () => {
    const list = await listVaultPhotos();
    setPhotos([...list].sort((a, b) => b.createdAt - a.createdAt));
    setLoading(false);
  }, []);

  useFocusEffect(
    useCallback(() => {
      void refresh();
    }, [refresh]),
  );

  const onImport = async () => {
    try {
      const perm = await ImagePicker.requestMediaLibraryPermissionsAsync();
      if (!perm.granted) {
        Alert.alert(
          'Photos',
          'Allow photo access to import images into your vault.',
        );
        return;
      }
      setImporting(true);
      const res = await ImagePicker.launchImageLibraryAsync({
        mediaTypes: ImagePicker.MediaTypeOptions.Images,
        allowsMultipleSelection: true,
        quality: 0.95,
      });
      if (res.canceled || !res.assets?.length) {
        setImporting(false);
        return;
      }
      for (const asset of res.assets) {
        if (asset.uri) {
          await importPhotoFromUri(asset.uri);
        }
      }
      try {
        await Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
      } catch {
        // ignore
      }
      await refresh();
    } catch {
      Alert.alert('Import failed', 'Could not save photos to the vault.');
    } finally {
      setImporting(false);
    }
  };

  const confirmDelete = (item: VaultPhotoEntry) => {
    Alert.alert('Remove photo', 'Delete this image from your vault?', [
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
      await deleteVaultPhoto(item);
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

  const lockVault = () => {
    navigation.dispatch(
      CommonActions.reset({
        index: 0,
        routes: [{ name: 'Calculator' }],
      }),
    );
  };

  const renderItem = ({ item }: { item: VaultPhotoEntry }) => {
    const uri = resolveVaultPhotoUri(item);
    return (
      <View style={[styles.cell, { width: colW, marginBottom: GAP }]}>
        <Pressable
          accessibilityRole="imagebutton"
          accessibilityLabel="View photo"
          onPress={() => setPreviewUri(uri)}
          style={styles.thumbPress}
        >
          <Image source={{ uri }} style={[styles.thumb, { height: colW }]} />
        </Pressable>
        <Pressable
          style={({ pressed }) => [styles.trash, pressed && { opacity: 0.85 }]}
          onPress={() => confirmDelete(item)}
          hitSlop={8}
        >
          <Text style={styles.trashText}>×</Text>
        </Pressable>
      </View>
    );
  };

  return (
    <View style={[styles.root, { backgroundColor: bg, paddingTop: insets.top + 8 }]}>
      <View style={[styles.header, { paddingHorizontal: pad }]}>
        <View>
          <Text style={[styles.title, { color: titleC }]}>Vault</Text>
          <Text style={[styles.sub, { color: subC }]}>
            {photos.length} {photos.length === 1 ? 'photo' : 'photos'} · stored on device
          </Text>
        </View>
        <Pressable
          onPress={lockVault}
          style={({ pressed }) => [
            styles.lockPill,
            { opacity: pressed ? 0.8 : 1 },
          ]}
        >
          <Text style={styles.lockPillText}>Lock</Text>
        </Pressable>
      </View>

      <Pressable
        onPress={() => void onImport()}
        disabled={importing}
        style={({ pressed }) => [
          styles.importBtn,
          {
            marginHorizontal: pad,
            opacity: importing ? 0.65 : pressed ? 0.92 : 1,
          },
        ]}
      >
        {importing ? (
          <ActivityIndicator color="#fff" />
        ) : (
          <Text style={styles.importLabel}>Import Photos</Text>
        )}
      </Pressable>

      {loading ? (
        <View style={styles.centered}>
          <ActivityIndicator color="#ff9500" size="large" />
        </View>
      ) : (
        <FlatList
          data={photos}
          keyExtractor={(p) => p.id}
          numColumns={3}
          renderItem={renderItem}
          contentContainerStyle={{
            paddingHorizontal: pad,
            paddingBottom: insets.bottom + 24,
            paddingTop: 12,
          }}
          columnWrapperStyle={{ gap: GAP }}
          ListEmptyComponent={
            <Text style={[styles.empty, { color: subC }]}>
              No photos yet. Tap Import to add images — they are copied into private app storage.
            </Text>
          }
        />
      )}

      <VaultPhotoLightbox
        visible={previewUri != null}
        uri={previewUri}
        onClose={() => setPreviewUri(null)}
      />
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
  importBtn: {
    backgroundColor: '#ff9500',
    paddingVertical: 16,
    borderRadius: 14,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 4,
    shadowColor: '#ff9500',
    shadowOffset: { width: 0, height: 8 },
    shadowOpacity: 0.25,
    shadowRadius: 16,
    elevation: 6,
  },
  importLabel: {
    color: '#fff',
    fontSize: 17,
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
