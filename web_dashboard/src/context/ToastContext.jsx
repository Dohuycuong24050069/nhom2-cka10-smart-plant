// src/context/ToastContext.jsx
import { createContext, useCallback, useContext, useState } from 'react';
import { playAlertBeep, sendBrowserNotification } from '../utils/sound';

const ToastContext = createContext(null);

export function ToastProvider({ children }) {
  const [toasts, setToasts] = useState([]);
  const [soundEnabled, setSoundEnabled] = useState(() => {
    const saved = localStorage.getItem('agrismart_sound');
    return saved !== 'false';
  });

  const toggleSound = () => {
    setSoundEnabled((prev) => {
      const next = !prev;
      localStorage.setItem('agrismart_sound', String(next));
      return next;
    });
  };

  const removeToast = useCallback((id) => {
    setToasts((prev) => prev.filter((t) => t.id !== id));
  }, []);

  const addToast = useCallback(
    ({ title, message, level = 'info', duration = 4500, notifyBrowser = false }) => {
      const id = `toast-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
      setToasts((prev) => [{ id, title, message, level }, ...prev].slice(0, 5));

      if (soundEnabled && (level === 'danger' || level === 'warning')) {
        playAlertBeep(level);
      }
      if (notifyBrowser) {
        sendBrowserNotification(title || 'AgriSmart', message);
      }

      if (duration > 0) {
        setTimeout(() => removeToast(id), duration);
      }
      return id;
    },
    [soundEnabled, removeToast]
  );

  return (
    <ToastContext.Provider value={{ toasts, addToast, removeToast, soundEnabled, toggleSound }}>
      {children}
    </ToastContext.Provider>
  );
}

export function useToast() {
  const ctx = useContext(ToastContext);
  if (!ctx) throw new Error('useToast phải được dùng bên trong ToastProvider');
  return ctx;
}
