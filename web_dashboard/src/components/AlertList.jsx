// src/components/AlertList.jsx
import { AlertTriangle, Info, ShieldAlert } from 'lucide-react';
import { formatTime } from '../utils/formatters';

export function AlertList({ alerts = [], maxItems = 6 }) {
  const items = alerts.slice(0, maxItems);

  const styles = {
    info: {
      wrap: 'border-sky-200 bg-sky-50/70 dark:border-sky-900/50 dark:bg-sky-950/30',
      icon: <Info className="h-4 w-4 text-sky-600 dark:text-sky-400 shrink-0" />,
    },
    warning: {
      wrap: 'border-amber-200 bg-amber-50/70 dark:border-amber-900/50 dark:bg-amber-950/30',
      icon: <AlertTriangle className="h-4 w-4 text-amber-600 dark:text-amber-400 shrink-0" />,
    },
    danger: {
      wrap: 'border-red-200 bg-red-50/80 dark:border-red-900/50 dark:bg-red-950/40',
      icon: <ShieldAlert className="h-4 w-4 text-red-600 dark:text-red-400 shrink-0" />,
    },
  };

  if (items.length === 0) {
    return (
      <div className="rounded-xl border border-dashed border-slate-300 p-6 text-center text-sm text-slate-500 dark:border-slate-700 dark:text-slate-400">
        Chưa có cảnh báo nào.
      </div>
    );
  }

  return (
    <ul className="space-y-2">
      {items.map((a) => {
        const st = styles[a.level] || styles.info;
        return (
          <li
            key={a.id}
            className={`flex items-start gap-2.5 rounded-xl border px-3 py-2.5 text-sm ${st.wrap}`}
          >
            <div className="mt-0.5">{st.icon}</div>
            <div className="min-w-0 flex-1">
              <p className="text-slate-800 dark:text-slate-100">{a.message}</p>
              <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
                {formatTime(a.time)}
              </p>
            </div>
          </li>
        );
      })}
    </ul>
  );
}
