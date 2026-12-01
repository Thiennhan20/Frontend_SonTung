import { Platform } from 'react-native';

type Listener = () => void;

const memoryStore = new Map<string, string>();
const listeners = new Map<string, Set<Listener>>();

let sqliteInstalled = false;

function ensureStorageReady() {
  if (Platform.OS === 'web' || sqliteInstalled) {
    return;
  }
  sqliteInstalled = true;
  try {
    // Load expo-sqlite's synchronous localStorage polyfill on native platforms.
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    require('expo-sqlite/localStorage/install');
  } catch {
    // Fallback silently to in-memory map if native SQLite polyfill is unavailable.
  }
}

function getBackend(): Storage | null {
  ensureStorageReady();
  try {
    if (typeof globalThis !== 'undefined' && 'localStorage' in globalThis && globalThis.localStorage) {
      return globalThis.localStorage;
    }
  } catch {
    // Ignore storage access errors in restricted environments.
  }
  return null;
}

export const storage = {
  get<T>(key: string, defaultValue: T): T {
    try {
      const backend = getBackend();
      const raw = backend ? backend.getItem(key) : (memoryStore.get(key) ?? null);
      if (raw === null) return defaultValue;
      return JSON.parse(raw) as T;
    } catch {
      return defaultValue;
    }
  },

  set<T>(key: string, value: T): void {
    const serialized = JSON.stringify(value);
    try {
      const backend = getBackend();
      if (backend) {
        backend.setItem(key, serialized);
      } else {
        memoryStore.set(key, serialized);
      }
    } catch {
      memoryStore.set(key, serialized);
    }
    listeners.get(key)?.forEach((fn) => fn());
  },

  remove(key: string): void {
    try {
      const backend = getBackend();
      if (backend) {
        backend.removeItem(key);
      } else {
        memoryStore.delete(key);
      }
    } catch {
      memoryStore.delete(key);
    }
    listeners.get(key)?.forEach((fn) => fn());
  },

  subscribe(key: string, listener: Listener): () => void {
    if (!listeners.has(key)) {
      listeners.set(key, new Set());
    }
    listeners.get(key)!.add(listener);
    return () => {
      listeners.get(key)?.delete(listener);
    };
  },
};

