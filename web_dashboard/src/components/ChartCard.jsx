// src/components/ChartCard.jsx
export function ChartCard({ title, subtitle, actions, loading = false, children }) {
  return (
    <div className="rounded-2xl border border-slate-200/80 bg-white/85 p-4 shadow-sm backdrop-blur-md dark:border-white/15 dark:bg-slate-900/75">
      <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
        <div>
          <h3 className="text-sm font-semibold text-slate-900 dark:text-white">{title}</h3>
          {subtitle && <p className="text-xs text-slate-500 dark:text-slate-400">{subtitle}</p>}
        </div>
        {actions && <div className="flex items-center gap-2">{actions}</div>}
      </div>

      {loading ? (
        <div className="h-64 w-full animate-pulse rounded-xl bg-slate-100 dark:bg-slate-800" />
      ) : (
        <div className="w-full">{children}</div>
      )}
    </div>
  );
}
