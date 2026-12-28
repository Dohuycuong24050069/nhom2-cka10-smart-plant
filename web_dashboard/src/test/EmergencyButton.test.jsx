// src/test/EmergencyButton.test.jsx
import { render, screen, fireEvent } from '@testing-library/react';
import { describe, it, expect, vi } from 'vitest';
import { EmergencyButton } from '../components/EmergencyButton';

describe('EmergencyButton', () => {
  it('hiển thị nút DỪNG KHẨN CẤP khi estop=false và gọi onTriggerEstop khi bấm', () => {
    const onTrigger = vi.fn();
    render(<EmergencyButton estop={false} onTriggerEstop={onTrigger} onReleaseEstop={vi.fn()} />);

    const btn = screen.getByRole('button', { name: /dừng khẩn cấp/i });
    expect(btn).toBeInTheDocument();
    fireEvent.click(btn);
    expect(onTrigger).toHaveBeenCalledTimes(1);
  });

  it('hiển thị nút GIẢI PHÓNG E-STOP khi estop=true và yêu cầu xác nhận trước khi mở khóa', () => {
    const onRelease = vi.fn();
    render(<EmergencyButton estop={true} onTriggerEstop={vi.fn()} onReleaseEstop={onRelease} />);

    fireEvent.click(screen.getByRole('button', { name: /giải phóng dừng khẩn cấp/i }));
    expect(screen.getByText(/xác nhận giải phóng e-stop/i)).toBeInTheDocument();
    expect(onRelease).not.toHaveBeenCalled();

    fireEvent.click(screen.getByRole('button', { name: /giải phóng ngay/i }));
    expect(onRelease).toHaveBeenCalledTimes(1);
  });
});
