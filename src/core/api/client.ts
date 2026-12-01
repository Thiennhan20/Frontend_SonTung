import { resolveApiBaseUrl } from '@/core/api/config';
import { clearAuthToken, getAuthToken } from '@/core/api/token-storage';

export class ApiError extends Error {
  constructor(
    public readonly status: number,
    public readonly code: string,
    message: string,
    public readonly details?: unknown
  ) {
    super(message);
    this.name = 'ApiError';
  }
}

type AuthHooks = {
  onUnauthorized?: (err: ApiError) => void;
  onPasswordChangeRequired?: (err: ApiError) => void;
};

let authHooks: AuthHooks = {};

export function registerApiAuthHooks(hooks: AuthHooks): void {
  authHooks = hooks;
}

export interface RequestOptions {
  auth?: boolean;
  timeoutMs?: number;
  baseUrlOverride?: string;
}

async function fetchWithTimeout(
  url: string,
  init: RequestInit,
  timeoutMs: number,
  baseUrl: string
): Promise<Response> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    return await fetch(url, { ...init, signal: controller.signal });
  } catch (err: unknown) {
    const isAbort = err instanceof Error && err.name === 'AbortError';
    if (isAbort) {
      throw new ApiError(0, 'TIMEOUT', 'Máy chủ phản hồi quá lâu. Vui lòng thử lại.');
    }
    const rawMsg = err instanceof Error ? err.message : String(err ?? '');
    const isNetworkError =
      !rawMsg ||
      /network|failed to fetch|fetch failed|load failed|connect|econn|enotfound|timed?\s*out|internet|offline|ssl|tls/i.test(
        rawMsg
      );
    throw new ApiError(
      0,
      isNetworkError ? 'NETWORK' : 'CLIENT_ERROR',
      isNetworkError
        ? `Không kết nối được máy chủ (${baseUrl}). Kiểm tra Wi-Fi hoặc backend.`
        : `Lỗi gửi yêu cầu: ${rawMsg}`
    );
  } finally {
    clearTimeout(timer);
  }
}

function parseJsonSafe(rawText: string): Record<string, unknown> {
  if (!rawText) return {};
  try {
    return JSON.parse(rawText) as Record<string, unknown>;
  } catch {
    return { message: rawText.slice(0, 200) };
  }
}

async function throwHttpStatus(status: number, rawText: string, useAuth: boolean): Promise<never> {
  const data = parseJsonSafe(rawText);
  const code = typeof data.code === 'string' ? data.code : 'ERROR';
  const message =
    typeof data.message === 'string' && data.message.trim()
      ? data.message
      : `Yêu cầu thất bại (HTTP ${status}).`;
  const apiErr = new ApiError(status, code, message, data.details);

  if (status === 401 && useAuth) {
    await clearAuthToken();
    authHooks.onUnauthorized?.(apiErr);
  } else if (status === 403 && code === 'PASSWORD_CHANGE_REQUIRED') {
    authHooks.onPasswordChangeRequired?.(apiErr);
  }
  throw apiErr;
}

function parseDispositionFilename(headerVal: string | null, fallbackName: string): string {
  if (!headerVal) return fallbackName;
  const utfMatch = headerVal.match(/filename\*=UTF-8''([^;]+)/i);
  if (utfMatch?.[1]) {
    try {
      return decodeURIComponent(utfMatch[1].trim());
    } catch {
      return utfMatch[1].trim();
    }
  }
  const plainMatch = headerVal.match(/filename="?([^";]+)"?/i);
  return plainMatch?.[1]?.trim() || fallbackName;
}

export async function apiRequest<T = unknown>(
  method: 'GET' | 'POST' | 'PUT' | 'PATCH' | 'DELETE',
  path: string,
  body?: unknown,
  opts: RequestOptions = {}
): Promise<T> {
  const useAuth = opts.auth ?? true;
  const timeoutMs = opts.timeoutMs ?? 20_000;
  const baseUrl = opts.baseUrlOverride ?? resolveApiBaseUrl();
  const token = useAuth ? await getAuthToken() : null;

  const headers: Record<string, string> = {
    Accept: 'application/json',
    'ngrok-skip-browser-warning': 'true',
  };
  if (body !== undefined) {
    headers['Content-Type'] = 'application/json';
  }
  if (token) {
    headers.Authorization = `Bearer ${token}`;
  }

  const res = await fetchWithTimeout(
    `${baseUrl}${path}`,
    {
      method,
      headers,
      body: body === undefined ? undefined : JSON.stringify(body),
    },
    timeoutMs,
    baseUrl
  );

  const rawText = await res.text();
  if (!res.ok) {
    await throwHttpStatus(res.status, rawText, useAuth);
  }

  return parseJsonSafe(rawText) as T;
}

export interface DownloadedBinary {
  buffer: ArrayBuffer;
  mimeType: string;
  filename: string;
}

