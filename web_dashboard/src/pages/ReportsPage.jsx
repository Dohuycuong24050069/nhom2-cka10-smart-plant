// src/pages/ReportsPage.jsx
import { useEffect, useState } from 'react';
import { FileSpreadsheet, Printer } from 'lucide-react';
import * as XLSX from 'xlsx';
import { api } from '../services/api';
import { DateRangeFilter } from '../components/DateRangeFilter';
import { DataTable } from '../components/DataTable';
import { formatDateTime, getDiseaseInfo } from '../utils/formatters';
import { PLANT_TYPES, PUMP_INFO } from '../utils/constants';

export function ReportsPage() {
  const [reportType, setReportType] = useState('detections');
  const [dateRange, setDateRange] = useState({ from: '', to: '' });
  const [data, setData] = useState([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let mounted = true;
    setLoading(true);
    const params = {
      from: dateRange.from || undefined,
      to: dateRange.to ? `${dateRange.to}T23:59:59` : undefined,
    };

    const req =
      reportType === 'telemetry'
        ? api.getTelemetry(params)
        : reportType === 'detections'
          ? api.getDetections(params)
          : api.getSprayLogs(params);

    req.then((res) => { if (mounted) setData(res); }).finally(() => { if (mounted) setLoading(false); });
    return () => { mounted = false; };
  }, [reportType, dateRange]);

  const handleExportExcel = async () => {
    const [tel, det, spray] = await Promise.all([api.getTelemetry(), api.getDetections(), api.getSprayLogs()]);
    const wb = XLSX.utils.book_new();

    const wsTel = XLSX.utils.json_to_sheet(
      tel.map((t) => ({ 'Thời gian': formatDateTime(t.time), 'Nhiệt độ (°C)': t.temperature, 'Độ ẩm KK (%)': t.humidity, 'Ánh sáng (lux)': t.lux, 'Độ ẩm đất (%)': t.soil, 'Chế độ': t.mode }))
    );
    XLSX.utils.book_append_sheet(wb, wsTel, 'CamBien');

    const wsDet = XLSX.utils.json_to_sheet(
      det.map((d) => ({ 'Thời gian': formatDateTime(d.time), 'Loại cây': PLANT_TYPES[d.plant]?.name || d.plant, 'Sâu / Bệnh': getDiseaseInfo(d.label).name, 'Độ tin cậy (%)': Math.round(d.confidence * 100) }))
    );
    XLSX.utils.book_append_sheet(wb, wsDet, 'NhanDienBenh');

    const wsSpray = XLSX.utils.json_to_sheet(
      spray.map((s) => ({ 'Thời gian': formatDateTime(s.time), Bơm: PUMP_INFO[s.pump]?.name || `Bơm ${s.pump}`, 'Thời lượng (s)': s.seconds, 'Lý do': s.reason, 'Chế độ': s.mode, 'Kích hoạt bởi': s.triggeredBy }))
    );
    XLSX.utils.book_append_sheet(wb, wsSpray, 'LichSuPhun');

    XLSX.writeFile(wb, `BaoCao-AgriSmart-${Date.now()}.xlsx`);
  };

  const columnsMap = {
    telemetry: [
      { key: 'time', label: 'Thời gian', render: (r) => formatDateTime(r.time) },
      { key: 'temperature', label: 'Nhiệt độ (°C)' },
      { key: 'humidity', label: 'Độ ẩm KK (%)' },
      { key: 'lux', label: 'Ánh sáng (lux)' },
      { key: 'soil', label: 'Độ ẩm đất (%)' },
    ],
    detections: [
      { key: 'time', label: 'Thời gian', render: (r) => formatDateTime(r.time) },
      { key: 'plant', label: 'Cây', render: (r) => PLANT_TYPES[r.plant]?.name },
      { key: 'label', label: 'Sâu / Bệnh', render: (r) => getDiseaseInfo(r.label).name },
      { key: 'confidence', label: 'Tin cậy', render: (r) => `${Math.round(r.confidence * 100)}%` },
    ],
    spray: [
      { key: 'time', label: 'Thời gian', render: (r) => formatDateTime(r.time) },
      { key: 'pump', label: 'Bơm', render: (r) => PUMP_INFO[r.pump]?.name },
      { key: 'seconds', label: 'Thời lượng (s)' },
      { key: 'reason', label: 'Lý do' },
      { key: 'triggeredBy', label: 'Người/Hệ thống' },
    ],
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3 no-print">
        <div>
          <h1 className="text-xl font-bold text-slate-900 dark:text-white">Báo cáo & Xuất dữ liệu</h1>
          <p className="text-xs text-slate-500 dark:text-slate-400">Xuất file Excel nhiều sheet (.xlsx) bằng SheetJS hoặc in / lưu PDF trực tiếp.</p>
        </div>

        <div className="flex flex-wrap gap-2">
          <button type="button" onClick={handleExportExcel} className="inline-flex items-center gap-2 rounded-xl bg-agri-600 px-4 py-2 text-sm font-semibold text-white hover:bg-agri-700">
            <FileSpreadsheet className="h-4 w-4" />
            Xuất Excel (.xlsx)
          </button>
          <button type="button" onClick={() => window.print()} className="inline-flex items-center gap-2 rounded-xl border border-slate-300 bg-white px-4 py-2 text-sm font-semibold text-slate-700 hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200 dark:hover:bg-slate-800">
            <Printer className="h-4 w-4" />
            In / Lưu PDF
          </button>
        </div>
      </div>

      <div className="flex flex-wrap items-center gap-3 rounded-2xl border border-slate-200 bg-white p-4 no-print dark:border-slate-800 dark:bg-slate-900">
        <select value={reportType} onChange={(e) => setReportType(e.target.value)} aria-label="Chọn loại báo cáo" className="rounded-xl border border-slate-200 bg-white px-3 py-1.5 text-sm dark:border-slate-700 dark:bg-slate-800 dark:text-white">
          <option value="detections">Báo cáo Nhận diện bệnh</option>
          <option value="spray">Báo cáo Lịch sử phun thuốc</option>
          <option value="telemetry">Báo cáo Dữ liệu cảm biến</option>
        </select>

        <DateRangeFilter from={dateRange.from} to={dateRange.to} onChange={setDateRange} />
      </div>

      <DataTable columns={columnsMap[reportType]} data={data} loading={loading} pageSize={12} />
    </div>
  );
}
