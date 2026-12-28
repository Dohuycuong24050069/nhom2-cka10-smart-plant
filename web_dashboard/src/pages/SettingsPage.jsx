// src/pages/SettingsPage.jsx
import { useEffect, useState } from 'react';
import { FlaskConical, Pencil, Save, Trash2, UserPlus, X } from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { useTelemetry } from '../context/TelemetryContext';
import { useTheme } from '../context/ThemeContext';
import { useToast } from '../context/ToastContext';
import { api } from '../services/api';

export function SettingsPage() {
  const { canEditSettings, canManageUsers, user: currentUser } = useAuth();
  const { settings, setSettings } = useTelemetry();
  const { dark, toggleTheme } = useTheme();
  const { addToast } = useToast();

  const [form, setForm] = useState(settings);
  const [saving, setSaving] = useState(false);
  const [users, setUsers] = useState([]);
  const [usersError, setUsersError] = useState('');
  const [newUser, setNewUser] = useState({ username: '', password: '', name: '', email: '', role: 'viewer' });
  const [editingUser, setEditingUser] = useState(null);

  const [pestCfg, setPestCfg] = useState({
    auto_spray_enabled: true,
    spray_target: 'AUTO_BY_CLASS',
    spray_pwm: 220,
    spray_duration_sec: 5,
    cooldown_sec: 15,
    alarm_on_high_pest: true,
  });
  const [savingPest, setSavingPest] = useState(false);

  const [alertCfg, setAlertCfg] = useState({
    enabled: true,
    zone_name: 'Vườn Cây Ớt - Khu A',
    camera_name: 'Camera 01',
    confirm_delay_sec: 8,
    level2_delay_sec: 180,
    level3_delay_sec: 120,
    repeat_interval_sec: 600,
    clear_reset_sec: 150,
    default_ack_snooze_min: 3,
    security_phone: '0900000000',
  });
  const [savingAlertCfg, setSavingAlertCfg] = useState(false);

  useEffect(() => { setForm(settings); }, [settings]);
  useEffect(() => {
    api.getPestConfig().then((cfg) => { if (cfg) setPestCfg((prev) => ({ ...prev, ...cfg })); }).catch(() => {});
    api.getAlertsConfig().then((cfg) => { if (cfg) setAlertCfg((prev) => ({ ...prev, ...cfg })); }).catch(() => {});
  }, []);
  useEffect(() => {
    if (canManageUsers) {
      setUsersError('');
      api
        .getUsers()
        .then(setUsers)
        .catch((err) => {
          setUsersError(err.response?.data?.detail || err.message || 'Không thể tải danh sách tài khoản.');
        });
    }
  }, [canManageUsers]);

  const handleSaveSettings = async (e) => {
    e.preventDefault();
    setSaving(true);
    try {
      const updated = await api.updateSettings({
        soilMinThreshold: Number(form.soilMinThreshold),
        humidityMaxThreshold: Number(form.humidityMaxThreshold),
        aiConfidenceThreshold: Number(form.aiConfidenceThreshold),
        maxSpraySeconds: Number(form.maxSpraySeconds),
        cooldownSeconds: Number(form.cooldownSeconds),
      });
      setSettings(updated);
      addToast({ title: 'Đã lưu cài đặt', message: 'Các ngưỡng tự động đã được cập nhật.', level: 'success' });
    } catch (err) {
      addToast({ title: 'Lỗi', message: err.message, level: 'danger' });
    } finally {
      setSaving(false);
    }
  };

  const handleSavePestConfig = async (e) => {
    e.preventDefault();
    setSavingPest(true);
    try {
      await api.updatePestConfig({
        auto_spray_enabled: Boolean(pestCfg.auto_spray_enabled),
        spray_target: pestCfg.spray_target,
        spray_pwm: Number(pestCfg.spray_pwm),
        spray_duration_sec: Number(pestCfg.spray_duration_sec),
        cooldown_sec: Number(pestCfg.cooldown_sec),
        alarm_on_high_pest: Boolean(pestCfg.alarm_on_high_pest),
      });
      addToast({ title: 'Đã lưu cấu hình AI', message: 'Cập nhật /api/ai/pest-config thành công.', level: 'success' });
    } catch (err) {
      addToast({ title: 'Lỗi lưu cấu hình AI', message: err.response?.data?.detail || err.message, level: 'danger' });
    } finally {
      setSavingPest(false);
    }
  };

  const handleTestPestSpray = async () => {
    try {
      await api.testPestSpray();
      addToast({ title: 'Đã kích hoạt phun thử', message: `Tự động ngắt sau ${pestCfg.spray_duration_sec}s.`, level: 'info' });
    } catch (err) {
      addToast({ title: 'Lỗi phun thử', message: err.response?.data?.detail || err.message, level: 'danger' });
    }
  };

  const handleSaveAlertConfig = async (e) => {
    e.preventDefault();
    setSavingAlertCfg(true);
    try {
      await api.updateAlertsConfig({
        enabled: Boolean(alertCfg.enabled),
        zone_name: alertCfg.zone_name,
        camera_name: alertCfg.camera_name,
        confirm_delay_sec: Number(alertCfg.confirm_delay_sec),
        level2_delay_sec: Number(alertCfg.level2_delay_sec),
        level3_delay_sec: Number(alertCfg.level3_delay_sec),
        repeat_interval_sec: Number(alertCfg.repeat_interval_sec),
        clear_reset_sec: Number(alertCfg.clear_reset_sec),
        default_ack_snooze_min: Number(alertCfg.default_ack_snooze_min),
        security_phone: alertCfg.security_phone,
      });
      addToast({ title: 'Đã lưu cấu hình cảnh báo', message: 'Cập nhật /api/alerts/config thành công.', level: 'success' });
    } catch (err) {
      addToast({ title: 'Lỗi lưu cấu hình cảnh báo', message: err.response?.data?.detail || err.message, level: 'danger' });
    } finally {
      setSavingAlertCfg(false);
    }
  };

  const handleAddUser = async (e) => {
    e.preventDefault();
    if (!newUser.username || !newUser.name) return;
    try {
      const created = await api.addUser(newUser);
      setUsers((prev) => [...prev, created]);
      setNewUser({ username: '', password: '', name: '', email: '', role: 'viewer' });
      addToast({ title: 'Đã thêm tài khoản', message: created.username, level: 'success' });
    } catch (err) {
      addToast({ title: 'Lỗi', message: err.message, level: 'danger' });
    }
  };

  const handleDeleteUser = async (id) => {
    await api.deleteUser(id);
    setUsers((prev) => prev.filter((u) => u.id !== id));
    addToast({ title: 'Đã xóa người dùng', message: 'Tài khoản đã được gỡ bỏ.', level: 'info' });
  };

  const handleUpdateUser = async (e) => {
    e.preventDefault();
    if (!editingUser) return;
    try {
      const updated = await api.updateUser(editingUser.id, {
        name: editingUser.name,
        role: editingUser.role,
      });
      setUsers((prev) => prev.map((u) => (u.id === updated.id ? updated : u)));
      setEditingUser(null);
      addToast({ title: 'Đã cập nhật tài khoản', message: updated.username, level: 'success' });
    } catch (err) {
      addToast({ title: 'Lỗi', message: err.message, level: 'danger' });
    }
  };

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-xl font-bold text-slate-900 dark:text-white">Cài đặt hệ thống</h1>
        <p className="text-xs text-slate-500 dark:text-slate-400">Cấu hình ngưỡng tự động, an toàn phun thuốc, giao diện và phân quyền người dùng.</p>
      </div>

      <form onSubmit={handleSaveSettings} className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm dark:border-slate-800 dark:bg-slate-900">
        <h2 className="mb-4 text-base font-semibold text-slate-900 dark:text-white">Ngưỡng vận hành AUTO & An toàn</h2>

        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
          <div>
            <label className="mb-1 block text-xs font-medium text-slate-600 dark:text-slate-300">Ngưỡng độ ẩm đất tưới Bơm 1 (%)</label>
            <input type="number" min={10} max={80} disabled={!canEditSettings} value={form.soilMinThreshold} onChange={(e) => setForm({ ...form, soilMinThreshold: e.target.value })} className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-800 dark:text-white" />
          </div>
          <div>
            <label className="mb-1 block text-xs font-medium text-slate-600 dark:text-slate-300">Ngưỡng độ ẩm không khí bật Quạt (%)</label>
            <input type="number" min={50} max={95} disabled={!canEditSettings} value={form.humidityMaxThreshold} onChange={(e) => setForm({ ...form, humidityMaxThreshold: e.target.value })} className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-800 dark:text-white" />
          </div>
          <div>
            <label className="mb-1 block text-xs font-medium text-slate-600 dark:text-slate-300">Ngưỡng tin cậy AI YOLOv11 (0.5 - 0.99)</label>
            <input type="number" step="0.01" min={0.5} max={0.99} disabled={!canEditSettings} value={form.aiConfidenceThreshold} onChange={(e) => setForm({ ...form, aiConfidenceThreshold: e.target.value })} className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-800 dark:text-white" />
          </div>
          <div>
            <label className="mb-1 block text-xs font-medium text-slate-600 dark:text-slate-300">Thời gian phun tối đa (giây)</label>
            <input type="number" min={3} max={60} disabled={!canEditSettings} value={form.maxSpraySeconds} onChange={(e) => setForm({ ...form, maxSpraySeconds: e.target.value })} className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-800 dark:text-white" />
          </div>
          <div>
            <label className="mb-1 block text-xs font-medium text-slate-600 dark:text-slate-300">Thời gian nghỉ giữa 2 lần phun - Cooldown (giây)</label>
            <input type="number" min={5} max={300} disabled={!canEditSettings} value={form.cooldownSeconds} onChange={(e) => setForm({ ...form, cooldownSeconds: e.target.value })} className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-800 dark:text-white" />
          </div>
        </div>

        <div className="mt-5 flex items-center justify-between">
          <button type="button" onClick={toggleTheme} className="rounded-xl border border-slate-200 px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-100 dark:border-slate-700 dark:text-slate-200 dark:hover:bg-slate-800">
            Giao diện hiện tại: {dark ? 'Tối (Dark)' : 'Sáng (Light)'}
          </button>

          {canEditSettings && (
            <button type="submit" disabled={saving} className="inline-flex items-center gap-2 rounded-xl bg-agri-600 px-5 py-2 text-sm font-semibold text-white hover:bg-agri-700 disabled:opacity-60">
              <Save className="h-4 w-4" />
              {saving ? 'Đang lưu...' : 'Lưu cài đặt'}
            </button>
          )}
        </div>
      </form>

      {/* Cấu hình AI tự động phun thuốc sâu bệnh (/api/ai/pest-config) */}
      <form onSubmit={handleSavePestConfig} className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm dark:border-slate-800 dark:bg-slate-900">
        <h2 className="mb-1 text-base font-semibold text-slate-900 dark:text-white">
          Cấu hình AI YOLOv11n tự động phun thuốc (/api/ai/pest-config)
        </h2>
        <p className="mb-4 text-xs text-slate-500 dark:text-slate-400">
          Xử lý tự động khi mô hình best (6).pt phát hiện sâu bọ (ladybug) hoặc lá ớt bệnh (laotbenh) — không dùng Bơm 1 tưới nước.
        </p>

        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
          <div>
            <label className="mb-1 block text-xs font-medium text-slate-600 dark:text-slate-300">Bơm phun mục tiêu</label>
            <select
              value={pestCfg.spray_target}
              onChange={(e) => setPestCfg({ ...pestCfg, spray_target: e.target.value })}
              className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-800 dark:text-white"
            >
              <option value="AUTO_BY_CLASS">Tự chọn bơm theo lớp bệnh/sâu (AUTO_BY_CLASS)</option>
              <option value="PUMP2">Bơm 2 - Thuốc sinh học Cây Ớt (PUMP2)</option>
              <option value="BY_LEVEL">Theo cấp độ mật độ (BY_LEVEL)</option>
            </select>
          </div>

          <div>
            <label className="mb-1 block text-xs font-medium text-slate-600 dark:text-slate-300">Công suất phun PWM (80 - 255)</label>
            <input
              type="number"
              min={80}
              max={255}
              value={pestCfg.spray_pwm}
              onChange={(e) => setPestCfg({ ...pestCfg, spray_pwm: e.target.value })}
              className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-800 dark:text-white"
            />
          </div>

          <div>
            <label className="mb-1 block text-xs font-medium text-slate-600 dark:text-slate-300">Thời lượng phun (1 - 60 giây)</label>
            <input
              type="number"
              min={1}
              max={60}
              value={pestCfg.spray_duration_sec}
              onChange={(e) => setPestCfg({ ...pestCfg, spray_duration_sec: e.target.value })}
              className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-800 dark:text-white"
            />
          </div>

          <div>
            <label className="mb-1 block text-xs font-medium text-slate-600 dark:text-slate-300">Nghỉ giữa 2 lần phun - Cooldown (3 - 300s)</label>
            <input
              type="number"
              min={3}
              max={300}
              value={pestCfg.cooldown_sec}
              onChange={(e) => setPestCfg({ ...pestCfg, cooldown_sec: e.target.value })}
              className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-800 dark:text-white"
            />
          </div>

          <label className="flex items-center gap-2.5 pt-5 text-sm font-medium text-slate-700 dark:text-slate-200">
            <input
              type="checkbox"
              checked={Boolean(pestCfg.auto_spray_enabled)}
              onChange={(e) => setPestCfg({ ...pestCfg, auto_spray_enabled: e.target.checked })}
              className="h-4 w-4 rounded accent-agri-600"
            />
            Bật tự động phun thuốc khi thấy sâu/bệnh
          </label>

          <label className="flex items-center gap-2.5 pt-5 text-sm font-medium text-slate-700 dark:text-slate-200">
            <input
              type="checkbox"
              checked={Boolean(pestCfg.alarm_on_high_pest)}
              onChange={(e) => setPestCfg({ ...pestCfg, alarm_on_high_pest: e.target.checked })}
              className="h-4 w-4 rounded accent-agri-600"
            />
            Bật còi báo động khi mật độ sâu bệnh cao
          </label>
        </div>

        <div className="mt-5 flex flex-wrap items-center justify-end gap-3">
          <button
            type="button"
            onClick={handleTestPestSpray}
            className="inline-flex items-center gap-2 rounded-xl border border-amber-300 bg-amber-50 px-4 py-2 text-sm font-semibold text-amber-800 hover:bg-amber-100 dark:border-amber-700 dark:bg-amber-950/40 dark:text-amber-300"
          >
            <FlaskConical className="h-4 w-4" />
            Phun thuốc thử ngay
          </button>

          <button
            type="submit"
            disabled={savingPest}
            className="inline-flex items-center gap-2 rounded-xl bg-agri-600 px-5 py-2 text-sm font-semibold text-white hover:bg-agri-700 disabled:opacity-60"
          >
            <Save className="h-4 w-4" />
            {savingPest ? 'Đang lưu...' : 'Lưu cấu hình AI'}
          </button>
        </div>
      </form>

      {/* Cấu hình Cảnh báo leo thang & Cooldown (/api/alerts/config) */}
      <form onSubmit={handleSaveAlertConfig} className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm dark:border-slate-800 dark:bg-slate-900">
        <h2 className="mb-1 text-base font-semibold text-slate-900 dark:text-white">
          Cấu hình Cảnh báo leo thang &amp; Cooldown (/api/alerts/config)
        </h2>
        <p className="mb-4 text-xs text-slate-500 dark:text-slate-400">
          Chống báo giả (5–10s), nhắc lại 0p → 3p → 5p → 10p và Cooldown reset 2–3 phút.
        </p>

        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
          <div>
            <label className="mb-1 block text-xs font-medium text-slate-600 dark:text-slate-300">Tên khu vực</label>
            <input type="text" value={alertCfg.zone_name} onChange={(e) => setAlertCfg({ ...alertCfg, zone_name: e.target.value })} className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-800 dark:text-white" />
          </div>
          <div>
            <label className="mb-1 block text-xs font-medium text-slate-600 dark:text-slate-300">Tên Camera</label>
            <input type="text" value={alertCfg.camera_name} onChange={(e) => setAlertCfg({ ...alertCfg, camera_name: e.target.value })} className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-800 dark:text-white" />
          </div>
          <div>
            <label className="mb-1 block text-xs font-medium text-slate-600 dark:text-slate-300">SĐT bảo vệ khẩn cấp</label>
            <input type="text" value={alertCfg.security_phone} onChange={(e) => setAlertCfg({ ...alertCfg, security_phone: e.target.value })} className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-800 dark:text-white" />
          </div>
          <div>
            <label className="mb-1 block text-xs font-medium text-slate-600 dark:text-slate-300">Độ trễ xác nhận chống báo giả (giây)</label>
            <input type="number" min={1} max={60} value={alertCfg.confirm_delay_sec} onChange={(e) => setAlertCfg({ ...alertCfg, confirm_delay_sec: e.target.value })} className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-800 dark:text-white" />
          </div>
          <div>
            <label className="mb-1 block text-xs font-medium text-slate-600 dark:text-slate-300">Nhắc Lần 2 sau (giây, mặc định 180s = 3p)</label>
            <input type="number" min={10} value={alertCfg.level2_delay_sec} onChange={(e) => setAlertCfg({ ...alertCfg, level2_delay_sec: e.target.value })} className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-800 dark:text-white" />
          </div>
          <div>
            <label className="mb-1 block text-xs font-medium text-slate-600 dark:text-slate-300">Nhắc Lần 3 sau Lần 2 (giây, mặc định 120s = tổng 5p)</label>
            <input type="number" min={10} value={alertCfg.level3_delay_sec} onChange={(e) => setAlertCfg({ ...alertCfg, level3_delay_sec: e.target.value })} className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-800 dark:text-white" />
          </div>
          <div>
            <label className="mb-1 block text-xs font-medium text-slate-600 dark:text-slate-300">Chu kỳ nhắc Lần 4+ (giây, mặc định 600s = 10p)</label>
            <input type="number" min={30} value={alertCfg.repeat_interval_sec} onChange={(e) => setAlertCfg({ ...alertCfg, repeat_interval_sec: e.target.value })} className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-800 dark:text-white" />
          </div>
          <div>
            <label className="mb-1 block text-xs font-medium text-slate-600 dark:text-slate-300">Cooldown reset khi trống hẳn (giây, 120–180s)</label>
            <input type="number" min={10} value={alertCfg.clear_reset_sec} onChange={(e) => setAlertCfg({ ...alertCfg, clear_reset_sec: e.target.value })} className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-800 dark:text-white" />
          </div>
          <div>
            <label className="mb-1 block text-xs font-medium text-slate-600 dark:text-slate-300">Tạm dừng khi bấm Đã tiếp nhận (phút, mặc định 3p)</label>
            <input type="number" min={1} max={120} value={alertCfg.default_ack_snooze_min} onChange={(e) => setAlertCfg({ ...alertCfg, default_ack_snooze_min: e.target.value })} className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-800 dark:text-white" />
          </div>
          <label className="flex items-center gap-2.5 pt-2 text-sm font-medium text-slate-700 dark:text-slate-200">
            <input type="checkbox" checked={Boolean(alertCfg.enabled)} onChange={(e) => setAlertCfg({ ...alertCfg, enabled: e.target.checked })} className="h-4 w-4 rounded accent-agri-600" />
            Bật hệ thống cảnh báo leo thang
          </label>
        </div>

        <div className="mt-5 flex justify-end">
          <button type="submit" disabled={savingAlertCfg} className="inline-flex items-center gap-2 rounded-xl bg-agri-600 px-5 py-2 text-sm font-semibold text-white hover:bg-agri-700 disabled:opacity-60">
            <Save className="h-4 w-4" />
            {savingAlertCfg ? 'Đang lưu...' : 'Lưu cấu hình cảnh báo'}
          </button>
        </div>
      </form>

      {canManageUsers && (
        <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm dark:border-slate-800 dark:bg-slate-900">
          <h2 className="mb-4 text-base font-semibold text-slate-900 dark:text-white">Quản lý tài khoản (Chỉ Admin)</h2>

          <form onSubmit={handleAddUser} className="mb-4 grid grid-cols-1 gap-3 sm:grid-cols-6">
            <input type="text" required placeholder="Tên đăng nhập" value={newUser.username} onChange={(e) => setNewUser({ ...newUser, username: e.target.value })} className="rounded-xl border border-slate-200 px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-800 dark:text-white" />
            <input type="password" required minLength={6} placeholder="Mật khẩu (>=6 ký tự)" value={newUser.password} onChange={(e) => setNewUser({ ...newUser, password: e.target.value })} className="rounded-xl border border-slate-200 px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-800 dark:text-white" />
            <input type="text" required placeholder="Họ và tên" value={newUser.name} onChange={(e) => setNewUser({ ...newUser, name: e.target.value })} className="rounded-xl border border-slate-200 px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-800 dark:text-white" />
            <input type="email" required placeholder="Email" value={newUser.email} onChange={(e) => setNewUser({ ...newUser, email: e.target.value })} className="rounded-xl border border-slate-200 px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-800 dark:text-white" />
            <select value={newUser.role} onChange={(e) => setNewUser({ ...newUser, role: e.target.value })} className="rounded-xl border border-slate-200 px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-800 dark:text-white">
              <option value="viewer">Người xem (VIEWER)</option>
              <option value="operator">Người vận hành (USER)</option>
              <option value="admin">Quản trị viên (ADMIN)</option>
            </select>
            <button type="submit" className="inline-flex items-center justify-center gap-2 rounded-xl bg-agri-600 px-4 py-2 text-sm font-semibold text-white hover:bg-agri-700">
              <UserPlus className="h-4 w-4" />
              Thêm tài khoản
            </button>
          </form>

          {usersError && (
            <p className="mb-3 rounded-xl bg-red-50 px-3 py-2 text-xs text-red-600 dark:bg-red-950/40 dark:text-red-400">
              {usersError}
            </p>
          )}

          <div className="divide-y divide-slate-100 dark:divide-slate-800">
            {users.map((u) => (
              <div key={u.id} className="flex items-center justify-between py-2.5 text-sm">
                <div>
                  <span className="font-semibold text-slate-900 dark:text-white">{u.name}</span>{' '}
                  <span className="text-xs text-slate-500">(@{u.username} • {u.role})</span>
                </div>
                <div className="flex items-center gap-1">
                  <button
                    type="button"
                    onClick={() => setEditingUser({ ...u })}
                    aria-label={`Sửa ${u.username}`}
                    className="rounded-lg p-1.5 text-sky-600 hover:bg-sky-50 dark:text-sky-400 dark:hover:bg-sky-950/30"
                  >
                    <Pencil className="h-4 w-4" />
                  </button>
                  {u.id !== currentUser?.id && (
                    <button type="button" onClick={() => handleDeleteUser(u.id)} aria-label={`Xóa ${u.username}`} className="rounded-lg p-1.5 text-red-500 hover:bg-red-50 dark:hover:bg-red-950/30">
                      <Trash2 className="h-4 w-4" />
                    </button>
                  )}
                </div>
              </div>
            ))}
          </div>

          {editingUser && (
            <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4 backdrop-blur-sm" role="dialog" aria-modal="true">
              <form onSubmit={handleUpdateUser} className="w-full max-w-md rounded-2xl border border-slate-200 bg-white p-6 shadow-xl dark:border-slate-700 dark:bg-slate-900">
                <div className="mb-4 flex items-center justify-between">
                  <h3 className="text-base font-bold text-slate-900 dark:text-white">
                    Sửa tài khoản @{editingUser.username}
                  </h3>
                  <button type="button" onClick={() => setEditingUser(null)} aria-label="Đóng" className="rounded-lg p-1 text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800">
                    <X className="h-4 w-4" />
                  </button>
                </div>
                <div className="space-y-3">
                  <div>
                    <label className="mb-1 block text-xs font-medium text-slate-600 dark:text-slate-300">Họ và tên</label>
                    <input type="text" required value={editingUser.name} onChange={(e) => setEditingUser({ ...editingUser, name: e.target.value })} className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-800 dark:text-white" />
                  </div>
                  <div>
                    <label className="mb-1 block text-xs font-medium text-slate-600 dark:text-slate-300">Vai trò</label>
                    <select value={editingUser.role} onChange={(e) => setEditingUser({ ...editingUser, role: e.target.value })} className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-800 dark:text-white">
                      <option value="viewer">Người xem (Viewer)</option>
                      <option value="operator">Vận hành (Operator)</option>
                      <option value="admin">Quản trị (Admin)</option>
                    </select>
                  </div>
                </div>
                <div className="mt-5 flex justify-end gap-2">
                  <button type="button" onClick={() => setEditingUser(null)} className="rounded-xl border border-slate-300 px-4 py-2 text-sm font-medium text-slate-700 dark:border-slate-700 dark:text-slate-200">Hủy</button>
                  <button type="submit" className="rounded-xl bg-agri-600 px-4 py-2 text-sm font-semibold text-white hover:bg-agri-700">Lưu thay đổi</button>
                </div>
              </form>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
