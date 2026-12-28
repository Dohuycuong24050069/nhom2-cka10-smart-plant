// src/mock/mockData.js
import { createPlantFrameSvg } from './plantImages';

export const DEMO_USERS = [
  { id: 'u-1', username: 'nongdan1', password: '123456', name: 'Quản trị viên (nongdan1)', role: 'admin', email: 'nongdan1@agrismart.vn' },
  { id: 'u-2', username: 'nguoivanhanh', password: '123456', name: 'Người vận hành', role: 'operator', email: 'nguoivanhanh@agrismart.vn' },
  { id: 'u-3', username: 'nguoixem', password: '123456', name: 'Người xem', role: 'viewer', email: 'nguoixem@agrismart.vn' },
];

export const DEFAULT_SETTINGS = {
  soilMinThreshold: 35,
  humidityMaxThreshold: 82,
  aiConfidenceThreshold: 0.72,
  maxSpraySeconds: 20,
  cooldownSeconds: 15,
};

export function createInitialTelemetryHistory(count = 60) {
  const now = Date.now();
  const list = [];
  let temp = 28.4;
  let hum = 72.0;
  let lux = 580;
  let soil = 48.0;

  for (let i = count - 1; i >= 0; i--) {
    temp = Number(Math.min(35, Math.max(24, temp + (Math.random() - 0.5) * 0.4)).toFixed(1));
    hum = Number(Math.min(95, Math.max(50, hum + (Math.random() - 0.5) * 1.2)).toFixed(1));
    lux = Math.round(Math.min(1000, Math.max(0, lux + (Math.random() - 0.5) * 30)));
    soil = Number(Math.min(80, Math.max(10, soil + (Math.random() - 0.5) * 0.6)).toFixed(1));

    list.push({
      time: new Date(now - i * 1000).toISOString(),
      temperature: temp,
      humidity: hum,
      lux,
      soil,
      fan: false,
      pump1: false,
      pump2: false,
      pump3: false,
      mode: 'AUTO',
      plant: 'chili',
      estop: false,
    });
  }
  return list;
}

export function createInitialDetections() {
  const now = Date.now();
  const samples = [
    { plant: 'chili', label: 'than_thu', confidence: 0.91, bbox: [0.27, 0.36, 0.47, 0.60], density: 'high', minsAgo: 12 },
    { plant: 'chili', label: 'bo_tri', confidence: 0.84, bbox: [0.54, 0.48, 0.69, 0.66], density: 'medium', minsAgo: 45 },
    { plant: 'mungbean', label: 'nam_moc_trang', confidence: 0.88, bbox: [0.40, 0.46, 0.60, 0.70], density: 'medium', minsAgo: 95 },
    { plant: 'chili', label: 'rep_muoi', confidence: 0.79, bbox: [0.53, 0.45, 0.68, 0.64], density: 'low', minsAgo: 160 },
    { plant: 'chili', label: 'sau_khoang', confidence: 0.86, bbox: [0.41, 0.24, 0.58, 0.42], density: 'medium', minsAgo: 240 },
    { plant: 'mungbean', label: 'thoi_nhun', confidence: 0.83, bbox: [0.42, 0.48, 0.62, 0.72], density: 'high', minsAgo: 320 },
    { plant: 'chili', label: 'dom_la_vi_khuan', confidence: 0.77, bbox: [0.28, 0.38, 0.46, 0.58], density: 'low', minsAgo: 480 },
    { plant: 'chili', label: 'bo_phan_trang', confidence: 0.81, bbox: [0.55, 0.46, 0.68, 0.65], density: 'low', minsAgo: 620 },
  ];

  return samples.map((s, idx) => ({
    id: `det-seed-${idx + 1}`,
    time: new Date(now - s.minsAgo * 60 * 1000).toISOString(),
    plant: s.plant,
    label: s.label,
    confidence: s.confidence,
    bbox: s.bbox,
    density: s.density,
    imageUrl: createPlantFrameSvg(s.plant, s.label),
  }));
}

export function createInitialSprayLogs() {
  const now = Date.now();
  return [
    { id: 'log-seed-1', time: new Date(now - 12 * 60 * 1000).toISOString(), pump: 2, seconds: 8, reason: 'Phát hiện Bệnh thán thư (91%) - Fuzzy AI', mode: 'AUTO', triggeredBy: 'Hệ thống Fuzzy AI', latencyMs: 380 },
    { id: 'log-seed-2', time: new Date(now - 45 * 60 * 1000).toISOString(), pump: 2, seconds: 5, reason: 'Phát hiện Bọ trĩ (84%) - Fuzzy AI', mode: 'AUTO', triggeredBy: 'Hệ thống Fuzzy AI', latencyMs: 410 },
    { id: 'log-seed-3', time: new Date(now - 95 * 60 * 1000).toISOString(), pump: 3, seconds: 7, reason: 'Phát hiện Nấm mốc trắng (88%) - Fuzzy AI', mode: 'AUTO', triggeredBy: 'Hệ thống Fuzzy AI', latencyMs: 395 },
    { id: 'log-seed-4', time: new Date(now - 180 * 60 * 1000).toISOString(), pump: 1, seconds: 10, reason: 'Độ ẩm đất thấp (< 35%)', mode: 'AUTO', triggeredBy: 'Bộ điều khiển ngưỡng', latencyMs: 210 },
    { id: 'log-seed-5', time: new Date(now - 300 * 60 * 1000).toISOString(), pump: 1, seconds: 6, reason: 'Tưới bổ sung thủ công', mode: 'MANUAL', triggeredBy: 'Trần Thị Bình (Vận hành)', latencyMs: 145 },
  ];
}

export function createInitialAlerts() {
  const now = Date.now();
  return [
    { id: 'alt-seed-1', time: new Date(now - 12 * 60 * 1000).toISOString(), level: 'danger', message: 'Phát hiện Bệnh thán thư trên cây ớt (91%) - Đã kích hoạt Bơm 2 (8s)' },
    { id: 'alt-seed-2', time: new Date(now - 45 * 60 * 1000).toISOString(), level: 'warning', message: 'Phát hiện Bọ trĩ trên cây ớt (84%) - Đã kích hoạt Bơm 2 (5s)' },
    { id: 'alt-seed-3', time: new Date(now - 95 * 60 * 1000).toISOString(), level: 'danger', message: 'Phát hiện Nấm mốc trắng trên giá đỗ (88%) - Đã bật Bơm 3 & Quạt' },
    { id: 'alt-seed-4', time: new Date(now - 180 * 60 * 1000).toISOString(), level: 'info', message: 'Độ ẩm đất giảm xuống 32.4% - Bơm 1 tự động tưới 10s' },
  ];
}
