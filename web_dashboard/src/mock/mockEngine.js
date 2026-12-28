// src/mock/mockEngine.js
import {
  DEFAULT_SETTINGS,
  DEMO_USERS,
  createInitialAlerts,
  createInitialDetections,
  createInitialSprayLogs,
  createInitialTelemetryHistory,
} from './mockData';
import { createPlantFrameSvg } from './plantImages';
import { getDiseaseInfo } from '../utils/formatters';

class MockEngine {
  constructor() {
    this.users = [...DEMO_USERS];
    this.settings = { ...DEFAULT_SETTINGS };
    this.telemetryHistory = createInitialTelemetryHistory(120);
    this.detections = createInitialDetections();
    this.sprayLogs = createInitialSprayLogs();
    this.alerts = createInitialAlerts();

    const latest = this.telemetryHistory[this.telemetryHistory.length - 1];
    this.state = { ...latest };

    this.connected = true;
    this.listeners = new Set();
    this.pumpTimers = { 1: 0, 2: 0, 3: 0 };
    this.lastSprayTime = { 1: 0, 2: 0, 3: 0 };
    this.tickCount = 0;
    this.intervalId = null;
  }

  start() {
    if (this.intervalId) return;
    this.intervalId = setInterval(() => this.tick(), 1000);
  }

  stop() {
    if (this.intervalId) {
      clearInterval(this.intervalId);
      this.intervalId = null;
    }
  }

  subscribe(callback) {
    this.listeners.add(callback);
    return () => this.listeners.delete(callback);
  }

  emit(event, data) {
    if (!this.connected && event !== 'connection') return;
    this.listeners.forEach((cb) => {
      try {
        cb({ event, data });
      } catch (e) {
        console.error('Mock listener error:', e);
      }
    });
  }

  tick() {
    this.tickCount += 1;

    [1, 2, 3].forEach((id) => {
      if (this.pumpTimers[id] > 0) {
        this.pumpTimers[id] -= 1;
        if (this.pumpTimers[id] === 0) {
          this.state[`pump${id}`] = false;
          this.emit('control_state', { ...this.state, remaining: { ...this.pumpTimers } });
          this.pushAlert('info', `Bơm ${id} đã hoàn thành chu trình phun/tưới.`);
        }
      }
    });

    const dTemp = (Math.random() - 0.5) * 0.4;
    const dHum = (Math.random() - 0.5) * 1.4;
    const dLux = Math.round((Math.random() - 0.5) * 35);
    const dSoil = this.state.pump1 ? 1.8 : (Math.random() - 0.52) * 0.5;

    const nextTemp = Number(Math.min(35, Math.max(24, this.state.temperature + dTemp)).toFixed(1));
    const nextHum = Number(Math.min(95, Math.max(50, this.state.humidity + dHum)).toFixed(1));
    const nextLux = Math.round(Math.min(1000, Math.max(0, this.state.lux + dLux)));
    const nextSoil = Number(Math.min(80, Math.max(10, this.state.soil + dSoil)).toFixed(1));

    this.state = {
      ...this.state,
      time: new Date().toISOString(),
      temperature: nextTemp,
      humidity: nextHum,
      lux: nextLux,
      soil: nextSoil,
    };

    if (this.state.mode === 'AUTO' && !this.state.estop && this.connected) {
      if (nextSoil < this.settings.soilMinThreshold && !this.state.pump1 && this.canSpray(1)) {
        this.activatePump(1, 6, `Độ ẩm đất ${nextSoil}% < ngưỡng ${this.settings.soilMinThreshold}%`, 'Hệ thống AUTO', 190);
      }

      if (nextHum > this.settings.humidityMaxThreshold && !this.state.fan) {
        this.state.fan = true;
        this.emit('control_state', { ...this.state, remaining: { ...this.pumpTimers } });
        this.pushAlert('warning', `Độ ẩm không khí cao (${nextHum}%) - Tự động bật Quạt.`);
      } else if (nextHum <= this.settings.humidityMaxThreshold - 4 && this.state.fan && !this.state.pump3) {
        this.state.fan = false;
        this.emit('control_state', { ...this.state, remaining: { ...this.pumpTimers } });
      }

      if (this.tickCount % 28 === 0) {
        this.triggerDetection(this.state.plant);
      }
    }

    this.telemetryHistory.push({ ...this.state });
    if (this.telemetryHistory.length > 300) {
      this.telemetryHistory.shift();
    }

    this.emit('telemetry', { ...this.state, remaining: { ...this.pumpTimers } });
  }

  canSpray(pumpId) {
    const elapsed = (Date.now() - this.lastSprayTime[pumpId]) / 1000;
    return elapsed >= this.settings.cooldownSeconds;
  }

  pushAlert(level, message) {
    const alert = {
      id: `alt-${Date.now()}-${Math.floor(Math.random() * 1000)}`,
      time: new Date().toISOString(),
      level,
      message,
    };
    this.alerts.unshift(alert);
    if (this.alerts.length > 100) this.alerts.pop();
    this.emit('alert', alert);
    return alert;
  }

