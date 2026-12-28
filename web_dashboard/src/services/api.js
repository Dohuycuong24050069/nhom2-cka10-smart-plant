// src/services/api.js
import axios from 'axios';
import { mockEngine } from '../mock/mockEngine';
import { createPlantFrameSvg } from '../mock/plantImages';

export const USE_MOCK = import.meta.env.VITE_USE_MOCK === 'true';
export const API_BASE_URL = import.meta.env.VITE_API_BASE_URL || 'http://192.168.69.189:8080';
export const WS_ALERTS_URL = API_BASE_URL.replace(/^http/i, 'ws') + '/ws/alerts';

const http = axios.create({
  baseURL: API_BASE_URL,
  timeout: 10000,
});

http.interceptors.request.use((config) => {
  const token = localStorage.getItem('agrismart_token');
  if (token) {
    config.headers.Authorization = `Bearer ${token}`;
  }
  return config;
});

function delay(ms = 120) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

// Chuẩn hóa role giữa Frontend (admin/operator/viewer) và Backend (ADMIN/USER/VIEWER)
function toFrontendRole(role) {
  const r = String(role || 'VIEWER').toUpperCase();
  if (r === 'ADMIN') return 'admin';
  if (r === 'USER' || r === 'OPERATOR') return 'operator';
  return 'viewer';
}

function toBackendRole(role) {
  const r = String(role || 'viewer').toLowerCase();
  if (r === 'admin') return 'ADMIN';
  if (r === 'operator' || r === 'user') return 'USER';
  return 'VIEWER';
}

function parseJwtRole(token) {
  try {
    const parts = String(token || '').split('.');
    if (parts.length !== 3) return null;
    const payload = JSON.parse(atob(parts[1].replace(/-/g, '+').replace(/_/g, '/')));
    return payload.role || null;
  } catch {
    return null;
  }
}

function normalizeUser(u, fallbackRole = 'VIEWER') {
  return {
    id: u.id ?? u.user_id,
    username: u.username,
    name: u.full_name || u.name || u.username,
    role: toFrontendRole(u.role || fallbackRole),
    email: u.email || '',
  };
}

function normalizeTelemetryItem(item) {
  return {
    time: item.time || item.created_at || item.timestamp || new Date().toISOString(),
    temperature: Number(item.temperature ?? item.temp ?? 0),
    humidity: Number(item.humidity ?? item.humid ?? item.hum ?? 0),
    lux: Number(item.lux ?? item.light ?? 0),
    soil: Number(item.soil ?? item.soil_pct ?? item.soil_moisture ?? 0),
    fan: Boolean(item.fan),
    pump1: Boolean(item.pump1),
    pump2: Boolean(item.pump2),
    pump3: Boolean(item.pump3),
    mode: item.mode || 'AUTO',
    plant: item.crop === 'GIA_DO' || item.plant === 'mungbean' ? 'mungbean' : 'chili',
    estop: Boolean(item.estop),
  };
}

function normalizeDetectionItem(item, idx = 0) {
  const plant = item.crop === 'GIA_DO' || item.plant === 'mungbean' ? 'mungbean' : 'chili';
  const label = item.label || item.disease || 'than_thu';
  const rawImg = item.imageUrl || item.image_url;
  const imageUrl = rawImg
    ? rawImg.startsWith('http') || rawImg.startsWith('data:')
      ? rawImg
      : `${API_BASE_URL}${rawImg}`
    : createPlantFrameSvg(plant, label);
  return {
    id: item.id ?? `det-be-${idx}`,
    time: item.time || item.created_at || item.timestamp || new Date().toISOString(),
    plant,
    label,
    confidence: Number(item.confidence ?? 0.85),
    bbox: Array.isArray(item.bbox) ? item.bbox : [0.28, 0.34, 0.56, 0.64],
    density: item.density || 'medium',
    imageUrl,
  };
}

