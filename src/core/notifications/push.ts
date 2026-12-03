import Constants from 'expo-constants';
import * as Device from 'expo-device';
import {
  addNotificationReceivedListener,
  addNotificationResponseReceivedListener,
  type AndroidImportance,
  getExpoPushTokenAsync,
  getPermissionsAsync,
  requestPermissionsAsync,
  setNotificationChannelAsync,
  setNotificationHandler,
} from 'expo-notifications';
import { Platform } from 'react-native';

const ANDROID_IMPORTANCE_MAX = 7 as AndroidImportance;
let handlerConfigured = false;

export function ensureNotificationHandlerConfigured() {
  if (handlerConfigured || Platform.OS === 'web') return;
  handlerConfigured = true;
  try {
    setNotificationHandler({
      handleNotification: async () => ({
        shouldShowBanner: true,
        shouldShowList: true,
        shouldPlaySound: true,
        shouldSetBadge: true,
      }),
    });
  } catch {
    // Bỏ qua nếu thiết bị/runtime không hỗ trợ handler
  }
}

/**
 * Gọi `onNotify` mỗi khi có thông báo đẩy về máy (app đang mở) hoặc người dùng bấm vào thông báo.
 * Trả về hàm hủy đăng ký. Trên web / thiết bị không hỗ trợ thì không làm gì.
 */
export function subscribeToIncomingNotifications(onNotify: () => void): () => void {
  if (Platform.OS === 'web') return () => {};
  try {
    const received = addNotificationReceivedListener(() => onNotify());
    const response = addNotificationResponseReceivedListener(() => onNotify());
    return () => {
      received.remove();
      response.remove();
    };
  } catch {
    return () => {};
  }
}

export async function registerForPushTokenSafe(): Promise<string | null> {
  if (Platform.OS === 'web' || !Device.isDevice) {
    return null;
  }
  try {
    ensureNotificationHandlerConfigured();
    if (Platform.OS === 'android') {
      await setNotificationChannelAsync('default', {
        name: 'Sơn Tùng Portal',
        importance: ANDROID_IMPORTANCE_MAX,
      });
    }
    const { status: existingStatus } = await getPermissionsAsync();
    let finalStatus = existingStatus;
    if (existingStatus !== 'granted') {
      const { status } = await requestPermissionsAsync();
      finalStatus = status;
    }
    if (finalStatus !== 'granted') return null;

    const projectId =
      Constants.expoConfig?.extra?.eas?.projectId ?? Constants.easConfig?.projectId;
    const tokenRes = projectId
      ? await getExpoPushTokenAsync({ projectId })
      : await getExpoPushTokenAsync();
    return tokenRes.data || null;
  } catch {
    // Môi trường local / Expo Go không có projectId hoặc chưa build native vẫn chạy In-app mượt
    return null;
  }
}
