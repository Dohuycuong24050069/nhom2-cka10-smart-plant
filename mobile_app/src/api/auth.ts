// src/api/auth.ts
import { apiClient, TOKEN_KEY } from './client';
import AsyncStorage from '@react-native-async-storage/async-storage';
import type { User, UserRole } from '../types';

function normalizeRole(role?: string): UserRole {
  const r = String(role || 'VIEWER').toUpperCase();
  if (r === 'ADMIN') return 'ADMIN';
  if (r === 'USER' || r === 'OPERATOR') return 'USER';
  return 'VIEWER';
}

export async function loginApi(username: string, password: string): Promise<{ token: string; user: User }> {
  const { data } = await apiClient.post('/api/auth/login', { username, password });
  if (data?.ok === false || !data?.token || !data?.user) {
    throw new Error(data?.message || data?.detail || 'Sai tài khoản hoặc mật khẩu.');
  }
  return {
    token: data.token,
    user: {
      id: data.user.id,
      username: data.user.username,
      full_name: data.user.full_name || data.user.username,
      role: normalizeRole(data.user.role),
      email: data.user.email,
    },
  };
}

export async function registerApi(payload: {
  username: string;
  password: string;
  full_name: string;
  email: string;
  phone: string;
}) {
  const { data } = await apiClient.post('/api/auth/register', payload);
  return data;
}

export async function logoutApi() {
  const token = await AsyncStorage.getItem(TOKEN_KEY);
  if (token) {
    try {
      await apiClient.post('/api/auth/logout', null, { params: { token } });
    } catch {
      // Bỏ qua lỗi mạng khi đăng xuất
    }
  }
}
