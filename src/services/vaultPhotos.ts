import * as FileSystem from 'expo-file-system/legacy';

function vaultBaseDir(): string {
  const doc = FileSystem.documentDirectory;
  if (!doc) {
    throw new Error('Document directory is not available');
  }
  return `${doc}vault_media/`;
}

const manifestUri = () => `${vaultBaseDir()}manifest.json`;

export type VaultPhotoEntry = {
  id: string;
  relativePath: string;
  createdAt: number;
};

async function ensureVaultDir(): Promise<string> {
  const dir = vaultBaseDir();
  const info = await FileSystem.getInfoAsync(dir);
  if (!info.exists) {
    await FileSystem.makeDirectoryAsync(dir, { intermediates: true });
  }
  return dir;
}

export async function listVaultPhotos(): Promise<VaultPhotoEntry[]> {
  await ensureVaultDir();
  const man = await FileSystem.getInfoAsync(manifestUri());
  if (!man.exists) {
    return [];
  }
  try {
    const raw = await FileSystem.readAsStringAsync(manifestUri());
    const parsed = JSON.parse(raw) as VaultPhotoEntry[];
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

async function writeManifest(entries: VaultPhotoEntry[]): Promise<void> {
  await FileSystem.writeAsStringAsync(manifestUri(), JSON.stringify(entries), {
    encoding: 'utf8',
  });
}

function extensionFromUri(uri: string): string {
  const base = uri.split('?')[0] ?? uri;
  const ext = base.split('.').pop()?.toLowerCase() ?? 'jpg';
  if (['jpg', 'jpeg', 'png', 'heic', 'webp', 'gif'].includes(ext)) {
    return ext === 'jpeg' ? 'jpg' : ext;
  }
  return 'jpg';
}

export async function importPhotoFromUri(sourceUri: string): Promise<VaultPhotoEntry> {
  const dir = await ensureVaultDir();
  const id = `${Date.now()}_${Math.random().toString(36).slice(2, 10)}`;
  const ext = extensionFromUri(sourceUri);
  const relativePath = `${id}.${ext}`;
  const dest = `${dir}${relativePath}`;
  await FileSystem.copyAsync({ from: sourceUri, to: dest });
  const entry: VaultPhotoEntry = {
    id,
    relativePath,
    createdAt: Date.now(),
  };
  const list = await listVaultPhotos();
  list.push(entry);
  await writeManifest(list);
  return entry;
}

export function resolveVaultPhotoUri(entry: VaultPhotoEntry): string {
  return `${vaultBaseDir()}${entry.relativePath}`;
}

export async function deleteVaultPhoto(entry: VaultPhotoEntry): Promise<void> {
  const uri = resolveVaultPhotoUri(entry);
  const info = await FileSystem.getInfoAsync(uri);
  if (info.exists) {
    await FileSystem.deleteAsync(uri, { idempotent: true });
  }
  const list = await listVaultPhotos();
  await writeManifest(list.filter((p) => p.id !== entry.id));
}
