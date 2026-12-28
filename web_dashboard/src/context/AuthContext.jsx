// src/context/AuthContext.jsx
import { createContext, useContext, useState } from 'react';
import { api, USE_MOCK } from '../services/api';
import { ROLES } from '../utils/constants';

const AuthContext = createContext(null);

const LEGACY_REMOVED_USERNAMES = new Set(['admin', 'adminpho', 'admin1']);

function normalizeFrontendRole(role) {
  const r = String(role || 'viewer').toLowerCase();
  if (r === 'admin') return 'admin';
  if (r === 'operator' || r === 'user') return 'operator';
  return 'viewer';
}

export function AuthProvider({ children }) {
  const [user, setUser] = useState(() => {
    try {
      const saved = localStorage.getItem('agrismart_user');
      if (!saved) return null;
      const parsed = JSON.parse(saved);
      if (!USE_MOCK && LEGACY_REMOVED_USERNAMES.has(String(parsed?.username || '').toLowerCase())) {
        localStorage.removeItem('agrismart_token');
        localStorage.removeItem('agrismart_user');
        return null;
      }
      return parsed;
    } catch {
      return null;
    }
  });

  const login = async (username, password) => {
    const res = await api.login(username, password);
    localStorage.setItem('agrismart_token', res.token);
    localStorage.setItem('agrismart_user', JSON.stringify(res.user));
    setUser(res.user);
    return res.user;
  };

  const logout = () => {
    api.logout();
    localStorage.removeItem('agrismart_token');
    localStorage.removeItem('agrismart_user');
    setUser(null);
  };

  const normalizedRole = user ? normalizeFrontendRole(user.role) : null;
  const roleConfig = normalizedRole ? ROLES[normalizedRole] || ROLES.viewer : null;

  return (
    <AuthContext.Provider
      value={{
        user,
        isAuthenticated: Boolean(user),
        canControl: Boolean(roleConfig?.canControl),
        canManageUsers: Boolean(roleConfig?.canManageUsers),
        canEditSettings: Boolean(roleConfig?.canEditSettings),
        roleLabel: roleConfig?.label || '',
        login,
        logout,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth phải được dùng bên trong AuthProvider');
  return ctx;
}
