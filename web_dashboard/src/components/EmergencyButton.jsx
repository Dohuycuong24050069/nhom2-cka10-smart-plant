// src/components/EmergencyButton.jsx
import { useState } from 'react';
import { OctagonAlert, Unlock } from 'lucide-react';
import { ConfirmDialog } from './ConfirmDialog';

export function EmergencyButton({
  estop,
  disabled = false,
  onTriggerEstop,
  onReleaseEstop,
  compact = false,
}) {
  const [confirmReleaseOpen, setConfirmReleaseOpen] = useState(false);

  if (estop) {
    return (
      <>
        <button
          type="button"
          disabled={disabled}
          onClick={() => setConfirmReleaseOpen(true)}
          aria-label="Giải phóng dừng khẩn cấp"
          className={`inline-flex items-center gap-2 rounded-xl bg-amber-500 font-bold text-slate-950 shadow-lg shadow-amber-500/30 transition hover:bg-amber-400 disabled:cursor-not-allowed disabled:opacity-50 ${
            compact ? 'px-3 py-2 text-xs' : 'px-4 py-2.5 text-sm'
          }`}
        >
          <Unlock className="h-4 w-4 shrink-0" aria-hidden="true" />
          <span>GIẢI PHÓNG E-STOP</span>
        </button>

        <ConfirmDialog
          open={confirmReleaseOpen}
          title="Xác nhận giải phóng E-STOP"
          message="Bạn đã kiểm tra an toàn tại trạm và muốn mở khóa điều khiển trở lại?"
          confirmText="Giải phóng ngay"
          onConfirm={() => {
            setConfirmReleaseOpen(false);
            onReleaseEstop?.();
          }}
          onCancel={() => setConfirmReleaseOpen(false)}
        />
      </>
    );
  }

  return (
    <button
      type="button"
      disabled={disabled}
      onClick={onTriggerEstop}
      aria-label="Dừng khẩn cấp toàn bộ thiết bị"
      className={`inline-flex items-center gap-2 rounded-xl bg-red-600 font-bold text-white shadow-lg shadow-red-600/30 transition hover:bg-red-700 active:scale-95 disabled:cursor-not-allowed disabled:opacity-50 ${
        compact ? 'px-3 py-2 text-xs' : 'px-4 py-2.5 text-sm'
      }`}
    >
      <OctagonAlert className="h-4 w-4 shrink-0" aria-hidden="true" />
      <span>DỪNG KHẨN CẤP</span>
    </button>
  );
}
