// src/components/DeviceControlPanel.jsx
import { useEffect, useState } from 'react';
import {
  Bell,
  Eye,
  FlaskConical,
  Lock,
  OctagonAlert,
  Save,
  ShieldCheck,
  Sparkles,
  Volume2,
  VolumeX,
  Wifi,
  WifiOff,
} from 'lucide-react';
import { api } from '../services/api';
import { useAuth } from '../context/AuthContext';
import { useTelemetry } from '../context/TelemetryContext';
import { useToast } from '../context/ToastContext';

function ToggleSwitch({ checked, disabled, onChange, label, size = 'md' }) {
  const isSmall = size === 'sm';
  return (
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      aria-label={label}
      disabled={disabled}
      onClick={onChange}
      className={`inline-flex items-center gap-2 rounded-full p-0.5 transition focus:outline-none focus:ring-2 focus:ring-agri-500/40 disabled:cursor-not-allowed disabled:opacity-50 ${
        checked ? 'bg-agri-600 text-white' : 'bg-slate-200 text-slate-600 dark:bg-slate-700 dark:text-slate-300'
      }`}
    >
      <span
        className={`flex items-center rounded-full bg-white shadow-sm transition-transform ${
          isSmall ? 'h-4 w-4' : 'h-5 w-5'
        } ${checked ? (isSmall ? 'translate-x-5' : 'translate-x-6') : 'translate-x-0.5'}`}
      />
      <span
        className={`pr-2.5 text-[11px] font-bold ${
          checked ? 'text-white' : 'text-slate-700 dark:text-slate-200'
        }`}
      >
        {checked ? 'BẬT' : 'TẮT'}
      </span>
    </button>
  );
}

