import * as FileSystem from 'expo-file-system/legacy';
import * as VideoThumbnails from 'expo-video-thumbnails';

export type VaultMode = 'real' | 'decoy';

import { APP_LOG_PREFIX } from '../constants/app';

const LOG = APP_LOG_PREFIX;

function vaultBaseDir(mode: VaultMode): string {
  const doc = FileSystem.documentDirectory;
  if (!doc) {
    throw new Error('Document directory is not available');
  }
  return mode === 'real' ? `${doc}vault_media/` : `${doc}vault_decoy_media/`;
}

const manifestUri = (mode: VaultMode) => `${vaultBaseDir(mode)}manifest.json`;

export type VaultMediaType = 'image' | 'video';

export type VaultPhotoEntry = {
  id: string;
  relativePath: string;
  createdAt: number;
  mediaType?: VaultMediaType;
  thumbnailRelativePath?: string;
  favorite?: boolean;
  hidden?: boolean;
};

const IMAGE_EXTS = new Set(['jpg', 'jpeg', 'png', 'heic', 'webp', 'gif']);
const VIDEO_EXTS = new Set(['mp4', 'mov', 'm4v', 'webm', 'avi', 'mkv', '3gp']);

async function ensureVaultDir(mode: VaultMode): Promise<string> {
  const dir = vaultBaseDir(mode);
  const info = await FileSystem.getInfoAsync(dir);
  if (!info.exists) {
    await FileSystem.makeDirectoryAsync(dir, { intermediates: true });
  }
  return dir;
}

function extensionFromPath(path: string): string {
  const base = path.split('?')[0] ?? path;
  return base.split('.').pop()?.toLowerCase() ?? 'jpg';
}

function mediaTypeFromExtension(ext: string): VaultMediaType {
  return VIDEO_EXTS.has(ext) ? 'video' : 'image';
}

function extensionFromUri(uri: string): string {
  const ext = extensionFromPath(uri);
  if (IMAGE_EXTS.has(ext)) {
    return ext === 'jpeg' ? 'jpg' : ext;
  }
  if (VIDEO_EXTS.has(ext)) {
    return ext;
  }
  return 'jpg';
}

export function getVaultMediaType(entry: VaultPhotoEntry): VaultMediaType {
  if (entry.mediaType) {
    return entry.mediaType;
  }
  return mediaTypeFromExtension(extensionFromPath(entry.relativePath));
}

async function createVideoThumbnail(
  videoUri: string,
  id: string,
  dir: string,
): Promise<string> {
  const { uri: thumbUri } = await VideoThumbnails.getThumbnailAsync(videoUri, {
    time: 500,
    quality: 0.75,
  });
  const relativePath = `${id}_thumb.jpg`;
  await FileSystem.copyAsync({ from: thumbUri, to: `${dir}${relativePath}` });
  return relativePath;
}

async function ensureVideoThumbnails(
  mode: VaultMode,
  entries: VaultPhotoEntry[],
): Promise<VaultPhotoEntry[]> {
  const dir = await ensureVaultDir(mode);
  let changed = false;
  const updated = await Promise.all(
    entries.map(async (entry) => {
      if (getVaultMediaType(entry) !== 'video' || entry.thumbnailRelativePath) {
        return entry;
      }
      try {
        const videoUri = resolveVaultPhotoUri(mode, entry);
        const thumbnailRelativePath = await createVideoThumbnail(videoUri, entry.id, dir);
        changed = true;
        return { ...entry, mediaType: 'video' as const, thumbnailRelativePath };
      } catch {
        return { ...entry, mediaType: 'video' as const };
      }
    }),
  );
  if (changed) {
    await writeManifest(mode, updated);
  }
  return updated;
}

export async function listVaultPhotos(mode: VaultMode = 'real'): Promise<VaultPhotoEntry[]> {
  await ensureVaultDir(mode);
  const man = await FileSystem.getInfoAsync(manifestUri(mode));
  if (!man.exists) {
    return [];
  }
  try {
    const raw = await FileSystem.readAsStringAsync(manifestUri(mode));
    const parsed = JSON.parse(raw) as VaultPhotoEntry[];
    const entries = Array.isArray(parsed) ? parsed : [];
    return ensureVideoThumbnails(mode, entries);
  } catch {
    return [];
  }
}

async function writeManifest(mode: VaultMode, entries: VaultPhotoEntry[]): Promise<void> {
  await FileSystem.writeAsStringAsync(manifestUri(mode), JSON.stringify(entries), {
    encoding: 'utf8',
  });
}

