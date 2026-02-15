import * as LocalAuthentication from 'expo-local-authentication';
import * as SecureStore from 'expo-secure-store';

const BIOMETRIC_EMAIL_KEY = 'pullup_bio_email';
const BIOMETRIC_PASSWORD_KEY = 'pullup_bio_password';
const BIOMETRIC_ENABLED_KEY = 'pullup_bio_enabled';

/**
 * Check if the device supports biometric authentication
 */
export async function isBiometricAvailable(): Promise<boolean> {
  try {
    const compatible = await LocalAuthentication.hasHardwareAsync();
    if (!compatible) return false;
    const enrolled = await LocalAuthentication.isEnrolledAsync();
    return enrolled;
  } catch {
    return false;
  }
}

/**
 * Get the type of biometric authentication available (for display purposes)
 */
export async function getBiometricType(): Promise<'face' | 'fingerprint' | 'iris' | null> {
  try {
    const types = await LocalAuthentication.supportedAuthenticationTypesAsync();
    if (types.includes(LocalAuthentication.AuthenticationType.FACIAL_RECOGNITION)) {
      return 'face';
    }
    if (types.includes(LocalAuthentication.AuthenticationType.FINGERPRINT)) {
      return 'fingerprint';
    }
    if (types.includes(LocalAuthentication.AuthenticationType.IRIS)) {
      return 'iris';
    }
    return null;
  } catch {
    return null;
  }
}

/**
 * Get a user-friendly label for the biometric type
 */
export async function getBiometricLabel(): Promise<string> {
  const type = await getBiometricType();
  switch (type) {
    case 'face': return 'Face ID';
    case 'fingerprint': return 'Fingerprint';
    case 'iris': return 'Iris';
    default: return 'Biometrics';
  }
}

/**
 * Get the Ionicons icon name for the biometric type
 */
export async function getBiometricIcon(): Promise<string> {
  const type = await getBiometricType();
  switch (type) {
    case 'face': return 'scan-outline';
    case 'fingerprint': return 'finger-print-outline';
    default: return 'finger-print-outline';
  }
}

/**
 * Prompt the user for biometric authentication
 */
export async function authenticateWithBiometrics(promptMessage?: string): Promise<boolean> {
  try {
    const result = await LocalAuthentication.authenticateAsync({
      promptMessage: promptMessage || 'Log in to PullUp',
      cancelLabel: 'Cancel',
      disableDeviceFallback: false,
    });
    return result.success;
  } catch {
    return false;
  }
}

/**
 * Save credentials securely for biometric login
 */
export async function saveBiometricCredentials(email: string, password: string): Promise<void> {
  await SecureStore.setItemAsync(BIOMETRIC_EMAIL_KEY, email);
  await SecureStore.setItemAsync(BIOMETRIC_PASSWORD_KEY, password);
  await SecureStore.setItemAsync(BIOMETRIC_ENABLED_KEY, 'true');
}

/**
 * Retrieve stored credentials after biometric authentication
 */
export async function getBiometricCredentials(): Promise<{ email: string; password: string } | null> {
  try {
    const email = await SecureStore.getItemAsync(BIOMETRIC_EMAIL_KEY);
    const password = await SecureStore.getItemAsync(BIOMETRIC_PASSWORD_KEY);
    if (email && password) {
      return { email, password };
    }
    return null;
  } catch {
    return null;
  }
}

/**
 * Check if biometric login is enabled (credentials are stored)
 */
export async function isBiometricLoginEnabled(): Promise<boolean> {
  try {
    const enabled = await SecureStore.getItemAsync(BIOMETRIC_ENABLED_KEY);
    return enabled === 'true';
  } catch {
    return false;
  }
}

/**
 * Remove stored biometric credentials (disable biometric login)
 */
export async function clearBiometricCredentials(): Promise<void> {
  await SecureStore.deleteItemAsync(BIOMETRIC_EMAIL_KEY);
  await SecureStore.deleteItemAsync(BIOMETRIC_PASSWORD_KEY);
  await SecureStore.deleteItemAsync(BIOMETRIC_ENABLED_KEY);
}
