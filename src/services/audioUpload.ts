import * as FileSystem from 'expo-file-system/legacy';
import { supabase } from './supabase';
import { Alert } from 'react-native';

const BUCKET = 'facility-images';

/** Ensure URI is usable - some platforms return paths without file:// */
function normalizeUri(uri: string): string {
  if (!uri) return uri;
  const trimmed = uri.trim();
  if (trimmed.startsWith('file://') || trimmed.startsWith('content://')) return trimmed;
  if (trimmed.startsWith('/')) return `file://${trimmed}`;
  return trimmed;
}

/**
 * Upload audio file to Supabase Storage (chat voice messages)
 */
export async function uploadAudioToStorage(
  audioUri: string,
  filePath: string
): Promise<string | null> {
  try {
    if (!audioUri) {
      Alert.alert('Invalid Audio', 'No recording to upload.');
      return null;
    }

    const normalizedUri = normalizeUri(audioUri);
    const ext = audioUri.split('.').pop()?.toLowerCase().split('?')[0] || 'm4a';
    const fullPath = filePath.includes('.') ? filePath : `${filePath}.${ext}`;

    const contentType =
      ext === 'm4a' ? 'audio/mp4' :
      ext === 'mp3' ? 'audio/mpeg' :
      ext === 'caf' ? 'audio/x-caf' :
      ext === '3gp' ? 'audio/3gpp' :
      'audio/mp4';

    const base64 = await FileSystem.readAsStringAsync(normalizedUri, {
      encoding: 'base64' as any,
    });

    if (!base64?.length) {
      Alert.alert('Upload Failed', 'Recording is empty or could not be read.');
      return null;
    }

    const binaryString = atob(base64);
    const bytes = new Uint8Array(binaryString.length);
    for (let i = 0; i < binaryString.length; i++) {
      bytes[i] = binaryString.charCodeAt(i);
    }

    const { data, error } = await supabase.storage
      .from(BUCKET)
      .upload(fullPath, bytes.buffer, {
        contentType,
        upsert: true,
      });

    if (error) {
      console.error('Audio upload error:', error);
      Alert.alert('Upload Failed', error.message || 'Failed to upload voice message.');
      return null;
    }

    const { data: { publicUrl } } = supabase.storage.from(BUCKET).getPublicUrl(fullPath);
    return publicUrl;
  } catch (err: any) {
    console.error('Audio upload:', err);
    Alert.alert('Upload Failed', err.message || 'Failed to upload voice message.');
    return null;
  }
}
