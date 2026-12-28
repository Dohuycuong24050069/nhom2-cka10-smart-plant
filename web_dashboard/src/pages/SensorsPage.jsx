// src/pages/SensorsPage.jsx
import { useEffect, useState } from 'react';
import { Download } from 'lucide-react';
import { CartesianGrid, Legend, Line, LineChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import { api } from '../services/api';
import { DataTable } from '../components/DataTable';
import { DateRangeFilter } from '../components/DateRangeFilter';
import { ChartCard } from '../components/ChartCard';
import { formatDateTime, formatTime } from '../utils/formatters';

export function SensorsPage() {
  const [rows, setRows] = useState([]);
  const [loading, setLoading] = useState(true);
  const [dateRange, setDateRange] = useState({ from: '', to: '' });

  useEffect(() => {
    let mounted = true;
    setLoading(true);
    api
      .getTelemetry({
        from: dateRange.from || undefined,
        to: dateRange.to ? `${dateRange.to}T23:59:59` : undefined,
      })
      .then((res) => { if (mounted) setRows([...res].reverse()); })
      .finally(() => { if (mounted) setLoading(false); });
    return () => { mounted = false; };
  }, [dateRange]);

  const chartData = [...rows].reverse().slice(-120).map((r) => ({ ...r, label: formatTime(r.time) }));

  const handleExportCsv = () => {
    const header = 'Thoi gian,Nhiet do (C),Do am KK (%),Anh sang (lux),Do am dat (%),Che do,Cay\n';
    const body = rows.map((r) => `${r.time},${r.temperature},${r.humidity},${r.lux},${r.soil},${r.mode},${r.plant}`).join('\n');
    const blob = new Blob(['\uFEFF' + header + body], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `cam-bien-agrismart-${Date.now()}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const columns = [
    { key: 'time', label: 'Thời gian', render: (r) => formatDateTime(r.time) },
    { key: 'temperature', label: 'Nhiệt độ (°C)' },
    { key: 'humidity', label: 'Độ ẩm KK (%)' },
    { key: 'lux', label: 'Ánh sáng (lux)' },
    { key: 'soil', label: 'Độ ẩm đất (%)' },
    { key: 'mode', label: 'Chế độ' },
  ];

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-xl font-bold text-slate-900 dark:text-white">Dữ liệu cảm biến chi tiết</h1>
          <p className="text-xs text-slate-500 dark:text-slate-400">Tra cứu lịch sử nhiệt độ, độ ẩm không khí, cường độ sáng và độ ẩm đất.</p>
        </div>

        <button type="button" onClick={handleExportCsv} disabled={rows.length === 0} className="inline-flex items-center gap-2 rounded-xl bg-agri-600 px-4 py-2 text-sm font-semibold text-white hover:bg-agri-700 disabled:opacity-50">
          <Download className="h-4 w-4" />
          Xuất CSV
        </button>
      </div>

      <div className="rounded-2xl border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-slate-900">
        <DateRangeFilter from={dateRange.from} to={dateRange.to} onChange={setDateRange} />
      </div>

      <ChartCard title="Biểu đồ đa đường cảm biến" loading={loading}>
        <div className="h-72 w-full">
          <ResponsiveContainer width="100%" height="100%">
            <LineChart data={chartData}>
              <CartesianGrid strokeDasharray="3 3" opacity={0.2} />
              <XAxis dataKey="label" tick={{ fontSize: 11 }} minTickGap={25} />
              <YAxis tick={{ fontSize: 11 }} />
              <Tooltip />
              <Legend />
              <Line type="monotone" dataKey="temperature" name="Nhiệt độ (°C)" stroke="#ef4444" dot={false} />
              <Line type="monotone" dataKey="humidity" name="Độ ẩm KK (%)" stroke="#0ea5e9" dot={false} />
              <Line type="monotone" dataKey="soil" name="Độ ẩm đất (%)" stroke="#22c55e" dot={false} />
            </LineChart>
          </ResponsiveContainer>
        </div>
      </ChartCard>

      <DataTable columns={columns} data={rows} loading={loading} pageSize={10} />
    </div>
  );
}
