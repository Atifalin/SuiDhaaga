import * as ImagePicker from 'expo-image-picker';
import { Paths, File, Directory } from 'expo-file-system';
import * as Crypto from 'expo-crypto';

const RECEIPTS_DIR_NAME = 'receipts';

export function getReceiptDirectory(): string {
  return `${Paths.document.uri}${RECEIPTS_DIR_NAME}/`;
}

async function ensureReceiptsDirectory(): Promise<Directory> {
  const receiptsDir = new Directory(Paths.document, RECEIPTS_DIR_NAME);
  if (!receiptsDir.exists) {
    receiptsDir.create();
  }
  return receiptsDir;
}

export async function captureReceipt(): Promise<string | null> {
  try {
    const permissionResult = await ImagePicker.requestCameraPermissionsAsync();
    
    if (!permissionResult.granted) {
      console.log('Camera permission not granted');
      return null;
    }

    const result = await ImagePicker.launchCameraAsync({
      mediaTypes: ['images'],
      quality: 0.8,
      allowsEditing: false,
    });

    if (!result.canceled && result.assets && result.assets.length > 0) {
      return result.assets[0].uri;
    }
    
    return null;
  } catch (error) {
    console.error('Error capturing receipt:', error);
    return null;
  }
}

export async function pickReceiptFromGallery(): Promise<string | null> {
  try {
    const permissionResult = await ImagePicker.requestMediaLibraryPermissionsAsync();
    
    if (!permissionResult.granted) {
      console.log('Media library permission not granted');
      return null;
    }

    const result = await ImagePicker.launchImageLibraryAsync({
      mediaTypes: ['images'],
      quality: 0.8,
      allowsEditing: false,
    });

    if (!result.canceled && result.assets && result.assets.length > 0) {
      return result.assets[0].uri;
    }
    
    return null;
  } catch (error) {
    console.error('Error picking receipt from gallery:', error);
    return null;
  }
}

export async function saveReceiptToLocal(sourceUri: string): Promise<string> {
  try {
    const receiptsDir = await ensureReceiptsDirectory();

    const timestamp = Date.now();
    const randomId = Crypto.randomUUID().substring(0, 8);
    const extension = sourceUri.split('.').pop() || 'jpg';
    
    const fileName = `receipt_${timestamp}_${randomId}.${extension}`;

    const sourceFile = new File(sourceUri);
    const destFile = new File(receiptsDir, fileName);
    
    sourceFile.copy(destFile);

    return destFile.uri;
  } catch (error) {
    console.error('Error saving receipt locally:', error);
    throw error;
  }
}

export async function deleteReceipt(uri: string): Promise<void> {
  try {
    const file = new File(uri);
    if (file.exists) {
      file.delete();
    }
  } catch (error) {
    console.error('Error deleting receipt:', error);
    throw error;
  }
}
