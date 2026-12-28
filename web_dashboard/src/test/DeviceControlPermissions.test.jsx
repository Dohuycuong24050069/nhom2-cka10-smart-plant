// src/test/DeviceControlPermissions.test.jsx
import { render, screen } from '@testing-library/react';
import { describe, it, expect, vi, beforeEach } from 'vitest';

const mockUseAuth = vi.fn();

vi.mock('../context/AuthContext', () => ({
  useAuth: () => mockUseAuth(),
}));

vi.mock('../context/TelemetryContext', () => ({
  useTelemetry: () => ({
    current: {
      pump1: false,
      pump2: true,
      pump3: false,
      fan: false,
      buzzer: 0,
      mode: 'MANUAL',
      port: 'COM9',
    },
    isConnected: true,
    patchCurrent: vi.fn(),
    refreshHardwareStatus: vi.fn(),
  }),
}));

vi.mock('../context/ToastContext', () => ({
  useToast: () => ({
    soundEnabled: true,
    toggleSound: vi.fn(),
    addToast: vi.fn(),
  }),
}));

vi.mock('../services/api', () => ({
  api: {
    getPestConfig: vi.fn().mockResolvedValue(null),
  },
}));

import { DeviceControlPanel } from '../components/DeviceControlPanel';

describe('DeviceControlPanel phân quyền quản lý vs chỉ xem (sau khi bỏ 4 thẻ bơm/quạt trên Web)', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('hiển thị bảng điều khiển an toàn và công tắc còi/tự phun AI cho người quản lý', () => {
    mockUseAuth.mockReturnValue({
      user: { name: 'Quản trị viên (nongdan1)', role: 'admin' },
      canControl: true,
    });

    render(<DeviceControlPanel />);

    expect(screen.getByText(/quản lý • bật \/ tắt/i)).toBeInTheDocument();
    expect(screen.getAllByRole('switch')).toHaveLength(2);
    expect(screen.getByRole('button', { name: /dừng khẩn cấp/i })).toBeInTheDocument();
    expect(screen.queryByText('Máy Bơm Phun Thuốc 1')).not.toBeInTheDocument();
  });

  it('ẩn toàn bộ công tắc và nút điều khiển khi là người xem (canControl=false)', () => {
    mockUseAuth.mockReturnValue({
      user: { name: 'Người xem', role: 'viewer' },
      canControl: false,
    });

    render(<DeviceControlPanel />);

    expect(screen.getByText(/người xem • chỉ nhìn/i)).toBeInTheDocument();
    expect(screen.queryAllByRole('switch')).toHaveLength(0);
    expect(screen.queryByRole('button', { name: /dừng khẩn cấp/i })).not.toBeInTheDocument();
    expect(screen.queryByText('Máy Bơm Phun Thuốc 1')).not.toBeInTheDocument();
  });
});
