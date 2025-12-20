import * as Crypto from 'expo-crypto';

export async function encryptMessage(message: string, key: string): Promise<string> {
  const encoder = new TextEncoder();
  const data = encoder.encode(message);
  const keyData = encoder.encode(key.substring(0, 32).padEnd(32, '0'));
  
  const encrypted = new Uint8Array(data.length);
  for (let i = 0; i < data.length; i++) {
    encrypted[i] = data[i] ^ keyData[i % keyData.length];
  }
  
  return btoa(String.fromCharCode(...encrypted));
}

export async function decryptMessage(encryptedMessage: string, key: string): Promise<string> {
  try {
    const encrypted = Uint8Array.from(atob(encryptedMessage), c => c.charCodeAt(0));
    const encoder = new TextEncoder();
    const keyData = encoder.encode(key.substring(0, 32).padEnd(32, '0'));
    
    const decrypted = new Uint8Array(encrypted.length);
    for (let i = 0; i < encrypted.length; i++) {
      decrypted[i] = encrypted[i] ^ keyData[i % keyData.length];
    }
    
    const decoder = new TextDecoder();
    return decoder.decode(decrypted);
  } catch (error) {
    console.error('Decryption error:', error);
    return '[Encrypted message]';
  }
}

export async function generateEncryptionKey(groupId: string): Promise<string> {
  return await Crypto.digestStringAsync(
    Crypto.CryptoDigestAlgorithm.SHA256,
    `group_${groupId}`
  );
}
