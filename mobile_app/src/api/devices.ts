// src/api/devices.ts
import { apiClient } from './client';
import type { AiDetection, Device, HarvestAdvice, SensorReading, SprayLog } from '../types';

export interface HardwareStatus {
  crop?: string;
  temp?: number;
  humid?: number;
  lux?: number;
  soil_pct?: number;
  fan_pwm?: number;
  pump_pwm?: number;
  pump2?: number;
  pump3?: number;
  buzzer?: number;
  connected?: boolean;
  port?: string;
  mode?: string;
}

export async function getHardwareStatusApi(): Promise<HardwareStatus | null> {
  try {
    const { data } = await apiClient.get('/api/status');
    // Backend trả về { hw: {...}, ai: {...} } hoặc phẳng
    return data?.hw || data?.hardware || data || null;
  } catch {
    return null;
  }
}

export async function sendHardwareCommandApi(cmd: string) {
  // Chuyển sang MANUAL trước nếu bật thiết bị lẻ để tránh AUTO ghi đè ngay lập tức
  const { data } = await apiClient.post('/api/command', { cmd });
  return data;
}

export async function getSensorHistoryApi(limit = 30): Promise<SensorReading[]> {
  const { data } = await apiClient.get('/api/history/sensors', { params: { limit } });
  const list = Array.isArray(data) ? data : data?.items || [];
  return list.map((item: any) => ({
    time: item.time || item.created_at || item.timestamp || new Date().toISOString(),
    temperature: Number(item.temperature ?? item.temp ?? 0),
    humidity: Number(item.humidity ?? item.humid ?? item.hum ?? 0),
    lux: Number(item.lux ?? item.light ?? 0),
    soil: Number(item.soil ?? item.soil_pct ?? item.soil_moisture ?? 0),
  }));
}

export async function getHarvestAdviceApi(): Promise<HarvestAdvice> {
  const { data } = await apiClient.get('/api/harvest/advice');
  return data;
}

export async function getSprayLogsApi(page = 1, pageSize = 20): Promise<SprayLog[]> {
  const { data } = await apiClient.get('/api/spray-water/logs', {
    params: { page, page_size: pageSize },
  });
  const list = Array.isArray(data) ? data : data?.items || [];
  return list.map((item: any, idx: number) => ({
    id: item.id ?? idx,
    time: item.time || item.created_at || item.timestamp || '',
    pump_name: item.pump_name || `BOM_${item.pump || 1}`,
    action_type: item.action_type || 'PHUN_THUOC',
    duration_sec: Number(item.duration_sec ?? item.seconds ?? 0),
    note: item.note || item.reason || '',
    source: item.source || 'WEB_HMI',
  }));
}

export async function getAiHistoryApi(limit = 20): Promise<AiDetection[]> {
  const { data } = await apiClient.get('/api/history/ai', { params: { limit } });
  const list = Array.isArray(data) ? data : data?.items || [];
  return list.map((item: any, idx: number) => ({
    id: item.id ?? idx,
    time: item.time || item.created_at || item.timestamp || '',
    crop: item.crop || 'OT',
    label: item.label || item.disease || 'Không xác định',
    confidence: Number(item.confidence ?? 0),
    severity_level: item.severity_level,
    action_taken: item.action_taken,
    image_url: item.image_url,
  }));
}

export function getCmdPrefix(deviceId: string): string {
  if (deviceId === 'BOM_1') return 'PUMP';
  if (deviceId === 'BOM_2') return 'PUMP2';
  if (deviceId === 'BOM_3') return 'PUMP3';
  if (deviceId === 'FAN') return 'FAN';
  return 'PUMP';
}

