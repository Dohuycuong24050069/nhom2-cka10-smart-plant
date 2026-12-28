// src/pages/DetectionsPage.jsx
import { useCallback, useEffect, useMemo, useState } from 'react';
import { Pencil, Plus, Trash2, X } from 'lucide-react';
import { Bar, BarChart, CartesianGrid, Cell, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import { api } from '../services/api';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../context/ToastContext';
import { DataTable } from '../components/DataTable';
import { DateRangeFilter } from '../components/DateRangeFilter';
import { ChartCard } from '../components/ChartCard';
import { ConfirmDialog } from '../components/ConfirmDialog';
import { DISEASE_LABELS, PLANT_TYPES } from '../utils/constants';
import { formatDateTime, getDensityLabel, getDiseaseInfo } from '../utils/formatters';

export function DetectionsPage() {
  const { canControl } = useAuth();
  const { addToast } = useToast();

  const [detections, setDetections] = useState([]);
  const [loading, setLoading] = useState(true);
  const [plantFilter, setPlantFilter] = useState('all');
  const [labelFilter, setLabelFilter] = useState('all');
  const [dateRange, setDateRange] = useState({ from: '', to: '' });
  const [selected, setSelected] = useState(null);

  // Modal Thêm / Sửa
  const [formOpen, setFormOpen] = useState(false);
  const [editingItem, setEditingItem] = useState(null);
  const [formData, setFormData] = useState({
    plant: 'chili',
    label: 'than_thu',
    confidence: 0.85,
    density: 'medium',
  });
  const [deleteTarget, setDeleteTarget] = useState(null);

  const loadData = useCallback(async () => {
    setLoading(true);
    try {
      const res = await api.getDetections({
        plant: plantFilter,
        label: labelFilter,
        from: dateRange.from || undefined,
        to: dateRange.to ? `${dateRange.to}T23:59:59` : undefined,
      });
      setDetections(res);
    } finally {
      setLoading(false);
    }
  }, [plantFilter, labelFilter, dateRange]);

  useEffect(() => {
    loadData();
  }, [loadData]);

  const openCreateModal = () => {
    setEditingItem(null);
    setFormData({ plant: 'chili', label: 'than_thu', confidence: 0.85, density: 'medium' });
    setFormOpen(true);
  };

  const openEditModal = (e, row) => {
    e.stopPropagation();
    setEditingItem(row);
    setFormData({
      plant: row.plant,
      label: row.label,
      confidence: row.confidence,
      density: row.density || 'medium',
    });
    setFormOpen(true);
  };

  const handleSaveForm = async (e) => {
    e.preventDefault();
    try {
      if (editingItem) {
        await api.updateDetection(editingItem.id, {
          ...formData,
          confidence: Number(formData.confidence),
        });
        addToast({ title: 'Đã cập nhật', message: 'Bản ghi nhận diện đã được sửa.', level: 'success' });
      } else {
        await api.createDetection({
          ...formData,
          confidence: Number(formData.confidence),
        });
        addToast({ title: 'Đã thêm mới', message: 'Đã thêm bản ghi nhận diện bệnh.', level: 'success' });
      }
      setFormOpen(false);
      await loadData();
    } catch (err) {
      addToast({ title: 'Lỗi', message: err.message, level: 'danger' });
    }
  };

  const handleConfirmDelete = async () => {
    if (!deleteTarget) return;
    try {
      await api.deleteDetection(deleteTarget.id);
      addToast({ title: 'Đã xóa', message: 'Đã xóa bản ghi nhận diện.', level: 'info' });
      setDeleteTarget(null);
      await loadData();
    } catch (err) {
      addToast({ title: 'Lỗi', message: err.message, level: 'danger' });
    }
  };

  const statsData = useMemo(() => {
    const counts = {};
    detections.forEach((d) => { counts[d.label] = (counts[d.label] || 0) + 1; });
    return Object.entries(counts).map(([key, count]) => {
      const info = getDiseaseInfo(key);
      return { name: info.name, count, color: info.color };
    });
  }, [detections]);

  const columns = [
    { key: 'image', label: 'Ảnh', render: (r) => <img src={r.imageUrl} alt={getDiseaseInfo(r.label).name} className="h-10 w-16 rounded-lg object-cover border border-slate-200 dark:border-slate-700" /> },
    { key: 'time', label: 'Thời gian', render: (r) => formatDateTime(r.time) },
    { key: 'plant', label: 'Loại cây', render: (r) => PLANT_TYPES[r.plant]?.name || r.plant },
    {
      key: 'label',
      label: 'Sâu / Bệnh',
      render: (r) => {
        const info = getDiseaseInfo(r.label);
        return <span className={`rounded-full px-2.5 py-0.5 text-xs font-semibold ${info.badgeClass}`}>{info.name}</span>;
      },
    },
    { key: 'confidence', label: 'Độ tin cậy', render: (r) => `${Math.round(r.confidence * 100)}%` },
    { key: 'density', label: 'Mật độ', render: (r) => getDensityLabel(r.density) },
    ...(canControl
      ? [
          {
            key: 'actions',
            label: 'Thao tác',
            render: (r) => (
              <div className="flex items-center gap-1" onClick={(e) => e.stopPropagation()}>
                <button
                  type="button"
                  onClick={(e) => openEditModal(e, r)}
                  aria-label="Sửa bản ghi"
                  className="rounded-lg p-1.5 text-sky-600 hover:bg-sky-50 dark:text-sky-400 dark:hover:bg-sky-950/30"
                >
                  <Pencil className="h-4 w-4" />
                </button>
                <button
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    setDeleteTarget(r);
                  }}
                  aria-label="Xóa bản ghi"
                  className="rounded-lg p-1.5 text-red-600 hover:bg-red-50 dark:text-red-400 dark:hover:bg-red-950/30"
                >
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
          <h1 className="text-xl font-bold text-slate-900 dark:text-white">Lịch sử nhận diện sâu bệnh (YOLOv8-nano)</h1>
          <p className="text-xs text-slate-500 dark:text-slate-400">Nhấp vào từng dòng để phóng to ảnh kèm khung nhận diện bounding-box.</p>
        </div>

        {canControl && (
          <button
            type="button"
            onClick={openCreateModal}
            className="inline-flex items-center gap-2 rounded-xl bg-agri-600 px-4 py-2 text-sm font-semibold text-white hover:bg-agri-700"
          >
            <Plus className="h-4 w-4" />
            Thêm phát hiện
          </button>
        )}
      </div>

      <div className="flex flex-wrap items-center gap-3 rounded-2xl border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-slate-900">
        <select value={plantFilter} onChange={(e) => setPlantFilter(e.target.value)} aria-label="Lọc theo loại cây" className="rounded-xl border border-slate-200 bg-white px-3 py-1.5 text-sm dark:border-slate-700 dark:bg-slate-800 dark:text-white">
          <option value="all">Tất cả loại cây</option>
          <option value="chili">Cây ớt</option>
          <option value="mungbean">Giá đỗ</option>
        </select>

        <select value={labelFilter} onChange={(e) => setLabelFilter(e.target.value)} aria-label="Lọc theo bệnh/sâu" className="rounded-xl border border-slate-200 bg-white px-3 py-1.5 text-sm dark:border-slate-700 dark:bg-slate-800 dark:text-white">
          <option value="all">Tất cả sâu bệnh</option>
          {Object.values(DISEASE_LABELS).map((d) => <option key={d.key} value={d.key}>{d.name}</option>)}
        </select>

        <DateRangeFilter from={dateRange.from} to={dateRange.to} onChange={setDateRange} />
      </div>

      <ChartCard title="Thống kê tần suất sâu bệnh phát hiện" loading={loading}>
        <div className="h-60 w-full">
          <ResponsiveContainer width="100%" height="100%">
            <BarChart data={statsData}>
              <CartesianGrid strokeDasharray="3 3" opacity={0.2} />
              <XAxis dataKey="name" tick={{ fontSize: 11 }} />
              <YAxis allowDecimals={false} tick={{ fontSize: 11 }} />
              <Tooltip />
              <Bar dataKey="count" name="Số lần phát hiện" radius={[6, 6, 0, 0]}>
                {statsData.map((entry, idx) => <Cell key={idx} fill={entry.color} />)}
              </Bar>
            </BarChart>
          </ResponsiveContainer>
        </div>
      </ChartCard>

      <DataTable columns={columns} data={detections} loading={loading} onRowClick={setSelected} />

      {/* Modal Thêm / Sửa */}
      {formOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4 backdrop-blur-sm" role="dialog" aria-modal="true">
          <form onSubmit={handleSaveForm} className="w-full max-w-md rounded-2xl border border-slate-200 bg-white p-6 shadow-xl dark:border-slate-700 dark:bg-slate-900">
            <div className="mb-4 flex items-center justify-between">
              <h3 className="text-base font-bold text-slate-900 dark:text-white">
                {editingItem ? 'Sửa thông tin nhận diện' : 'Thêm ghi nhận sâu bệnh'}
              </h3>
              <button type="button" onClick={() => setFormOpen(false)} aria-label="Đóng" className="rounded-lg p-1 text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800">
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="space-y-3">
              <div>
                <label className="mb-1 block text-xs font-medium text-slate-600 dark:text-slate-300">Loại cây</label>
                <select value={formData.plant} onChange={(e) => setFormData({ ...formData, plant: e.target.value })} className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-800 dark:text-white">
                  <option value="chili">Cây ớt</option>
                  <option value="mungbean">Giá đỗ</option>
                </select>
              </div>
              <div>
                <label className="mb-1 block text-xs font-medium text-slate-600 dark:text-slate-300">Sâu / Bệnh</label>
                <select value={formData.label} onChange={(e) => setFormData({ ...formData, label: e.target.value })} className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-800 dark:text-white">
                  {Object.values(DISEASE_LABELS).map((d) => <option key={d.key} value={d.key}>{d.name}</option>)}
                </select>
              </div>
              <div>
                <label className="mb-1 block text-xs font-medium text-slate-600 dark:text-slate-300">Độ tin cậy (0.1 - 1.0)</label>
                <input type="number" step="0.01" min="0.1" max="1" value={formData.confidence} onChange={(e) => setFormData({ ...formData, confidence: e.target.value })} className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-800 dark:text-white" />
              </div>
              <div>
                <label className="mb-1 block text-xs font-medium text-slate-600 dark:text-slate-300">Mật độ</label>
                <select value={formData.density} onChange={(e) => setFormData({ ...formData, density: e.target.value })} className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-800 dark:text-white">
                  <option value="low">Thấp</option>
                  <option value="medium">Trung bình</option>
                  <option value="high">Cao</option>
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

      {/* Modal chi tiết ảnh + bbox */}
      {selected && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4" role="dialog" aria-modal="true">
          <div className="w-full max-w-2xl rounded-2xl bg-white p-5 shadow-2xl dark:bg-slate-900">
            <div className="mb-3 flex items-center justify-between">
              <h3 className="font-bold text-slate-900 dark:text-white">Chi tiết phát hiện: {getDiseaseInfo(selected.label).name}</h3>
              <button type="button" onClick={() => setSelected(null)} aria-label="Đóng" className="rounded-lg p-1 text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800">
                <X className="h-5 w-5" />
              </button>
            </div>
            <div className="relative overflow-hidden rounded-xl bg-slate-950">
              <img src={selected.imageUrl} alt="Chi tiết bệnh" className="w-full" />
              {selected.bbox && (
                <div
                  style={{
                    left: `${selected.bbox[0] * 100}%`,
                    top: `${selected.bbox[1] * 100}%`,
                    width: `${(selected.bbox[2] - selected.bbox[0]) * 100}%`,
                    height: `${(selected.bbox[3] - selected.bbox[1]) * 100}%`,
                    borderColor: getDiseaseInfo(selected.label).color,
                  }}
                  className="absolute border-2"
                >
                  <span style={{ backgroundColor: getDiseaseInfo(selected.label).color }} className="absolute -top-6 left-0 whitespace-nowrap px-1.5 py-0.5 text-xs font-bold text-white">
                    {getDiseaseInfo(selected.label).name} {Math.round(selected.confidence * 100)}%
                  </span>
                </div>
              )}
            </div>
            <div className="mt-3 grid grid-cols-2 gap-2 text-xs text-slate-600 dark:text-slate-300 sm:grid-cols-4">
              <div>Thời gian: {formatDateTime(selected.time)}</div>
              <div>Cây: {PLANT_TYPES[selected.plant]?.name}</div>
              <div>Tin cậy: {Math.round(selected.confidence * 100)}%</div>
              <div>Mật độ: {getDensityLabel(selected.density)}</div>
            </div>
          </div>
        </div>
      )}

      <ConfirmDialog
        open={Boolean(deleteTarget)}
        danger
        title="Xác nhận xóa bản ghi"
        message="Bạn có chắc chắn muốn xóa bản ghi nhận diện này khỏi lịch sử?"
        confirmText="Xóa"
        onConfirm={handleConfirmDelete}
        onCancel={() => setDeleteTarget(null)}
      />
    </div>
  );
}