export async function importPhotoFromUri(
  sourceUri: string,
  mode: VaultMode = 'real',
  options?: { mediaType?: VaultMediaType },
): Promise<VaultPhotoEntry> {
  const dir = await ensureVaultDir(mode);
  const id = `${Date.now()}_${Math.random().toString(36).slice(2, 10)}`;
  const ext = extensionFromUri(sourceUri);
  const mediaType = options?.mediaType ?? mediaTypeFromExtension(ext);
  const relativePath = `${id}.${ext}`;
  const dest = `${dir}${relativePath}`;
  await FileSystem.copyAsync({ from: sourceUri, to: dest });

  let thumbnailRelativePath: string | undefined;
  if (mediaType === 'video') {
    try {
      thumbnailRelativePath = await createVideoThumbnail(sourceUri, id, dir);
    } catch {
      // optional
    }
  }

  const entry: VaultPhotoEntry = {
    id,
    relativePath,
    createdAt: Date.now(),
    mediaType,
    thumbnailRelativePath,
  };
  const list = await listVaultPhotos(mode);
  list.push(entry);
  await writeManifest(mode, list);
  return entry;
}

export function resolveVaultPhotoUri(mode: VaultMode, entry: VaultPhotoEntry): string {
  return `${vaultBaseDir(mode)}${entry.relativePath}`;
}

export function resolveVaultThumbnailUri(mode: VaultMode, entry: VaultPhotoEntry): string | null {
  if (!entry.thumbnailRelativePath) {
    return null;
  }
  return `${vaultBaseDir(mode)}${entry.thumbnailRelativePath}`;
}

async function deleteVaultPhotoFiles(mode: VaultMode, entry: VaultPhotoEntry): Promise<void> {
  const uri = resolveVaultPhotoUri(mode, entry);
  const info = await FileSystem.getInfoAsync(uri);
  if (info.exists) {
    await FileSystem.deleteAsync(uri, { idempotent: true });
  }
  if (entry.thumbnailRelativePath) {
    const thumbUri = resolveVaultThumbnailUri(mode, entry);
    if (thumbUri) {
      const thumbInfo = await FileSystem.getInfoAsync(thumbUri);
      if (thumbInfo.exists) {
        await FileSystem.deleteAsync(thumbUri, { idempotent: true });
      }
    }
  }
}

export async function deleteVaultPhoto(mode: VaultMode, entry: VaultPhotoEntry): Promise<void> {
  await deleteVaultPhotoFiles(mode, entry);
  const list = await listVaultPhotos(mode);
  await writeManifest(
    mode,
    list.filter((p) => p.id !== entry.id),
  );
}

export async function deleteVaultPhotos(
  mode: VaultMode,
  entries: VaultPhotoEntry[],
): Promise<number> {
  if (entries.length === 0) {
    return 0;
  }
  const ids = new Set(entries.map((e) => e.id));
  for (const entry of entries) {
    await deleteVaultPhotoFiles(mode, entry);
  }
  const list = await listVaultPhotos(mode);
  await writeManifest(mode, list.filter((p) => !ids.has(p.id)));
  return entries.length;
}

export async function setVaultItemsHidden(
  mode: VaultMode,
  entries: VaultPhotoEntry[],
  hidden: boolean,
): Promise<void> {
  if (entries.length === 0) {
    return;
  }
  const ids = new Set(entries.map((e) => e.id));
  const list = await listVaultPhotos(mode);
  const updated = list.map((p) => (ids.has(p.id) ? { ...p, hidden } : p));
  await writeManifest(mode, updated);
}

export async function toggleVaultFavorite(
  mode: VaultMode,
  entry: VaultPhotoEntry,
): Promise<VaultPhotoEntry> {
  const list = await listVaultPhotos(mode);
  const nextFavorite = !entry.favorite;
  const updated = list.map((p) =>
    p.id === entry.id ? { ...p, favorite: nextFavorite } : p,
  );
  await writeManifest(mode, updated);
  return { ...entry, favorite: nextFavorite };
}

/** Panic: permanently wipe all real vault media. Decoy vault is untouched. */
export async function wipeRealVault(): Promise<number> {
  const mode: VaultMode = 'real';
  const entries = await listVaultPhotos(mode);
  const count = entries.length;

  for (const entry of entries) {
    const uri = resolveVaultPhotoUri(mode, entry);
    await FileSystem.deleteAsync(uri, { idempotent: true });
    if (entry.thumbnailRelativePath) {
      const thumb = resolveVaultThumbnailUri(mode, entry);
      if (thumb) {
        await FileSystem.deleteAsync(thumb, { idempotent: true });
      }
    }
  }

  await writeManifest(mode, []);

  const dir = vaultBaseDir(mode);
  const info = await FileSystem.getInfoAsync(dir);
  if (info.exists) {
    await FileSystem.deleteAsync(dir, { idempotent: true });
  }
  await ensureVaultDir(mode);

  if (__DEV__) {
    console.log(`${LOG} Panic wipe: deleted ${count} real vault items`);
  }
  return count;
}
