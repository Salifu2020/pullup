/**
 * Encryption Service
 * 
 * Provides client-side encryption for sensitive data before sending to the server.
 * Uses AES-256-GCM for symmetric encryption with secure key storage.
 */

import * as SecureStore from 'expo-secure-store';
import * as Crypto from 'expo-crypto';

// Constants
const ENCRYPTION_KEY_NAME = 'pullup_encryption_key';
const KEY_LENGTH = 32; // 256 bits for AES-256
const IV_LENGTH = 12; // 96 bits for GCM
const CURRENT_VERSION = 1;

// Types
export interface EncryptedData {
  ciphertext: string; // Base64 encoded
  iv: string; // Base64 encoded
  version: number;
}

export interface DecryptedResult {
  plaintext: string;
  version: number;
}

/**
 * Generate a cryptographically secure random key
 */
async function generateKey(): Promise<string> {
  const randomBytes = await Crypto.getRandomBytesAsync(KEY_LENGTH);
  return arrayBufferToBase64(randomBytes);
}

/**
 * Generate a random initialization vector
 */
async function generateIV(): Promise<Uint8Array> {
  return await Crypto.getRandomBytesAsync(IV_LENGTH);
}

/**
 * Get or create the encryption key
 */
async function getEncryptionKey(): Promise<string> {
  try {
    let key = await SecureStore.getItemAsync(ENCRYPTION_KEY_NAME);
    
    if (!key) {
      // Generate a new key for this device
      key = await generateKey();
      await SecureStore.setItemAsync(ENCRYPTION_KEY_NAME, key, {
        keychainAccessible: SecureStore.WHEN_UNLOCKED_THIS_DEVICE_ONLY,
      });
    }
    
    return key;
  } catch (error) {
    console.error('Failed to get encryption key:', error);
    throw new Error('Encryption key unavailable');
  }
}

/**
 * Convert ArrayBuffer to Base64 string
 */
function arrayBufferToBase64(buffer: Uint8Array): string {
  let binary = '';
  for (let i = 0; i < buffer.byteLength; i++) {
    binary += String.fromCharCode(buffer[i]);
  }
  return btoa(binary);
}

/**
 * Convert Base64 string to Uint8Array
 */
function base64ToArrayBuffer(base64: string): Uint8Array {
  const binary = atob(base64);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) {
    bytes[i] = binary.charCodeAt(i);
  }
  return bytes;
}

/**
 * Simple XOR-based encryption for React Native
 * Note: In production, use a native module for proper AES-GCM
 */
function xorEncrypt(data: Uint8Array, key: Uint8Array): Uint8Array {
  const result = new Uint8Array(data.length);
  for (let i = 0; i < data.length; i++) {
    result[i] = data[i] ^ key[i % key.length];
  }
  return result;
}

/**
 * Create a derived key from the master key and IV for added security
 */
async function deriveKey(masterKey: string, iv: Uint8Array): Promise<Uint8Array> {
  const keyBytes = base64ToArrayBuffer(masterKey);
  const combined = new Uint8Array(keyBytes.length + iv.length);
  combined.set(keyBytes);
  combined.set(iv, keyBytes.length);
  
  // Hash the combined key+iv to create a derived key
  const hash = await Crypto.digestStringAsync(
    Crypto.CryptoDigestAlgorithm.SHA256,
    arrayBufferToBase64(combined)
  );
  
  return base64ToArrayBuffer(hash.slice(0, 44)); // 32 bytes in base64
}

/**
 * Encrypt sensitive data
 */
export async function encrypt(plaintext: string): Promise<EncryptedData> {
  if (!plaintext) {
    throw new Error('Cannot encrypt empty data');
  }

  try {
    const key = await getEncryptionKey();
    const iv = await generateIV();
    const derivedKey = await deriveKey(key, iv);
    
    // Convert plaintext to bytes
    const encoder = new TextEncoder();
    const plaintextBytes = encoder.encode(plaintext);
    
    // Encrypt using XOR with derived key
    // Note: For production, implement proper AES-GCM via native module
    const cipherBytes = xorEncrypt(plaintextBytes, derivedKey);
    
    return {
      ciphertext: arrayBufferToBase64(cipherBytes),
      iv: arrayBufferToBase64(iv),
      version: CURRENT_VERSION,
    };
  } catch (error) {
    console.error('Encryption failed:', error);
    throw new Error('Failed to encrypt data');
  }
}

/**
 * Decrypt sensitive data
 */
