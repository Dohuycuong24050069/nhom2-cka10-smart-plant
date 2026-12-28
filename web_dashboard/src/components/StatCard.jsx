// src/components/StatCard.jsx
import { memo } from 'react';

export const StatCard = memo(function StatCard({
  title,
  value,
  unit,
  icon: Icon,
  status = 'normal',
  subtitle,
}) {
  const statusStyles = {
    normal: 'border-slate-200/80 dark:border-white/15 bg-white/85 dark:bg-slate-900/75 backdrop-blur-md',
    warning: 'border-amber-300 dark:border-amber-700/80 bg-amber-50/85 dark:bg-amber-950/60 backdrop-blur-md',
    danger: 'border-red-400 dark:border-red-700/80 bg-red-50/85 dark:bg-red-950/60 backdrop-blur-md',
  };

  const iconBg = {
    normal: 'bg-agri-100 text-agri-700 dark:bg-agri-900/40 dark:text-agri-400',
    warning: 'bg-amber-100 text-amber-700 dark:bg-amber-900/50 dark:text-amber-300',
    danger: 'bg-red-100 text-red-700 dark:bg-red-900/50 dark:text-red-300',
  };

  return (
    <div className={`rounded-2xl border p-4 shadow-sm transition-colors ${statusStyles[status]}`}>
      <div className="flex items-start justify-between gap-3">
        <div>
          <p className="text-xs font-medium uppercase tracking-wider text-slate-500 dark:text-slate-400">
            {title}
          </p>
          <div className="mt-2 flex items-baseline gap-1">
            <span className="text-2xl font-bold text-slate-900 dark:text-white tabular-nums">
              {value}
            </span>
            {unit && (
              <span className="text-sm font-medium text-slate-500 dark:text-slate-400">
                {unit}
              </span>
            )}
          </div>
          {subtitle && (
            <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">{subtitle}</p>
          )}
        </div>
        {Icon && (
          <div className={`rounded-xl p-2.5 ${iconBg[status]}`}>
            <Icon className="h-5 w-5" aria-hidden="true" />
          </div>
        )}
      </div>
    </div>
  );
});
