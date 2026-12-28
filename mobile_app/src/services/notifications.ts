// src/services/notifications.ts
import * as Device from 'expo-device';
import * as Notifications from 'expo-notifications';
import { Platform, Vibration } from 'react-native';
import type { EscalationAlertPayload } from '../types';

Notifications.setNotificationHandler({
  handleNotification: async () => ({
    shouldShowAlert: true,
    shouldPlaySound: true,
    shouldSetBadge: true,
    shouldShowBanner: true,
    shouldShowList: true,
  }),
});

export async function registerForPushNotificationsAsync(): Promise<string | null> {
  if (Platform.OS === 'android') {
    await Notifications.setNotificationChannelAsync('default', {
      name: 'Thông báo AgriSmart',
      importance: Notifications.AndroidImportance.MAX,
      vibrationPattern: [0, 250, 180, 250],
      lightColor: '#16a34a',
      enableVibrate: true,
      enableLights: true,
      lockscreenVisibility: Notifications.AndroidNotificationVisibility.PUBLIC,
      sound: 'default',
    });
  }

  if (!Device.isDevice) {
    return null;
  }

  const { status: existingStatus } = await Notifications.getPermissionsAsync();
  let finalStatus = existingStatus;
  if (existingStatus !== 'granted') {
    const { status } = await Notifications.requestPermissionsAsync();
    finalStatus = status;
  }
  if (finalStatus !== 'granted') {
    return null;
  }

  try {
    const token = (await Notifications.getExpoPushTokenAsync()).data;
    return token;
  } catch {
    return null;
  }
}

export async function triggerLocalAlertNotification(payload: EscalationAlertPayload) {
  try {
    // Rung nhẹ kiểu nhận tin nhắn mới trên điện thoại
    if (Platform.OS !== 'web') {
      Vibration.vibrate([0, 220, 140, 220]);
    }

    await Notifications.scheduleNotificationAsync({
      content: {
        title: payload.title || 'AgriSmart • Tin nhắn cảnh báo',
        body: payload.body || 'Hệ thống vừa ghi nhận cảnh báo mới từ vườn ớt.',
        sound: true,
        priority: Notifications.AndroidNotificationPriority.MAX,
        data: {
          incident_id: payload.incident_id,
          level: payload.level,
          route: '/(tabs)/alerts',
        },
      },
      trigger: null,
    });
  } catch {
    // Bỏ qua nếu thiết bị không hỗ trợ local notification
  }
}
