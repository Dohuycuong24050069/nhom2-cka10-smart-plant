// src/api/alerts.ts
import { apiClient } from './client';
import type { AlertItemData, AlertStateData, EscalationAlertPayload } from '../types';

export async function getAlertsApi(limit = 20): Promise<AlertItemData[]> {
  const { data } = await apiClient.get('/api/history/actions', { params: { limit } });
  const list = Array.isArray(data) ? data : data?.items || [];
  return list.map((a: any, idx: number) => {
    const rawCmd = String(a.raw_command || a.command || a.action_type || '');
    const cmdText = String(a.command || a.action_type || 'Lệnh');
    const isDanger = rawCmd.includes('ALL_OFF') || rawCmd.includes('SIREN');
    const isWarn = rawCmd.includes('BUZZER') && !rawCmd.includes(':0');
    const detail = a.detail ? ` — ${a.detail}` : '';
    const src = a.source ? `[${a.source}] ` : '';
    return {
      id: String(a.id ?? `alt-${idx}`),
      time: a.time || a.created_at || a.timestamp || '',
      level: isDanger ? 'danger' : isWarn ? 'warning' : 'info',
      message: a.message || a.note || `${src}${cmdText}${detail}`.trim(),
    };
  });
}

export async function getAlertStateApi(): Promise<AlertStateData> {
  const { data } = await apiClient.get('/api/alerts/state');
  return data;
}

export async function getAlertHistoryApi(limit = 30): Promise<EscalationAlertPayload[]> {
  const { data } = await apiClient.get('/api/alerts/history', { params: { limit } });
  return Array.isArray(data) ? data : data?.items || data?.history || [];
}

export async function getAlertConfigApi() {
  const { data } = await apiClient.get('/api/alerts/config');
  return data?.config || data;
}

export async function acknowledgeAlertApi(action: string, snoozeMinutes?: number) {
  const body = snoozeMinutes ? { action, snooze_minutes: snoozeMinutes } : { action };
  const { data } = await apiClient.post('/api/alerts/acknowledge', body);
  return data;
}

export async function registerDeviceTokenApi(
  deviceToken: string,
  platform: 'android' | 'ios' | 'web',
  userName?: string
) {
  const { data } = await apiClient.post('/api/alerts/register-device', {
    device_token: deviceToken,
    platform,
    user_name: userName || 'Mobile App',
  });
  return data;
}

export async function simulateAlertApi(level = 1, label = 'ladybug'): Promise<EscalationAlertPayload> {
  const { data } = await apiClient.post('/api/alerts/simulate', { level, label });
  return data;
}
