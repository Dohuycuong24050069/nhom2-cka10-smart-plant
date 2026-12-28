// src/pages/NotFoundPage.jsx
import { Link } from 'react-router-dom';
import { Home } from 'lucide-react';

export function NotFoundPage() {
  return (
    <div className="flex min-h-[70vh] flex-col items-center justify-center text-center">
      <p className="text-6xl font-black text-agri-600">404</p>
      <h1 className="mt-2 text-xl font-bold text-slate-900 dark:text-white">Không tìm thấy trang</h1>
      <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">Đường dẫn bạn truy cập không tồn tại hoặc đã bị di chuyển.</p>
      <Link to="/" className="mt-6 inline-flex items-center gap-2 rounded-xl bg-agri-600 px-5 py-2.5 text-sm font-semibold text-white hover:bg-agri-700">
        <Home className="h-4 w-4" />
        Về trang chủ
      </Link>
    </div>
  );
}
