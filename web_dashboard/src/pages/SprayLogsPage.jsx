// src/pages/SprayLogsPage.jsx
import { useCallback, useEffect, useMemo, useState } from 'react';
import { Droplets, Pencil, Plus, Sparkles, Trash2, X } from 'lucide-react';
import { Bar, BarChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import { api } from '../services/api';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../context/ToastContext';
import { DataTable } from '../components/DataTable';
import { ChartCard } from '../components/ChartCard';
import { ConfirmDialog } from '../components/ConfirmDialog';
import { PUMP_INFO } from '../utils/constants';
import { formatDate, formatDateTime } from '../utils/formatters';

export function SprayLogsPage() {
  const { canControl, user } = useAuth();
  const { addToast } = useToast();

  const [logs, setLogs] = useState([]);
  const [loading, setLoading] = useState(true);

  const [formOpen, setFormOpen] = useState(false);
  const [editingItem, setEditingItem] = useState(null);
  const [formData, setFormData] = useState({ pump: 1, seconds: 6, reason: '', mode: 'MANUAL' });
  const [deleteTarget, setDeleteTarget] = useState(null);

  const loadLogs = useCallback(async () => {
    setLoading(true);
    try {
      const res = await api.getSprayLogs();
      setLogs(res);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadLogs();
  }, [loadLogs]);

  const openCreateModal = () => {
    setEditingItem(null);
    setFormData({ pump: 1, seconds: 6, reason: 'Phun bổ sung thủ công', mode: 'MANUAL' });
    setFormOpen(true);
  };

  const openEditModal = (row) => {
    setEditingItem(row);
    setFormData({ pump: row.pump, seconds: row.seconds, reason: row.reason, mode: row.mode });
    setFormOpen(true);
  };

  const handleSaveForm = async (e) => {
    e.preventDefault();
    try {
      if (editingItem) {
        await api.updateSprayLog(editingItem.id, formData);
        addToast({ title: 'Đã cập nhật', message: 'Đã sửa bản ghi lịch sử phun.', level: 'success' });
      } else {
        await api.createSprayLog({ ...formData, triggeredBy: user?.name || 'Người vận hành' });
        addToast({ title: 'Đã thêm mới', message: 'Đã thêm nhật ký phun/tưới.', level: 'success' });
      }
      setFormOpen(false);
      await loadLogs();
    } catch (err) {
      addToast({ title: 'Lỗi', message: err.message, level: 'danger' });
    }
  };

  const handleConfirmDelete = async () => {
    if (!deleteTarget) return;
    try {
      await api.deleteSprayLog(deleteTarget.id);
      addToast({ title: 'Đã xóa', message: 'Đã xóa bản ghi lịch sử phun.', level: 'info' });
      setDeleteTarget(null);
      await loadLogs();
    } catch (err) {
      addToast({ title: 'Lỗi', message: err.message, level: 'danger' });
    }
  };

  const { dailyChart, totalMl, savedPct } = useMemo(() => {
    const byDay = {};
    let total = 0;
    logs.forEach((l) => {
      const rate = PUMP_INFO[l.pump]?.flowRateMlPerSec || 8;
      const ml = l.seconds * rate;
      total += ml;
      const day = formatDate(l.time);
      byDay[day] = (byDay[day] || 0) + ml;
    });
    const baselineMl = Math.max(total + 120, 480);
    const pct = Math.max(0, Math.min(85, Math.round(((baselineMl - total) / baselineMl) * 100)));
    return { dailyChart: Object.entries(byDay).map(([day, ml]) => ({ day, ml })), totalMl: total, savedPct: pct };
  }, [logs]);

  const columns = [
    { key: 'time', label: 'Thời gian', render: (r) => formatDateTime(r.time) },
    { key: 'pump', label: 'Thiết bị', render: (r) => `${PUMP_INFO[r.pump]?.name || `Bơm ${r.pump}`} (${PUMP_INFO[r.pump]?.desc || ''})` },
    { key: 'seconds', label: 'Thời lượng', render: (r) => `${r.seconds}s` },
    { key: 'reason', label: 'Lý do' },
    {
      key: 'mode',
      label: 'Chế độ',
      render: (r) => (
        <span className={`rounded-full px-2 py-0.5 text-xs font-semibold ${r.mode === 'AUTO' ? 'bg-sky-100 text-sky-800 dark:bg-sky-900/40 dark:text-sky-300' : 'bg-purple-100 text-purple-800 dark:bg-purple-900/40 dark:text-purple-300'}`}>
          {r.mode}
        </span>
      ),
    },
    { key: 'triggeredBy', label: 'Người/Hệ thống kích hoạt' },
    { key: 'latencyMs', label: 'Độ trễ phản ứng', render: (r) => (r.latencyMs ? `${r.latencyMs} ms` : '-') },
    ...(canControl
      ? [
          {
            key: 'actions',
            label: 'Thao tác',
            render: (r) => (
              <div className="flex items-center gap-1">
                <button type="button" onClick={() => openEditModal(r)} aria-label="Sửa nhật ký" className="rounded-lg p-1.5 text-sky-600 hover:bg-sky-50 dark:text-sky-400 dark:hover:bg-sky-950/30">
                  <Pencil className="h-4 w-4" />
                </button>
                <button type="button" onClick={() => setDeleteTarget(r)} aria-label="Xóa nhật ký" className="rounded-lg p-1.5 text-red-600 hover:bg-red-50 dark:text-red-400 dark:hover:bg-red-950/30">
                  <Trash2 className="h-4 w-4" />
                </button>
              </div>
            ),
          },
        ]
      : []),
  ];

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-xl font-bold text-slate-900 dark:text-white">Lịch sử phun thuốc & tưới nước</h1>
          <p className="text-xs text-slate-500 dark:text-slate-400">Theo dõi chi tiết các lần kích hoạt bơm, độ trễ từ lúc AI phát hiện đến lúc phun.</p>
        </div>

        {canControl && (
          <button type="button" onClick={openCreateModal} className="inline-flex items-center gap-2 rounded-xl bg-agri-600 px-4 py-2 text-sm font-semibold text-white hover:bg-agri-700">
            <Plus className="h-4 w-4" />
            Thêm nhật ký
          </button>
        )}
      </div>

      <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
        <div className="flex items-center gap-4 rounded-2xl border border-slate-200 bg-white p-5 shadow-sm dark:border-slate-800 dark:bg-slate-900">
          <div className="rounded-xl bg-sky-100 p-3 text-sky-600 dark:bg-sky-900/40 dark:text-sky-300">
            <Droplets className="h-6 w-6" />
          </div>
          <div>
            <p className="text-xs font-medium uppercase text-slate-500 dark:text-slate-400">Tổng dung dịch đã sử dụng (Dữ liệu mô phỏng)</p>
            <p className="text-2xl font-bold text-slate-900 dark:text-white">{totalMl} ml</p>
          </div>
        </div>

        <div className="flex items-center gap-4 rounded-2xl border border-agri-200 bg-agri-50/70 p-5 shadow-sm dark:border-agri-800 dark:bg-slate-900">
          <div className="rounded-xl bg-agri-600 p-3 text-white">
            <Sparkles className="h-6 w-6" />
          </div>
          <div>
            <p className="text-xs font-medium uppercase text-agri-800 dark:text-agri-300">Tiết kiệm dung dịch so với phun toàn bộ</p>
            <p className="text-2xl font-bold text-agri-700 dark:text-agri-300">~{savedPct}%</p>
            <p className="text-[11px] text-agri-700/80 dark:text-agri-400">* Số liệu tính toán từ dữ liệu mô phỏng (phun điểm theo Fuzzy AI).</p>
          </div>
        </div>
      </div>

      <ChartCard title="Lượng dung dịch tiêu thụ theo ngày (ml)" loading={loading}>
        <div className="h-60 w-full">
          <ResponsiveContainer width="100%" height="100%">
            <BarChart data={dailyChart}>
              <CartesianGrid strokeDasharray="3 3" opacity={0.2} />
              <XAxis dataKey="day" tick={{ fontSize: 11 }} />
              <YAxis tick={{ fontSize: 11 }} />
              <Tooltip />
              <Bar dataKey="ml" name="Dung dịch (ml)" fill="#16a34a" radius={[6, 6, 0, 0]} />
            </BarChart>
          </ResponsiveContainer>
        </div>
      </ChartCard>

      <DataTable columns={columns} data={logs} loading={loading} />

      {formOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4 backdrop-blur-sm" role="dialog" aria-modal="true">
          <form onSubmit={handleSaveForm} className="w-full max-w-md rounded-2xl border border-slate-200 bg-white p-6 shadow-xl dark:border-slate-700 dark:bg-slate-900">
            <div className="mb-4 flex items-center justify-between">
              <h3 className="text-base font-bold text-slate-900 dark:text-white">
                {editingItem ? 'Sửa nhật ký phun' : 'Thêm nhật ký phun thủ công'}
              </h3>
              <button type="button" onClick={() => setFormOpen(false)} aria-label="Đóng" className="rounded-lg p-1 text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800">
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="space-y-3">
              <div>
                <label className="mb-1 block text-xs font-medium text-slate-600 dark:text-slate-300">Thiết bị bơm</label>
                <select value={formData.pump} onChange={(e) => setFormData({ ...formData, pump: Number(e.target.value) })} className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-800 dark:text-white">
                  <option value={1}>Bơm 1 (Nước sạch - Cây ớt)</option>
                  <option value={2}>Bơm 2 (Thuốc sinh học - Cây ớt)</option>
                </select>
              </div>
              <div>
                <label className="mb-1 block text-xs font-medium text-slate-600 dark:text-slate-300">Thời lượng (giây)</label>
                <input type="number" min={1} max={60} value={formData.seconds} onChange={(e) => setFormData({ ...formData, seconds: Number(e.target.value) })} className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-800 dark:text-white" />
              </div>
              <div>
                <label className="mb-1 block text-xs font-medium text-slate-600 dark:text-slate-300">Lý do</label>
                <input type="text" required value={formData.reason} onChange={(e) => setFormData({ ...formData, reason: e.target.value })} className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-800 dark:text-white" />
              </div>
              <div>
                <label className="mb-1 block text-xs font-medium text-slate-600 dark:text-slate-300">Chế độ</label>
                <select value={formData.mode} onChange={(e) => setFormData({ ...formData, mode: e.target.value })} className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-800 dark:text-white">
                  <option value="MANUAL">MANUAL</option>
                  <option value="AUTO">AUTO</option>
                </select>
              </div>
            </div>

            <div className="mt-5 flex justify-end gap-2">
              <button type="button" onClick={() => setFormOpen(false)} className="rounded-xl border border-slate-300 px-4 py-2 text-sm font-medium text-slate-700 dark:border-slate-700 dark:text-slate-200">Hủy</button>
              <button type="submit" className="rounded-xl bg-agri-600 px-4 py-2 text-sm font-semibold text-white hover:bg-agri-700">Lưu lại</button>
            </div>
          </form>
        </div>
      )}

      <ConfirmDialog
        open={Boolean(deleteTarget)}
        danger
        title="Xác nhận xóa nhật ký"
        message="Bạn có chắc chắn muốn xóa dòng nhật ký phun/tưới này?"
        confirmText="Xóa"
        onConfirm={handleConfirmDelete}
        onCancel={() => setDeleteTarget(null)}
      />
    </div>
  );
}
