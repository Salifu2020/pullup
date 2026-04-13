// Jest setup file
import '@testing-library/jest-native/extend-expect';

// Mock expo-secure-store (in-memory so encrypt/decrypt tests reuse the same key)
const mockSecureStoreMemory = new Map();
jest.mock('expo-secure-store', () => ({
  WHEN_UNLOCKED_THIS_DEVICE_ONLY: 'when_unlocked_this_device_only',
  getItemAsync: jest.fn((key) =>
    Promise.resolve(mockSecureStoreMemory.get(key) ?? null)
  ),
  setItemAsync: jest.fn((key, value) => {
    mockSecureStoreMemory.set(key, value);
    return Promise.resolve();
  }),
  deleteItemAsync: jest.fn((key) => {
    mockSecureStoreMemory.delete(key);
    return Promise.resolve();
  }),
}));

// Mock expo-location
jest.mock('expo-location', () => ({
  requestForegroundPermissionsAsync: jest.fn(() =>
    Promise.resolve({ status: 'granted' })
  ),
  getCurrentPositionAsync: jest.fn(() =>
    Promise.resolve({
      coords: {
        latitude: 40.7128,
        longitude: -74.006,
        altitude: null,
        accuracy: 10,
        altitudeAccuracy: null,
        heading: null,
        speed: null,
      },
      timestamp: Date.now(),
    })
  ),
}));

// Mock expo-notifications
jest.mock('expo-notifications', () => ({
  getPermissionsAsync: jest.fn(() =>
    Promise.resolve({ status: 'granted' })
  ),
  requestPermissionsAsync: jest.fn(() =>
    Promise.resolve({ status: 'granted' })
  ),
  getExpoPushTokenAsync: jest.fn(() =>
    Promise.resolve({ data: 'ExponentPushToken[mock]' })
  ),
  setNotificationHandler: jest.fn(),
  addNotificationReceivedListener: jest.fn(() => ({ remove: jest.fn() })),
  addNotificationResponseReceivedListener: jest.fn(() => ({ remove: jest.fn() })),
}));

// Mock expo-haptics
jest.mock('expo-haptics', () => ({
  impactAsync: jest.fn(),
  notificationAsync: jest.fn(),
  selectionAsync: jest.fn(),
  ImpactFeedbackStyle: {
    Light: 'light',
    Medium: 'medium',
    Heavy: 'heavy',
  },
  NotificationFeedbackType: {
    Success: 'success',
    Warning: 'warning',
    Error: 'error',
  },
}));

// Mock expo-crypto (match real APIs: digest for ArrayBuffers, varying IVs for encrypt tests)
const mockCryptoTestState = { randomBytesSeq: 0 };
jest.mock('expo-crypto', () => {
  const nodeCrypto = require('crypto');

  return {
    getRandomBytesAsync: jest.fn((length) => {
      const seq = mockCryptoTestState.randomBytesSeq;
      const arr = new Uint8Array(length);
      for (let i = 0; i < length; i++) {
        arr[i] = (seq * 17 + i * 13) % 256;
      }
      mockCryptoTestState.randomBytesSeq += 1;
      return Promise.resolve(arr);
    }),
    digestStringAsync: jest.fn((algorithm, data) => {
      const hex = nodeCrypto.createHash('sha256').update(String(data)).digest('hex');
      return Promise.resolve(hex);
    }),
    digest: jest.fn(async (algorithm, data) => {
      const buf = Buffer.from(data);
      const hash = nodeCrypto.createHash('sha256').update(buf).digest();
      return hash.buffer.slice(hash.byteOffset, hash.byteOffset + hash.byteLength);
    }),
    CryptoDigestAlgorithm: {
      SHA256: 'SHA-256',
    },
  };
});

beforeEach(() => {
  mockSecureStoreMemory.clear();
  mockCryptoTestState.randomBytesSeq = 0;
});

// Mock Supabase client
jest.mock('./src/services/supabase', () => ({
  supabase: {
    auth: {
      getUser: jest.fn(() => Promise.resolve({ data: { user: null }, error: null })),
      getSession: jest.fn(() => Promise.resolve({ data: { session: null }, error: null })),
      signInWithPassword: jest.fn(),
      signUp: jest.fn(),
      signOut: jest.fn(),
      onAuthStateChange: jest.fn(() => ({
        data: { subscription: { unsubscribe: jest.fn() } },
      })),
    },
    from: jest.fn(() => ({
      select: jest.fn().mockReturnThis(),
      insert: jest.fn().mockReturnThis(),
      update: jest.fn().mockReturnThis(),
      delete: jest.fn().mockReturnThis(),
      eq: jest.fn().mockReturnThis(),
      single: jest.fn(() => Promise.resolve({ data: null, error: null })),
    })),
    rpc: jest.fn(() => Promise.resolve({ data: null, error: null })),
  },
}));

// Silence console warnings during tests
global.console = {
  ...console,
  warn: jest.fn(),
  error: jest.fn(),
};

// Mock ErrorUtils for React Native
global.ErrorUtils = {
  getGlobalHandler: jest.fn(() => () => {}),
  setGlobalHandler: jest.fn(),
};