export function DeviceControlPanel() {
  const { canControl } = useAuth();
  const { current, isConnected, patchCurrent, refreshHardwareStatus } = useTelemetry();
  const { soundEnabled, toggleSound, addToast } = useToast();

  const [buzzerType, setBuzzerType] = useState('SIREN');
  const [busyKey, setBusyKey] = useState('');

  const [pestCfg, setPestCfg] = useState({
    auto_spray_enabled: false,
    spray_target: 'AUTO_BY_CLASS',
    spray_pwm: 220,
    spray_duration_sec: 5,
    cooldown_sec: 15,
    alarm_on_high_pest: true,
  });
  const [savingCfg, setSavingCfg] = useState(false);

  useEffect(() => {
    api
      .getPestConfig()
      .then((cfg) => {
        if (cfg) setPestCfg((prev) => ({ ...prev, ...cfg }));
      })
      .catch(() => {});
  }, []);

  const disabledAll = !canControl || !isConnected;
  const buzzerActive = Number(current.buzzer ?? 0) > 0;

  const handleMode = async (mode) => {
    if (!canControl) return;
    setBusyKey(mode);
    patchCurrent?.({ mode });
    try {
      await api.controlMode({ value: mode });
      setTimeout(() => refreshHardwareStatus?.(), 250);
      addToast({
        title: mode === 'MANUAL' ? 'Điều khiển bằng tay' : 'Tự động tưới theo đất',
        message: `Đã chuyển sang chế độ ${mode}.`,
        level: 'info',
      });
    } catch (err) {
      addToast({ title: 'Lỗi chuyển chế độ', message: err.message, level: 'danger' });
      refreshHardwareStatus?.();
    } finally {
      setBusyKey('');
    }
  };

  const handleBuzzer = async (turnOn) => {
    if (!canControl) return;
    setBusyKey('buzzer');
    patchCurrent?.({ buzzer: turnOn ? 1 : 0 });
    try {
      await api.sendCommand(turnOn ? `BUZZER:${buzzerType}` : 'BUZZER:0');
      setTimeout(() => refreshHardwareStatus?.(), 250);
      addToast({
        title: turnOn ? 'Đã bật Còi Báo Động' : 'Đã tắt Còi',
        message: turnOn ? `Kiểu âm: ${buzzerType}` : 'Còi đã tắt.',
        level: turnOn ? 'warning' : 'info',
      });
    } catch (err) {
      addToast({ title: 'Lỗi điều khiển còi', message: err.message, level: 'danger' });
      refreshHardwareStatus?.();
    } finally {
      setBusyKey('');
    }
  };

  const handleAllOff = async () => {
    if (!canControl) return;
    setBusyKey('alloff');
    patchCurrent?.({ pump1: false, pump2: false, pump3: false, fan: false, buzzer: 0 });
    try {
      await api.sendCommand('ALL_OFF');
      setTimeout(() => refreshHardwareStatus?.(), 250);
      addToast({
        title: 'DỪNG KHẨN CẤP (Tắt tất cả)',
        message: 'Đã ngắt toàn bộ bơm, quạt và còi.',
        level: 'danger',
      });
    } catch (err) {
      addToast({ title: 'Lỗi ALL_OFF', message: err.message, level: 'danger' });
      refreshHardwareStatus?.();
    } finally {
      setBusyKey('');
    }
  };

  const handleSavePestCfg = async (nextCfg = pestCfg) => {
    if (!canControl) return;
    setSavingCfg(true);
    try {
      await api.updatePestConfig({
        auto_spray_enabled: Boolean(nextCfg.auto_spray_enabled),
        spray_target: nextCfg.spray_target,
        spray_pwm: Number(nextCfg.spray_pwm),
        spray_duration_sec: Number(nextCfg.spray_duration_sec),
        cooldown_sec: Number(nextCfg.cooldown_sec || 15),
        alarm_on_high_pest: Boolean(nextCfg.alarm_on_high_pest),
      });
      addToast({ title: 'Đã lưu cấu hình', message: 'Cập nhật tự phun AI thành công.', level: 'success' });
    } catch (err) {
      addToast({ title: 'Lỗi lưu cấu hình', message: err.response?.data?.detail || err.message, level: 'danger' });
    } finally {
      setSavingCfg(false);
    }
  };

  const handleToggleAutoSpray = () => {
    if (!canControl) return;
    const next = { ...pestCfg, auto_spray_enabled: !pestCfg.auto_spray_enabled };
    setPestCfg(next);
    handleSavePestCfg(next);
  };

  const handleTestSpray = async () => {
    if (!canControl) return;
    setBusyKey('test-spray');
    try {
      await api.testPestSpray();
      addToast({
        title: 'Xịt thuốc thử ngay',
        message: `Đang phun trong ${pestCfg.spray_duration_sec}s rồi tự ngắt.`,
        level: 'info',
      });
    } catch (err) {
      addToast({ title: 'Lỗi xịt thuốc thử', message: err.response?.data?.detail || err.message, level: 'danger' });
    } finally {
      setBusyKey('');
    }
  };

  // Giao diện CHỈ XEM cho tài khoản Người xem (VIEWER)
  if (!canControl) {
    return (
      <div className="space-y-5">
        <div className="rounded-3xl border border-slate-200/80 bg-white/85 p-5 shadow-sm backdrop-blur-md dark:border-white/15 dark:bg-slate-900/75">
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-100 pb-4 dark:border-slate-800">
            <div className="flex items-center gap-2.5">
              <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-slate-100 text-slate-600 dark:bg-slate-800 dark:text-slate-300">
                <Eye className="h-5 w-5" />
              </div>
              <div>
                <h2 className="text-sm font-bold text-slate-900 dark:text-white">
                  Trạng Thái Vận Hành Trạm
                </h2>
                <p className="inline-flex items-center gap-1.5 text-xs text-slate-500 dark:text-slate-400">
                  {isConnected ? (
                    <>
                      <Wifi className="h-3.5 w-3.5 text-agri-600" />
                      <span>Đã kết nối ({current.port || 'COM9'} + Wi-Fi)</span>
                    </>
                  ) : (
                    <>
                      <WifiOff className="h-3.5 w-3.5 text-red-500" />
                      <span className="text-red-500">Mất kết nối trạm</span>
                    </>
                  )}
                </p>
              </div>
            </div>

            <span className="inline-flex items-center gap-1.5 rounded-full bg-amber-100 px-3 py-1 text-xs font-bold text-amber-800 dark:bg-amber-900/40 dark:text-amber-300">
              <Lock className="h-3.5 w-3.5" />
              <span>Người xem • Chỉ nhìn</span>
            </span>
          </div>

          <div className="mt-3 rounded-2xl border border-slate-200/80 bg-slate-50 px-3.5 py-2.5 text-xs text-slate-600 dark:border-slate-800 dark:bg-slate-800/50 dark:text-slate-300">
            Bạn đang đăng nhập với quyền <strong>Người xem</strong> (chế độ chỉ quan sát). Chỉ tài khoản <strong>Người quản lí / Vận hành</strong> mới có quyền điều khiển và cấu hình.
          </div>

          <div className="mt-4 flex flex-wrap items-center justify-between gap-2 text-xs text-slate-600 dark:text-slate-300">
            <span>
              Chế độ: <strong>{current.mode === 'AUTO' ? 'Tự động tưới theo đất' : 'Điều khiển bằng tay'}</strong>
            </span>
            <span>
              Còi báo động: <strong>{buzzerActive ? 'Đang bật' : 'Đang tắt'}</strong>
            </span>
            <span>
              Tự phun AI: <strong>{pestCfg.auto_spray_enabled ? 'ĐANG BẬT' : 'ĐANG TẮT'}</strong>
            </span>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-5">
      {/* Thanh điều khiển chế độ, còi & an toàn cho Người quản lí */}
      <div className="rounded-3xl border border-slate-200/80 bg-white/85 p-5 shadow-sm backdrop-blur-md dark:border-white/15 dark:bg-slate-900/75">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-100 pb-4 dark:border-slate-800">
          <div className="flex items-center gap-2.5">
            <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-agri-100 text-agri-700 dark:bg-agri-900/40 dark:text-agri-400">
              <ShieldCheck className="h-5 w-5" />
            </div>
            <div>
              <div className="flex flex-wrap items-center gap-2">
                <h2 className="text-sm font-bold text-slate-900 dark:text-white">
                  Điều Khiển &amp; An Toàn Trạm
                </h2>
                <span className="rounded-full bg-agri-100 px-2 py-0.5 text-[10px] font-bold text-agri-700 dark:bg-agri-900/40 dark:text-agri-300">
                  Quản lý • Bật / Tắt
                </span>
              </div>
              <p className="inline-flex items-center gap-1.5 text-xs text-slate-500 dark:text-slate-400">
                {isConnected ? (
                  <>
                    <Wifi className="h-3.5 w-3.5 text-agri-600" />
                    <span>Đã kết nối ổn định ({current.port || 'COM9'} + Wi-Fi)</span>
                  </>
                ) : (
                  <>
                    <WifiOff className="h-3.5 w-3.5 text-red-500" />
                    <span className="text-red-500">Mất kết nối trạm</span>
                  </>
                )}
              </p>
            </div>
          </div>

          <button
            type="button"
            disabled={disabledAll || busyKey === 'alloff'}
            onClick={handleAllOff}
            className="inline-flex items-center gap-2 rounded-2xl bg-red-600 px-4 py-2 text-xs font-bold text-white shadow-md shadow-red-600/25 transition hover:bg-red-700 active:scale-95 disabled:opacity-50"
          >
            <OctagonAlert className="h-4 w-4" />
            <span>DỪNG KHẨN CẤP (Tắt tất cả)</span>
          </button>
        </div>

        {/* Bộ chuyển đổi chế độ + Công tắc Còi báo động */}
        <div className="mt-4 flex flex-wrap items-center justify-between gap-3">
          <div className="inline-flex rounded-2xl bg-slate-100 p-1 dark:bg-slate-800">
            <button
              type="button"
              disabled={disabledAll || busyKey === 'MANUAL'}
              onClick={() => handleMode('MANUAL')}
              className={`rounded-xl px-3.5 py-1.5 text-xs font-semibold transition disabled:opacity-50 ${
                current.mode !== 'AUTO'
                  ? 'bg-white text-agri-700 shadow-sm dark:bg-slate-900 dark:text-agri-400'
                  : 'text-slate-600 hover:text-slate-900 dark:text-slate-300'
              }`}
            >
              Điều khiển bằng tay
            </button>
            <button
              type="button"
              disabled={disabledAll || busyKey === 'AUTO'}
              onClick={() => handleMode('AUTO')}
              className={`rounded-xl px-3.5 py-1.5 text-xs font-semibold transition disabled:opacity-50 ${
                current.mode === 'AUTO'
                  ? 'bg-white text-agri-700 shadow-sm dark:bg-slate-900 dark:text-agri-400'
                  : 'text-slate-600 hover:text-slate-900 dark:text-slate-300'
              }`}
            >
              Tự động tưới theo đất
            </button>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <select
              value={buzzerType}
              onChange={(e) => setBuzzerType(e.target.value)}
              disabled={disabledAll}
              aria-label="Chọn âm thanh còi"
              className="rounded-xl border border-slate-200 bg-slate-50 px-3 py-1.5 text-xs font-medium text-slate-700 dark:border-slate-700 dark:bg-slate-800 dark:text-white"
            >
              <option value="SIREN">Âm thanh còi: Chuẩn lớn</option>
              <option value="PIEZO">Âm thanh còi: Piezo</option>
              <option value="DC">Âm thanh còi: Liên tục</option>
            </select>

            <div className="inline-flex items-center gap-2 rounded-xl border border-amber-200 bg-amber-50/70 px-2.5 py-1 dark:border-amber-800 dark:bg-amber-950/30">
              <Bell className="h-3.5 w-3.5 text-amber-600 dark:text-amber-400" />
              <span className="text-xs font-semibold text-amber-900 dark:text-amber-200">Còi</span>
              <ToggleSwitch
                size="sm"
                checked={buzzerActive}
                disabled={disabledAll || busyKey === 'buzzer'}
                onChange={() => handleBuzzer(!buzzerActive)}
                label="Bật tắt còi báo động"
              />
            </div>

            <button
              type="button"
              onClick={toggleSound}
              className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 px-3 py-1.5 text-xs font-medium text-slate-600 hover:bg-slate-100 dark:border-slate-700 dark:text-slate-300 dark:hover:bg-slate-800"
            >
              {soundEnabled ? <Volume2 className="h-3.5 w-3.5 text-agri-600" /> : <VolumeX className="h-3.5 w-3.5" />}
              <span>Loa Web: {soundEnabled ? 'BẬT' : 'TẮT'}</span>
            </button>
          </div>
        </div>
      </div>

      {/* Thẻ Cấu Hình Tự Động AI hiện đại */}
      <div className="rounded-3xl border border-agri-200/80 bg-gradient-to-br from-agri-50/85 via-white/85 to-white/85 p-5 shadow-sm backdrop-blur-md dark:border-agri-700/40 dark:from-slate-900/80 dark:via-slate-900/75 dark:to-slate-900/75">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div className="flex items-start gap-2.5">
            <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-agri-600 text-white shadow-sm">
              <Sparkles className="h-4 w-4" />
            </div>
            <div>
              <h3 className="text-sm font-bold text-slate-900 dark:text-white">
                Cấu Hình Khi AI Thấy Sâu Bọ (Chỉ Phun Thuốc • Không Bơm Nước)
              </h3>
              <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
                Mặc định TẮT khi mở Web để không tự xịt trong phòng Lab. Khi BẬT: thấy sâu bọ sẽ xịt thuốc rồi tự ngắt.
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2">
            <span className="text-xs font-semibold text-slate-600 dark:text-slate-300">Tự phun AI</span>
            <ToggleSwitch
              checked={Boolean(pestCfg.auto_spray_enabled)}
              disabled={disabledAll || savingCfg}
              onChange={handleToggleAutoSpray}
              label="Bật tắt tự phun AI"
            />
          </div>
        </div>

        <div className="mt-4 grid grid-cols-1 gap-3 sm:grid-cols-3">
          <div>
            <label className="mb-1 block text-[11px] font-semibold text-slate-600 dark:text-slate-300">
              Máy bơm dùng để xịt sâu bọ
            </label>
            <select
              disabled={disabledAll}
              value={pestCfg.spray_target}
              onChange={(e) => setPestCfg({ ...pestCfg, spray_target: e.target.value })}
              className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs dark:border-slate-700 dark:bg-slate-800 dark:text-white"
            >
              <option value="AUTO_BY_CLASS">Tự chọn theo bệnh (Sâu bọ → Bơm 1 | Lá bệnh → Bơm 2)</option>
              <option value="PUMP2">Chỉ Máy Bơm Phun Thuốc 1 (Cổng 11)</option>
              <option value="PUMP3">Chỉ Máy Bơm Phun Thuốc 2 (Cổng 47)</option>
              <option value="BOTH">Cả 2 Bơm Phun Thuốc</option>
              <option value="BY_LEVEL">Theo cấp độ mật độ</option>
            </select>
          </div>

          <div>
            <label className="mb-1 block text-[11px] font-semibold text-slate-600 dark:text-slate-300">
              Tốc độ phun (80–255)
            </label>
            <input
              type="number"
              min={80}
              max={255}
              disabled={disabledAll}
              value={pestCfg.spray_pwm}
              onChange={(e) => setPestCfg({ ...pestCfg, spray_pwm: e.target.value })}
              className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs dark:border-slate-700 dark:bg-slate-800 dark:text-white"
            />
          </div>

          <div>
            <label className="mb-1 block text-[11px] font-semibold text-slate-600 dark:text-slate-300">
              Thời gian xịt tự tắt (giây)
            </label>
            <input
              type="number"
              min={1}
              max={60}
              disabled={disabledAll}
              value={pestCfg.spray_duration_sec}
              onChange={(e) => setPestCfg({ ...pestCfg, spray_duration_sec: e.target.value })}
              className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs dark:border-slate-700 dark:bg-slate-800 dark:text-white"
            />
          </div>
        </div>

        <div className="mt-4 flex flex-wrap items-center justify-between gap-3 border-t border-slate-200/70 pt-3.5 dark:border-slate-800">
          <label className="flex items-center gap-2 text-xs font-medium text-slate-700 dark:text-slate-200">
            <input
              type="checkbox"
              disabled={disabledAll}
              checked={Boolean(pestCfg.alarm_on_high_pest)}
              onChange={(e) => setPestCfg({ ...pestCfg, alarm_on_high_pest: e.target.checked })}
              className="h-4 w-4 rounded accent-agri-600"
            />
            <span>Kèm bật Còi báo động khi sâu bọ dày đặc (≥ 70%)</span>
          </label>

          <div className="flex items-center gap-2">
            <button
              type="button"
              disabled={disabledAll || savingCfg}
              onClick={() => handleSavePestCfg(pestCfg)}
              className="inline-flex items-center gap-1.5 rounded-xl border border-slate-300 bg-white px-3.5 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-100 disabled:opacity-50 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200"
            >
              <Save className="h-3.5 w-3.5" />
              <span>{savingCfg ? 'Đang lưu...' : 'Lưu cấu hình'}</span>
            </button>
            <button
              type="button"
              disabled={disabledAll || busyKey === 'test-spray'}
              onClick={handleTestSpray}
              className="inline-flex items-center gap-1.5 rounded-xl bg-agri-600 px-4 py-2 text-xs font-bold text-white shadow-sm hover:bg-agri-700 disabled:opacity-50"
            >
              <FlaskConical className="h-3.5 w-3.5" />
              <span>Xịt thuốc thử ngay</span>
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
