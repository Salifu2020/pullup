/**
 * Secure User Data Service
 * 
 * Handles storage and retrieval of encrypted user PII.
 * All sensitive data is encrypted client-side before being sent to the server.
 */

import { supabase } from './supabase';
import {
  encrypt,
  decrypt,
  hashForLookup,
  hashForLookupV1,
  maskEmail,
  maskPhone,
  maskName,
  EncryptedData 
} from './encryption';

// Types
export interface UserEncryptedData {
  id: string;
  user_id: string;
  phone_number_encrypted: string | null;
  phone_number_iv: string | null;
  address_encrypted: string | null;
  address_iv: string | null;
  date_of_birth_encrypted: string | null;
  date_of_birth_iv: string | null;
  emergency_contact_encrypted: string | null;
  emergency_contact_iv: string | null;
  phone_number_hash: string | null;
  encryption_version: number;
  created_at: string;
  updated_at: string;
}

export interface DecryptedUserData {
  phone_number?: string;
  address?: string;
  date_of_birth?: string;
  emergency_contact?: string;
}

export interface MaskedUserData {
  phone_number?: string;
  address?: string;
  date_of_birth?: string;
  emergency_contact?: string;
}

export interface SecureUserDataInput {
  phone_number?: string;
  address?: string;
  date_of_birth?: string;
  emergency_contact?: string;
}

/**
 * Store encrypted user data
 */
export async function storeSecureUserData(
  userId: string,
  data: SecureUserDataInput
): Promise<void> {
  try {
    let encryptionVersion = 1;
    const encryptedFields: Record<string, any> = {
      user_id: userId,
      encryption_version: 1,
    };

    // Encrypt phone number
    if (data.phone_number) {
      const encrypted = await encrypt(data.phone_number);
      encryptionVersion = encrypted.version;
      encryptedFields.phone_number_encrypted = encrypted.ciphertext;
      encryptedFields.phone_number_iv = encrypted.iv;
      encryptedFields.phone_number_hash = await hashForLookup(data.phone_number);
    }

    // Encrypt address
    if (data.address) {
      const encrypted = await encrypt(data.address);
      encryptionVersion = encrypted.version;
      encryptedFields.address_encrypted = encrypted.ciphertext;
      encryptedFields.address_iv = encrypted.iv;
    }

    // Encrypt date of birth
    if (data.date_of_birth) {
      const encrypted = await encrypt(data.date_of_birth);
      encryptionVersion = encrypted.version;
      encryptedFields.date_of_birth_encrypted = encrypted.ciphertext;
      encryptedFields.date_of_birth_iv = encrypted.iv;
    }

    // Encrypt emergency contact
    if (data.emergency_contact) {
      const encrypted = await encrypt(data.emergency_contact);
      encryptionVersion = encrypted.version;
      encryptedFields.emergency_contact_encrypted = encrypted.ciphertext;
      encryptedFields.emergency_contact_iv = encrypted.iv;
    }

    encryptedFields.encryption_version = encryptionVersion;

    // Upsert the encrypted data
    const { error } = await supabase
      .from('user_encrypted_data')
      .upsert(encryptedFields, {
        onConflict: 'user_id',
      });

    if (error) throw error;

    // Mark user as having encrypted data
    await supabase
      .from('users')
      .update({
        data_encrypted: true,
        encryption_version: encryptionVersion,
      })
      .eq('id', userId);

  } catch (error) {
    console.error('Failed to store secure user data:', error);
    throw new Error('Failed to save encrypted data');
  }
}

/**
 * Retrieve and decrypt user data
 */
export async function getSecureUserData(userId: string): Promise<DecryptedUserData | null> {
  try {
    const { data, error } = await supabase
      .from('user_encrypted_data')
      .select('*')
      .eq('user_id', userId)
      .single();

    if (error) {
      if (error.code === 'PGRST116') {
        // No data found
        return null;
      }
      throw error;
    }

    const decrypted: DecryptedUserData = {};

    // Decrypt phone number
    if (data.phone_number_encrypted && data.phone_number_iv) {
      const result = await decrypt({
        ciphertext: data.phone_number_encrypted,
        iv: data.phone_number_iv,
        version: data.encryption_version,
      });
      decrypted.phone_number = result.plaintext;
    }

    // Decrypt address
    if (data.address_encrypted && data.address_iv) {
      const result = await decrypt({
        ciphertext: data.address_encrypted,
        iv: data.address_iv,
        version: data.encryption_version,
      });
      decrypted.address = result.plaintext;
    }

    // Decrypt date of birth
    if (data.date_of_birth_encrypted && data.date_of_birth_iv) {
      const result = await decrypt({
        ciphertext: data.date_of_birth_encrypted,
        iv: data.date_of_birth_iv,
        version: data.encryption_version,
      });
      decrypted.date_of_birth = result.plaintext;
    }

    // Decrypt emergency contact
    if (data.emergency_contact_encrypted && data.emergency_contact_iv) {
      const result = await decrypt({
        ciphertext: data.emergency_contact_encrypted,
        iv: data.emergency_contact_iv,
        version: data.encryption_version,
      });
      decrypted.emergency_contact = result.plaintext;
    }

    return decrypted;
  } catch (error) {
    console.error('Failed to retrieve secure user data:', error);
    throw new Error('Failed to decrypt data');
  }
}

