// src/context/TelemetryContext.jsx
import { createContext, useContext, useEffect, useRef, useState } from 'react';
import { api, USE_MOCK, WS_ALERTS_URL } from '../services/api';
import { socketClient } from '../services/socket';
import { useToast } from './ToastContext';
import { getDiseaseInfo } from '../utils/formatters';

const TelemetryContext = createContext(null);

export function TelemetryProvider({ children }) {
  const { addToast } = useToast();
  const [connectionStatus, setConnectionStatus] = useState('connecting');
  const [telemetryHistory, setTelemetryHistory] = useState([]);
  const [current, setCurrent] = useState({
    time: null,
    temperature: 0,
    humidity: 0,
    lux: 0,
    soil: 0,
    fan: false,
    fan_pwm: 0,
    pump1: false,
    pump_pwm: 0,
    pump2: false,
    pump2_pwm: 0,
    pump3: false,
    pump3_pwm: 0,
    buzzer: 0,
    port: '',
    hwConnected: false,
    mode: 'MANUAL',
    plant: 'chili',
    estop: false,
    remaining: { 1: 0, 2: 0, 3: 0 },
  });
  const [latestDetection, setLatestDetection] = useState(null);
  const [alerts, setAlerts] = useState([]);
  const [alertState, setAlertState] = useState(null);
  const [escalationAlerts, setEscalationAlerts] = useState([]);
  const [settings, setSettings] = useState({
    soilMinThreshold: 35,
    humidityMaxThreshold: 82,
    aiConfidenceThreshold: 0.72,
    maxSpraySeconds: 20,
    cooldownSeconds: 15,
  });

  const prevStatusRef = useRef('connecting');
  const prevPumpsRef = useRef({ 1: false, 2: false, 3: false });

  const refreshHardwareStatus = async () => {
    if (USE_MOCK) return;
    try {
      const st = await api.getHardwareStatus();
      const hw = st?.hw || st?.hardware || st;
      if (hw) {
        setCurrent((prev) => ({
          ...prev,
          time: new Date().toISOString(),
          temperature: Number(hw.temp ?? prev.temperature),
          humidity: Number(hw.humid ?? prev.humidity),
          lux: Number(hw.lux ?? prev.lux),
          soil: Number(hw.soil_pct ?? prev.soil),
          fan: Number(hw.fan_pwm ?? 0) > 0,
          fan_pwm: Number(hw.fan_pwm ?? 0),
          pump1: Number(hw.pump_pwm ?? 0) > 0,
          pump_pwm: Number(hw.pump_pwm ?? 0),
          pump2: Number(hw.pump2 ?? 0) > 0,
          pump2_pwm: Number(hw.pump2 ?? 0),
          pump3: Number(hw.pump3 ?? 0) > 0,
          pump3_pwm: Number(hw.pump3 ?? 0),
          buzzer: Number(hw.buzzer ?? 0),
          port: hw.port || prev.port,
          hwConnected: Boolean(hw.connected),
          mode: hw.mode || prev.mode,
          plant: 'chili',
        }));
      }
    } catch {
      // Bỏ qua nếu /api/status tạm lỗi
    }
  };

  const patchCurrent = (patch) => {
    setCurrent((prev) => ({ ...prev, ...patch }));
  };

  useEffect(() => {
    let mounted = true;

    async function fetchFromBackend() {
      try {
        const [hist, dets, alts, cfg] = await Promise.all([
          api.getTelemetry(),
          api.getDetections(),
          api.getAlerts(),
          api.getSettings(),
        ]);
        if (!mounted) return;

        setTelemetryHistory(hist.slice(-300));
        if (hist.length > 0) {
          const last = hist[hist.length - 1];
          setCurrent((prev) =>
            USE_MOCK
              ? { ...prev, ...last }
              : {
                  ...prev,
                  time: last.time || prev.time,
                  temperature: last.temperature,
                  humidity: last.humidity,
                  lux: last.lux,
                  soil: last.soil,
                }
          );
        }
        setLatestDetection(dets.length > 0 ? dets[0] : null);
        setAlerts(alts);
        setSettings(cfg);

        if (!USE_MOCK) {
          try {
            const st = await api.getHardwareStatus();
            const hw = st?.hw || st?.hardware || st;
            if (mounted && hw) {
              setCurrent((prev) => ({
                ...prev,
                time: new Date().toISOString(),
                temperature: Number(hw.temp ?? prev.temperature),
                humidity: Number(hw.humid ?? prev.humidity),
                lux: Number(hw.lux ?? prev.lux),
                soil: Number(hw.soil_pct ?? prev.soil),
                fan: Number(hw.fan_pwm ?? 0) > 0,
                fan_pwm: Number(hw.fan_pwm ?? 0),
                pump1: Number(hw.pump_pwm ?? 0) > 0,
                pump_pwm: Number(hw.pump_pwm ?? 0),
                pump2: Number(hw.pump2 ?? 0) > 0,
                pump2_pwm: Number(hw.pump2 ?? 0),
                pump3: Number(hw.pump3 ?? 0) > 0,
                pump3_pwm: Number(hw.pump3 ?? 0),
                buzzer: Number(hw.buzzer ?? 0),
                port: hw.port || '',
                hwConnected: Boolean(hw.connected),
                mode: hw.mode || prev.mode,
                plant: 'chili',
              }));
            }
            if (mounted && st?.ai?.last_result) {
              const r = st.ai.last_result;
              setLatestDetection((prev) => ({
                ...(prev || {}),
                id: prev?.id || 'live-ai',
                time: new Date().toISOString(),
                plant: 'chili',
                label: r.label || prev?.label || 'lacayotkhoe',
                confidence: Number(r.confidence ?? prev?.confidence ?? 0),
                counts: st.ai.counts || r.counts,
                legend: st.ai.legend || r.legend,
              }));
            }
          } catch {
            // Bỏ qua nếu /api/status tạm lỗi
          }
          try {
            const [aState, aHist] = await Promise.all([
              api.getAlertsState(),
              api.getAlertsHistory(15),
            ]);
            if (mounted) {
              if (aState) setAlertState(aState);
              if (Array.isArray(aHist)) setEscalationAlerts(aHist);
            }
          } catch {
            // Bỏ qua nếu /api/alerts/* chưa khả dụng
          }
          setConnectionStatus('connected');
        }
      } catch (err) {
        if (!mounted) return;
        if (!USE_MOCK) {
          setConnectionStatus('disconnected');
        }
        console.error('Lỗi tải dữ liệu từ Backend:', err);
      }
    }

    fetchFromBackend();

    if (USE_MOCK) {
      socketClient.connect();
      const unsubStatus = socketClient.onStatusChange((status) => {
        setConnectionStatus(status);
        if (prevStatusRef.current === 'connected' && status === 'disconnected') {
          addToast({
            title: 'Mất kết nối trạm',
            message: 'Không nhận được tín hiệu. Đang thử kết nối lại...',
            level: 'danger',
          });
        } else if (prevStatusRef.current === 'disconnected' && status === 'connected') {
          addToast({
            title: 'Đã khôi phục kết nối',
            message: 'Tín hiệu realtime đã hoạt động trở lại.',
            level: 'success',
          });
        }
        prevStatusRef.current = status;
      });

      const unsubMsg = socketClient.onMessage(({ event, data }) => {
        if (event === 'telemetry') {
          setCurrent((prev) => ({ ...prev, ...data }));
          setTelemetryHistory((prev) => {
            const next = [...prev, data];
            return next.length > 300 ? next.slice(-300) : next;
          });
        } else if (event === 'control_state') {
          setCurrent((prev) => ({ ...prev, ...data }));
          [1, 2, 3].forEach((id) => {
            const wasOn = prevPumpsRef.current[id];
            const isOn = Boolean(data[`pump${id}`]);
            if (!wasOn && isOn) {
              addToast({
                title: `Bơm ${id} đã bật`,
                message: `Đang thực hiện chu trình phun/tưới (${data.remaining?.[id] || '?'}s).`,
                level: 'info',
              });
            } else if (wasOn && !isOn && !data.estop) {
              addToast({ title: `Bơm ${id} đã tắt`, message: 'Hoàn tất chu trình phun/tưới.', level: 'info' });
            }
            prevPumpsRef.current[id] = isOn;
          });
        } else if (event === 'detection') {
          setLatestDetection(data);
          const info = getDiseaseInfo(data.label);
          const pct = Math.round(data.confidence * 100);
          addToast({
            title: `Phát hiện: ${info.name}`,
            message: `Độ tin cậy ${pct}% trên ${data.plant === 'chili' ? 'Cây ớt' : 'Giá đỗ'}.`,
            level: 'danger',
            notifyBrowser: true,
          });
        } else if (event === 'alert') {
          setAlerts((prev) => [data, ...prev].slice(0, 100));
        }
      });

      return () => {
        mounted = false;
        unsubStatus();
        unsubMsg();
        socketClient.disconnect();
      };
    }

    // Chế độ Backend thật: tự động đồng bộ mỗi 3 giây qua REST API + lắng nghe WebSocket /ws/alerts
    const pollTimer = setInterval(fetchFromBackend, 3000);

    let wsAlerts = null;
    let wsReconnectTimer = null;
    function connectAlertsWs() {
      if (!mounted) return;
      try {
        wsAlerts = new WebSocket(WS_ALERTS_URL);
        wsAlerts.onmessage = (evt) => {
          try {
            const payload = JSON.parse(evt.data);
            if (!payload || (!payload.title && !payload.event_type)) return;
            setEscalationAlerts((prev) => [payload, ...prev].slice(0, 30));
            setAlertState((prev) => ({
              ...(prev || {}),
              state: 'ACTIVE',
              alert_level: payload.level ?? prev?.alert_level ?? 1,
              latest_notification: payload,
            }));
            addToast({
              title: payload.title || 'Cảnh báo từ hệ thống',
              message: payload.body || '',
              level: payload.severity === 'critical' || payload.level >= 3 ? 'danger' : 'warning',
              notifyBrowser: true,
            });
          } catch {
            // Bỏ qua frame không hợp lệ
          }
        };
        wsAlerts.onclose = () => {
          if (mounted) {
            wsReconnectTimer = setTimeout(connectAlertsWs, 4000);
          }
        };
        wsAlerts.onerror = () => {
          wsAlerts?.close();
        };
      } catch {
        // Bỏ qua lỗi khởi tạo WebSocket
      }
    }
    connectAlertsWs();

    return () => {
      mounted = false;
      clearInterval(pollTimer);
      clearTimeout(wsReconnectTimer);
      wsAlerts?.close();
    };
  }, [addToast]);

  return (
    <TelemetryContext.Provider
      value={{
        connectionStatus,
        isConnected: connectionStatus === 'connected',
        current,
        patchCurrent,
        refreshHardwareStatus,
        telemetryHistory,
        latestDetection,
        alerts,
        alertState,
        setAlertState,
        escalationAlerts,
        setEscalationAlerts,
        settings,
        setSettings,
      }}
    >
      {children}
    </TelemetryContext.Provider>
  );
}

export function useTelemetry() {
  const ctx = useContext(TelemetryContext);
  if (!ctx) throw new Error('useTelemetry phải được dùng bên trong TelemetryProvider');
  return ctx;
}
