import { isRunningInExpoGo } from 'expo';
import Constants from 'expo-constants';
import * as Device from 'expo-device';
import { Platform } from 'react-native';

type NotificationsModule = typeof import('expo-notifications');

let notificationsModulePromise: Promise<NotificationsModule> | null = null;
let handlerConfigured = false;

function isPushSupportedRuntime(): boolean {
  return Platform.OS !== 'web' && !isRunningInExpoGo();
}

function loadNotificationsModule(): Promise<NotificationsModule | null> {
  if (!isPushSupportedRuntime()) {
    return Promise.resolve(null);
  }
  if (!notificationsModulePromise) {
    notificationsModulePromise = import('expo-notifications');
  }
  return notificationsModulePromise.catch(() => {
    notificationsModulePromise = null;
    return null;
  });
}

function applyNotificationHandler(Notifications: NotificationsModule) {
  if (handlerConfigured) return;
  handlerConfigured = true;
  try {
    Notifications.setNotificationHandler({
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

export function ensureNotificationHandlerConfigured() {
  if (handlerConfigured || !isPushSupportedRuntime()) return;
  void loadNotificationsModule().then((Notifications) => {
    if (Notifications) {
      applyNotificationHandler(Notifications);
    }
  });
}

/**
 * Gọi `onNotify` mỗi khi có thông báo đẩy về máy (app đang mở) hoặc người dùng bấm vào thông báo.
 * Trả về hàm hủy đăng ký. Trên web / Expo Go / thiết bị không hỗ trợ thì không làm gì.
 */
export function subscribeToIncomingNotifications(onNotify: () => void): () => void {
  if (!isPushSupportedRuntime()) return () => {};

  let disposed = false;
  let received: { remove: () => void } | null = null;
  let response: { remove: () => void } | null = null;

  void loadNotificationsModule().then((Notifications) => {
    if (disposed || !Notifications) return;
    try {
      received = Notifications.addNotificationReceivedListener(() => onNotify());
      response = Notifications.addNotificationResponseReceivedListener(() => onNotify());
    } catch {
      received?.remove();
      response?.remove();
      received = null;
      response = null;
    }
  });

  return () => {
    disposed = true;
    received?.remove();
    response?.remove();
    received = null;
    response = null;
  };
}

export async function registerForPushTokenSafe(): Promise<string | null> {
  if (!isPushSupportedRuntime() || !Device.isDevice) {
    return null;
  }
  try {
    const Notifications = await loadNotificationsModule();
    if (!Notifications) return null;

    applyNotificationHandler(Notifications);
    if (Platform.OS === 'android') {
      await Notifications.setNotificationChannelAsync('default', {
        name: 'Sơn Tùng Portal',
        importance: Notifications.AndroidImportance.MAX,
      });
    }
    const { status: existingStatus } = await Notifications.getPermissionsAsync();
    let finalStatus = existingStatus;
    if (existingStatus !== 'granted') {
      const { status } = await Notifications.requestPermissionsAsync();
      finalStatus = status;
    }
    if (finalStatus !== 'granted') return null;

    const projectId =
      Constants.expoConfig?.extra?.eas?.projectId ?? Constants.easConfig?.projectId;
    const tokenRes = projectId
      ? await Notifications.getExpoPushTokenAsync({ projectId })
      : await Notifications.getExpoPushTokenAsync();
    return tokenRes.data || null;
  } catch {
    // Môi trường local / chưa build native vẫn chạy In-app mượt
    return null;
  }
}
