// src/pages/ControlPage.jsx
import { useState } from 'react';
import { Droplets, Fan, Lock, ShieldAlert, Sprout } from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { useTelemetry } from '../context/TelemetryContext';
import { useToast } from '../context/ToastContext';
import { api } from '../services/api';
import { ConfirmDialog } from '../components/ConfirmDialog';
import { EmergencyButton } from '../components/EmergencyButton';
import { PLANT_TYPES, PUMP_INFO } from '../utils/constants';

export function ControlPage() {
  const { user, canControl } = useAuth();
  const { current, isConnected, settings } = useTelemetry();
  const { addToast } = useToast();

  const [spraySeconds, setSpraySeconds] = useState({ 1: 6, 2: 6, 3: 6 });
  const [confirmPump, setConfirmPump] = useState(null);

  const globalDisabled = !canControl || !isConnected || current.estop;

  const handleModeChange = async (mode) => {
    try { await api.controlMode({ value: mode }); } catch (e) { addToast({ title: 'Lỗi', message: e.message, level: 'danger' }); }
  };

  const handlePlantChange = async (plant) => {
    try { await api.controlPlant({ value: plant }); } catch (e) { addToast({ title: 'Lỗi', message: e.message, level: 'danger' }); }
  };

  const handleTogglePump = async (id, turnOn) => {
    const sec = Math.min(Number(spraySeconds[id]) || 5, settings.maxSpraySeconds);
    if (turnOn && (id === 2 || id === 3)) {
      setConfirmPump({ id, sec });
      return;
    }
    await executePump(id, turnOn, sec);
  };

  const executePump = async (id, turnOn, sec) => {
    try {
      await api.controlPump({ id, on: turnOn, sec, triggeredBy: user?.name || 'Người vận hành' });
    } catch (e) {
      addToast({ title: 'Không thể điều khiển bơm', message: e.message, level: 'danger' });
    }
  };

  const handleToggleFan = async () => {
    try { await api.controlFan({ on: !current.fan }); } catch (e) { addToast({ title: 'Lỗi điều khiển quạt', message: e.message, level: 'danger' }); }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-xl font-bold text-slate-900 dark:text-white">Điều khiển thiết bị & An toàn</h1>
          <p className="text-xs text-slate-500 dark:text-slate-400">
            Vận hành thủ công 3 bơm, quạt đối lưu, chuyển đổi chế độ AUTO/MANUAL và khóa liên động an toàn.
          </p>
        </div>

        <EmergencyButton
          estop={current.estop}
          disabled={!canControl || !isConnected}
          onTriggerEstop={() => api.controlAllOff({ estop: true })}
          onReleaseEstop={() => api.controlAllOff({ estop: false })}
        />
      </div>

      {!canControl && (
        <div className="flex items-center gap-2 rounded-2xl border border-amber-300 bg-amber-50 p-4 text-sm text-amber-800 dark:border-amber-800 dark:bg-amber-950/30 dark:text-amber-300">
          <Lock className="h-5 w-5 shrink-0" />
          <span>Bạn đang đăng nhập với vai trò <strong>Người xem (Viewer)</strong>. Mọi thao tác điều khiển đã bị khóa.</span>
        </div>
      )}

      <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
        <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm dark:border-slate-800 dark:bg-slate-900">
          <h2 className="text-sm font-semibold text-slate-900 dark:text-white">Chế độ vận hành</h2>
          <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">AUTO: hệ thống tự tưới/phun theo ngưỡng và Fuzzy AI. MANUAL: điều khiển trực tiếp.</p>
          <div className="mt-4 grid grid-cols-2 gap-2">
            {['AUTO', 'MANUAL'].map((m) => (
              <button
                key={m}
                type="button"
                disabled={globalDisabled}
                onClick={() => handleModeChange(m)}
                className={`rounded-xl py-2.5 text-sm font-semibold transition disabled:opacity-50 ${
                  current.mode === m ? 'bg-agri-600 text-white shadow-sm' : 'border border-slate-200 text-slate-700 hover:bg-slate-100 dark:border-slate-700 dark:text-slate-300 dark:hover:bg-slate-800'
                }`}
              >
                {m}
              </button>
            ))}
          </div>
        </div>

        <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm dark:border-slate-800 dark:bg-slate-900">
          <h2 className="text-sm font-semibold text-slate-900 dark:text-white">Đối tượng cây đang canh tác</h2>
          <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">Chọn đúng loại cây để AI YOLOv8-nano nạp bộ nhãn và chọn bơm dung dịch phù hợp.</p>
          <div className="mt-4 grid grid-cols-2 gap-2">
            {Object.values(PLANT_TYPES).map((p) => (
              <button
                key={p.key}
                type="button"
                disabled={globalDisabled}
                onClick={() => handlePlantChange(p.key)}
                className={`flex items-center justify-center gap-2 rounded-xl py-2.5 text-sm font-semibold transition disabled:opacity-50 ${
                  current.plant === p.key ? 'bg-agri-600 text-white shadow-sm' : 'border border-slate-200 text-slate-700 hover:bg-slate-100 dark:border-slate-700 dark:text-slate-300 dark:hover:bg-slate-800'
                }`}
              >
                <Sprout className="h-4 w-4" />
                {p.name}
              </button>
            ))}
          </div>
        </div>
      </div>

      <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
        {[1, 2, 3].map((id) => {
          const isOn = Boolean(current[`pump${id}`]);
          const remaining = current.remaining?.[id] || 0;
          const crossLocked = (id === 2 && current.pump3) || (id === 3 && current.pump2);

          return (
            <div key={id} className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm dark:border-slate-800 dark:bg-slate-900">
              <div className="flex items-start justify-between">
                <div className="flex items-center gap-3">
                  <div className={`rounded-xl p-2.5 ${isOn ? 'bg-agri-600 text-white' : 'bg-slate-100 text-slate-500 dark:bg-slate-800 dark:text-slate-400'}`}>
                    <Droplets className="h-5 w-5" />
                  </div>
                  <div>
                    <h3 className="font-bold text-slate-900 dark:text-white">{PUMP_INFO[id].name}</h3>
                    <p className="text-xs text-slate-500 dark:text-slate-400">{PUMP_INFO[id].desc}</p>
                  </div>
                </div>
                <span className={`rounded-full px-2.5 py-1 text-xs font-semibold ${isOn ? 'bg-agri-100 text-agri-800 dark:bg-agri-900/50 dark:text-agri-300' : 'bg-slate-100 text-slate-600 dark:bg-slate-800 dark:text-slate-400'}`}>
                  {isOn ? `Đang chạy (${remaining}s)` : 'Đang tắt'}
                </span>
              </div>

              {crossLocked && (
                <div className="mt-3 flex items-center gap-2 rounded-xl bg-amber-50 px-3 py-2 text-xs text-amber-800 dark:bg-amber-950/40 dark:text-amber-300">
                  <ShieldAlert className="h-4 w-4 shrink-0" />
                  <span>Khóa chéo: Không thể bật {PUMP_INFO[id].name} khi {id === 2 ? 'Bơm 3' : 'Bơm 2'} đang chạy.</span>
                </div>
              )}

              <div className="mt-4 flex items-end gap-3">
                <div className="flex-1">
                  <label htmlFor={`pump-sec-${id}`} className="mb-1 block text-xs font-medium text-slate-600 dark:text-slate-400">
                    Thời gian phun (tối đa {settings.maxSpraySeconds}s)
                  </label>
                  <input
                    id={`pump-sec-${id}`}
                    type="number"
                    min={1}
                    max={settings.maxSpraySeconds}
                    value={spraySeconds[id]}
                    disabled={globalDisabled || isOn}
                    onChange={(e) => setSpraySeconds((prev) => ({ ...prev, [id]: Math.max(1, Math.min(settings.maxSpraySeconds, Number(e.target.value))) }))}
                    className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-800 dark:text-white"
                  />
                </div>

                <button
                  type="button"
                  disabled={globalDisabled || (!isOn && crossLocked)}
                  onClick={() => handleTogglePump(id, !isOn)}
                  className={`rounded-xl px-5 py-2 text-sm font-semibold text-white transition disabled:cursor-not-allowed disabled:opacity-50 ${isOn ? 'bg-slate-700 hover:bg-slate-800' : 'bg-agri-600 hover:bg-agri-700'}`}
                >
                  {isOn ? 'Tắt bơm' : 'Bật bơm'}
                </button>
              </div>
            </div>
          );
        })}

        <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm dark:border-slate-800 dark:bg-slate-900">
          <div className="flex items-start justify-between">
            <div className="flex items-center gap-3">
              <div className={`rounded-xl p-2.5 ${current.fan ? 'bg-agri-600 text-white' : 'bg-slate-100 text-slate-500 dark:bg-slate-800 dark:text-slate-400'}`}>
                <Fan className={`h-5 w-5 ${current.fan ? 'animate-spin' : ''}`} />
              </div>
              <div>
                <h3 className="font-bold text-slate-900 dark:text-white">Quạt đối lưu</h3>
                <p className="text-xs text-slate-500 dark:text-slate-400">Hong khô lá ớt / giảm ẩm khay giá đỗ</p>
              </div>
            </div>
            <span className={`rounded-full px-2.5 py-1 text-xs font-semibold ${current.fan ? 'bg-agri-100 text-agri-800 dark:bg-agri-900/50 dark:text-agri-300' : 'bg-slate-100 text-slate-600 dark:bg-slate-800 dark:text-slate-400'}`}>
              {current.fan ? 'Đang chạy' : 'Đang tắt'}
            </span>
          </div>

          <div className="mt-8 flex justify-end">
            <button
              type="button"
              disabled={globalDisabled}
              onClick={handleToggleFan}
              className={`rounded-xl px-5 py-2 text-sm font-semibold text-white transition disabled:cursor-not-allowed disabled:opacity-50 ${current.fan ? 'bg-slate-700 hover:bg-slate-800' : 'bg-agri-600 hover:bg-agri-700'}`}
            >
              {current.fan ? 'Tắt quạt' : 'Bật quạt'}
            </button>
          </div>
        </div>
      </div>

      <ConfirmDialog
        open={Boolean(confirmPump)}
        title={`Xác nhận phun ${confirmPump ? PUMP_INFO[confirmPump.id].name : ''}`}
        message={confirmPump ? `Bạn sắp kích hoạt ${PUMP_INFO[confirmPump.id].name} (${PUMP_INFO[confirmPump.id].desc}) trong ${confirmPump.sec} giây. Hãy đảm bảo không có người đứng gần khu vực phun.` : ''}
        confirmText="Bắt đầu phun"
        onConfirm={() => {
          if (confirmPump) {
            executePump(confirmPump.id, true, confirmPump.sec);
            setConfirmPump(null);
          }
        }}
        onCancel={() => setConfirmPump(null)}
      />
    </div>
  );
}