/**
 * Get masked user data for display purposes
 */
export async function getMaskedUserData(userId: string): Promise<MaskedUserData | null> {
  const data = await getSecureUserData(userId);
  
  if (!data) return null;

  return {
    phone_number: data.phone_number ? maskPhone(data.phone_number) : undefined,
    address: data.address ? maskAddress(data.address) : undefined,
    date_of_birth: data.date_of_birth ? maskDateOfBirth(data.date_of_birth) : undefined,
    emergency_contact: data.emergency_contact ? maskName(data.emergency_contact) : undefined,
  };
}

/**
 * Check if phone number already exists (using hash).
 * Checks both v1 and v2 hash formats for backward compatibility.
 */
export async function isPhoneNumberTaken(phoneNumber: string): Promise<boolean> {
  try {
    const [hashV1, hashV2] = await Promise.all([
      hashForLookupV1(phoneNumber),
      hashForLookup(phoneNumber),
    ]);

    const { data, error } = await supabase
      .from('user_encrypted_data')
      .select('id')
      .in('phone_number_hash', [hashV1, hashV2])
      .maybeSingle();

    if (error && error.code !== 'PGRST116') {
      throw error;
    }

    return !!data;
  } catch (error) {
    console.error('Failed to check phone number:', error);
    return false;
  }
}

/**
 * Update specific encrypted field.
 * When migrating from v1 to v2, re-encrypts all fields to avoid mixed-version rows.
 */
export async function updateSecureField(
  userId: string,
  field: keyof SecureUserDataInput,
  value: string
): Promise<void> {
  try {
    const encrypted = await encrypt(value);
    if (encrypted.version >= 2) {
      // New data is v2 — ensure entire row uses v2 by re-encrypting all fields
      const existing = await getSecureUserData(userId).catch(() => ({}));
      const merged: SecureUserDataInput = { ...existing, [field]: value };
      await storeSecureUserData(userId, merged);
      return;
    }
    // Legacy v1 path: single-field update
    const updateData: Record<string, any> = {
      encryption_version: encrypted.version,
    };
    switch (field) {
      case 'phone_number':
        updateData.phone_number_encrypted = encrypted.ciphertext;
        updateData.phone_number_iv = encrypted.iv;
        updateData.phone_number_hash = await hashForLookup(value);
        break;
      case 'address':
        updateData.address_encrypted = encrypted.ciphertext;
        updateData.address_iv = encrypted.iv;
        break;
      case 'date_of_birth':
        updateData.date_of_birth_encrypted = encrypted.ciphertext;
        updateData.date_of_birth_iv = encrypted.iv;
        break;
      case 'emergency_contact':
        updateData.emergency_contact_encrypted = encrypted.ciphertext;
        updateData.emergency_contact_iv = encrypted.iv;
        break;
    }
    const { error } = await supabase
      .from('user_encrypted_data')
      .update(updateData)
      .eq('user_id', userId);
    if (error) throw error;
  } catch (error) {
    console.error('Failed to update secure field:', error);
    throw new Error('Failed to update encrypted field');
  }
}

/**
 * Delete all encrypted data for a user
 */
export async function deleteSecureUserData(userId: string): Promise<void> {
  try {
    const { error } = await supabase
      .from('user_encrypted_data')
      .delete()
      .eq('user_id', userId);

    if (error) throw error;

    // Update user record
    await supabase
      .from('users')
      .update({ 
        data_encrypted: false,
        encryption_version: 0 
      })
      .eq('id', userId);
  } catch (error) {
    console.error('Failed to delete secure user data:', error);
    throw new Error('Failed to delete encrypted data');
  }
}

/**
 * Export user data for GDPR compliance
 */
export async function exportUserData(userId: string): Promise<{
  encrypted: UserEncryptedData | null;
  decrypted: DecryptedUserData | null;
}> {
  try {
    // Get encrypted data
    const { data: encryptedData } = await supabase
      .from('user_encrypted_data')
      .select('*')
      .eq('user_id', userId)
      .single();

    // Get decrypted data
    const decryptedData = await getSecureUserData(userId);

    return {
      encrypted: encryptedData || null,
      decrypted: decryptedData,
    };
  } catch (error) {
    console.error('Failed to export user data:', error);
    throw new Error('Failed to export data');
  }
}

// Helper functions
function maskAddress(address: string): string {
  if (!address || address.length < 5) return '***';
  // Show only street number and first few chars of street name
  const parts = address.split(' ');
  if (parts.length < 2) return '***';
  return parts[0] + ' ' + parts[1].slice(0, 3) + '***';
}

function maskDateOfBirth(dob: string): string {
  // Show only year
  const year = dob.slice(0, 4);
  return `**/**/` + year;
}