export async function apiDownloadBytes(
  path: string,
  opts: RequestOptions & { fallbackFilename?: string } = {}
): Promise<DownloadedBinary> {
  const useAuth = opts.auth ?? true;
  const timeoutMs = opts.timeoutMs ?? 60_000;
  const baseUrl = opts.baseUrlOverride ?? resolveApiBaseUrl();
  const token = useAuth ? await getAuthToken() : null;

  const headers: Record<string, string> = {
    Accept:
      'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet, application/octet-stream, */*',
    'ngrok-skip-browser-warning': 'true',
  };
  if (token) {
    headers.Authorization = `Bearer ${token}`;
  }

  const res = await fetchWithTimeout(`${baseUrl}${path}`, { method: 'GET', headers }, timeoutMs, baseUrl);
  if (!res.ok) {
    const rawText = await res.text();
    await throwHttpStatus(res.status, rawText, useAuth);
  }

  const buffer = await res.arrayBuffer();
  const mimeType =
    res.headers.get('content-type') ||
    'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet';
  const filename = parseDispositionFilename(
    res.headers.get('content-disposition'),
    opts.fallbackFilename ?? 'export.xlsx'
  );
  return { buffer, mimeType, filename };
}

function postFormDataViaXhr(
  url: string,
  headers: Record<string, string>,
  formData: FormData,
  timeoutMs: number,
  baseUrl: string
): Promise<{ status: number; responseText: string }> {
  return new Promise((resolve, reject) => {
    const xhr = new XMLHttpRequest();
    xhr.open('POST', url);
    xhr.timeout = timeoutMs;
    for (const [k, v] of Object.entries(headers)) {
      xhr.setRequestHeader(k, v);
    }
    xhr.onload = () => {
      if (xhr.status === 0) {
        reject(
          new ApiError(
            0,
            'NETWORK',
            `Không kết nối được máy chủ (${baseUrl}). Kiểm tra Wi-Fi hoặc backend.`
          )
        );
        return;
      }
      resolve({ status: xhr.status, responseText: xhr.responseText ?? '' });
    };
    xhr.ontimeout = () => {
      reject(new ApiError(0, 'TIMEOUT', 'Máy chủ phản hồi quá lâu. Vui lòng thử lại.'));
    };
    xhr.onerror = () => {
      reject(
        new ApiError(
          0,
          'NETWORK',
          `Không kết nối được máy chủ (${baseUrl}). Kiểm tra Wi-Fi hoặc backend.`
        )
      );
    };
    try {
      xhr.send(formData);
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : String(err ?? '');
      reject(new ApiError(0, 'CLIENT_ERROR', `Lỗi đọc tệp tải lên: ${msg || 'Không xác định'}`));
    }
  });
}

export async function apiUploadMultipart<T = unknown>(
  path: string,
  formData: FormData,
  opts: RequestOptions = {}
): Promise<T> {
  const useAuth = opts.auth ?? true;
  const timeoutMs = opts.timeoutMs ?? 60_000;
  const baseUrl = opts.baseUrlOverride ?? resolveApiBaseUrl();
  const token = useAuth ? await getAuthToken() : null;

  const headers: Record<string, string> = {
    Accept: 'application/json',
    'ngrok-skip-browser-warning': 'true',
  };
  if (token) {
    headers.Authorization = `Bearer ${token}`;
  }

  // Dùng XMLHttpRequest vì expo/fetch (SDK 58+) không hỗ trợ { uri, name, type } trong FormData trên Native
  const { status, responseText } = await postFormDataViaXhr(
    `${baseUrl}${path}`,
    headers,
    formData,
    timeoutMs,
    baseUrl
  );

  if (status < 200 || status >= 300) {
    await throwHttpStatus(status, responseText, useAuth);
  }

  return parseJsonSafe(responseText) as T;
}

export async function apiDownloadText(path: string, timeoutMs = 20_000): Promise<string> {
  const baseUrl = resolveApiBaseUrl();
  const token = await getAuthToken();

  const headers: Record<string, string> = {
    'ngrok-skip-browser-warning': 'true',
  };
  if (token) {
    headers.Authorization = `Bearer ${token}`;
  }

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);

  let res: Response;
  try {
    res = await fetch(`${baseUrl}${path}`, {
      method: 'GET',
      headers,
      signal: controller.signal,
    });
  } catch {
    throw new ApiError(0, 'NETWORK', `Không kết nối được máy chủ (${baseUrl}).`);
  } finally {
    clearTimeout(timer);
  }

  const text = await res.text();
  if (!res.ok) {
    let message = `Tải dữ liệu thất bại (HTTP ${res.status}).`;
    let code = 'ERROR';
    try {
      const parsed = JSON.parse(text) as { message?: string; code?: string };
      if (parsed.message) message = parsed.message;
      if (parsed.code) code = parsed.code;
    } catch {
      // Keep default text
    }
    const apiErr = new ApiError(res.status, code, message);
    if (res.status === 401) {
      await clearAuthToken();
      authHooks.onUnauthorized?.(apiErr);
    }
    throw apiErr;
  }

  return text;
}

