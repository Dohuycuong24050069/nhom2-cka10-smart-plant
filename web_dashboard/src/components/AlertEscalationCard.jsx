// src/components/AlertEscalationCard.jsx
import { useState } from 'react';
import { X } from 'lucide-react';
import { api, API_BASE_URL } from '../services/api';
import { useTelemetry } from '../context/TelemetryContext';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../context/ToastContext';

export function AlertEscalationCard() {
  const { alertState, setAlertState, escalationAlerts, setEscalationAlerts } = useTelemetry();
  const { canControl } = useAuth();
  const { addToast } = useToast();
  const [busy, setBusy] = useState(false);
  const [snapshotOpen, setSnapshotOpen] = useState(false);

  const latest = alertState?.latest_notification || escalationAlerts[0] || null;
  const stateCode = alertState?.state || 'IDLE';
  const levelNum = alertState?.alert_level || latest?.level || 0;

  const resolveImg = (url) => {
    if (!url) return null;
    if (url.startsWith('http') || url.startsWith('data:')) return url;
    return `${API_BASE_URL}${url}`;
  };

  const handleAck = async (action, snoozeMinutes) => {
    setBusy(true);
    try {
      const res = await api.acknowledgeAlert(action, snoozeMinutes);
      setAlertState((prev) => ({ ...(prev || {}), ...(res || {}), state: res?.state || 'IDLE' }));
      addToast({
        title: 'Đã phản hồi cảnh báo',
        message:
          action === 'ack'
            ? `Đã tiếp nhận (tạm dừng ${snoozeMinutes || 3}p).`
            : action === 'snooze_5m'
              ? 'Đã tắt nhắc 5 phút.'
              : action === 'snooze_10m'
                ? 'Đã tắt nhắc 10 phút.'
                : 'Đã đánh dấu xử lý xong.',
        level: 'success',
      });
    } catch (err) {
      addToast({ title: 'Lỗi phản hồi', message: err.response?.data?.detail || err.message, level: 'danger' });
    } finally {
      setBusy(false);
    }
  };

  const handleSimulate = async (level) => {
    setBusy(true);
    try {
      const payload = await api.simulateAlert(level, 'ladybug');
      if (payload) {
        setEscalationAlerts((prev) => [payload, ...prev].slice(0, 30));
        setAlertState((prev) => ({
          ...(prev || {}),
          state: 'ACTIVE',
          alert_level: payload.level ?? level,
          latest_notification: payload,
        }));
      }
    } catch (err) {
      addToast({ title: 'Lỗi mô phỏng cảnh báo', message: err.response?.data?.detail || err.message, level: 'danger' });
    } finally {
      setBusy(false);
    }
  };

  return (
    <>
      <div className="rounded-3xl border border-slate-200/80 bg-white/85 p-5 shadow-sm backdrop-blur-md dark:border-white/15 dark:bg-slate-900/75">
        <div className="flex items-center justify-between gap-2">
          <h3 className="text-sm font-bold text-slate-900 dark:text-white">
            Chuỗi thông báo leo thang (0p → 3p → 5p → 10p):
          </h3>
          <span
            className={`rounded-full px-3 py-0.5 text-[11px] font-bold uppercase ${
              stateCode === 'ACTIVE' || levelNum > 0
                ? 'bg-red-100 text-red-700 dark:bg-red-900/50 dark:text-red-300'
                : 'bg-slate-100 text-slate-600 dark:bg-slate-800 dark:text-slate-300'
            }`}
          >
            {levelNum > 0 ? `LẦN ${levelNum}` : stateCode}
          </span>
        </div>

        <div className="mt-2.5 text-xs">
          {latest ? (
            <div>
              <p className="font-bold text-red-600 dark:text-red-400">
                {latest.title}
              </p>
              <p className="mt-1 text-slate-600 dark:text-slate-300">
                {latest.body}{' '}
                {latest.snapshot_url && (
                  <button
                    type="button"
                    onClick={() => setSnapshotOpen(true)}
                    className="font-semibold text-agri-700 underline hover:text-agri-800 dark:text-agri-400"
                  >
                    [Xem ảnh Snapshot]
                  </button>
                )}
              </p>
            </div>
          ) : (
            <p className="text-slate-500 dark:text-slate-400">
              Hệ thống đang theo dõi an toàn (IDLE). Bấm Test L1 / L2 / L3 để xem thử chuỗi cảnh báo.
            </p>
          )}
        </div>

        {canControl && (
          <div className="mt-3 flex flex-wrap items-center gap-1.5">
            <button
              type="button"
              disabled={busy}
              onClick={() => handleAck('ack', 3)}
              className="rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-100 disabled:opacity-50 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200"
            >
              Đã tiếp nhận (3p)
            </button>
            <button
              type="button"
              disabled={busy}
              onClick={() => handleAck('snooze_5m', 5)}
              className="rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-100 disabled:opacity-50 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200"
            >
              Tắt nhắc 5p
            </button>
            <button
              type="button"
              disabled={busy}
              onClick={() => handleAck('snooze_10m', 10)}
              className="rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-100 disabled:opacity-50 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200"
            >
              Tắt nhắc 10p
            </button>
            <button
              type="button"
              disabled={busy}
              onClick={() => handleAck('resolved')}
              className="rounded-lg bg-agri-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-agri-700 disabled:opacity-50"
            >
              Đã xử lý
            </button>
            <button
              type="button"
              disabled={busy}
              onClick={() => handleSimulate(1)}
              className="rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-100 disabled:opacity-50 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200"
            >
              Test L1
            </button>
            <button
              type="button"
              disabled={busy}
              onClick={() => handleSimulate(2)}
              className="rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-100 disabled:opacity-50 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200"
            >
              Test L2
            </button>
            <button
              type="button"
              disabled={busy}
              onClick={() => handleSimulate(3)}
              className="rounded-lg bg-red-600 px-2.5 py-1.5 text-xs font-semibold text-white hover:bg-red-700 disabled:opacity-50"
            >
              Test L3
            </button>
          </div>
        )}
      </div>

      {snapshotOpen && latest?.snapshot_url && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4"
          role="dialog"
          aria-modal="true"
        >
          <div className="w-full max-w-2xl rounded-2xl bg-white p-4 shadow-2xl dark:bg-slate-900">
            <div className="mb-3 flex items-center justify-between">
              <span className="text-sm font-bold text-slate-900 dark:text-white">
                Ảnh bằng chứng Snapshot ({latest.time_hhmm || ''})
              </span>
              <button
                type="button"
                onClick={() => setSnapshotOpen(false)}
                aria-label="Đóng ảnh"
                className="rounded-lg p-1 text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800"
              >
                <X className="h-5 w-5" />
              </button>
            </div>
            <img
              src={resolveImg(latest.snapshot_url)}
              alt="Ảnh Snapshot cảnh báo"
              className="w-full rounded-xl"
            />
          </div>
        </div>
      )}
    </>
  );
}