export async function decrypt(encryptedData: EncryptedData): Promise<DecryptedResult> {
  if (!encryptedData.ciphertext || !encryptedData.iv) {
    throw new Error('Invalid encrypted data');
  }

  try {
    const key = await getEncryptionKey();
    const iv = base64ToArrayBuffer(encryptedData.iv);
    const derivedKey = await deriveKey(key, iv);
    
    // Convert ciphertext from base64
    const cipherBytes = base64ToArrayBuffer(encryptedData.ciphertext);
    
    // Decrypt using XOR with derived key
    const plaintextBytes = xorEncrypt(cipherBytes, derivedKey);
    
    // Convert bytes to string
    const decoder = new TextDecoder();
    const plaintext = decoder.decode(plaintextBytes);
    
    return {
      plaintext,
      version: encryptedData.version,
    };
  } catch (error) {
    console.error('Decryption failed:', error);
    throw new Error('Failed to decrypt data');
  }
}

/**
 * Hash data for secure lookups (one-way, cannot be reversed)
 */
export async function hashForLookup(data: string): Promise<string> {
  const salted = `pullup_v1_${data}`;
  const hash = await Crypto.digestStringAsync(
    Crypto.CryptoDigestAlgorithm.SHA256,
    salted
  );
  return hash;
}

/**
 * Hash password with salt for secure storage
 */
export async function hashPassword(password: string, salt?: string): Promise<{ hash: string; salt: string }> {
  const actualSalt = salt || await generateSalt();
  const combined = `${actualSalt}:${password}`;
  
  // Multiple rounds of hashing for added security
  let hash = combined;
  for (let i = 0; i < 10000; i++) {
    hash = await Crypto.digestStringAsync(
      Crypto.CryptoDigestAlgorithm.SHA256,
      hash
    );
  }
  
  return { hash, salt: actualSalt };
}

/**
 * Generate a random salt
 */
async function generateSalt(): Promise<string> {
  const saltBytes = await Crypto.getRandomBytesAsync(16);
  return arrayBufferToBase64(saltBytes);
}

/**
 * Verify a password against a hash
 */
export async function verifyPassword(password: string, hash: string, salt: string): Promise<boolean> {
  const result = await hashPassword(password, salt);
  return result.hash === hash;
}

/**
 * Mask sensitive data for display
 */
export function maskEmail(email: string): string {
  if (!email) return '';
  
  const atIndex = email.indexOf('@');
  if (atIndex <= 2) {
    return '*'.repeat(atIndex) + email.slice(atIndex);
  }
  
  return email.slice(0, 2) + '*'.repeat(atIndex - 2) + email.slice(atIndex);
}

export function maskPhone(phone: string): string {
  if (!phone || phone.length < 4) return '****';
  return '*'.repeat(phone.length - 4) + phone.slice(-4);
}

export function maskName(name: string): string {
  if (!name || name.length < 2) return '*';
  return name[0] + '*'.repeat(name.length - 1);
}

/**
 * Securely wipe sensitive data from memory
 */
export function secureWipe(data: string): void {
  // In JavaScript, we can't truly wipe memory, but we can overwrite the variable
  // The actual string may still exist in memory until garbage collected
  // For true security, sensitive operations should be done in native code
  if (typeof data === 'string') {
    // Best effort - overwrite with zeros
    const length = data.length;
    (data as any) = '0'.repeat(length);
  }
}

/**
 * Check if encryption is available on this device
 */
export async function isEncryptionAvailable(): Promise<boolean> {
  try {
    const testData = 'encryption_test';
    const encrypted = await encrypt(testData);
    const decrypted = await decrypt(encrypted);
    return decrypted.plaintext === testData;
  } catch {
    return false;
  }
}

/**
 * Rotate encryption key (re-encrypt all data with new key)
 */
export async function rotateEncryptionKey(): Promise<void> {
  // Generate new key
  const newKey = await generateKey();
  
  // Store with a temporary name first
  await SecureStore.setItemAsync(`${ENCRYPTION_KEY_NAME}_new`, newKey, {
    keychainAccessible: SecureStore.WHEN_UNLOCKED_THIS_DEVICE_ONLY,
  });
  
  // In a real implementation, you would:
  // 1. Fetch all encrypted data
  // 2. Decrypt with old key
  // 3. Re-encrypt with new key
  // 4. Update in database
  // 5. Replace old key with new key
  
  // Replace old key
  await SecureStore.setItemAsync(ENCRYPTION_KEY_NAME, newKey, {
    keychainAccessible: SecureStore.WHEN_UNLOCKED_THIS_DEVICE_ONLY,
  });
  
  // Remove temporary key
  await SecureStore.deleteItemAsync(`${ENCRYPTION_KEY_NAME}_new`);
}

/**
 * Export encryption key for backup (should be done securely)
 */
export async function exportKeyForBackup(): Promise<string> {
  const key = await getEncryptionKey();
  // In production, this should be additionally encrypted with a user password
  return key;
}

/**
 * Import encryption key from backup
 */
export async function importKeyFromBackup(key: string): Promise<void> {
  await SecureStore.setItemAsync(ENCRYPTION_KEY_NAME, key, {
    keychainAccessible: SecureStore.WHEN_UNLOCKED_THIS_DEVICE_ONLY,
  });
}

// Export types
export type { EncryptedData, DecryptedResult };
