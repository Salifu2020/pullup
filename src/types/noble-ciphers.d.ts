declare module '@noble/ciphers/aes.js' {
  export function gcm(
    key: Uint8Array,
    nonce: Uint8Array
  ): {
    encrypt(data: Uint8Array): Uint8Array;
    decrypt(data: Uint8Array): Uint8Array;
  };
}