  activatePump(id, seconds, reason, triggeredBy = 'Người vận hành', latencyMs = 150) {
    if (this.state.estop) {
      throw new Error('Hệ thống đang dừng khẩn cấp (E-STOP). Vui lòng giải phóng trước.');
    }
    if (!this.connected) {
      throw new Error('Mất kết nối tới trạm điều khiển.');
    }
    if (id === 2 && this.state.pump3) {
      throw new Error('Khóa chéo an toàn: Không thể bật Bơm 2 khi Bơm 3 đang chạy.');
    }
    if (id === 3 && this.state.pump2) {
      throw new Error('Khóa chéo an toàn: Không thể bật Bơm 3 khi Bơm 2 đang chạy.');
    }

    const sec = Math.min(Number(seconds) || 5, this.settings.maxSpraySeconds);
    this.state[`pump${id}`] = true;
    this.pumpTimers[id] = sec;
    this.lastSprayTime[id] = Date.now();

    const log = {
      id: `log-${Date.now()}-${Math.floor(Math.random() * 1000)}`,
      time: new Date().toISOString(),
      pump: id,
      seconds: sec,
      reason,
      mode: this.state.mode,
      triggeredBy,
      latencyMs,
    };
    this.sprayLogs.unshift(log);
    this.emit('control_state', { ...this.state, remaining: { ...this.pumpTimers } });
    return log;
  }

  stopPump(id) {
    this.state[`pump${id}`] = false;
    this.pumpTimers[id] = 0;
    this.emit('control_state', { ...this.state, remaining: { ...this.pumpTimers } });
  }

  setFan(on) {
    if (this.state.estop && on) {
      throw new Error('Hệ thống đang dừng khẩn cấp (E-STOP).');
    }
    this.state.fan = Boolean(on);
    this.emit('control_state', { ...this.state, remaining: { ...this.pumpTimers } });
  }

  setMode(mode) {
    this.state.mode = mode === 'MANUAL' ? 'MANUAL' : 'AUTO';
    this.pushAlert('info', `Đã chuyển chế độ điều khiển sang ${this.state.mode}.`);
    this.emit('control_state', { ...this.state, remaining: { ...this.pumpTimers } });
  }

  setPlant(plant) {
    this.state.plant = plant === 'mungbean' ? 'mungbean' : 'chili';
    this.pushAlert('info', `Đã chuyển đối tượng cây theo dõi sang ${this.state.plant === 'chili' ? 'Cây ớt' : 'Giá đỗ'}.`);
    this.emit('control_state', { ...this.state, remaining: { ...this.pumpTimers } });
  }

  setEstop(estop) {
    this.state.estop = Boolean(estop);
    if (this.state.estop) {
      this.state.pump1 = false;
      this.state.pump2 = false;
      this.state.pump3 = false;
      this.state.fan = false;
      this.pumpTimers = { 1: 0, 2: 0, 3: 0 };
      this.pushAlert('danger', 'KÍCH HOẠT DỪNG KHẨN CẤP (ALL OFF)! Toàn bộ bơm và quạt đã ngắt.');
    } else {
      this.pushAlert('info', 'Đã giải phóng trạng thái Dừng khẩn cấp (E-STOP).');
    }
    this.emit('control_state', { ...this.state, remaining: { ...this.pumpTimers } });
  }

  simulateLowSoil() {
    this.state.soil = 26.5;
    this.state.mode = 'AUTO';
    this.state.estop = false;
    this.lastSprayTime[1] = 0;
    this.pushAlert('warning', 'Mô phỏng T02: Độ ẩm đất tụt xuống 26.5% (dưới ngưỡng).');
    this.activatePump(1, 5, 'Độ ẩm đất 26.5% < ngưỡng (T02)', 'Hệ thống AUTO', 180);
  }