export async function triggerDeviceOnApi(params: {
  deviceId: 'BOM_1' | 'BOM_2' | 'BOM_3' | 'FAN';
  pwm?: number;
  durationSec?: number;
  crop?: 'OT';
}) {
  const pwm = params.pwm ?? 220;
  const prefix = getCmdPrefix(params.deviceId);

  await sendHardwareCommandApi('MANUAL');
  const res = await sendHardwareCommandApi(`${prefix}:${pwm}`);

  if (params.deviceId !== 'FAN') {
    const actionType = params.deviceId === 'BOM_1' ? 'TUOI_NUOC' : 'PHUN_THUOC';
    try {
      await apiClient.post('/api/spray-water/logs', {
        action_type: actionType,
        pump_name: params.deviceId === 'BOM_3' ? 'BOM_2' : params.deviceId,
        crop: 'OT',
        pwm_value: pwm,
        duration_sec: params.durationSec || 6,
        source: 'MOBILE_APP',
        note: `Bật ${prefix} (PWM ${pwm}) từ Mobile App`,
      });
    } catch {
      // Không chặn điều khiển phần cứng nếu lưu log phụ lỗi
    }
  }

  return res;
}

export async function triggerDeviceOffApi(deviceId: 'BOM_1' | 'BOM_2' | 'BOM_3' | 'FAN') {
  const prefix = getCmdPrefix(deviceId);
  return sendHardwareCommandApi(`${prefix}:0`);
}

export async function detectFromCameraApi() {
  const { data } = await apiClient.post('/api/ai/detect');
  return data;
}

export async function testPestSprayApi() {
  const { data } = await apiClient.post('/api/ai/pest-spray-test');
  return data;
}

export function buildDefaultDevices(
  latest?: SensorReading | null,
  hw?: HardwareStatus | null
): Device[] {
  const p1On = Number(hw?.pump_pwm ?? 0) > 0;
  const p2On = Number(hw?.pump2 ?? 0) > 0;
  const p3On = Number(hw?.pump3 ?? 0) > 0;
  const fanOn = Number(hw?.fan_pwm ?? 0) > 0;

  return [
    {
      id: 'BOM_2',
      name: 'Máy Bơm Phun Thuốc 1',
      description: p2On ? `ĐANG CHẠY (PWM: ${hw?.pump2}) • Cổng 11` : 'Xịt thuốc diệt sâu bọ • Cổng 11',
      type: 'pump',
      pumpName: 'BOM_2',
      crop: 'OT',
      active: p2On,
    },
    {
      id: 'BOM_3',
      name: 'Máy Bơm Phun Thuốc 2',
      description: p3On ? `ĐANG CHẠY (PWM: ${hw?.pump3}) • Cổng 47` : 'Xịt thuốc trị lá ớt bệnh • Cổng 47',
      type: 'pump',
      pumpName: 'BOM_3',
      crop: 'OT',
      active: p3On,
    },
    {
      id: 'BOM_1',
      name: 'Máy Bơm Tưới Nước',
      description: p1On ? `ĐANG CHẠY (PWM: ${hw?.pump_pwm}) • Cổng 4` : 'Tưới nước giữ ẩm gốc cây • Cổng 4',
      type: 'pump',
      pumpName: 'BOM_1',
      crop: 'OT',
      active: p1On,
    },
    {
      id: 'FAN',
      name: 'Quạt Làm Mát & Thông Gió',
      description: fanOn ? `ĐANG CHẠY (PWM: ${hw?.fan_pwm}) • Cổng 17` : 'Giảm nhiệt & hút ẩm vườn • Cổng 17',
      type: 'fan',
      active: fanOn,
    },
    {
      id: 'SENSORS',
      name: `Trạm cảm biến (${hw?.port || 'COM9'})`,
      description: 'Xem biểu đồ nhiệt độ & độ ẩm đất',
      type: 'sensor',
      active: Boolean(hw?.connected ?? true),
      lastValue: hw
        ? `${hw.temp ?? 0}°C • ${hw.humid ?? 0}% • Đất ${hw.soil_pct ?? 0}%`
        : latest
          ? `${latest.temperature}°C • ${latest.humidity}% • ${latest.lux} lux`
          : 'Đang chờ dữ liệu...',
    },
  ];
}
