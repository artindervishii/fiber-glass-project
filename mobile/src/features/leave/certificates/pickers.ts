import * as DocumentPicker from 'expo-document-picker';
import { File } from 'expo-file-system';
import * as ImagePicker from 'expo-image-picker';

import { ALLOWED_MIME_TYPES, photoFileName, resolveMimeType, type PickedFile } from './fileRules';

/** The camera or photo library permission was refused; the screen explains how to allow it. */
export class PickerPermissionError extends Error {
  constructor(readonly source: 'camera' | 'library') {
    super(`Picker permission denied: ${source}`);
    this.name = 'PickerPermissionError';
  }
}

const PHOTO_QUALITY = 0.7;

/**
 * Size of the file that is uploaded. The photo picker reports the original's size, but the file it
 * hands over is recompressed (`PHOTO_QUALITY`), so the file itself is measured first.
 */
function sizeOf(uri: string, reported?: number | null): number {
  const actual = new File(uri).size;
  if (actual > 0) return actual;
  return typeof reported === 'number' && reported > 0 ? reported : 0;
}

function fromImageAsset(asset: ImagePicker.ImagePickerAsset, fromCamera: boolean): PickedFile {
  const declared = asset.mimeType ?? 'image/jpeg';
  // Camera photos only get a temporary name.
  const name = photoFileName(fromCamera ? null : asset.fileName, declared);
  return {
    uri: asset.uri,
    name,
    mimeType: resolveMimeType(name, declared) ?? declared,
    sizeBytes: sizeOf(asset.uri, asset.fileSize),
  };
}

/** Takes a photo of the certificate; null when cancelled. */
export async function takePhoto(): Promise<PickedFile | null> {
  const permission = await ImagePicker.requestCameraPermissionsAsync();
  if (!permission.granted) throw new PickerPermissionError('camera');
  const result = await ImagePicker.launchCameraAsync({ mediaTypes: ['images'], quality: PHOTO_QUALITY });
  const asset = result.canceled ? null : result.assets[0];
  return asset ? fromImageAsset(asset, true) : null;
}

/** Picks a photo from the library; null when cancelled. */
export async function choosePhoto(): Promise<PickedFile | null> {
  const permission = await ImagePicker.requestMediaLibraryPermissionsAsync();
  if (!permission.granted) throw new PickerPermissionError('library');
  const result = await ImagePicker.launchImageLibraryAsync({
    mediaTypes: ['images'],
    quality: PHOTO_QUALITY,
    allowsMultipleSelection: false,
  });
  const asset = result.canceled ? null : result.assets[0];
  return asset ? fromImageAsset(asset, false) : null;
}

/** Picks a PDF or photo from the files app; null when cancelled. */
export async function chooseDocument(): Promise<PickedFile | null> {
  const result = await DocumentPicker.getDocumentAsync({
    type: ALLOWED_MIME_TYPES,
    copyToCacheDirectory: true,
    multiple: false,
  });
  const asset = result.canceled ? null : result.assets[0];
  if (!asset) return null;
  return {
    uri: asset.uri,
    name: asset.name,
    mimeType: resolveMimeType(asset.name, asset.mimeType) ?? asset.mimeType ?? 'application/octet-stream',
    sizeBytes: sizeOf(asset.uri, asset.size),
  };
}
