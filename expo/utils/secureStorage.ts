import * as SecureStore from 'expo-secure-store';
import { Platform } from 'react-native';

const KEYS = {
  AUTH_TOKEN: 'auth_token',
  REFRESH_TOKEN: 'refresh_token',
  BIOMETRIC_ENABLED: 'biometric_enabled',
  USER_CREDENTIALS: 'user_credentials',
} as const;

export async function saveAuthToken(token: string): Promise<void> {
  if (Platform.OS === 'web') {
    localStorage.setItem(KEYS.AUTH_TOKEN, token);
  } else {
    await SecureStore.setItemAsync(KEYS.AUTH_TOKEN, token);
  }
}

export async function getAuthToken(): Promise<string | null> {
  if (Platform.OS === 'web') {
    return localStorage.getItem(KEYS.AUTH_TOKEN);
  }
  return await SecureStore.getItemAsync(KEYS.AUTH_TOKEN);
}

export async function deleteAuthToken(): Promise<void> {
  if (Platform.OS === 'web') {
    localStorage.removeItem(KEYS.AUTH_TOKEN);
  } else {
    await SecureStore.deleteItemAsync(KEYS.AUTH_TOKEN);
  }
}

export async function saveBiometricEnabled(enabled: boolean): Promise<void> {
  if (Platform.OS === 'web') {
    localStorage.setItem(KEYS.BIOMETRIC_ENABLED, enabled.toString());
  } else {
    await SecureStore.setItemAsync(KEYS.BIOMETRIC_ENABLED, enabled.toString());
  }
}

export async function getBiometricEnabled(): Promise<boolean> {
  if (Platform.OS === 'web') {
    return localStorage.getItem(KEYS.BIOMETRIC_ENABLED) === 'true';
  }
  const value = await SecureStore.getItemAsync(KEYS.BIOMETRIC_ENABLED);
  return value === 'true';
}

export async function saveUserCredentials(email: string, passwordHash: string): Promise<void> {
  const credentials = JSON.stringify({ email, passwordHash });
  if (Platform.OS === 'web') {
    localStorage.setItem(KEYS.USER_CREDENTIALS, credentials);
  } else {
    await SecureStore.setItemAsync(KEYS.USER_CREDENTIALS, credentials);
  }
}

export async function getUserCredentials(): Promise<{ email: string; passwordHash: string } | null> {
  let credentials: string | null;
  if (Platform.OS === 'web') {
    credentials = localStorage.getItem(KEYS.USER_CREDENTIALS);
  } else {
    credentials = await SecureStore.getItemAsync(KEYS.USER_CREDENTIALS);
  }
  return credentials ? JSON.parse(credentials) : null;
}

export async function clearSecureData(): Promise<void> {
  if (Platform.OS === 'web') {
    Object.values(KEYS).forEach(key => localStorage.removeItem(key));
  } else {
    await Promise.all(
      Object.values(KEYS).map(key => SecureStore.deleteItemAsync(key))
    );
  }
}
