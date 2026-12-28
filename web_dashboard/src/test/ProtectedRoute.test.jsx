// src/test/ProtectedRoute.test.jsx
import { render, screen } from '@testing-library/react';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { describe, it, expect, beforeEach } from 'vitest';
import { AuthProvider } from '../context/AuthContext';
import { ProtectedRoute } from '../components/ProtectedRoute';

describe('ProtectedRoute', () => {
  beforeEach(() => {
    localStorage.clear();
  });

  it('chuyển hướng về /login khi chưa đăng nhập', () => {
    render(
      <AuthProvider>
        <MemoryRouter initialEntries={['/']}>
          <Routes>
            <Route path="/login" element={<div>Trang Đăng Nhập</div>} />
            <Route path="/" element={<ProtectedRoute><div>Trang Chủ</div></ProtectedRoute>} />
          </Routes>
        </MemoryRouter>
      </AuthProvider>
    );
    expect(screen.getByText('Trang Đăng Nhập')).toBeInTheDocument();
  });

  it('cho phép truy cập khi đã đăng nhập', () => {
    localStorage.setItem('agrismart_user', JSON.stringify({ id: 'u-1', username: 'nongdan1', role: 'admin', name: 'Quản trị viên (nongdan1)' }));
    render(
      <AuthProvider>
        <MemoryRouter initialEntries={['/']}>
          <Routes>
            <Route path="/login" element={<div>Trang Đăng Nhập</div>} />
            <Route path="/" element={<ProtectedRoute><div>Trang Chủ</div></ProtectedRoute>} />
          </Routes>
        </MemoryRouter>
      </AuthProvider>
    );
    expect(screen.getByText('Trang Chủ')).toBeInTheDocument();
  });
});
