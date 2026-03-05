import {
  encrypt,
  decrypt,
  hashForLookup,
  maskEmail,
  maskPhone,
  maskName,
} from '../../src/services/encryption';

// Note: These tests use mocked crypto functions from jest.setup.js

describe('Encryption Service', () => {
  describe('encrypt and decrypt', () => {
    it('should encrypt and decrypt text correctly', async () => {
      const plaintext = 'Hello, World!';
      const encrypted = await encrypt(plaintext);

      expect(encrypted).toHaveProperty('ciphertext');
      expect(encrypted).toHaveProperty('iv');
      expect(encrypted).toHaveProperty('version');
      expect(encrypted.ciphertext).not.toBe(plaintext);

      const decrypted = await decrypt(encrypted);
      expect(decrypted.plaintext).toBe(plaintext);
    });

    it('should produce different ciphertext for same input', async () => {
      const plaintext = 'Same text';
      const encrypted1 = await encrypt(plaintext);
      const encrypted2 = await encrypt(plaintext);

      // Different IVs should produce different ciphertext
      expect(encrypted1.iv).not.toBe(encrypted2.iv);
    });

    it('should use AES-256-GCM (version 2)', async () => {
      const plaintext = 'AES-GCM test';
      const encrypted = await encrypt(plaintext);
      expect(encrypted.version).toBe(2);
    });

    it('should throw error for empty input', async () => {
      await expect(encrypt('')).rejects.toThrow();
    });

    it('should handle special characters', async () => {
      const plaintext = '🎉 Special chars: <>&"\'';
      const encrypted = await encrypt(plaintext);
      const decrypted = await decrypt(encrypted);
      expect(decrypted.plaintext).toBe(plaintext);
    });

    it('should handle long strings', async () => {
      const plaintext = 'A'.repeat(10000);
      const encrypted = await encrypt(plaintext);
      const decrypted = await decrypt(encrypted);
      expect(decrypted.plaintext).toBe(plaintext);
    });
  });

  describe('hashForLookup', () => {
    it('should produce consistent hash for same input', async () => {
      const input = 'test@example.com';
      const hash1 = await hashForLookup(input);
      const hash2 = await hashForLookup(input);
      expect(hash1).toBe(hash2);
    });

    it('should produce different hash for different input', async () => {
      const hash1 = await hashForLookup('input1');
      const hash2 = await hashForLookup('input2');
      expect(hash1).not.toBe(hash2);
    });
  });

  describe('maskEmail', () => {
    it('should mask email correctly', () => {
      expect(maskEmail('john.doe@example.com')).toBe('jo******@example.com');
    });

    it('should handle short usernames', () => {
      expect(maskEmail('ab@example.com')).toBe('**@example.com');
    });

    it('should handle single character username', () => {
      expect(maskEmail('a@example.com')).toBe('*@example.com');
    });

    it('should return empty string for empty input', () => {
      expect(maskEmail('')).toBe('');
    });
  });

  describe('maskPhone', () => {
    it('should mask phone showing last 4 digits', () => {
      expect(maskPhone('+1234567890')).toBe('*******7890');
    });

    it('should handle short numbers', () => {
      expect(maskPhone('1234')).toBe('1234');
    });

    it('should return **** for very short input', () => {
      expect(maskPhone('123')).toBe('****');
    });

    it('should return **** for empty input', () => {
      expect(maskPhone('')).toBe('****');
    });
  });

  describe('maskName', () => {
    it('should mask name showing first letter', () => {
      expect(maskName('John')).toBe('J***');
    });

    it('should handle single character', () => {
      expect(maskName('J')).toBe('*');
    });

    it('should handle empty string', () => {
      expect(maskName('')).toBe('*');
    });
  });
});
