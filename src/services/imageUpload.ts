import * as ImagePicker from 'expo-image-picker';
import * as FileSystem from 'expo-file-system/legacy';
import { supabase } from './supabase';
import { Alert } from 'react-native';

/**
 * Request image picker permissions
 */
export async function requestImagePermissions(): Promise<boolean> {
  const { status } = await ImagePicker.requestMediaLibraryPermissionsAsync();
  if (status !== 'granted') {
    Alert.alert(
      'Permission Required',
      'We need access to your photos to upload facility images.'
    );
    return false;
  }
  return true;
}

/**
 * Pick an image from the device
 */
export async function pickImage(): Promise<string | null> {
  const hasPermission = await requestImagePermissions();
  if (!hasPermission) return null;

  const result = await ImagePicker.launchImageLibraryAsync({
    mediaTypes: 'images',
    allowsEditing: true,
    aspect: [16, 9],
    quality: 0.8,
  });

  if (result.canceled || !result.assets[0]) {
    return null;
  }

  return result.assets[0].uri;
}

/**
 * Upload image to Supabase Storage
 * @param imageUri Local file URI
 * @param fileName Unique file name (e.g., facility ID or UUID)
 * @returns Public URL of uploaded image
 */
export async function uploadImageToStorage(
  imageUri: string,
  fileName: string
): Promise<string | null> {
  // Bucket name - use lowercase as shown in Buckets tab
  // Note: Supabase bucket names are case-sensitive, but we'll try variations if needed
  let bucketToUse = 'facility-images'; // Default to lowercase (as shown in Buckets tab)
  const possibleBucketNames = ['facility-images', 'FACILITY-IMAGES', 'Facility-Images'];
  
  try {
    // Try to list buckets first (may fail due to permissions)
    // This is just for logging - we'll try the upload regardless
    console.log('Checking for storage buckets...');
    const { data: buckets, error: listError } = await supabase.storage.listBuckets();
    
    if (!listError && buckets && buckets.length > 0) {
      console.log('Available buckets:', buckets.map(b => ({ name: b.name, public: b.public })));
      
      // Check for bucket case-insensitively
      const bucketName = 'facility-images';
      const foundBucket = buckets.find(b => b.name.toLowerCase() === bucketName.toLowerCase());
      
      if (foundBucket) {
        bucketToUse = foundBucket.name;
        console.log('✓ Found bucket via listing, using:', bucketToUse);
      } else {
        console.log('Bucket not found in list, will try direct upload with:', bucketToUse);
      }
    } else {
      // Can't list buckets (permission issue) - this is OK, we'll try direct upload
      if (listError) {
        console.log('Cannot list buckets (permission issue, this is OK):', listError.message);
      } else {
        console.log('No buckets returned from list (may be permission issue)');
      }
      console.log('Will try direct upload with bucket name:', bucketToUse);
    }
    
    // Validate image URI
    if (!imageUri) {
      console.error('Invalid image URI:', imageUri);
      Alert.alert('Invalid Image', 'Please select a valid image file.');
      return null;
    }

    // Get file extension - expo-image-picker typically returns JPEG
    let fileExt = 'jpg'; // default to jpg for expo-image-picker
    const uriParts = imageUri.split('.');
    if (uriParts.length > 1) {
      const ext = uriParts[uriParts.length - 1].toLowerCase().split('?')[0]; // Remove query params
      if (['jpg', 'jpeg', 'png', 'gif', 'webp'].includes(ext)) {
        fileExt = ext === 'jpeg' ? 'jpg' : ext;
      }
    }
    
    const filePath = `facilities/${fileName}.${fileExt}`;
    
    // Determine content type
    const contentType = 
      fileExt === 'png' ? 'image/png' : 
      fileExt === 'jpg' ? 'image/jpeg' :
      fileExt === 'gif' ? 'image/gif' :
      fileExt === 'webp' ? 'image/webp' :
      'image/jpeg';

    console.log('Preparing upload:', { 
      filePath, 
      contentType, 
      fileExt,
      bucket: bucketToUse,
      imageUri: imageUri.substring(0, 50) + '...'
    });

    // Read the file using expo-file-system (React Native compatible)
    // This is more reliable than fetch + blob in React Native
    console.log('Reading image file from URI:', imageUri.substring(0, 100));
    
    let arrayBuffer: ArrayBuffer;
    
    try {
      // Read file as base64 using expo-file-system
      // Use string literal 'base64' as EncodingType might not be available
      const base64 = await FileSystem.readAsStringAsync(imageUri, {
        encoding: 'base64' as any,
      });
      
      if (!base64 || base64.length === 0) {
        throw new Error('Image file is empty');
      }
      
      // Convert base64 to ArrayBuffer
      const binaryString = atob(base64);
      const bytes = new Uint8Array(binaryString.length);
      for (let i = 0; i < binaryString.length; i++) {
        bytes[i] = binaryString.charCodeAt(i);
      }
      arrayBuffer = bytes.buffer;
      
      console.log('File read successfully:', {
        base64Length: base64.length,
        arrayBufferSize: arrayBuffer.byteLength
      });
    } catch (fileReadError: any) {
      console.error('Error reading file with expo-file-system:', fileReadError);
      // Fallback: try using fetch with response.arrayBuffer() if available
      try {
        console.log('Trying fallback method with fetch...');
        const response = await fetch(imageUri);
        if (!response.ok) {
          throw new Error(`Failed to read image file: ${response.status} ${response.statusText}`);
        }
        
        // Try to get arrayBuffer directly from response
        if (typeof response.arrayBuffer === 'function') {
          arrayBuffer = await response.arrayBuffer();
          console.log('Fallback method succeeded with response.arrayBuffer()');
        } else {
          // Last resort: read as blob and convert manually
          const blob = await response.blob();
          const reader = new FileReader();
          const base64Promise = new Promise<string>((resolve, reject) => {
            reader.onloadend = () => {
              if (typeof reader.result === 'string') {
                const base64 = reader.result.includes(',') 
                  ? reader.result.split(',')[1] 
                  : reader.result;
                resolve(base64);
              } else {
                reject(new Error('Failed to convert blob to base64'));
              }
            };
            reader.onerror = reject;
            reader.readAsDataURL(blob);
          });
          
          const base64 = await base64Promise;
          const binaryString = atob(base64);
          const bytes = new Uint8Array(binaryString.length);
          for (let i = 0; i < binaryString.length; i++) {
            bytes[i] = binaryString.charCodeAt(i);
          }
          arrayBuffer = bytes.buffer;
          console.log('Fallback method succeeded with FileReader');
        }
      } catch (fallbackError: any) {
        throw new Error(`Failed to read image file: ${fileReadError.message || fallbackError.message || 'Unknown error'}`);
      }
    }
    
    if (!arrayBuffer || arrayBuffer.byteLength === 0) {
      throw new Error('Image file is empty or could not be read');
    }

    console.log('Prepared arrayBuffer for upload:', { 
      size: arrayBuffer.byteLength,
      contentType,
      filePath,
      bucket: bucketToUse
    });
    
    console.log('Uploading to Supabase Storage:', {
      bucket: bucketToUse,
      path: filePath,
      size: arrayBuffer.byteLength,
      contentType
    });
    
    // Try upload - if bucket name is wrong, try other case variations
    console.log(`Attempting upload to bucket: "${bucketToUse}"`);
    let uploadData = null;
    let uploadError = null;
    
    const { data, error } = await supabase.storage
      .from(bucketToUse)
      .upload(filePath, arrayBuffer, {
        contentType: contentType,
        upsert: true,
        cacheControl: '3600',
      });

    if (error) {
      uploadError = error;
      console.error('Upload error details:', {
        error,
        message: error.message,
        statusCode: (error as any).statusCode,
        errorCode: (error as any).error,
        name: (error as any).name,
        bucketTried: bucketToUse
      });
      
      // If bucket not found, try other case variations
      if (error.message?.includes('Bucket not found') || error.message?.includes('not found') || (error as any).statusCode === 404) {
        console.log('Bucket not found, trying other case variations...');
        
        for (const altBucketName of possibleBucketNames) {
          if (altBucketName === bucketToUse) continue; // Skip the one we just tried
          
          console.log(`Trying alternative bucket name: "${altBucketName}"`);
          const { data: altData, error: altError } = await supabase.storage
            .from(altBucketName)
            .upload(filePath, arrayBuffer, {
              contentType: contentType,
              upsert: true,
              cacheControl: '3600',
            });
          
          if (!altError && altData) {
            console.log(`✓ Success with bucket: "${altBucketName}"`);
            bucketToUse = altBucketName;
            uploadData = altData;
            uploadError = null;
            break;
          } else if (altError) {
            console.log(`Failed with "${altBucketName}":`, altError.message);
          }
        }
      }
      
      // If still have error after trying alternatives
      if (uploadError) {
        let errorMessage = uploadError.message || 'Failed to upload image.';
        
        if (uploadError.message?.includes('Bucket not found') || uploadError.message?.includes('not found') || (uploadError as any).statusCode === 404) {
          errorMessage = `Storage bucket not found.\n\nTried: ${possibleBucketNames.join(', ')}\n\nPlease check:\n1. Bucket name is exactly "facility-images" (lowercase)\n2. Bucket exists in Supabase Dashboard → Storage → Buckets\n3. Bucket is set to Public`;
        } else if (uploadError.message?.includes('new row violates row-level security') || uploadError.message?.includes('permission') || uploadError.message?.includes('denied')) {
          errorMessage = 'Permission denied.\n\nPlease check:\n1. You are an admin (check admins table)\n2. Storage policies allow INSERT for authenticated admins\n3. You are signed in';
        } else if (uploadError.message?.includes('JWT') || uploadError.message?.includes('token')) {
          errorMessage = 'Authentication error. Please sign out and sign in again.';
        }
        
        Alert.alert('Upload Failed', errorMessage);
        return null;
      }
    } else {
      uploadData = data;
      uploadError = null;
    }

    if (!uploadData) {
      console.error('Upload succeeded but no data returned');
      Alert.alert('Upload Failed', 'Upload completed but no file data was returned.');
      return null;
    }

    console.log('Upload response data:', uploadData);

    // Get public URL
    const {
      data: { publicUrl },
    } = supabase.storage.from(bucketToUse).getPublicUrl(filePath);

    console.log('Image uploaded successfully, public URL:', publicUrl);
    
    // Verify the uploaded file is accessible
    try {
      const verifyResponse = await fetch(publicUrl, { method: 'HEAD' });
      console.log('Verification response:', {
        ok: verifyResponse.ok,
        status: verifyResponse.status,
        contentType: verifyResponse.headers.get('content-type'),
        contentLength: verifyResponse.headers.get('content-length')
      });
      
      if (!verifyResponse.ok) {
        console.warn('Uploaded image verification failed:', verifyResponse.status, verifyResponse.statusText);
        Alert.alert('Warning', 'Image uploaded but may not be accessible. Status: ' + verifyResponse.status);
      } else {
        const responseContentType = verifyResponse.headers.get('content-type');
        console.log('Image verified - Content-Type:', responseContentType);
        if (!responseContentType || !responseContentType.startsWith('image/')) {
          console.warn('Warning: Uploaded file does not have image content-type:', responseContentType);
        }
      }
    } catch (verifyError) {
      console.warn('Could not verify uploaded image:', verifyError);
    }
    
    return publicUrl;
  } catch (error: any) {
    console.error('Error uploading image:', error);
    Alert.alert('Upload Failed', error.message || 'Failed to upload image. Please check your network connection and storage setup.');
    return null;
  }
}

