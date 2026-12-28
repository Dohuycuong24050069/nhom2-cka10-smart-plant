// src/pages/LoginPage.jsx
import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Lock, Mail, Phone, Sprout, User, UserCheck } from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { api, USE_MOCK } from '../services/api';
import chiliGardenBg from '../assets/chili-garden-bg.jpg';

export function LoginPage() {
  const { login } = useAuth();
  const navigate = useNavigate();

  const [mode, setMode] = useState('login'); // 'login' | 'register'
  const [username, setUsername] = useState(USE_MOCK ? 'nongdan1' : '');
  const [password, setPassword] = useState(USE_MOCK ? '123456' : '');
  const [fullName, setFullName] = useState('');
  const [email, setEmail] = useState('');
  const [phone, setPhone] = useState('');

  const [error, setError] = useState('');
  const [successMsg, setSuccessMsg] = useState('');
  const [loading, setLoading] = useState(false);

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError('');
    setSuccessMsg('');
    setLoading(true);
    try {
      if (mode === 'login') {
        await login(username.trim(), password);
        navigate('/', { replace: true });
      } else {
        const res = await api.register({
          username: username.trim(),
          password,
          full_name: fullName.trim(),
          email: email.trim(),
          phone: phone.trim(),
        });
        setSuccessMsg(res?.message || 'Đăng ký thành công! Vui lòng đăng nhập.');
        setMode('login');
        setPassword('');
      }
    } catch (err) {
      setError(err.message || (mode === 'login' ? 'Đăng nhập thất bại.' : 'Đăng ký thất bại.'));
    } finally {
      setLoading(false);
    }
  };

  const quickFill = (u) => {
    setMode('login');
    setUsername(u);
    setPassword('123456');
    setError('');
    setSuccessMsg('');
  };

  return (
    <div className="relative flex min-h-screen items-center justify-center p-4">
      <div
        aria-hidden="true"
        className="pointer-events-none fixed inset-0 z-0 bg-cover bg-center bg-no-repeat"
        style={{ backgroundImage: `url(${chiliGardenBg})` }}
      />
      <div
        aria-hidden="true"
        className="pointer-events-none fixed inset-0 z-0 bg-emerald-950/35 dark:bg-slate-950/55"
      />
      <div className="relative z-10 w-full max-w-md rounded-3xl border border-slate-200/80 bg-white/90 p-8 shadow-2xl backdrop-blur-md dark:border-white/15 dark:bg-slate-900/80">
        <div className="mb-5 text-center">
          <div className="mx-auto mb-3 flex h-14 w-14 items-center justify-center rounded-2xl bg-agri-600 text-white shadow-lg shadow-agri-600/30">
            <Sprout className="h-8 w-8" />
          </div>
          <h1 className="text-xl font-bold text-slate-900 dark:text-white">AgriSmart</h1>
          <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
            Hệ thống nhận diện bệnh cây & hỗ trợ chăm sóc thông minh (Lớp 27TH02 - Nhóm 2)
          </p>
        </div>

        {/* Chuyển tab Đăng nhập / Đăng ký */}
        <div className="mb-5 grid grid-cols-2 rounded-xl bg-slate-100 p-1 dark:bg-slate-800">
          <button
            type="button"
            onClick={() => { setMode('login'); setError(''); setSuccessMsg(''); }}
            className={`rounded-lg py-2 text-xs font-semibold transition ${
              mode === 'login'
                ? 'bg-white text-agri-700 shadow-sm dark:bg-slate-900 dark:text-agri-400'
                : 'text-slate-600 dark:text-slate-400'
            }`}
          >
            Đăng nhập
          </button>
          <button
            type="button"
            onClick={() => { setMode('register'); setError(''); setSuccessMsg(''); setUsername(''); setPassword(''); }}
            className={`rounded-lg py-2 text-xs font-semibold transition ${
              mode === 'register'
                ? 'bg-white text-agri-700 shadow-sm dark:bg-slate-900 dark:text-agri-400'
                : 'text-slate-600 dark:text-slate-400'
            }`}
          >
            Đăng ký
          </button>
        </div>

        <form onSubmit={handleSubmit} className="space-y-3.5">
          <div>
            <label className="mb-1 block text-xs font-semibold text-slate-700 dark:text-slate-300">
              Tên đăng nhập
            </label>
            <div className="relative">
              <User className="absolute left-3 top-2.5 h-4 w-4 text-slate-400" />
              <input
                type="text"
                value={username}
                onChange={(e) => setUsername(e.target.value)}
                required
                placeholder="vd: nongdan1 / nguoivanhanh / nguoixem"
                className="w-full rounded-xl border border-slate-300 bg-white py-2 pl-9 pr-3 text-sm outline-none focus:border-agri-500 focus:ring-2 focus:ring-agri-500/20 dark:border-slate-700 dark:bg-slate-800 dark:text-white"
              />
            </div>
          </div>

          <div>
            <label className="mb-1 block text-xs font-semibold text-slate-700 dark:text-slate-300">
              Mật khẩu {mode === 'register' && <span className="font-normal text-slate-400">(tối thiểu 6 ký tự)</span>}
            </label>
            <div className="relative">
              <Lock className="absolute left-3 top-2.5 h-4 w-4 text-slate-400" />
              <input
                type="password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                required
                minLength={mode === 'register' ? 6 : 1}
                placeholder="••••••"
                className="w-full rounded-xl border border-slate-300 bg-white py-2 pl-9 pr-3 text-sm outline-none focus:border-agri-500 focus:ring-2 focus:ring-agri-500/20 dark:border-slate-700 dark:bg-slate-800 dark:text-white"
              />
            </div>
          </div>

          {mode === 'register' && (
            <>
              <div>
                <label className="mb-1 block text-xs font-semibold text-slate-700 dark:text-slate-300">
                  Họ và tên
                </label>
                <div className="relative">
                  <UserCheck className="absolute left-3 top-2.5 h-4 w-4 text-slate-400" />
                  <input
                    type="text"
                    value={fullName}
                    onChange={(e) => setFullName(e.target.value)}
                    required
                    placeholder="Nguyễn Văn A"
                    className="w-full rounded-xl border border-slate-300 bg-white py-2 pl-9 pr-3 text-sm outline-none focus:border-agri-500 focus:ring-2 focus:ring-agri-500/20 dark:border-slate-700 dark:bg-slate-800 dark:text-white"
                  />
                </div>
              </div>

              <div>
                <label className="mb-1 block text-xs font-semibold text-slate-700 dark:text-slate-300">
                  Email
                </label>
                <div className="relative">
                  <Mail className="absolute left-3 top-2.5 h-4 w-4 text-slate-400" />
                  <input
                    type="email"
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    required
                    placeholder="nongdan1@gmail.com"
                    className="w-full rounded-xl border border-slate-300 bg-white py-2 pl-9 pr-3 text-sm outline-none focus:border-agri-500 focus:ring-2 focus:ring-agri-500/20 dark:border-slate-700 dark:bg-slate-800 dark:text-white"
                  />
                </div>
              </div>

              <div>
                <label className="mb-1 block text-xs font-semibold text-slate-700 dark:text-slate-300">
                  Số điện thoại
                </label>
                <div className="relative">
                  <Phone className="absolute left-3 top-2.5 h-4 w-4 text-slate-400" />
                  <input
                    type="tel"
                    value={phone}
                    onChange={(e) => setPhone(e.target.value)}
                    required
                    placeholder="0901234567"
                    className="w-full rounded-xl border border-slate-300 bg-white py-2 pl-9 pr-3 text-sm outline-none focus:border-agri-500 focus:ring-2 focus:ring-agri-500/20 dark:border-slate-700 dark:bg-slate-800 dark:text-white"
                  />
                </div>
              </div>
            </>
          )}

          {error && (
            <p className="rounded-xl bg-red-50 px-3 py-2 text-xs font-medium text-red-600 dark:bg-red-950/40 dark:text-red-400">
              {error}
            </p>
          )}
          {successMsg && (
            <p className="rounded-xl bg-agri-50 px-3 py-2 text-xs font-medium text-agri-700 dark:bg-agri-950/40 dark:text-agri-300">
              {successMsg}
            </p>
          )}

          <button
            type="submit"
            disabled={loading}
            className="w-full rounded-xl bg-agri-600 py-2.5 text-sm font-semibold text-white shadow-md shadow-agri-600/25 transition hover:bg-agri-700 disabled:opacity-60"
          >
            {loading
              ? 'Đang xử lý...'
              : mode === 'login'
                ? 'Đăng nhập'
                : 'Đăng ký tài khoản'}
          </button>
        </form>

        {USE_MOCK && mode === 'login' && (
          <div className="mt-6 border-t border-slate-200 pt-4 dark:border-slate-800">
            <p className="mb-2 text-center text-xs font-medium text-slate-500 dark:text-slate-400">
              Tài khoản demo nhanh (mật khẩu: 123456)
            </p>
            <div className="grid grid-cols-3 gap-2">
              {[
                { id: 'nongdan1', label: 'Quản trị' },
                { id: 'nguoivanhanh', label: 'Vận hành' },
                { id: 'nguoixem', label: 'Người xem' },
              ].map((acc) => (
                <button
                  key={acc.id}
                  type="button"
                  onClick={() => quickFill(acc.id)}
                  className="rounded-xl border border-slate-200 py-1.5 text-xs font-medium text-slate-700 hover:bg-agri-50 dark:border-slate-700 dark:text-slate-300 dark:hover:bg-slate-800"
                >
                  {acc.label}
                </button>
              ))}
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
