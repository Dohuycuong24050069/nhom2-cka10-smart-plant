// src/pages/DashboardPage.jsx
import { useMemo, useState } from 'react';
import { Droplets, Sprout, Sun, Thermometer } from 'lucide-react';
import { CartesianGrid, Legend, Line, LineChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import { useTelemetry } from '../context/TelemetryContext';
import { StatCard } from '../components/StatCard';
import { CameraView } from '../components/CameraView';
import { OledSim } from '../components/OledSim';
import { ChartCard } from '../components/ChartCard';
import { formatTime } from '../utils/formatters';

export function DashboardPage() {
  const { current, telemetryHistory, latestDetection, settings } = useTelemetry();
  const [windowMode, setWindowMode] = useState('1m');

  const chartData = useMemo(() => {
    const limitMap = { '1m': 60, '10m': 180, '1h': 300 };
    const slice = telemetryHistory.slice(-(limitMap[windowMode] || 60));
    return slice.map((item) => ({ ...item, label: formatTime(item.time, 'HH:mm:ss') }));
  }, [telemetryHistory, windowMode]);

  const tempStatus = current.temperature > 33 ? 'danger' : current.temperature > 31 ? 'warning' : 'normal';
  const humStatus = current.humidity > settings.humidityMaxThreshold ? 'warning' : 'normal';
  const soilStatus = current.soil < settings.soilMinThreshold ? 'danger' : current.soil < settings.soilMinThreshold + 5 ? 'warning' : 'normal';

  return (
    <div className="space-y-6">
      {/* 1. Dải KPI 4 cảm biến môi trường ở trên cùng */}
      <section className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <StatCard title="Nhiệt độ (AHT20)" value={Number(current.temperature).toFixed(1)} unit="°C" icon={Thermometer} status={tempStatus} subtitle="Ngưỡng tối ưu: 24–32 °C" />
        <StatCard title="Độ ẩm không khí" value={Number(current.humidity).toFixed(1)} unit="%" icon={Droplets} status={humStatus} subtitle={`Bật quạt nếu > ${settings.humidityMaxThreshold}%`} />
        <StatCard title="Ánh sáng (BH1750)" value={current.lux} unit="lux" icon={Sun} status="normal" subtitle="Cường độ chiếu sáng tại tán lá" />
        <StatCard title="Độ ẩm đất" value={Number(current.soil).toFixed(1)} unit="%" icon={Sprout} status={soilStatus} subtitle={`Tưới tự động nếu < ${settings.soilMinThreshold}%`} />
      </section>

      {/* 2. Bên trái là Camera trực tiếp, bên phải để trống hoàn toàn để nhìn rõ ảnh vườn ớt phía sau */}
      <section className="grid grid-cols-1 gap-6 xl:grid-cols-12">
        <div className="xl:col-span-6">
          <CameraView detection={latestDetection} plant="chili" />
        </div>
        <div className="hidden xl:block xl:col-span-6" aria-hidden="true" />
      </section>

      {/* 3. Biểu đồ cảm biến và OLED đặt phía dưới */}
      <section className="grid grid-cols-1 gap-6 xl:grid-cols-12">
        <div className="xl:col-span-8">
          <ChartCard
            title="Biểu đồ cảm biến theo thời gian thực"
            subtitle="Cập nhật liên tục (giới hạn tối đa 300 điểm gần nhất)"
            actions={
              <div className="flex rounded-xl border border-slate-200 p-0.5 dark:border-slate-700">
                {[
                  { id: '1m', label: '1 phút' },
                  { id: '10m', label: '10 phút' },
                  { id: '1h', label: '1 giờ' },
                ].map((w) => (
                  <button
                    key={w.id}
                    type="button"
                    onClick={() => setWindowMode(w.id)}
                    className={`rounded-lg px-2.5 py-1 text-xs font-medium transition ${
                      windowMode === w.id ? 'bg-agri-600 text-white' : 'text-slate-600 hover:bg-slate-100 dark:text-slate-300 dark:hover:bg-slate-800'
                    }`}
                  >
                    {w.label}
                  </button>
                ))}
              </div>
            }
          >
            <div className="h-64 w-full">
              <ResponsiveContainer width="100%" height="100%">
                <LineChart data={chartData}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#94a3b8" opacity={0.2} />
                  <XAxis dataKey="label" tick={{ fontSize: 11 }} minTickGap={25} />
                  <YAxis tick={{ fontSize: 11 }} />
                  <Tooltip />
                  <Legend />
                  <Line type="monotone" dataKey="temperature" name="Nhiệt độ (°C)" stroke="#ef4444" dot={false} strokeWidth={2} isAnimationActive={false} />
                  <Line type="monotone" dataKey="humidity" name="Độ ẩm KK (%)" stroke="#0ea5e9" dot={false} strokeWidth={2} isAnimationActive={false} />
                  <Line type="monotone" dataKey="soil" name="Độ ẩm đất (%)" stroke="#22c55e" dot={false} strokeWidth={2} isAnimationActive={false} />
                </LineChart>
              </ResponsiveContainer>
            </div>
          </ChartCard>
        </div>

        <div className="xl:col-span-4">
          <OledSim telemetry={current} />
        </div>
      </section>
    </div>
  );
}
