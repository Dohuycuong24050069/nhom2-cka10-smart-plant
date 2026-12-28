// src/components/ToastContainer.jsx
import { AlertTriangle, CheckCircle2, Info, ShieldAlert, X } from 'lucide-react';
import { useToast } from '../context/ToastContext';

export function ToastContainer() {
  const { toasts, removeToast } = useToast();

  const iconMap = {
    info: <Info className="h-5 w-5 text-sky-500 shrink-0" />,
    success: <CheckCircle2 className="h-5 w-5 text-agri-500 shrink-0" />,
    warning: <AlertTriangle className="h-5 w-5 text-amber-500 shrink-0" />,
    danger: <ShieldAlert className="h-5 w-5 text-red-500 shrink-0" />,
  };

  return (
    <div className="fixed bottom-4 right-4 z-50 flex w-80 max-w-[calc(100vw-2rem)] flex-col gap-2" aria-live="polite">
      {toasts.map((t) => (
        <div
          key={t.id}
          className="flex items-start gap-3 rounded-2xl border border-slate-200 bg-white p-3.5 shadow-lg dark:border-slate-700 dark:bg-slate-900"
        >
          {iconMap[t.level] || iconMap.info}
          <div className="min-w-0 flex-1">
            {t.title && <p className="text-sm font-semibold text-slate-900 dark:text-white">{t.title}</p>}
            <p className="text-xs text-slate-600 dark:text-slate-300">{t.message}</p>
          </div>
          <button
            type="button"
            onClick={() => removeToast(t.id)}
            aria-label="Đóng thông báo"
            className="rounded-lg p-1 text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800"
          >
            <X className="h-4 w-4" />
          </button>
        </div>
      ))}
    </div>
  );
}
