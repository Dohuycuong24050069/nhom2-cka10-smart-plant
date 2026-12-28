// src/test/PumpCrossLock.test.js
import { describe, it, expect, beforeEach } from 'vitest';
import { mockEngine } from '../mock/mockEngine';

describe('Khóa chéo Bơm 2 và Bơm 3 & E-STOP (MockEngine)', () => {
  beforeEach(() => {
    mockEngine.setEstop(false);
    mockEngine.stopPump(1);
    mockEngine.stopPump(2);
    mockEngine.stopPump(3);
    mockEngine.connected = true;
  });

  it('chặn bật Bơm 3 khi Bơm 2 đang chạy', () => {
    mockEngine.activatePump(2, 5, 'Test T03');
    expect(mockEngine.state.pump2).toBe(true);
    expect(() => mockEngine.activatePump(3, 5, 'Test T04')).toThrow(/Khóa chéo an toàn/i);
    expect(mockEngine.state.pump3).toBe(false);
  });

  it('chặn bật Bơm 2 khi Bơm 3 đang chạy', () => {
    mockEngine.activatePump(3, 5, 'Test T04');
    expect(mockEngine.state.pump3).toBe(true);
    expect(() => mockEngine.activatePump(2, 5, 'Test T03')).toThrow(/Khóa chéo an toàn/i);
    expect(mockEngine.state.pump2).toBe(false);
  });

  it('T05: kích hoạt E-STOP ngắt toàn bộ bơm & quạt và khóa điều khiển', () => {
    mockEngine.activatePump(1, 5, 'Test');
    mockEngine.setFan(true);
    mockEngine.setEstop(true);
    expect(mockEngine.state.estop).toBe(true);
    expect(mockEngine.state.pump1).toBe(false);
    expect(mockEngine.state.fan).toBe(false);
    expect(() => mockEngine.activatePump(1, 5, 'Sau E-STOP')).toThrow(/dừng khẩn cấp/i);
  });
});
