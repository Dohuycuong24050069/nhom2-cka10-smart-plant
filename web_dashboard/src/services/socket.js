// src/services/socket.js
import { USE_MOCK } from './api';
import { mockEngine } from '../mock/mockEngine';

const WS_URL = import.meta.env.VITE_WS_URL || 'ws://localhost:8000/ws';

class SocketClient {
  constructor() {
    this.ws = null;
    this.handlers = new Set();
    this.statusHandlers = new Set();
    this.status = 'connecting';
    this.reconnectTimer = null;
    this.mockUnsub = null;
    this.shouldReconnect = true;
  }

  connect() {
    this.shouldReconnect = true;
    this.setStatus('connecting');

    if (USE_MOCK) {
      setTimeout(() => {
        if (!this.shouldReconnect) return;
        this.setStatus(mockEngine.connected ? 'connected' : 'disconnected');
        if (!this.mockUnsub) {
          this.mockUnsub = mockEngine.subscribe((msg) => {
            if (msg.event === 'connection') {
              this.setStatus(msg.data.connected ? 'connected' : 'disconnected');
              return;
            }
            this.handlers.forEach((h) => h(msg));
          });
        }
      }, 350);
      return;
    }

    try {
      const token = localStorage.getItem('agrismart_token') || '';
      const url = token ? `${WS_URL}?token=${encodeURIComponent(token)}` : WS_URL;
      this.ws = new WebSocket(url);

      this.ws.onopen = () => this.setStatus('connected');
      this.ws.onmessage = (evt) => {
        try {
          const parsed = JSON.parse(evt.data);
          this.handlers.forEach((h) => h(parsed));
        } catch (err) {
          console.error('Lỗi parse WebSocket message:', err);
        }
      };
      this.ws.onclose = () => {
        this.setStatus('disconnected');
        if (this.shouldReconnect) {
          clearTimeout(this.reconnectTimer);
          this.reconnectTimer = setTimeout(() => this.connect(), 3000);
        }
      };
      this.ws.onerror = () => this.setStatus('disconnected');
    } catch {
      this.setStatus('disconnected');
    }
  }

  disconnect() {
    this.shouldReconnect = false;
    clearTimeout(this.reconnectTimer);
    if (this.mockUnsub) {
      this.mockUnsub();
      this.mockUnsub = null;
    }
    if (this.ws) {
      this.ws.close();
      this.ws = null;
    }
    this.setStatus('disconnected');
  }

  setStatus(nextStatus) {
    this.status = nextStatus;
    this.statusHandlers.forEach((h) => h(nextStatus));
  }

  onMessage(handler) {
    this.handlers.add(handler);
    return () => this.handlers.delete(handler);
  }

  onStatusChange(handler) {
    this.statusHandlers.add(handler);
    handler(this.status);
    return () => this.statusHandlers.delete(handler);
  }
}

export const socketClient = new SocketClient();
