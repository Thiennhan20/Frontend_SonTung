import Constants from 'expo-constants';
import { NativeModules, Platform } from 'react-native';

import { storage } from '@/core/storage';

const CUSTOM_API_URL_KEY = 'sontung_custom_api_url_v1';

export function normalizeBaseUrl(raw: string): string {
  const trimmed = raw.trim().replace(/\/+$/, '');
  if (!trimmed) return '';
  if (trimmed.endsWith('/api')) return trimmed;
  return `${trimmed}/api`;
}

function extractMetroHost(): string | null {
  const candidates: (string | undefined | null)[] = [
    Constants.expoConfig?.hostUri,
    (Constants as { expoGoConfig?: { debuggerHost?: string } }).expoGoConfig?.debuggerHost,
    (
      Constants.manifest2 as {
        extra?: { expoGo?: { debuggerHost?: string } };
      } | null
    )?.extra?.expoGo?.debuggerHost,
  ];

  const scriptURL: string | undefined = NativeModules?.SourceCode?.scriptURL;
  if (scriptURL) {
    try {
      const parsed = new URL(scriptURL);
      candidates.push(parsed.host);
    } catch {
      // Ignore malformed script URLs.
    }
  }

  for (const raw of candidates) {
    if (!raw) continue;
    const cleaned = raw
      .replace(/^[a-z]+:\/\//i, '')
      .split('/')[0]
      ?.trim();
    if (cleaned) return cleaned;
  }
  return null;
}

function isTunnelHost(host: string): boolean {
  const hostOnly = host.split(':')[0].toLowerCase();
  const isIpOrLocal =
    hostOnly === 'localhost' ||
    /^127\.\d+\.\d+\.\d+$/.test(hostOnly) ||
    /^10\.\d+\.\d+\.\d+$/.test(hostOnly) ||
    /^192\.168\.\d+\.\d+$/.test(hostOnly) ||
    /^172\.(1[6-9]|2\d|3[01])\.\d+\.\d+$/.test(hostOnly);

  // Mọi tên miền Internet (như *.on.expo.app, *.exp.direct, ngrok, v.v.) đều dùng HTTPS
  if (!isIpOrLocal) {
    return true;
  }

  return (
    hostOnly.endsWith('.exp.direct') ||
    hostOnly.endsWith('.on.expo.app') ||
    hostOnly.endsWith('.expo.app') ||
    hostOnly.endsWith('.ngrok.io') ||
    hostOnly.endsWith('.ngrok-free.app') ||
    hostOnly.endsWith('.ngrok.app') ||
    hostOnly.endsWith('.trycloudflare.com')
  );
}

export function getCustomApiBaseUrl(): string {
  return storage.get<string>(CUSTOM_API_URL_KEY, '');
}

export function setCustomApiBaseUrl(url: string): void {
  const trimmed = url.trim();
  if (!trimmed) {
    storage.remove(CUSTOM_API_URL_KEY);
  } else {
    storage.set(CUSTOM_API_URL_KEY, normalizeBaseUrl(trimmed));
  }
}

/**
 * Resolve Backend API Base URL in priority order:
 * 1. Custom URL saved by user in Settings / Login
 * 2. EXPO_PUBLIC_API_URL from .env (production / external tunnel)
 * 3. Dev Web origin (`/api` proxied through Metro -> 127.0.0.1:4000)
 * 4. Dev Native Expo hostUri (works through `expo start --tunnel` & `--lan` via Metro proxy)
 * 5. Fallback: Android Emulator 10.0.2.2:4000/api, iOS/Web localhost:4000/api
 */
export function resolveApiBaseUrl(): string {
  const custom = getCustomApiBaseUrl();
  if (custom) return custom;

  const envUrl = process.env.EXPO_PUBLIC_API_URL;
  if (envUrl && envUrl.trim()) {
    return normalizeBaseUrl(envUrl);
  }

  if (Platform.OS === 'web' && typeof window !== 'undefined' && window.location?.origin) {
    return `${window.location.origin}/api`;
  }

  const metroHost = extractMetroHost();
  if (metroHost) {
    if (isTunnelHost(metroHost)) {
      const hostNoDefaultPort = metroHost.replace(/:(80|443)$/, '');
      return `https://${hostNoDefaultPort}/api`;
    }
    return `http://${metroHost}/api`;
  }

  if (Platform.OS === 'android') {
    return 'http://10.0.2.2:4000/api';
  }
  return 'http://localhost:4000/api';
}

