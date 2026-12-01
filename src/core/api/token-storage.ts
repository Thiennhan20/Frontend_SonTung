import * as SecureStore from 'expo-secure-store';
import { Platform } from 'react-native';

import { storage } from '@/core/storage';

const TOKEN_KEY = 'sontung_auth_token_v1';

let memoryToken: string | null = null;

export async function getAuthToken(): Promise<string | null> {
  if (memoryToken) return memoryToken;
  if (Platform.OS === 'web') {
    const val = storage.get<string | null>(TOKEN_KEY, null);
    memoryToken = val;
    return val;
  }
  try {
    const val = await SecureStore.getItemAsync(TOKEN_KEY);
    memoryToken = val;
    return val;
  } catch {
    const val = storage.get<string | null>(TOKEN_KEY, null);
    memoryToken = val;
    return val;
  }
}

export async function setAuthToken(token: string): Promise<void> {
  memoryToken = token;
  if (Platform.OS === 'web') {
    storage.set(TOKEN_KEY, token);
    return;
  }
  try {
    await SecureStore.setItemAsync(TOKEN_KEY, token);
  } catch {
    storage.set(TOKEN_KEY, token);
  }
}

export async function clearAuthToken(): Promise<void> {
  memoryToken = null;
  if (Platform.OS === 'web') {
    storage.remove(TOKEN_KEY);
    return;
  }
  try {
    await SecureStore.deleteItemAsync(TOKEN_KEY);
  } catch {
    // Ignore secure store errors on unsupported runtimes.
  }
  storage.remove(TOKEN_KEY);
}

