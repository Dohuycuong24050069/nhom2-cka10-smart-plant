// src/components/DateRangeFilter.jsx
import { Calendar } from 'lucide-react';

export function DateRangeFilter({ from, to, onChange }) {
  return (
    <div className="flex flex-wrap items-center gap-2">
      <div className="flex items-center gap-1.5 text-xs font-medium text-slate-500 dark:text-slate-400">
        <Calendar className="h-4 w-4" />
        <span>Từ:</span>
      </div>
      <input
        type="date"
        value={from}
        onChange={(e) => onChange({ from: e.target.value, to })}
        className="rounded-xl border border-slate-200 bg-white px-3 py-1.5 text-sm text-slate-800 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100"
        aria-label="Từ ngày"
      />
      <span className="text-xs text-slate-500 dark:text-slate-400">Đến:</span>
      <input
        type="date"
        value={to}
        onChange={(e) => onChange({ from, to: e.target.value })}
        className="rounded-xl border border-slate-200 bg-white px-3 py-1.5 text-sm text-slate-800 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100"
        aria-label="Đến ngày"
      />
    </div>
  );
}
