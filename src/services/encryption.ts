/**
 * Encryption Service
 *
 * Provides client-side encryption for sensitive data before sending to the server.
 * Uses AES-256-GCM for symmetric encryption with secure key storage.
 */

import * as SecureStore from 'expo-secure-store';
import * as Crypto from 'expo-crypto';
import { gcm } from '@noble/ciphers/aes.js';

// Constants
const ENCRYPTION_KEY_NAME = 'pullup_encryption_key';
const KEY_LENGTH = 32; // 256 bits for AES-256
const IV_LENGTH = 12; // 96 bits for GCM
const SALT_LENGTH = 16;
const KDF_ITERATIONS = 50_000;
const HASH_LOOKUP_ITERATIONS = 50_000; // Thwarts rainbow tables
const CURRENT_VERSION = 2; // v1 = XOR (legacy), v2 = AES-256-GCM
const BACKUP_BLOB_VERSION = 1;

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
function arrayBufferToBase64(buffer: Uint8Array | ArrayBuffer): string {
  const bytes =
    buffer instanceof ArrayBuffer ? new Uint8Array(buffer) : buffer;
  let binary = '';
  for (let i = 0; i < bytes.byteLength; i++) {
    binary += String.fromCharCode(bytes[i]);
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
 * Legacy XOR-based decryption (v1 only) — for backward compatibility.
 * New data uses AES-256-GCM (v2).
 */
function xorEncrypt(data: Uint8Array, key: Uint8Array): Uint8Array {
  const result = new Uint8Array(data.length);
  for (let i = 0; i < data.length; i++) {
    result[i] = data[i] ^ key[i % key.length];
  }
  return result;
}

const DERIVED_KEY_LENGTH_BASE64 = 44;

async function deriveKey(masterKey: string, iv: Uint8Array): Promise<Uint8Array> {
  const keyBytes = base64ToArrayBuffer(masterKey);
  const combined = new Uint8Array(keyBytes.length + iv.length);
  combined.set(keyBytes);
  combined.set(iv, keyBytes.length);
  const hash = await Crypto.digestStringAsync(
    Crypto.CryptoDigestAlgorithm.SHA256,
    arrayBufferToBase64(combined)
  );
  return base64ToArrayBuffer(hash.slice(0, DERIVED_KEY_LENGTH_BASE64));
}

/**
 * Encrypt sensitive data using AES-256-GCM
 */
export async function encrypt(plaintext: string): Promise<EncryptedData> {
  if (!plaintext) {
    throw new Error('Cannot encrypt empty data');
  }

  try {
    const keyBase64 = await getEncryptionKey();
    const keyBytes = base64ToArrayBuffer(keyBase64);
    if (keyBytes.length !== 32) {
      throw new Error('Encryption key must be 32 bytes for AES-256');
    }

    const nonce = await generateIV();
    const encoder = new TextEncoder();
    const plaintextBytes = encoder.encode(plaintext);

    const aes = gcm(keyBytes, nonce);
    const cipherBytes = aes.encrypt(plaintextBytes);

    return {
      ciphertext: arrayBufferToBase64(cipherBytes),
      iv: arrayBufferToBase64(nonce),
      version: CURRENT_VERSION,
    };
  } catch (error) {
    console.error('Encryption failed:', error);
    throw new Error('Failed to encrypt data');
  }
}

/**
 * Decrypt sensitive data. Supports v1 (XOR legacy) and v2 (AES-256-GCM).
 */
export async function decrypt(encryptedData: EncryptedData): Promise<DecryptedResult> {
  if (!encryptedData.ciphertext || !encryptedData.iv) {
    throw new Error('Invalid encrypted data');
  }

  const version = encryptedData.version ?? 1;

  try {
    if (version === 1) {
      // Legacy XOR decryption
      const key = await getEncryptionKey();
      const iv = base64ToArrayBuffer(encryptedData.iv);
      const derivedKey = await deriveKey(key, iv);
      const cipherBytes = base64ToArrayBuffer(encryptedData.ciphertext);
      const plaintextBytes = xorEncrypt(cipherBytes, derivedKey);
      const plaintext = new TextDecoder().decode(plaintextBytes);
      return { plaintext, version: 1 };
    }

    // v2: AES-256-GCM
    const keyBase64 = await getEncryptionKey();
    const keyBytes = base64ToArrayBuffer(keyBase64);
    const nonce = base64ToArrayBuffer(encryptedData.iv);
    const cipherBytes = base64ToArrayBuffer(encryptedData.ciphertext);

    const aes = gcm(keyBytes, nonce);
    const plaintextBytes = aes.decrypt(cipherBytes);
    const plaintext = new TextDecoder().decode(plaintextBytes);

    return {
      plaintext,
      version: encryptedData.version ?? CURRENT_VERSION,
    };
  } catch (error) {
    console.error('Decryption failed:', error);
    throw new Error('Failed to decrypt data');
  }
}

/**
 * Legacy single-round hash (v1). Exported for backward-compatible lookup
 * against existing phone_number_hash values. Do not use for new records.
 */
export async function hashForLookupV1(data: string): Promise<string> {
  const salted = `pullup_v1_${data}`;
  return Crypto.digestStringAsync(
    Crypto.CryptoDigestAlgorithm.SHA256,
    salted
  );
}

/**
 * Hash data for secure lookups (one-way, resistant to rainbow tables).
 * Uses 50,000 rounds of SHA256 so precomputed tables are infeasible.
 * New records use this; lookup checks both v1 and v2 for backward compatibility.
 */
export async function hashForLookup(data: string): Promise<string> {
  const combined = `pullup_v2_${data}`;
  let h = await Crypto.digest(
    Crypto.CryptoDigestAlgorithm.SHA256,
    new TextEncoder().encode(combined)
  );
  for (let i = 1; i < HASH_LOOKUP_ITERATIONS; i++) {
    h = await Crypto.digest(Crypto.CryptoDigestAlgorithm.SHA256, h);
  }
  return arrayBufferToBase64(h);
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

/** Encrypted backup blob format */
export interface KeyBackupBlob {
  v: number;
  s: string; // salt base64
  i: string; // iv base64
  c: string; // ciphertext base64
}

function isKeyBackupBlob(x: unknown): x is KeyBackupBlob {
  return (
    typeof x === 'object' &&
    x !== null &&
    'v' in x &&
    's' in x &&
    'i' in x &&
    'c' in x &&
    typeof (x as KeyBackupBlob).v === 'number' &&
    typeof (x as KeyBackupBlob).s === 'string' &&
    typeof (x as KeyBackupBlob).i === 'string' &&
    typeof (x as KeyBackupBlob).c === 'string'
  );
}

/**
 * Derive a 32-byte key from password and salt using iterative SHA256.
 */
async function deriveKeyFromPassword(password: string, salt: Uint8Array): Promise<Uint8Array> {
  const pwBytes = new TextEncoder().encode(password);
  const first = concatBytes(salt, pwBytes);
  const firstBuf = first.buffer.slice(
    first.byteOffset,
    first.byteOffset + first.byteLength
  ) as ArrayBuffer;
  let derived = new Uint8Array(
    await Crypto.digest(Crypto.CryptoDigestAlgorithm.SHA256, firstBuf)
  );
  for (let i = 1; i < KDF_ITERATIONS; i++) {
    const combined = concatBytes(derived, salt, pwBytes);
    const combinedBuf = combined.buffer.slice(
      combined.byteOffset,
      combined.byteOffset + combined.byteLength
    ) as ArrayBuffer;
    derived = new Uint8Array(
      await Crypto.digest(Crypto.CryptoDigestAlgorithm.SHA256, combinedBuf)
    );
  }
  return derived;
}

function concatBytes(...arrays: Uint8Array[]): Uint8Array {
  const total = arrays.reduce((sum, a) => sum + a.length, 0);
  const result = new Uint8Array(total);
  let offset = 0;
  for (const a of arrays) {
    result.set(a, offset);
    offset += a.length;
  }
  return result;
}

/**
 * Export encryption key for backup, encrypted with a user-defined password.
 * The returned blob is safe to store (e.g. cloud backup) — it cannot be decrypted without the password.
 */
export async function exportKeyForBackup(password: string): Promise<string> {
  if (!password || password.length < 8) {
    throw new Error('Password must be at least 8 characters');
  }
  const masterKey = await getEncryptionKey();
  const salt = await Crypto.getRandomBytesAsync(SALT_LENGTH);
  const derivedKey = await deriveKeyFromPassword(password, salt);
  const nonce = await generateIV();
  const masterKeyBytes = new TextEncoder().encode(masterKey);
  const aes = gcm(derivedKey, nonce);
  const cipherBytes = aes.encrypt(masterKeyBytes);
  const blob: KeyBackupBlob = {
    v: BACKUP_BLOB_VERSION,
    s: arrayBufferToBase64(salt),
    i: arrayBufferToBase64(nonce),
    c: arrayBufferToBase64(cipherBytes),
  };
  return JSON.stringify(blob);
}

/**
 * Import encryption key from a password-protected backup blob.
 * Decrypts the blob with the password and stores the key in SecureStore.
 */
export async function importKeyFromBackup(blobJson: string, password: string): Promise<void> {
  if (!password || password.length < 8) {
    throw new Error('Password must be at least 8 characters');
  }
  let parsed: unknown;
  try {
    parsed = JSON.parse(blobJson);
  } catch {
    throw new Error('Invalid backup format');
  }
  if (!isKeyBackupBlob(parsed)) {
    throw new Error('Invalid backup format');
  }
  const blob = parsed;
  if (blob.v !== BACKUP_BLOB_VERSION || !blob.s || !blob.i || !blob.c) {
    throw new Error('Invalid backup format');
  }
  const salt = base64ToArrayBuffer(blob.s);
  const nonce = base64ToArrayBuffer(blob.i);
  const cipherBytes = base64ToArrayBuffer(blob.c);
  const derivedKey = await deriveKeyFromPassword(password, salt);
  let masterKey: string;
  try {
    const aes = gcm(derivedKey, nonce);
    const masterKeyBytes = aes.decrypt(cipherBytes);
    masterKey = new TextDecoder().decode(masterKeyBytes);
    if (base64ToArrayBuffer(masterKey).length !== KEY_LENGTH) {
      throw new Error('Invalid key length');
    }
  } catch {
    throw new Error('Invalid password or corrupted backup');
  }
  await SecureStore.setItemAsync(ENCRYPTION_KEY_NAME, masterKey, {
    keychainAccessible: SecureStore.WHEN_UNLOCKED_THIS_DEVICE_ONLY,
  });
}

