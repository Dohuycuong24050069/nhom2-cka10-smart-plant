// src/components/DeviceCard.jsx
import { memo } from 'react';
import { Droplets, Fan } from 'lucide-react';

export const DeviceCard = memo(function DeviceCard({
  name,
  description,
  active,
  remainingSec = 0,
  type = 'pump',
}) {
  const Icon = type === 'fan' ? Fan : Droplets;

  return (
    <div
      className={`flex items-center justify-between rounded-2xl border p-4 shadow-sm transition-all ${
        active
          ? 'border-agri-500 bg-agri-50/70 dark:border-agri-600 dark:bg-agri-950/30'
          : 'border-slate-200 bg-white dark:border-slate-800 dark:bg-slate-900'
      }`}
    >
      <div className="flex items-center gap-3">
        <div
          className={`flex h-11 w-11 items-center justify-center rounded-xl ${
            active
              ? 'bg-agri-600 text-white shadow-md shadow-agri-600/30'
              : 'bg-slate-100 text-slate-500 dark:bg-slate-800 dark:text-slate-400'
          }`}
        >
          <Icon
            className={`h-5 w-5 ${
              active && type === 'fan' ? 'animate-spin' : active ? 'animate-pulse' : ''
            }`}
            aria-hidden="true"
          />
        </div>
        <div>
          <p className="font-semibold text-slate-900 dark:text-white">{name}</p>
          <p className="text-xs text-slate-500 dark:text-slate-400">{description}</p>
        </div>
      </div>

      <div className="text-right">
        <span
          className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-xs font-semibold ${
            active
              ? 'bg-agri-100 text-agri-800 dark:bg-agri-900/60 dark:text-agri-300'
              : 'bg-slate-100 text-slate-600 dark:bg-slate-800 dark:text-slate-400'
          }`}
        >
          <span
            className={`h-2 w-2 rounded-full ${
              active ? 'bg-agri-500 animate-ping' : 'bg-slate-400'
            }`}
          />
          {active ? 'Đang chạy' : 'Đã tắt'}
        </span>
        {active && remainingSec > 0 && (
          <p className="mt-1 text-xs font-mono text-agri-700 dark:text-agri-300">
            Còn {remainingSec}s
          </p>
        )}
      </div>
    </div>
  );
});