  triggerDetection(plantOverride = null, labelOverride = null) {
    const plant = plantOverride || this.state.plant;
    if (plant !== this.state.plant) {
      this.state.plant = plant;
    }

    const chiliLabels = ['than_thu', 'bo_tri', 'rep_muoi', 'bo_phan_trang', 'sau_khoang', 'dom_la_vi_khuan'];
    const mungLabels = ['nam_moc_trang', 'thoi_nhun'];
    const pool = plant === 'chili' ? chiliLabels : mungLabels;
    const label = labelOverride || pool[Math.floor(Math.random() * pool.length)];

    const conf = Number((0.76 + Math.random() * 0.21).toFixed(2));
    const bboxMap = {
      than_thu: [0.27, 0.36, 0.47, 0.60],
      dom_la_vi_khuan: [0.28, 0.38, 0.46, 0.58],
      bo_tri: [0.54, 0.48, 0.69, 0.66],
      rep_muoi: [0.53, 0.45, 0.68, 0.64],
      bo_phan_trang: [0.55, 0.46, 0.68, 0.65],
      sau_khoang: [0.41, 0.24, 0.58, 0.42],
      nam_moc_trang: [0.40, 0.46, 0.60, 0.70],
      thoi_nhun: [0.42, 0.48, 0.62, 0.72],
    };

    const detection = {
      id: `det-${Date.now()}-${Math.floor(Math.random() * 1000)}`,
      time: new Date().toISOString(),
      plant,
      label,
      confidence: conf,
      bbox: bboxMap[label] || [0.3, 0.3, 0.6, 0.6],
      density: conf > 0.88 ? 'high' : conf > 0.8 ? 'medium' : 'low',
      imageUrl: createPlantFrameSvg(plant, label),
    };

    this.detections.unshift(detection);
    if (this.detections.length > 100) this.detections.pop();
    this.emit('detection', detection);

    const info = getDiseaseInfo(label);
    const pct = Math.round(conf * 100);
    this.pushAlert('danger', `Phát hiện ${info.name} trên ${plant === 'chili' ? 'Cây ớt' : 'Giá đỗ'} (${pct}%)`);

    if (this.state.mode === 'AUTO' && !this.state.estop && conf >= this.settings.aiConfidenceThreshold) {
      const fuzzySec = conf > 0.88 ? 8 : conf > 0.8 ? 6 : 4;
      const latency = Math.round(280 + Math.random() * 180);
      if (plant === 'chili') {
        if (this.state.pump3) this.stopPump(3);
        this.activatePump(2, fuzzySec, `Phát hiện ${info.name} (${pct}%) - Fuzzy AI`, 'Hệ thống Fuzzy AI', latency);
      } else {
        if (this.state.pump2) this.stopPump(2);
        this.setFan(true);
        this.activatePump(3, fuzzySec, `Phát hiện ${info.name} (${pct}%) - Fuzzy AI + Quạt`, 'Hệ thống Fuzzy AI', latency);
      }
    }

    return detection;
  }

  toggleConnection(forceState) {
    this.connected = typeof forceState === 'boolean' ? forceState : !this.connected;
    this.listeners.forEach((cb) => {
      cb({ event: 'connection', data: { connected: this.connected } });
    });
    return this.connected;
  }

  // CRUD Nhận diện bệnh (Detections)
  addDetection(payload) {
    const det = {
      id: `det-${Date.now()}-${Math.floor(Math.random() * 1000)}`,
      time: payload.time || new Date().toISOString(),
      plant: payload.plant || 'chili',
      label: payload.label || 'than_thu',
      confidence: Number(payload.confidence) || 0.85,
      bbox: payload.bbox || [0.3, 0.3, 0.6, 0.6],
      density: payload.density || 'medium',
      imageUrl: payload.imageUrl || createPlantFrameSvg(payload.plant || 'chili', payload.label || 'than_thu'),
    };
    this.detections.unshift(det);
    return det;
  }

  updateDetection(id, patch) {
    const idx = this.detections.findIndex((d) => d.id === id);
    if (idx === -1) throw new Error('Không tìm thấy bản ghi nhận diện.');
    const nextPlant = patch.plant ?? this.detections[idx].plant;
    const nextLabel = patch.label ?? this.detections[idx].label;
    this.detections[idx] = {
      ...this.detections[idx],
      ...patch,
      imageUrl: createPlantFrameSvg(nextPlant, nextLabel),
    };
    return this.detections[idx];
  }

  deleteDetection(id) {
    this.detections = this.detections.filter((d) => d.id !== id);
    return { ok: true };
  }

  // CRUD Nhật ký phun (SprayLogs)
  addSprayLog(payload) {
    const log = {
      id: `log-${Date.now()}-${Math.floor(Math.random() * 1000)}`,
      time: payload.time || new Date().toISOString(),
      pump: Number(payload.pump) || 1,
      seconds: Number(payload.seconds) || 5,
      reason: payload.reason || 'Ghi nhận thủ công',
      mode: payload.mode || 'MANUAL',
      triggeredBy: payload.triggeredBy || 'Người vận hành',
      latencyMs: Number(payload.latencyMs) || 150,
    };
    this.sprayLogs.unshift(log);
    return log;
  }

  updateSprayLog(id, patch) {
    const idx = this.sprayLogs.findIndex((l) => l.id === id);
    if (idx === -1) throw new Error('Không tìm thấy bản ghi phun thuốc.');
    this.sprayLogs[idx] = {
      ...this.sprayLogs[idx],
      ...patch,
      pump: patch.pump !== undefined ? Number(patch.pump) : this.sprayLogs[idx].pump,
      seconds: patch.seconds !== undefined ? Number(patch.seconds) : this.sprayLogs[idx].seconds,
    };
    return this.sprayLogs[idx];
  }

  deleteSprayLog(id) {
    this.sprayLogs = this.sprayLogs.filter((l) => l.id !== id);
    return { ok: true };
  }

  // Cập nhật User
  updateUser(id, patch) {
    const idx = this.users.findIndex((u) => u.id === id);
    if (idx === -1) throw new Error('Không tìm thấy người dùng.');
    this.users[idx] = { ...this.users[idx], ...patch };
    const { password: _, ...safe } = this.users[idx];
    return safe;
  }
}

export const mockEngine = new MockEngine();
if (import.meta.env.VITE_USE_MOCK === 'true') {
  mockEngine.start();
}
