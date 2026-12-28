// src/pages/AlertsPage.jsx
import { AlertEscalationCard } from '../components/AlertEscalationCard';
import { HarvestAdviceCard } from '../components/HarvestAdviceCard';
import { AlertList } from '../components/AlertList';
import { useTelemetry } from '../context/TelemetryContext';

export function AlertsPage() {
  const { alerts } = useTelemetry();

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-xl font-bold text-slate-900 dark:text-white">
          Cảnh báo &amp; Đánh giá thu hoạch
        </h1>
        <p className="text-xs text-slate-600 dark:text-slate-300">
          Theo dõi chuỗi thông báo leo thang (0p → 3p → 5p → 10p), đánh giá điều kiện thu hoạch cây ớt và lịch sử cảnh báo.
        </p>
      </div>

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
        <AlertEscalationCard />
        <HarvestAdviceCard />
      </div>

      <div className="rounded-3xl border border-slate-200/80 bg-white/85 p-5 shadow-sm backdrop-blur-md dark:border-white/15 dark:bg-slate-900/75">
        <h2 className="mb-3 text-sm font-semibold text-slate-900 dark:text-white">
          Lịch sử lệnh &amp; cảnh báo gần đây
        </h2>
        <AlertList alerts={alerts} maxItems={12} />
      </div>
    </div>
  );
}
