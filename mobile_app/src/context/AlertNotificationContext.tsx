// src/context/AlertNotificationContext.tsx
import React, { createContext, useCallback, useContext, useEffect, useRef, useState } from 'react';
import { Platform } from 'react-native';
import * as Notifications from 'expo-notifications';
import { useRouter } from 'expo-router';
import { BASE_URL } from '../constants/config';
import { useAuth } from './AuthContext';
import { getAlertStateApi, registerDeviceTokenApi, simulateAlertApi } from '../api/alerts';
import {
  registerForPushNotificationsAsync,
  triggerLocalAlertNotification,
} from '../services/notifications';
import { ZaloAlertBanner } from '../components/ZaloAlertBanner';
import type { EscalationAlertPayload } from '../types';

interface AlertNotificationContextValue {
  pushToken: string | null;
  tokenRegistered: boolean;
  latestBanner: EscalationAlertPayload | null;
  sendTestZaloMessage: () => Promise<void>;
}

const AlertNotificationContext = createContext<AlertNotificationContextValue | null>(null);

export function AlertNotificationProvider({ children }: { children: React.ReactNode }) {
  const { user, isAuthenticated } = useAuth();
  const router = useRouter();

  const [pushToken, setPushToken] = useState<string | null>(null);
  const [tokenRegistered, setTokenRegistered] = useState(false);
  const [bannerAlert, setBannerAlert] = useState<EscalationAlertPayload | null>(null);
  const lastAlertKeyRef = useRef<string>('');

  const dispatchPhoneAlert = useCallback(async (payload: EscalationAlertPayload, force = false) => {
    const key = `${payload.incident_id || 'no-id'}_${payload.level ?? 0}_${payload.title || ''}`;
    if (!force && lastAlertKeyRef.current === key) return;
    lastAlertKeyRef.current = key;

    setBannerAlert({
      ...payload,
      time_hhmm:
        payload.time_hhmm ||
        new Date().toLocaleTimeString('vi-VN', { hour: '2-digit', minute: '2-digit' }),
    });
    await triggerLocalAlertNotification(payload);
  }, []);

  // 1. Xin quyền + đăng ký Push Token ngay khi đăng nhập thành công
  useEffect(() => {
    if (!isAuthenticated || !user) return;
    let mounted = true;
    registerForPushNotificationsAsync().then(async (token) => {
      if (!mounted) return;
      setPushToken(token);
      if (token) {
        try {
          const plat = Platform.OS === 'ios' ? 'ios' : Platform.OS === 'android' ? 'android' : 'web';
          await registerDeviceTokenApi(token, plat, user.full_name || user.username);
          if (mounted) setTokenRegistered(true);
        } catch {
          // Bỏ qua nếu server chưa kết nối
        }
      }
    });
    return () => {
      mounted = false;
    };
  }, [isAuthenticated, user]);

  // 2. Khi người dùng chạm vào thông báo hệ thống ngoài màn hình khóa -> mở tab Cảnh báo
  useEffect(() => {
    const sub = Notifications.addNotificationResponseReceivedListener(() => {
      router.push('/(tabs)/alerts');
    });
    return () => sub.remove();
  }, [router]);

  // 3. Lắng nghe WebSocket /ws/alerts + fallback polling /api/alerts/state toàn app
  useEffect(() => {
    if (!isAuthenticated) return;
    let alive = true;
    let ws: WebSocket | null = null;
    let reconnectTimer: ReturnType<typeof setTimeout> | null = null;

    const wsUrl = BASE_URL.replace(/^http/i, 'ws') + '/ws/alerts';
    function connectWs() {
      if (!alive) return;
      try {
        ws = new WebSocket(wsUrl);
        ws.onmessage = (evt) => {
          try {
            const payload = JSON.parse(evt.data) as EscalationAlertPayload;
            if (payload && (payload.title || payload.event_type)) {
              dispatchPhoneAlert(payload);
            }
          } catch {
            // Bỏ qua JSON lỗi
          }
        };
        ws.onclose = () => {
          if (alive) reconnectTimer = setTimeout(connectWs, 4000);
        };
        ws.onerror = () => ws?.close();
      } catch {
        // Bỏ qua lỗi khởi tạo WS
      }
    }
    connectWs();

    const pollTimer = setInterval(async () => {
      if (!alive) return;
      try {
        const st = await getAlertStateApi();
        if (st?.state === 'ACTIVE' && st?.latest_notification) {
          dispatchPhoneAlert(st.latest_notification);
        }
      } catch {
        // Bỏ qua nếu mạng tạm gián đoạn
      }
    }, 5000);

    return () => {
      alive = false;
      clearInterval(pollTimer);
      if (reconnectTimer) clearTimeout(reconnectTimer);
      ws?.close();
    };
  }, [isAuthenticated, dispatchPhoneAlert]);

  const sendTestZaloMessage = useCallback(async () => {
    try {
      const payload = await simulateAlertApi(1, 'ladybug');
      await dispatchPhoneAlert(payload, true);
    } catch {
      const localPayload: EscalationAlertPayload = {
        incident_id: `LOCAL_${Date.now()}`,
        level: 1,
        severity: 'attention',
        title: 'Cảnh báo Vườn Cây Ớt (Kiểu Zalo)',
        body: 'Phát hiện sâu bọ trên lá ớt (92%). Kiểm tra ngay tại mục Cảnh báo!',
        time_hhmm: new Date().toLocaleTimeString('vi-VN', { hour: '2-digit', minute: '2-digit' }),
      };
      await dispatchPhoneAlert(localPayload, true);
    }
  }, [dispatchPhoneAlert]);

  return (
    <AlertNotificationContext.Provider
      value={{
        pushToken,
        tokenRegistered,
        latestBanner: bannerAlert,
        sendTestZaloMessage,
      }}
    >
      {children}
      {isAuthenticated && (
        <ZaloAlertBanner
          alert={bannerAlert}
          onDismiss={() => setBannerAlert(null)}
          onPress={() => {
            setBannerAlert(null);
            router.push('/(tabs)/alerts');
          }}
        />
      )}
    </AlertNotificationContext.Provider>
  );
}

export function useAlertNotifications() {
  const ctx = useContext(AlertNotificationContext);
  if (!ctx) throw new Error('useAlertNotifications phải nằm trong AlertNotificationProvider');
  return ctx;
}
