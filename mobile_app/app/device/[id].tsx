// app/device/[id].tsx
import React, { useEffect, useRef, useState } from 'react';
import { Alert, Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import { Stack, useLocalSearchParams, useRouter } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { usePolling } from '../../src/hooks/usePolling';
import {
  getHardwareStatusApi,
  getSensorHistoryApi,
  sendHardwareCommandApi,
  triggerDeviceOffApi,
  triggerDeviceOnApi,
} from '../../src/api/devices';
import { SensorChart } from '../../src/components/SensorChart';
import { GardenBackground } from '../../src/components/GardenBackground';
import { useAuth } from '../../src/context/AuthContext';
import { COLORS } from '../../src/constants/config';

const DEVICE_NAMES: Record<string, string> = {
  BOM_2: 'Máy Bơm Phun Thuốc 1 (Cổng 11)',
  BOM_3: 'Máy Bơm Phun Thuốc 2 (Cổng 47)',
  BOM_1: 'Máy Bơm Tưới Nước (Cổng 4)',
  FAN: 'Quạt Làm Mát & Thông Gió (Cổng 17)',
  SENSORS: 'Trạm cảm biến',
};

export default function DeviceDetailScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const router = useRouter();
  const { canControl } = useAuth();

  const [seconds, setSeconds] = useState('6');
  const [pwm, setPwm] = useState(220);
  const [busy, setBusy] = useState(false);
  const [countdown, setCountdown] = useState(0);
  const timerRef = useRef<ReturnType<typeof setInterval> | null>(null);

  const sensors = usePolling(() => getSensorHistoryApi(20), 3000);
  const hwStatus = usePolling(() => getHardwareStatusApi(), 2000);

  const deviceId = (id || 'BOM_1') as 'BOM_1' | 'BOM_2' | 'BOM_3' | 'FAN' | 'SENSORS';
  const isControllable =
    deviceId === 'BOM_1' || deviceId === 'BOM_2' || deviceId === 'BOM_3' || deviceId === 'FAN';

  const currentPwm =
    deviceId === 'BOM_1'
      ? Number(hwStatus.data?.pump_pwm ?? 0)
      : deviceId === 'BOM_2'
        ? Number(hwStatus.data?.pump2 ?? 0)
        : deviceId === 'BOM_3'
          ? Number(hwStatus.data?.pump3 ?? 0)
          : deviceId === 'FAN'
            ? Number(hwStatus.data?.fan_pwm ?? 0)
            : 0;
  const isRunning = currentPwm > 0;

  useEffect(() => {
    return () => {
      if (timerRef.current) clearInterval(timerRef.current);
    };
  }, []);

  const handleTurnOn = async (timed: boolean) => {
    if (!isControllable) return;
    setBusy(true);
    try {
      const sec = Math.max(1, Math.min(60, Number(seconds) || 6));
      await triggerDeviceOnApi({
        deviceId,
        pwm,
        durationSec: timed ? sec : 0,
      });
      await hwStatus.refresh();

      if (timerRef.current) clearInterval(timerRef.current);
      if (timed) {
        setCountdown(sec);
        let rem = sec;
        timerRef.current = setInterval(async () => {
          rem -= 1;
          setCountdown(Math.max(0, rem));
          if (rem <= 0) {
            if (timerRef.current) clearInterval(timerRef.current);
            await triggerDeviceOffApi(deviceId);
            hwStatus.refresh();
          }
        }, 1000);
      }
    } catch (err: any) {
      Alert.alert('Lỗi điều khiển', err?.response?.data?.detail || err?.message || 'Không gửi được lệnh.');
    } finally {
      setBusy(false);
    }
  };

  const handleTurnOff = async () => {
    if (!isControllable) return;
    setBusy(true);
    try {
      if (timerRef.current) clearInterval(timerRef.current);
      setCountdown(0);
      await triggerDeviceOffApi(deviceId);
      await hwStatus.refresh();
    } catch (err: any) {
      Alert.alert('Lỗi', err?.response?.data?.detail || err?.message || 'Không tắt được thiết bị.');
    } finally {
      setBusy(false);
    }
  };

  const handleEmergencyStop = async () => {
    setBusy(true);
    try {
      if (timerRef.current) clearInterval(timerRef.current);
      setCountdown(0);
      await sendHardwareCommandApi('ALL_OFF');
      await hwStatus.refresh();
      Alert.alert('DỪNG KHẨN CẤP', 'Đã gửi lệnh ALL_OFF ngắt toàn bộ bơm, quạt và còi!');
    } catch (err: any) {
      Alert.alert('Lỗi', err?.message || 'Không gửi được ALL_OFF.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <GardenBackground>
      <ScrollView style={styles.container} contentContainerStyle={styles.content}>
      <Stack.Screen options={{ title: DEVICE_NAMES[deviceId] || `Thiết bị: ${deviceId}` }} />

      {/* Nút Quay lại sảnh rõ ràng trên cùng */}
      <Pressable
        onPress={() => (router.canGoBack() ? router.back() : router.replace('/(tabs)'))}
        style={styles.backBtn}
      >
        <Ionicons name="arrow-back" size={18} color={COLORS.primaryDark} />
        <Text style={styles.backBtnText}>Quay lại sảnh (Tổng quan)</Text>
      </Pressable>

      {isControllable && (
        <View style={styles.controlCard}>
          <View style={styles.statusRow}>
            <Text style={styles.title}>{DEVICE_NAMES[deviceId]}</Text>
            <View style={[styles.badge, isRunning ? styles.badgeOn : styles.badgeOff]}>
              <Text style={[styles.badgeText, isRunning ? styles.badgeTextOn : styles.badgeTextOff]}>
                {isRunning
                  ? countdown > 0
                    ? `ĐANG CHẠY (${countdown}s)`
                    : `ĐANG CHẠY (PWM ${currentPwm})`
                  : 'ĐANG TẮT'}
              </Text>
            </View>
          </View>

          {!canControl ? (
            <Text style={styles.locked}>
              Tài khoản VIEWER chỉ được xem, không có quyền điều khiển thiết bị.
            </Text>
          ) : (
            <>
              <Text style={styles.label}>Mức công suất (PWM)</Text>
              <View style={styles.presetRow}>
                {[
                  { label: '50%', val: 128 },
                  { label: '75%', val: 191 },
                  { label: '86%', val: 220 },
                  { label: '100%', val: 255 },
                ].map((p) => (
                  <Pressable
                    key={p.val}
                    onPress={() => setPwm(p.val)}
                    style={[styles.presetBtn, pwm === p.val && styles.presetBtnActive]}
                  >
                    <Text style={[styles.presetText, pwm === p.val && styles.presetTextActive]}>
                      {p.label}
                    </Text>
                  </Pressable>
                ))}
              </View>

              <Text style={styles.label}>Hẹn số giây tự tắt (khi bấm Bật theo giây)</Text>
              <TextInput
                style={styles.input}
                value={seconds}
                onChangeText={setSeconds}
                keyboardType="numeric"
              />

              <View style={styles.actionRow}>
                <Pressable
                  onPress={() => handleTurnOn(true)}
                  disabled={busy}
                  style={[styles.onBtn, busy && { opacity: 0.6 }]}
                >
                  <Text style={styles.btnText}>Bật {seconds}s</Text>
                </Pressable>

                <Pressable
                  onPress={() => handleTurnOn(false)}
                  disabled={busy}
                  style={[styles.keepOnBtn, busy && { opacity: 0.6 }]}
                >
                  <Text style={styles.btnText}>Bật liên tục</Text>
                </Pressable>

                <Pressable
                  onPress={handleTurnOff}
                  disabled={busy}
                  style={[styles.offBtn, busy && { opacity: 0.6 }]}
                >
                  <Text style={styles.btnText}>Tắt</Text>
                </Pressable>
              </View>

              <Pressable
                onPress={handleEmergencyStop}
                disabled={busy}
                style={[styles.estopBtn, busy && { opacity: 0.6 }]}
              >
                <Ionicons name="hand-left" size={16} color="#ffffff" />
                <Text style={styles.btnText}>DỪNG KHẨN CẤP (ALL OFF)</Text>
              </Pressable>
            </>
          )}
        </View>
      )}

      <View style={{ height: 14 }} />
      <SensorChart
        data={sensors.data || []}
        metric="temperature"
        title="Nhiệt độ gần nhất (°C)"
        color="#ef4444"
      />
      <View style={{ height: 12 }} />
      <SensorChart
        data={sensors.data || []}
        metric="soil"
        title="Độ ẩm đất gần nhất (%)"
        color={COLORS.primary}
      />
      </ScrollView>
    </GardenBackground>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: 'transparent' },
  content: { padding: 16, paddingBottom: 32 },
  backBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    alignSelf: 'flex-start',
    gap: 6,
    backgroundColor: COLORS.primaryLight,
    paddingHorizontal: 14,
    paddingVertical: 9,
    borderRadius: 12,
    marginBottom: 12,
  },
  backBtnText: { fontSize: 13, fontWeight: '700', color: COLORS.primaryDark },
  controlCard: {
    backgroundColor: COLORS.card,
    borderRadius: 16,
    padding: 16,
    borderWidth: 1,
    borderColor: COLORS.border,
  },
  statusRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 14,
    gap: 8,
  },
  title: { fontSize: 15, fontWeight: '700', color: COLORS.text, flex: 1 },
  badge: { paddingHorizontal: 10, paddingVertical: 4, borderRadius: 999 },
  badgeOn: { backgroundColor: COLORS.primaryLight },
  badgeOff: { backgroundColor: 'rgba(30, 41, 59, 0.85)' },
  badgeText: { fontSize: 11, fontWeight: '800' },
  badgeTextOn: { color: COLORS.primaryDark },
  badgeTextOff: { color: COLORS.textMuted },
  label: { fontSize: 12, color: COLORS.textMuted, marginBottom: 6, fontWeight: '600' },
  presetRow: { flexDirection: 'row', gap: 8, marginBottom: 14 },
  presetBtn: {
    flex: 1,
    paddingVertical: 8,
    borderRadius: 10,
    borderWidth: 1,
    borderColor: COLORS.border,
    backgroundColor: 'rgba(30, 41, 59, 0.7)',
    alignItems: 'center',
  },
  presetBtnActive: { backgroundColor: COLORS.primary, borderColor: COLORS.primary },
  presetText: { fontSize: 12, fontWeight: '700', color: COLORS.text },
  presetTextActive: { color: '#ffffff' },
  input: {
    borderWidth: 1,
    borderColor: COLORS.border,
    borderRadius: 12,
    paddingHorizontal: 12,
    paddingVertical: 10,
    fontSize: 14,
    color: COLORS.text,
    backgroundColor: 'rgba(30, 41, 59, 0.75)',
    marginBottom: 14,
  },
  actionRow: { flexDirection: 'row', gap: 8, marginBottom: 12 },
  onBtn: {
    flex: 1,
    backgroundColor: COLORS.primary,
    borderRadius: 12,
    paddingVertical: 13,
    alignItems: 'center',
  },
  keepOnBtn: {
    flex: 1,
    backgroundColor: '#0284c7',
    borderRadius: 12,
    paddingVertical: 13,
    alignItems: 'center',
  },
  offBtn: {
    paddingHorizontal: 18,
    backgroundColor: '#475569',
    borderRadius: 12,
    paddingVertical: 13,
    alignItems: 'center',
  },
  estopBtn: {
    flexDirection: 'row',
    gap: 8,
    justifyContent: 'center',
    alignItems: 'center',
    backgroundColor: COLORS.danger,
    borderRadius: 12,
    paddingVertical: 13,
  },
  btnText: { color: '#ffffff', fontSize: 13, fontWeight: '700' },
  locked: { fontSize: 13, color: COLORS.warning, fontWeight: '600' },
});
