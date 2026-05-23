import * as MediaLibrary from 'expo-media-library';

export class VaultExportError extends Error {
  constructor(
    message: string,
    readonly code: 'permission_denied' | 'unavailable' | 'failed',
  ) {
    super(message);
    this.name = 'VaultExportError';
  }
}

export async function exportVaultMediaToPhotos(localUri: string): Promise<void> {
  const available = await MediaLibrary.isAvailableAsync();
  if (!available) {
    throw new VaultExportError(
      'Saving to Photos is not available on this device.',
      'unavailable',
    );
  }

  const perm = await MediaLibrary.requestPermissionsAsync(true);
  if (!perm.granted) {
    throw new VaultExportError(
      'Allow Photos access to export media to your Camera Roll.',
      'permission_denied',
    );
  }

  try {
    await MediaLibrary.saveToLibraryAsync(localUri);
  } catch {
    throw new VaultExportError('Could not save to the Photos library.', 'failed');
  }
}
