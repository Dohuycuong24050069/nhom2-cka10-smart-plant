// src/components/Layout.jsx
import { useState } from 'react';
import { NavLink, Outlet, useNavigate } from 'react-router-dom';
import {
  Activity,
  Bell,
  ChevronLeft,
  ChevronRight,
  Droplets,
  FileSpreadsheet,
  FlaskConical,
  LayoutDashboard,
  LogOut,
  Menu,
  Moon,
  Settings,
  Sprout,
  Sun,
  Volume2,
  VolumeX,
  Wifi,
  WifiOff,
  X,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { useTheme } from '../context/ThemeContext';
import { useTelemetry } from '../context/TelemetryContext';
import { useToast } from '../context/ToastContext';
import { EmergencyButton } from './EmergencyButton';
import { api, USE_MOCK } from '../services/api';
import { mockEngine } from '../mock/mockEngine';
import { PLANT_TYPES } from '../utils/constants';
import chiliGardenBg from '../assets/chili-garden-bg.jpg';

const NAV_ITEMS = [
  { to: '/', label: 'Tổng quan', icon: LayoutDashboard, roles: ['admin', 'operator', 'viewer'] },
  { to: '/alerts', label: 'Cảnh báo & Thu hoạch', icon: Bell, roles: ['admin', 'operator', 'viewer'] },
  { to: '/spray-logs', label: 'Lịch sử phun', icon: Droplets, roles: ['admin', 'operator', 'viewer'] },
  { to: '/sensors', label: 'Cảm biến', icon: Activity, roles: ['admin', 'operator', 'viewer'] },
  { to: '/reports', label: 'Báo cáo', icon: FileSpreadsheet, roles: ['admin', 'operator', 'viewer'] },
  { to: '/settings', label: 'Cài đặt', icon: Settings, roles: ['admin'] },
];

export function Layout() {
  const { user, roleLabel, canControl, logout } = useAuth();
  const { dark, toggleTheme } = useTheme();
  const { current, connectionStatus, isConnected } = useTelemetry();
  const { soundEnabled, toggleSound, addToast } = useToast();
  const navigate = useNavigate();

  const [collapsed, setCollapsed] = useState(false);
  const [mobileOpen, setMobileOpen] = useState(false);
  const [demoOpen, setDemoOpen] = useState(false);

  const handleEstop = async () => {
    try {
      await api.controlAllOff({ estop: true });
      addToast({ title: 'DỪNG KHẨN CẤP', message: 'Đã ngắt toàn bộ bơm và quạt.', level: 'danger' });
    } catch (e) {
      addToast({ title: 'Lỗi', message: e.message, level: 'danger' });
    }
  };

  const handleReleaseEstop = async () => {
    try {
      await api.controlAllOff({ estop: false });
      addToast({ title: 'Đã giải phóng E-STOP', message: 'Hệ thống đã sẵn sàng điều khiển trở lại.', level: 'success' });
    } catch (e) {
      addToast({ title: 'Lỗi', message: e.message, level: 'danger' });
    }
  };

  const statusBadge = {
    connected: { text: 'Đã kết nối', cls: 'bg-agri-100 text-agri-800 dark:bg-agri-900/50 dark:text-agri-300', icon: <Wifi className="h-3.5 w-3.5" /> },
    connecting: { text: 'Đang kết nối...', cls: 'bg-amber-100 text-amber-800 dark:bg-amber-900/50 dark:text-amber-300', icon: <Wifi className="h-3.5 w-3.5 animate-pulse" /> },
    disconnected: { text: 'Mất kết nối', cls: 'bg-red-100 text-red-800 dark:bg-red-900/50 dark:text-red-300', icon: <WifiOff className="h-3.5 w-3.5" /> },
  }[connectionStatus];

  const SidebarContent = (
    <div className="flex h-full flex-col justify-between">
      <div className="min-h-0 flex-1 overflow-y-auto">
        <div className="flex h-16 items-center justify-between border-b border-slate-200 px-4 dark:border-slate-800">
          <div className="flex items-center gap-2.5 overflow-hidden">
            <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-agri-600 text-white shadow-sm">
              <Sprout className="h-5 w-5" />
            </div>
            {!collapsed && (
              <div className="truncate">
                <p className="text-sm font-bold text-slate-900 dark:text-white">AgriSmart</p>
                <p className="text-[11px] text-slate-500 dark:text-slate-400">Nhóm 2</p>
              </div>
            )}
          </div>
          <button
            type="button"
            onClick={() => setCollapsed((c) => !c)}
            aria-label={collapsed ? 'Mở rộng thanh bên' : 'Thu gọn thanh bên'}
            className="hidden rounded-lg p-1.5 text-slate-400 hover:bg-slate-100 lg:block dark:hover:bg-slate-800"
          >
            {collapsed ? <ChevronRight className="h-4 w-4" /> : <ChevronLeft className="h-4 w-4" />}
          </button>
        </div>

        <nav className="mt-4 space-y-1 px-2.5" aria-label="Menu chính">
          {NAV_ITEMS.filter((item) => !user?.role || item.roles.includes(user.role)).map((item) => {
            const Icon = item.icon;
            return (
              <NavLink
                key={item.to}
                to={item.to}
                end={item.to === '/'}
                onClick={() => setMobileOpen(false)}
                className={({ isActive }) =>
                  `flex items-center gap-3 rounded-xl px-3 py-2.5 text-sm font-medium transition ${
                    isActive
                      ? 'bg-agri-600 text-white shadow-sm'
                      : 'text-slate-600 hover:bg-slate-100 dark:text-slate-300 dark:hover:bg-slate-800'
                  }`
                }
              >
                <Icon className="h-5 w-5 shrink-0" aria-hidden="true" />
                {!collapsed && <span className="truncate">{item.label}</span>}
              </NavLink>
            );
          })}
        </nav>
      </div>

      <div className="shrink-0 border-t border-slate-200 p-3 dark:border-slate-800">
        {!collapsed && user && (
          <div className="mb-2 rounded-xl bg-slate-100 px-3 py-2 dark:bg-slate-800/70">
            <p className="truncate text-xs font-semibold text-slate-900 dark:text-white">{user.name}</p>
            <p className="text-[11px] text-slate-500 dark:text-slate-400">{roleLabel}</p>
          </div>
        )}
        <button
          type="button"
          onClick={() => {
            logout();
            navigate('/login');
          }}
          className="flex w-full items-center gap-3 rounded-xl px-3 py-2 text-sm font-medium text-red-600 hover:bg-red-50 dark:text-red-400 dark:hover:bg-red-950/30"
        >
          <LogOut className="h-4 w-4 shrink-0" />
          {!collapsed && <span>Đăng xuất</span>}
        </button>
      </div>
    </div>
  );

  return (
    <div className="relative flex min-h-screen">
      {/* Ảnh nền vườn ớt phủ toàn màn hình thay cho phông đen/xám đơn điệu */}
      <div
        aria-hidden="true"
        className="pointer-events-none fixed inset-0 z-0 bg-cover bg-center bg-no-repeat"
        style={{ backgroundImage: `url(${chiliGardenBg})` }}
      />
      <div
        aria-hidden="true"
        className="pointer-events-none fixed inset-0 z-0 bg-emerald-950/20 dark:bg-slate-950/45"
      />

      <aside className={`sticky top-0 z-20 hidden h-screen shrink-0 border-r border-slate-200/80 bg-white/85 backdrop-blur-md transition-all duration-200 lg:block dark:border-white/15 dark:bg-slate-950/75 ${collapsed ? 'w-20' : 'w-64'}`}>
        {SidebarContent}
      </aside>

      {mobileOpen && (
        <div className="fixed inset-0 z-50 flex lg:hidden">
          <div className="fixed inset-0 bg-black/50" onClick={() => setMobileOpen(false)} />
          <aside className="relative z-10 w-64 bg-white/95 backdrop-blur-md dark:bg-slate-950/90">
            <button type="button" onClick={() => setMobileOpen(false)} aria-label="Đóng menu" className="absolute right-3 top-4 rounded-lg p-1 text-slate-400">
              <X className="h-5 w-5" />
            </button>
            {SidebarContent}
          </aside>
        </div>
      )}

      <div className="relative z-10 flex min-w-0 flex-1 flex-col">
        <header className="sticky top-0 z-30 flex flex-wrap items-center justify-between gap-2 border-b border-slate-200/80 bg-white/85 px-4 py-2.5 backdrop-blur-md dark:border-white/15 dark:bg-slate-950/70">
          <div className="flex items-center gap-2">
            <button type="button" onClick={() => setMobileOpen(true)} aria-label="Mở menu điều hướng" className="rounded-lg p-2 text-slate-600 hover:bg-slate-100 lg:hidden dark:text-slate-300 dark:hover:bg-slate-800">
              <Menu className="h-5 w-5" />
            </button>

            <span className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-xs font-semibold ${statusBadge.cls}`}>
              {statusBadge.icon}
              {statusBadge.text}
            </span>

            <span className="hidden rounded-full bg-slate-100 px-2.5 py-1 text-xs font-medium text-slate-700 sm:inline-flex dark:bg-slate-800 dark:text-slate-200">
              Cây: {PLANT_TYPES[current.plant]?.name || current.plant}
            </span>

            <span className={`hidden rounded-full px-2.5 py-1 text-xs font-semibold sm:inline-flex ${current.mode === 'AUTO' ? 'bg-sky-100 text-sky-800 dark:bg-sky-900/50 dark:text-sky-300' : 'bg-purple-100 text-purple-800 dark:bg-purple-900/50 dark:text-purple-300'}`}>
              {current.mode}
            </span>
          </div>

          <div className="flex items-center gap-2">
            {USE_MOCK && (
              <div className="relative">
                <button
                  type="button"
                  onClick={() => setDemoOpen((o) => !o)}
                  className="inline-flex items-center gap-1.5 rounded-xl border border-amber-300 bg-amber-50 px-3 py-1.5 text-xs font-semibold text-amber-800 hover:bg-amber-100 dark:border-amber-700 dark:bg-amber-950/40 dark:text-amber-300"
                >
                  <FlaskConical className="h-3.5 w-3.5" />
                  <span className="hidden sm:inline">Mô phỏng sự cố</span>
                </button>

                {demoOpen && (
                  <div className="absolute right-0 mt-2 w-64 rounded-2xl border border-slate-200 bg-white p-2 shadow-xl dark:border-slate-700 dark:bg-slate-900">
                    <p className="px-2 py-1 text-[11px] font-semibold uppercase text-slate-400">Kịch bản demo (Mock)</p>
                    <button type="button" onClick={() => { mockEngine.simulateLowSoil(); setDemoOpen(false); }} className="w-full rounded-xl px-3 py-2 text-left text-xs hover:bg-slate-100 dark:hover:bg-slate-800">
                      T02: Đất khô (&lt;35%) → Bơm 1 chạy
                    </button>
                    <button type="button" onClick={() => { mockEngine.triggerDetection('chili', 'than_thu'); setDemoOpen(false); }} className="w-full rounded-xl px-3 py-2 text-left text-xs hover:bg-slate-100 dark:hover:bg-slate-800">
                      T03: Bệnh thán thư ớt → Bơm 2 chạy
                    </button>
                    <button type="button" onClick={() => { mockEngine.toggleConnection(); setDemoOpen(false); }} className="w-full rounded-xl px-3 py-2 text-left text-xs text-red-600 hover:bg-red-50 dark:text-red-400 dark:hover:bg-red-950/30">
                      {isConnected ? 'Ngắt kết nối (Test offline)' : 'Khôi phục kết nối'}
                    </button>
                  </div>
                )}
              </div>
            )}

            <button type="button" onClick={toggleSound} aria-label={soundEnabled ? 'Tắt âm báo' : 'Bật âm báo'} className="rounded-xl border border-slate-200 p-2 text-slate-600 hover:bg-slate-100 dark:border-slate-700 dark:text-slate-300 dark:hover:bg-slate-800">
              {soundEnabled ? <Volume2 className="h-4 w-4" /> : <VolumeX className="h-4 w-4" />}
            </button>

            <button type="button" onClick={toggleTheme} aria-label={dark ? 'Chuyển giao diện sáng' : 'Chuyển giao diện tối'} className="rounded-xl border border-slate-200 p-2 text-slate-600 hover:bg-slate-100 dark:border-slate-700 dark:text-slate-300 dark:hover:bg-slate-800">
              {dark ? <Sun className="h-4 w-4" /> : <Moon className="h-4 w-4" />}
            </button>

            {canControl && (
              <EmergencyButton
                compact
                estop={current.estop}
                disabled={!isConnected}
                onTriggerEstop={handleEstop}
                onReleaseEstop={handleReleaseEstop}
              />
            )}
          </div>
        </header>

        {!isConnected && (
          <div className="bg-red-600 px-4 py-2 text-center text-xs font-semibold text-white">
            Mất kết nối với trạm ESP32-S3 / Server. Toàn bộ nút điều khiển tạm thời bị vô hiệu hóa.
          </div>
        )}
        {current.estop && (
          <div className="bg-amber-500 px-4 py-2 text-center text-xs font-bold text-slate-950">
            CẢNH BÁO: HỆ THỐNG ĐANG Ở TRẠNG THÁI DỪNG KHẨN CẤP (ALL OFF). Nhấn "GIẢI PHÓNG E-STOP" để khôi phục.
          </div>
        )}

        <main className="flex-1 p-4 sm:p-6">
          <Outlet />
        </main>
      </div>
    </div>
  );
}