/**
 * Upload profile picture to Supabase Storage
 * @param imageUri Local file URI
 * @param userId User ID
 * @returns Public URL of uploaded image
 */
export async function uploadProfilePicture(
  imageUri: string,
  userId: string
): Promise<string | null> {
  const bucketToUse = 'user-avatars';
  const possibleBucketNames = ['user-avatars', 'USER-AVATARS', 'User-Avatars'];
  
  try {
    // Validate image URI
    if (!imageUri) {
      console.error('Invalid image URI:', imageUri);
      Alert.alert('Invalid Image', 'Please select a valid image file.');
      return null;
    }

    // Get file extension
    let fileExt = 'jpg';
    const uriParts = imageUri.split('.');
    if (uriParts.length > 1) {
      const ext = uriParts[uriParts.length - 1].toLowerCase().split('?')[0];
      if (['jpg', 'jpeg', 'png', 'gif', 'webp'].includes(ext)) {
        fileExt = ext === 'jpeg' ? 'jpg' : ext;
      }
    }
    
    const filePath = `avatars/${userId}.${fileExt}`;
    
    // Determine content type
    const contentType = 
      fileExt === 'png' ? 'image/png' : 
      fileExt === 'jpg' ? 'image/jpeg' :
      fileExt === 'gif' ? 'image/gif' :
      fileExt === 'webp' ? 'image/webp' :
      'image/jpeg';

    // Read the file using expo-file-system
    const base64 = await FileSystem.readAsStringAsync(imageUri, {
      encoding: 'base64' as any,
    });
    
    if (!base64 || base64.length === 0) {
      throw new Error('Image file is empty');
    }
    
    // Convert base64 to ArrayBuffer
    const binaryString = atob(base64);
    const bytes = new Uint8Array(binaryString.length);
    for (let i = 0; i < binaryString.length; i++) {
      bytes[i] = binaryString.charCodeAt(i);
    }
    const arrayBuffer = bytes.buffer;

    // Try to upload to the bucket
    let uploadError: any = null;
    for (const bucketName of possibleBucketNames) {
      try {
        console.log(`Attempting upload to bucket: ${bucketName}`);
        const { data, error } = await supabase.storage
          .from(bucketName)
          .upload(filePath, arrayBuffer, {
            contentType,
            upsert: true, // Replace if exists
          });

        if (error) {
          console.log(`Failed with "${bucketName}":`, error.message);
          uploadError = error;
          continue; // Try next bucket name
        }

        // Get public URL
        const { data: urlData } = supabase.storage
          .from(bucketName)
          .getPublicUrl(filePath);

        if (urlData?.publicUrl) {
          console.log('✓ Profile picture uploaded successfully:', urlData.publicUrl);
          return urlData.publicUrl;
        }
      } catch (err: any) {
        console.log(`Exception with "${bucketName}":`, err.message);
        uploadError = err;
        continue;
      }
    }

    // If we get here, all upload attempts failed
    let errorMessage = uploadError?.message || 'Failed to upload profile picture.';
    
    if (uploadError?.message?.includes('Bucket not found') || uploadError?.message?.includes('not found')) {
      errorMessage = `Storage bucket not found.\n\nTried: ${possibleBucketNames.join(', ')}\n\nPlease check:\n1. Bucket name is exactly "user-avatars" (lowercase)\n2. Bucket exists in Supabase Dashboard → Storage → Buckets\n3. Bucket is set to Public`;
    } else if (uploadError?.message?.includes('new row violates row-level security') || uploadError?.message?.includes('permission')) {
      errorMessage = 'Permission denied.\n\nPlease check:\n1. Storage policies allow INSERT for authenticated users\n2. You are signed in';
    }
    
    Alert.alert('Upload Failed', errorMessage);
    return null;
  } catch (error: any) {
    console.error('Error uploading profile picture:', error);
    Alert.alert('Upload Failed', error.message || 'Failed to upload profile picture. Please check your network connection and storage setup.');
    return null;
  }
}

/**
 * Delete image from Supabase Storage
 */
export async function deleteImageFromStorage(filePath: string): Promise<boolean> {
  try {
    // Get the actual bucket name (case-sensitive)
    const { data: buckets } = await supabase.storage.listBuckets();
    const bucketName = 'facility-images';
    const actualBucketName = buckets?.find(b => b.name.toLowerCase() === bucketName.toLowerCase())?.name || bucketName;
    
    const { error } = await supabase.storage
      .from(actualBucketName)
      .remove([filePath]);

    if (error) {
      console.error('Delete error:', error);
      return false;
    }

    return true;
  } catch (error) {
    console.error('Error deleting image:', error);
    return false;
  }
}
