// src/components/HarvestAdviceCard.jsx
import { useCallback, useEffect, useState } from 'react';
import { Award, CheckCircle2, Clock, RefreshCw } from 'lucide-react';
import { api } from '../services/api';

const STATUS_LABELS = {
  CAN_DIEU_CHINH: 'Cần điều chỉnh',
  DAT_CHUAN: 'Đạt chuẩn',
  SAN_SANG: 'Sẵn sàng thu hoạch',
  TOT: 'Tốt',
  NGUY_HIEM: 'Nguy hiểm',
};

const METRIC_LABELS = {
  temp: { label: 'Nhiệt độ', unit: '°C' },
  temperature: { label: 'Nhiệt độ', unit: '°C' },
  humid: { label: 'Độ ẩm KK', unit: '%' },
  humidity: { label: 'Độ ẩm KK', unit: '%' },
  lux: { label: 'Ánh sáng', unit: 'lux' },
  soil_pct: { label: 'Độ ẩm đất', unit: '%' },
  soil: { label: 'Độ ẩm đất', unit: '%' },
};

export function HarvestAdviceCard() {
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const fetchAdvice = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const res = await api.getHarvestAdvice();
      setData(res);
    } catch (err) {
      setError(err.response?.data?.detail || err.message || 'Không tải được đánh giá thu hoạch.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    fetchAdvice();
    const timer = setInterval(fetchAdvice, 15000);
    return () => clearInterval(timer);
  }, [fetchAdvice]);

  const score = Number(data?.environment_score ?? 0);
  const scoreColor =
    score >= 80
      ? 'text-agri-700 dark:text-agri-300'
      : score >= 50
        ? 'text-amber-700 dark:text-amber-300'
        : 'text-red-700 dark:text-red-300';

  const barColor = score >= 80 ? 'bg-agri-600' : score >= 50 ? 'bg-amber-500' : 'bg-red-500';
  const cropLabel = data?.crop === 'OT' || !data?.crop ? 'Cây ớt' : data.crop;
  const statusLabel = STATUS_LABELS[data?.status] || data?.status;

  return (
    <div className="rounded-2xl border border-slate-200/80 bg-white/85 p-4 shadow-sm backdrop-blur-md dark:border-white/15 dark:bg-slate-900/75">
      <div className="mb-3 flex items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <Award className="h-5 w-5 text-agri-600 dark:text-agri-400" aria-hidden="true" />
          <div>
            <h3 className="text-sm font-semibold text-slate-900 dark:text-white">
              Đánh giá môi trường & Thu hoạch
            </h3>
            <p className="text-[11px] text-slate-500 dark:text-slate-400">
              {cropLabel ? `Đối tượng: ${cropLabel}` : 'API /api/harvest/advice'}
            </p>
          </div>
        </div>
        <button
          type="button"
          onClick={fetchAdvice}
          disabled={loading}
          aria-label="Cập nhật đánh giá thu hoạch"
          className="rounded-lg border border-slate-200 p-1.5 text-slate-500 hover:bg-slate-100 disabled:opacity-50 dark:border-slate-700 dark:text-slate-300 dark:hover:bg-slate-800"
        >
          <RefreshCw className={`h-3.5 w-3.5 ${loading ? 'animate-spin' : ''}`} />
        </button>
      </div>

      {error ? (
        <p className="rounded-xl bg-red-50 px-3 py-2 text-xs text-red-600 dark:bg-red-950/40 dark:text-red-400">
          {error}
        </p>
      ) : loading && !data ? (
        <div className="h-24 animate-pulse rounded-xl bg-slate-100 dark:bg-slate-800" />
      ) : data ? (
        <div className="space-y-3">
          <div className="flex items-center justify-between gap-3">
            <div>
              <p className="text-xs text-slate-500 dark:text-slate-400">Điểm môi trường</p>
              <p className={`text-2xl font-bold tabular-nums ${scoreColor}`}>
                {score} <span className="text-xs font-normal text-slate-400">/ 100</span>
              </p>
            </div>

            <span
              className={`inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-xs font-semibold ${
                data.ready_to_harvest
                  ? 'bg-agri-100 text-agri-800 dark:bg-agri-900/50 dark:text-agri-300'
                  : 'bg-amber-100 text-amber-800 dark:bg-amber-900/50 dark:text-amber-300'
              }`}
            >
              {data.ready_to_harvest ? (
                <>
                  <CheckCircle2 className="h-3.5 w-3.5" />
                  Sẵn sàng thu hoạch
                </>
              ) : (
                <>
                  <Clock className="h-3.5 w-3.5" />
                  Chưa sẵn sàng
                </>
              )}
            </span>
          </div>

          <div className="h-2 w-full overflow-hidden rounded-full bg-slate-100 dark:bg-slate-800">
            <div
              className={`h-full rounded-full transition-all ${barColor}`}
              style={{ width: `${Math.min(100, Math.max(0, score))}%` }}
            />
          </div>

          {statusLabel && (
            <p className="text-xs font-medium text-slate-700 dark:text-slate-200">
              Trạng thái: <span className="font-semibold">{statusLabel}</span>
            </p>
          )}

          {data.advice && (
            <div className="rounded-xl bg-amber-50/80 p-2.5 text-xs text-amber-900 dark:bg-amber-950/30 dark:text-amber-200">
              {Array.isArray(data.advice) ? (
                <ul className="list-disc space-y-1 pl-4">
                  {data.advice.map((line, i) => (
                    <li key={i}>{line}</li>
                  ))}
                </ul>
              ) : (
                <p>{data.advice}</p>
              )}
            </div>
          )}

          {data.metrics && typeof data.metrics === 'object' && (
            <div className="grid grid-cols-2 gap-2 pt-1 text-[11px] text-slate-500 dark:text-slate-400">
              {Object.entries(data.metrics).map(([k, v]) => {
                const meta = METRIC_LABELS[k] || { label: k, unit: '' };
                const formatted = typeof v === 'number' ? Number(v.toFixed(1)) : String(v);
                return (
                  <div
                    key={k}
                    className="flex items-center justify-between rounded-lg border border-slate-100 px-2 py-1 dark:border-slate-800"
                  >
                    <span className="truncate">{meta.label}</span>
                    <span className="font-semibold text-slate-700 dark:text-slate-200">
                      {formatted} {meta.unit}
                    </span>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      ) : null}
    </div>
  );
}