function normalizeSprayLogItem(item, idx = 0) {
  let pump = Number(item.pump || 1);
  if (item.pump_name === 'BOM_1') pump = 1;
  else if (item.pump_name === 'BOM_2') pump = 2;
  else if (item.pump_name === 'BOM_3') pump = 3;

  return {
    id: item.id ?? `log-be-${idx}`,
    time: item.time || item.created_at || item.timestamp || new Date().toISOString(),
    pump,
    seconds: Number(item.seconds ?? item.duration_sec ?? 5),
    reason: item.reason || item.note || item.action_type || 'Phun / tưới',
    mode: item.mode || (item.source === 'WEB_HMI' ? 'MANUAL' : 'AUTO'),
    triggeredBy: item.triggeredBy || item.source || 'Hệ thống',
    latencyMs: item.latencyMs ?? item.latency_ms ?? null,
  };
}

export const api = {
  async register({ username, password, full_name, email, phone }) {
    if (USE_MOCK) {
      await delay(200);
      if (mockEngine.users.some((u) => u.username === username)) {
        throw new Error('Tên đăng nhập đã tồn tại.');
      }
      const created = {
        id: `u-${Date.now()}`,
        username,
        password,
        name: full_name,
        email,
        phone,
        role: 'viewer',
      };
      mockEngine.users.push(created);
      return { ok: true, id: created.id, message: 'Đăng ký tài khoản thành công!' };
    }
    try {
      const { data } = await http.post('/api/auth/register', {
        username,
        password,
        full_name,
        email,
        phone,
      });
      return data;
    } catch (err) {
      throw new Error(err.response?.data?.detail || err.response?.data?.message || 'Đăng ký thất bại.');
    }
  },

  async login(username, password) {
    if (USE_MOCK) {
      await delay(200);
      const found = mockEngine.users.find(
        (u) => u.username === username && u.password === password
      );
      if (!found) throw new Error('Tên đăng nhập hoặc mật khẩu không đúng.');
      const { password: _, ...safeUser } = found;
      return { token: `mock-jwt-${safeUser.role}-${Date.now()}`, user: safeUser };
    }
    try {
      const { data } = await http.post('/api/auth/login', { username, password });
      if (data?.ok === false || (!data?.token && !data?.access_token)) {
        throw new Error(data?.message || data?.detail || 'Sai tài khoản hoặc mật khẩu.');
      }
      const token = data.token || data.access_token;
      const jwtRole = parseJwtRole(token);
      const rawUser = data.user || data.data;
      if (!rawUser) {
        throw new Error('Phản hồi đăng nhập từ Backend không có thông tin người dùng.');
      }
      return {
        token,
        user: normalizeUser(rawUser, data.role || jwtRole || 'VIEWER'),
      };
    } catch (err) {
      throw new Error(err.response?.data?.detail || err.response?.data?.message || err.message || 'Đăng nhập thất bại.');
    }
  },

  async logout() {
    if (USE_MOCK) return { ok: true };
    const token = localStorage.getItem('agrismart_token');
    try {
      await http.post('/api/auth/logout', null, { params: { token } });
    } catch {
      // Bỏ qua lỗi mạng khi đăng xuất
    }
    return { ok: true };
  },

  async getTelemetry(params = {}) {
    if (USE_MOCK) {
      await delay(100);
      let list = [...mockEngine.telemetryHistory];
      if (params.from) {
        const fromMs = new Date(params.from).getTime();
        list = list.filter((item) => new Date(item.time).getTime() >= fromMs);
      }
      if (params.to) {
        const toMs = new Date(params.to).getTime();
        list = list.filter((item) => new Date(item.time).getTime() <= toMs);
      }
      return list;
    }
    const { data } = await http.get('/api/history/sensors', { params: { limit: 100 } });
    const list = Array.isArray(data) ? data : data.items || [];
    return list.map(normalizeTelemetryItem);
  },

  async getDetections(params = {}) {
    if (USE_MOCK) {
      await delay(120);
      let list = [...mockEngine.detections];
      if (params.plant && params.plant !== 'all') list = list.filter((d) => d.plant === params.plant);
      if (params.label && params.label !== 'all') list = list.filter((d) => d.label === params.label);
      if (params.from) {
        const fromMs = new Date(params.from).getTime();
        list = list.filter((d) => new Date(d.time).getTime() >= fromMs);
      }
      if (params.to) {
        const toMs = new Date(params.to).getTime();
        list = list.filter((d) => new Date(d.time).getTime() <= toMs);
      }
      return list;
    }
    const { data } = await http.get('/api/history/ai', { params: { limit: 50 } });
    const list = Array.isArray(data) ? data : data.items || [];
    let normalized = list.map(normalizeDetectionItem);
    if (params.plant && params.plant !== 'all') normalized = normalized.filter((d) => d.plant === params.plant);
    if (params.label && params.label !== 'all') normalized = normalized.filter((d) => d.label === params.label);
    return normalized;
  },

  async getSprayLogs(params = {}) {
    if (USE_MOCK) {
      await delay(120);
      let list = [...mockEngine.sprayLogs];
      if (params.from) {
        const fromMs = new Date(params.from).getTime();
        list = list.filter((d) => new Date(d.time).getTime() >= fromMs);
      }
      if (params.to) {
        const toMs = new Date(params.to).getTime();
        list = list.filter((d) => new Date(d.time).getTime() <= toMs);
      }
      return list;
    }
    const { data } = await http.get('/api/spray-water/logs', {
      params: {
        page: 1,
        page_size: 50,
        from_date: params.from ? String(params.from).slice(0, 10) : undefined,
        to_date: params.to ? String(params.to).slice(0, 10) : undefined,
      },
    });
    const list = Array.isArray(data) ? data : data.items || [];
    return list.map(normalizeSprayLogItem);
  },

  async getAlerts() {
    if (USE_MOCK) {
      await delay(80);
      return [...mockEngine.alerts];
    }
    try {
      const { data } = await http.get('/api/history/actions', { params: { limit: 20 } });
      const list = Array.isArray(data) ? data : data.items || [];
      return list.map((a, idx) => {
        const rawCmd = String(a.raw_command || a.command || a.action_type || '');
        const cmdText = String(a.command || a.action_type || 'Lệnh');
        const level =
          a.level ||
          (rawCmd.includes('ALL_OFF') || rawCmd.includes('SIREN')
            ? 'danger'
            : rawCmd.includes('BUZZER') && !rawCmd.includes(':0')
              ? 'warning'
              : 'info');
        const detail = a.detail ? ` — ${a.detail}` : '';
        const src = a.source ? `[${a.source}] ` : '';
        return {
          id: a.id ?? `act-${idx}`,
          time: a.time || a.created_at || new Date().toISOString(),
          level,
          message: a.message || a.note || `${src}${cmdText}${detail}`.trim(),
        };
      });
    } catch {
      return [];
    }
  },

  async getSettings() {
    if (USE_MOCK) {
      await delay(80);
      return { ...mockEngine.settings };
    }
    return { ...mockEngine.settings };
  },

  async updateSettings(newSettings) {
    if (USE_MOCK) {
      await delay(150);
      mockEngine.settings = { ...mockEngine.settings, ...newSettings };
      mockEngine.pushAlert('info', 'Đã cập nhật cấu hình ngưỡng hệ thống.');
      return { ...mockEngine.settings };
    }
    mockEngine.settings = { ...mockEngine.settings, ...newSettings };
    return { ...mockEngine.settings };
  },

  async sendCommand(cmd) {
    if (USE_MOCK) {
      if (cmd === 'ALL_OFF') mockEngine.setEstop(true);
      else if (cmd === 'MANUAL' || cmd === 'AUTO') mockEngine.setMode(cmd);
      return { ok: true, cmd };
    }
    const { data } = await http.post('/api/command', { cmd });
    return data;
  },

  async controlPump({ id, on, sec = 5, pwm = 220, triggeredBy = 'Người vận hành' }) {
    if (USE_MOCK) {
      await delay(100);
      if (on) mockEngine.activatePump(id, sec, 'Điều khiển thủ công từ Web', triggeredBy, 120);
      else mockEngine.stopPump(id);
      return { ok: true, state: { ...mockEngine.state } };
    }
    const prefix = id === 1 ? 'PUMP' : `PUMP${id}`;
    if (on) {
      await http.post('/api/command', { cmd: 'MANUAL' });
      await http.post('/api/command', { cmd: `${prefix}:${Number(pwm)}` });
      try {
        await http.post('/api/spray-water/logs', {
          action_type: id === 1 ? 'TUOI_NUOC' : 'PHUN_THUOC',
          pump_name: `BOM_${id}`,
          crop: 'OT',
          pwm_value: Number(pwm),
          duration_sec: Number(sec),
          source: 'WEB_HMI',
          note: `Bật ${prefix} (PWM ${pwm}) bởi ${triggeredBy}`,
        });
      } catch {
        // Bỏ qua nếu ghi log lỗi
      }
    } else {
      await http.post('/api/command', { cmd: `${prefix}:0` });
    }
    return { ok: true };
  },

  async controlFan({ on, pwm = 255 }) {
    if (USE_MOCK) {
      await delay(80);
      mockEngine.setFan(on);
      return { ok: true, state: { ...mockEngine.state } };
    }
    if (on) {
      await http.post('/api/command', { cmd: 'MANUAL' });
      await http.post('/api/command', { cmd: `FAN:${Number(pwm)}` });
    } else {
      await http.post('/api/command', { cmd: 'FAN:0' });
    }
    return { ok: true };
  },

  async controlMode({ value }) {
    if (USE_MOCK) {
      await delay(80);
      mockEngine.setMode(value);
      return { ok: true, state: { ...mockEngine.state } };
    }
    await http.post('/api/command', { cmd: value === 'MANUAL' ? 'MANUAL' : 'AUTO' });
    return { ok: true };
  },

  async controlPlant({ value }) {
    if (USE_MOCK) {
      await delay(80);
      mockEngine.setPlant(value);
      return { ok: true, state: { ...mockEngine.state } };
    }
    await http.post('/api/crop', { crop: value === 'mungbean' ? 'GIA_DO' : 'OT' });
    return { ok: true };
  },

  async controlAllOff({ estop }) {
    if (USE_MOCK) {
      await delay(80);
      mockEngine.setEstop(estop);
      return { ok: true, state: { ...mockEngine.state } };
    }
    await http.post('/api/command', { cmd: estop ? 'ALL_OFF' : 'MANUAL' });
    return { ok: true };
  },

  async getHardwareStatus() {
    if (USE_MOCK) return null;
    const { data } = await http.get('/api/status');
    return data;
  },

  async getUsers() {
    if (USE_MOCK) return mockEngine.users.map(({ password: _, ...u }) => u);
    const { data } = await http.get('/api/admin/users');
    const list = Array.isArray(data) ? data : data.items || data.users || data.data || [];
    return list.map((u) => normalizeUser(u));
  },

  async addUser(user) {
    if (USE_MOCK) {
      const created = { id: `u-${Date.now()}`, ...user };
      mockEngine.users.push(created);
      const { password: _, ...safe } = created;
      return safe;
    }
    const { data } = await http.post('/api/admin/users', {
      username: user.username,
      password: user.password || '123456',
      full_name: user.name,
      email: user.email || `${user.username}@agrismart.vn`,
      phone: user.phone || '',
      role: toBackendRole(user.role),
    });
    return normalizeUser(data.user || { id: data.id || Date.now(), ...user });
  },

  async updateUser(id, patch) {
    if (USE_MOCK) {
      await delay(100);
      return mockEngine.updateUser(id, patch);
    }
    const { data } = await http.put(`/api/admin/users/${id}/role`, {
      role: toBackendRole(patch.role),
      full_name: patch.name,
    });
    return normalizeUser(data.user || { id, ...patch });
  },

  async deleteUser(id) {
    if (USE_MOCK) {
      mockEngine.users = mockEngine.users.filter((u) => u.id !== id);
      return { ok: true };
    }
    const { data } = await http.delete(`/api/admin/users/${id}`);
    return data;
  },

  async createDetection(payload) {
    if (USE_MOCK) {
      await delay(100);
      return mockEngine.addDetection(payload);
    }
    return mockEngine.addDetection(payload);
  },

  async updateDetection(id, patch) {
    if (USE_MOCK) {
      await delay(100);
      return mockEngine.updateDetection(id, patch);
    }
    return mockEngine.updateDetection(id, patch);
  },

  async deleteDetection(id) {
    if (USE_MOCK) {
      await delay(80);
      return mockEngine.deleteDetection(id);
    }
    return mockEngine.deleteDetection(id);
  },

  async createSprayLog(payload) {
    if (USE_MOCK) {
      await delay(100);
      return mockEngine.addSprayLog(payload);
    }
    const pumpId = Number(payload.pump) || 1;
    const { data } = await http.post('/api/spray-water/logs', {
      action_type: pumpId === 1 ? 'TUOI_NUOC' : 'PHUN_THUOC',
      pump_name: `BOM_${pumpId}`,
      crop: 'OT',
      pwm_value: 255,
      duration_sec: Number(payload.seconds) || 5,
      source: 'WEB_HMI',
      note: payload.reason || 'Ghi nhận thủ công',
    });
    return normalizeSprayLogItem(data.item || data || payload);
  },

  async updateSprayLog(id, patch) {
    if (USE_MOCK) {
      await delay(100);
      return mockEngine.updateSprayLog(id, patch);
    }
    return mockEngine.updateSprayLog(id, patch);
  },

  async deleteSprayLog(id) {
    if (USE_MOCK) {
      await delay(80);
      return mockEngine.deleteSprayLog(id);
    }
    return mockEngine.deleteSprayLog(id);
  },

  // Camera API (theo openapi_frontend.yaml)
  getVideoFeedUrl() {
    return `${API_BASE_URL}/api/video_feed`;
  },

  getCameraSnapshotUrl() {
    return `${API_BASE_URL}/api/camera/snapshot?t=${Date.now()}`;
  },

  async getCameraList() {
    if (USE_MOCK) return ['0'];
    const { data } = await http.get('/api/camera/list');
    if (Array.isArray(data)) return data.map(String);
    return (data?.cameras || data?.items || data?.list || ['0']).map(String);
  },

  async setCameraSource(source) {
    if (USE_MOCK) return { ok: true, source: String(source) };
    const { data } = await http.post('/api/camera/source', { source: String(source) });
    return data;
  },

  // Đánh giá độ sẵn sàng thu hoạch & điểm môi trường (theo openapi_frontend (1).yaml)
  async getHarvestAdvice() {
    if (USE_MOCK) {
      return {
        ready_to_harvest: true,
        environment_score: 86,
        status: 'Môi trường ổn định (Dữ liệu mô phỏng)',
        advice: 'Nhiệt độ và độ ẩm đất đang ở mức tối ưu, có thể thu hoạch đợt 1.',
        metrics: {
          temperature: mockEngine.state.temperature,
          humidity: mockEngine.state.humidity,
          lux: mockEngine.state.lux,
          soil: mockEngine.state.soil,
        },
      };
    }
    const { data } = await http.get('/api/harvest/advice');
    return data;
  },

  // AI Nhận diện sâu bệnh (theo AI_FRONTEND_GUIDE.md)
  async detectFromCamera() {
    if (USE_MOCK) {
      const det = mockEngine.triggerDetection();
      return {
        ok: true,
        result: {
          crop: det.plant === 'mungbean' ? 'GIA_DO' : 'OT',
          label: det.label,
          confidence: det.confidence,
          density_pct: 20.0,
          severity_level: 1,
          action_taken: 'Chế độ mô phỏng: Đã phát hiện sâu bệnh',
          image_url: det.imageUrl,
          model_status: 'Mock YOLOv8',
          timestamp: new Date().toLocaleTimeString('vi-VN'),
        },
      };
    }
    const { data } = await http.post('/api/ai/detect');
    return data;
  },

  async detectUploadedImage(file) {
    if (USE_MOCK) {
      const det = mockEngine.triggerDetection();
      return {
        ok: true,
        result: {
          crop: det.plant === 'mungbean' ? 'GIA_DO' : 'OT',
          label: det.label,
          confidence: det.confidence,
          density_pct: 25.0,
          severity_level: 2,
          action_taken: `Mock phân tích ảnh: ${file.name}`,
          image_url: det.imageUrl,
          model_status: 'Mock YOLOv8',
          timestamp: new Date().toLocaleTimeString('vi-VN'),
        },
      };
    }
    const form = new FormData();
    form.append('file', file);
    const { data } = await http.post('/api/ai/detect-image', form, {
      headers: { 'Content-Type': 'multipart/form-data' },
    });
    return data;
  },

  // Cấu hình phun thuốc tự động khi AI thấy sâu/bệnh (theo openapi_frontend.yaml mới)
  async getPestConfig() {
    if (USE_MOCK) {
      return {
        auto_spray_enabled: true,
        spray_target: 'AUTO_BY_CLASS',
        spray_pwm: 220,
        spray_duration_sec: 5,
        cooldown_sec: 15,
        alarm_on_high_pest: true,
      };
    }
    const { data } = await http.get('/api/ai/pest-config');
    return data?.config || data;
  },

  async updatePestConfig(payload) {
    if (USE_MOCK) {
      return { ok: true, config: payload };
    }
    const { data } = await http.post('/api/ai/pest-config', payload);
    return data;
  },

  async testPestSpray() {
    if (USE_MOCK) {
      return { ok: true, message: 'Đã phun thử (Mock)' };
    }
    const { data } = await http.post('/api/ai/pest-spray-test');
    return data;
  },

  // Cảnh báo leo thang & Push Notification (theo AI_FRONTEND_GUIDE (1).md & openapi_frontend (1).yaml)
  async getAlertsState() {
    if (USE_MOCK) {
      return {
        state: 'IDLE',
        alert_level: 0,
        elapsed_sec: 0,
        snooze_remaining_sec: 0,
        cooldown_reset_remaining_sec: 0,
        latest_notification: null,
      };
    }
    const { data } = await http.get('/api/alerts/state');
    return data;
  },

  async getAlertsHistory(limit = 30) {
    if (USE_MOCK) return [];
    const { data } = await http.get('/api/alerts/history', { params: { limit } });
    return Array.isArray(data) ? data : data?.items || data?.history || [];
  },

  async getAlertsConfig() {
    if (USE_MOCK) {
      return {
        enabled: true,
        zone_name: 'Vườn Cây Ớt - Khu A',
        camera_name: 'Camera 01',
        confirm_delay_sec: 8,
        level2_delay_sec: 180,
        level3_delay_sec: 120,
        repeat_interval_sec: 600,
        clear_reset_sec: 150,
        default_ack_snooze_min: 3,
        security_phone: '0900000000',
      };
    }
    const { data } = await http.get('/api/alerts/config');
    return data?.config || data;
  },

  async updateAlertsConfig(payload) {
    if (USE_MOCK) return { ok: true, config: payload };
    const { data } = await http.post('/api/alerts/config', payload);
    return data;
  },

  async acknowledgeAlert(action, snoozeMinutes) {
    if (USE_MOCK) return { ok: true, state: 'IDLE' };
    const body = snoozeMinutes ? { action, snooze_minutes: Number(snoozeMinutes) } : { action };
    const { data } = await http.post('/api/alerts/acknowledge', body);
    return data;
  },

  async simulateAlert(level = 1, label = 'ladybug') {
    if (USE_MOCK) {
      return {
        event_type: 'ANIMAL_PEST_ALERT',
        incident_id: `INC_MOCK_${Date.now()}`,
        level,
        severity: level >= 3 ? 'critical' : level === 2 ? 'attention' : 'normal',
        title: `Cảnh báo mô phỏng cấp ${level} (${label})`,
        body: 'Đây là thông báo thử nghiệm ở chế độ Mock.',
        actions: [{ id: 'resolved', label: 'Đã xử lý' }],
        time_hhmm: new Date().toLocaleTimeString('vi-VN', { hour: '2-digit', minute: '2-digit' }),
      };
    }
    const { data } = await http.post('/api/alerts/simulate', { level, label });
    return data;
  },
};
