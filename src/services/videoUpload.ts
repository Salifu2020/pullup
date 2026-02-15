import * as FileSystem from 'expo-file-system/legacy';
import { supabase } from './supabase';
import { Alert } from 'react-native';

const BUCKET = 'facility-images';

/** Ensure URI is usable */
function normalizeUri(uri: string): string {
  if (!uri) return uri;
  const trimmed = uri.trim();
  if (trimmed.startsWith('file://') || trimmed.startsWith('content://')) return trimmed;
  if (trimmed.startsWith('/')) return `file://${trimmed}`;
  return trimmed;
}

/** Get content type for video extension */
function getVideoContentType(ext: string): string {
  const map: Record<string, string> = {
    mp4: 'video/mp4',
    mov: 'video/quicktime',
    m4v: 'video/x-m4v',
    webm: 'video/webm',
    '3gp': 'video/3gpp',
  };
  return map[ext.toLowerCase()] || 'video/mp4';
}

/**
 * Upload video file to Supabase Storage (chat video messages)
 * Supports short clips up to ~30 seconds.
 */
export async function uploadVideoToStorage(
  videoUri: string,
  filePath: string
): Promise<string | null> {
  try {
    if (!videoUri) {
      Alert.alert('Invalid Video', 'No video to upload.');
      return null;
    }

    const normalizedUri = normalizeUri(videoUri);
    const ext = videoUri.split('.').pop()?.toLowerCase().split('?')[0] || 'mp4';
    const fullPath = filePath.includes('.') ? filePath : `${filePath}.${ext}`;
    const contentType = getVideoContentType(ext);

    const base64 = await FileSystem.readAsStringAsync(normalizedUri, {
      encoding: 'base64' as any,
    });

    if (!base64?.length) {
      Alert.alert('Upload Failed', 'Video file is empty or could not be read.');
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
      console.error('Video upload error:', error);
      Alert.alert('Upload Failed', error.message || 'Failed to upload video message.');
      return null;
    }

    const { data: { publicUrl } } = supabase.storage.from(BUCKET).getPublicUrl(fullPath);
    return publicUrl;
  } catch (err: any) {
    console.error('Video upload:', err);
    Alert.alert('Upload Failed', err.message || 'Failed to upload video message.');
    return null;
  }
}
