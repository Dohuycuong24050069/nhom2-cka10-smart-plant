// app/(tabs)/index.tsx
import React, { useState } from 'react';
import {
  Alert,
  Image,
  Pressable,
  RefreshControl,
  ScrollView,
  StyleSheet,
  Switch,
  Text,
  View,
} from 'react-native';
import { useRouter } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { usePolling } from '../../src/hooks/usePolling';
import {
  buildDefaultDevices,
  detectFromCameraApi,
  getHardwareStatusApi,
  getHarvestAdviceApi,
  getSensorHistoryApi,
  sendHardwareCommandApi,
  testPestSprayApi,
  triggerDeviceOffApi,
  triggerDeviceOnApi,
} from '../../src/api/devices';
import { DeviceCard } from '../../src/components/DeviceCard';
import { GardenBackground } from '../../src/components/GardenBackground';
import { BASE_URL, COLORS } from '../../src/constants/config';
import { useAuth } from '../../src/context/AuthContext';

export default function DashboardScreen() {
  const router = useRouter();
  const { user, canControl } = useAuth();
  const [detecting, setDetecting] = useState(false);

  const sensors = usePolling(() => getSensorHistoryApi(20));
  const advice = usePolling(() => getHarvestAdviceApi(), 10000);
  const hwStatus = usePolling(() => getHardwareStatusApi(), 2500);
  const [aiResult, setAiResult] = useState<any>(null);
  const [localOverrides, setLocalOverrides] = useState<Record<string, boolean>>({});

  const latest = sensors.data && sensors.data.length > 0 ? sensors.data[sensors.data.length - 1] : null;
  const devices = buildDefaultDevices(latest, hwStatus.data).map((d) =>
    localOverrides[d.id] !== undefined ? { ...d, active: localOverrides[d.id] } : d
  );

  const handleAiDetect = async () => {
    setDetecting(true);
    try {
      const res = await detectFromCameraApi();
      const r = res?.result || res;
      setAiResult(r);
      Alert.alert(
        `AI: ${r?.label || 'Hoàn tất'}`,
        `Độ tin cậy: ${Math.round((r?.confidence || 0) * 100)}%\n${r?.action_taken || ''}`
      );
    } catch (err: any) {
      Alert.alert('Lỗi AI', err?.response?.data?.detail || err?.message || 'Không gọi được AI');
    } finally {
      setDetecting(false);
    }
  };

  const handleSetDevicePower = async (devId: string, turnOn: boolean) => {
    if (!canControl) return;
    if (devId !== 'BOM_1' && devId !== 'BOM_2' && devId !== 'BOM_3' && devId !== 'FAN') return;
    setLocalOverrides((prev) => ({ ...prev, [devId]: turnOn }));
    try {
      if (turnOn) {
        await triggerDeviceOnApi({ deviceId: devId, pwm: 220, durationSec: 5 });
      } else {
        await triggerDeviceOffApi(devId);
      }
      setTimeout(async () => {
        await hwStatus.refresh();
        setLocalOverrides((prev) => {
          const next = { ...prev };
          delete next[devId];
          return next;
        });
      }, 300);
    } catch (err: any) {
      setLocalOverrides((prev) => {
        const next = { ...prev };
        delete next[devId];
        return next;
      });
      Alert.alert('Lỗi điều khiển', err?.message || 'Không gửi được lệnh.');
    }
  };

  const buzzerOn = Number(hwStatus.data?.buzzer ?? 0) > 0;
  const isAutoMode = String(hwStatus.data?.mode || 'MANUAL').toUpperCase() === 'AUTO';

  const handleToggleMode = async (autoOn: boolean) => {
    if (!canControl) return;
    try {
      await sendHardwareCommandApi(autoOn ? 'AUTO' : 'MANUAL');
      hwStatus.refresh();
    } catch (err: any) {
      Alert.alert('Lỗi chuyển chế độ', err?.message || 'Không gửi được lệnh.');
    }
  };

  const handleToggleBuzzer = async (turnOn: boolean) => {
    if (!canControl) return;
    try {
      await sendHardwareCommandApi(turnOn ? 'BUZZER:SIREN' : 'BUZZER:0');
      hwStatus.refresh();
    } catch (err: any) {
      Alert.alert('Lỗi điều khiển còi', err?.message || 'Không gửi được lệnh.');
    }
  };

  const tempVal = Number(advice.data?.metrics?.temp ?? hwStatus.data?.temp ?? latest?.temperature ?? 0);
  const humidVal = Number(advice.data?.metrics?.humid ?? hwStatus.data?.humid ?? latest?.humidity ?? 0);
  const luxVal = Number(advice.data?.metrics?.lux ?? hwStatus.data?.lux ?? latest?.lux ?? 0);
  const soilVal = Number(advice.data?.metrics?.soil_pct ?? hwStatus.data?.soil_pct ?? latest?.soil ?? 0);
  const soilDanger = soilVal < 35;

  return (
    <GardenBackground>
      <ScrollView
        style={styles.container}
        contentContainerStyle={styles.content}
        refreshControl={
          <RefreshControl
            tintColor="#4ade80"
            refreshing={sensors.loading}
            onRefresh={() => {
              sensors.refresh();
              advice.refresh();
              hwStatus.refresh();
            }}
          />
        }
      >
        {/* Thanh trạng thái trên cùng giống Web Topbar */}
        <View style={styles.topStatusBar}>
          <View style={styles.pillRow}>
            <View style={[styles.topPill, styles.pillConnected]}>
              <View style={[styles.dot, { backgroundColor: hwStatus.data?.connected ? '#4ade80' : '#fbbf24' }]} />
              <Text style={styles.pillConnectedText}>
                {hwStatus.data?.connected ? 'Đã kết nối' : 'Đang đồng bộ'}
              </Text>
            </View>
            <View style={styles.topPillDark}>
              <Text style={styles.pillDarkText}>Cây: Cây ớt</Text>
            </View>
            <View style={styles.topPillMode}>
              <Text style={styles.pillModeText}>{isAutoMode ? 'AUTO' : 'MANUAL'}</Text>
            </View>
          </View>
        </View>

        {/* Hero Glass Card */}
        <View style={styles.heroCard}>
          <View style={styles.heroTop}>
            <View style={{ flex: 1 }}>
              <Text style={styles.heroGreeting}>
                {user?.full_name || user?.username} • Nhóm 2
              </Text>
              <Text style={styles.heroTitle}>AgriSmart • Vườn Cây Ớt</Text>
            </View>
            {advice.data && (
              <View style={styles.scorePill}>
                <Text style={styles.scoreNum}>{advice.data.environment_score}/100</Text>
                <Text style={styles.scoreSub}>Môi trường</Text>
              </View>
            )}
          </View>

          {advice.data && (
            <View style={styles.heroAdviceBox}>
              <Text style={styles.heroAdviceTitle}>
                {advice.data.ready_to_harvest ? 'Đạt chuẩn • Sẵn sàng thu hoạch' : 'Cần theo dõi môi trường'}
              </Text>
              <Text style={styles.heroAdviceText} numberOfLines={2}>
                {advice.data.advice}
              </Text>
            </View>
          )}
        </View>

        {/* 4 Thẻ KPI giống Web StatCard */}
        <View style={styles.metricsGrid}>
          {[
            {
              label: 'NHIỆT ĐỘ (AHT20)',
              value: tempVal.toFixed(1),
              unit: '°C',
              sub: 'Ngưỡng tối ưu: 24–32°C',
              icon: 'thermometer' as const,
              bg: 'rgba(22, 163, 74, 0.22)',
              color: '#4ade80',
              danger: tempVal > 33,
            },
            {
              label: 'ĐỘ ẨM KHÔNG KHÍ',
              value: humidVal.toFixed(1),
              unit: '%',
              sub: 'Bật quạt nếu > 82%',
              icon: 'water' as const,
              bg: 'rgba(22, 163, 74, 0.22)',
              color: '#4ade80',
              danger: humidVal > 82,
            },
            {
              label: 'ÁNH SÁNG (BH1750)',
              value: luxVal.toFixed(1),
              unit: 'lux',
              sub: 'Cường độ tại tán lá',
              icon: 'sunny' as const,
              bg: 'rgba(22, 163, 74, 0.22)',
              color: '#4ade80',
              danger: false,
            },
            {
              label: 'ĐỘ ẨM ĐẤT',
              value: soilVal.toFixed(1),
              unit: '%',
              sub: 'Tưới tự động nếu < 35%',
              icon: 'leaf' as const,
              bg: soilDanger ? 'rgba(220, 38, 38, 0.26)' : 'rgba(22, 163, 74, 0.22)',
              color: soilDanger ? '#f87171' : '#4ade80',
              danger: soilDanger,
            },
          ].map((m) => (
            <View
              key={m.label}
              style={[styles.metricBox, m.danger && styles.metricBoxDanger]}
            >
              <View style={styles.metricTop}>
                <Text style={styles.metricLabel}>{m.label}</Text>
                <View style={[styles.metricIcon, { backgroundColor: m.bg }]}>
                  <Ionicons name={m.icon} size={15} color={m.color} />
                </View>
              </View>
              <View style={styles.metricValRow}>
                <Text style={styles.metricValue}>{m.value}</Text>
                <Text style={styles.metricUnit}> {m.unit}</Text>
              </View>
              <Text style={styles.metricSub}>{m.sub}</Text>
            </View>
          ))}
        </View>

        {/* Camera Giám Sát Trực Tiếp giống Web */}
        <View style={styles.cameraCard}>
          <View style={styles.cameraHeader}>
            <View style={{ flex: 1 }}>
              <View style={styles.liveRow}>
                <View style={styles.liveBadge}>
                  <View style={styles.liveDot} />
                  <Text style={styles.liveText}>LIVE</Text>
                </View>
                <Text style={styles.sectionTitle}>Camera Giám Sát Trực Tiếp</Text>
              </View>
              <Text style={styles.cameraSub}>YOLOv11n (best (6).pt) • Vườn Cây Ớt</Text>
            </View>

            {canControl && (
              <View style={{ flexDirection: 'row', gap: 6 }}>
                <Pressable onPress={handleAiDetect} disabled={detecting} style={styles.aiBtn}>
                  <Text style={styles.aiBtnText}>{detecting ? 'Đang quét...' : 'Quét AI'}</Text>
                </Pressable>
                <Pressable
                  onPress={async () => {
                    try {
                      await testPestSprayApi();
                      Alert.alert('Xịt thuốc thử', 'Đã kích hoạt xịt thuốc thử theo cấu hình AI.');
                    } catch (err: any) {
                      Alert.alert('Lỗi', err?.message || 'Không gọi được xịt thử.');
                    }
                  }}
                  style={[styles.aiBtn, { backgroundColor: '#d97706' }]}
                >
                  <Text style={styles.aiBtnText}>Xịt thử</Text>
                </Pressable>
              </View>
            )}
          </View>

          <Image
            source={{ uri: `${BASE_URL}/api/camera/snapshot?t=${Date.now()}` }}
            style={styles.cameraImg}
            resizeMode="cover"
          />

          <View style={styles.legendWrap}>
            <View style={[styles.legendChip, { borderColor: 'rgba(34,197,94,0.4)', backgroundColor: 'rgba(20,83,45,0.38)' }]}>
              <View style={[styles.legendBox, { borderColor: '#22c55e' }]} />
              <Text style={styles.legendText}>Khung xanh lá: Lá ớt khỏe ({aiResult?.counts?.healthy_leaf ?? aiResult?.counts?.healthy ?? 0})</Text>
            </View>
            <View style={[styles.legendChip, { borderColor: 'rgba(249,115,22,0.45)', backgroundColor: 'rgba(124,45,18,0.38)' }]}>
              <View style={[styles.legendBox, { borderColor: '#f97316' }]} />
              <Text style={styles.legendText}>Khung cam: Quả ớt đỏ ({aiResult?.counts?.red_chili ?? 0})</Text>
            </View>
            <View style={[styles.legendChip, { borderColor: 'rgba(6,182,212,0.45)', backgroundColor: 'rgba(22,78,99,0.38)' }]}>
              <View style={[styles.legendBox, { borderColor: '#06b6d4' }]} />
              <Text style={styles.legendText}>Khung xanh ngọc: Quả ớt xanh ({aiResult?.counts?.green_chili ?? 0})</Text>
            </View>
            <View style={[styles.legendChip, { borderColor: 'rgba(234,179,8,0.45)', backgroundColor: 'rgba(113,63,18,0.35)' }]}>
              <View style={[styles.legendBox, { borderColor: '#eab308' }]} />
              <Text style={styles.legendText}>Khung vàng: Sâu bọ / Bọ rùa ({aiResult?.counts?.pest ?? 0})</Text>
            </View>
            <View style={[styles.legendChip, { borderColor: 'rgba(239,68,68,0.45)', backgroundColor: 'rgba(127,29,29,0.38)' }]}>
              <View style={[styles.legendBox, { borderColor: '#ef4444' }]} />
              <Text style={styles.legendText}>
                Khung đỏ: Lá ớt bị bệnh ({aiResult?.counts?.disease ?? aiResult?.counts?.by_label?.laotbenh ?? 0})
              </Text>
            </View>
          </View>
        </View>

        {/* Thiết bị vườn ớt (Giữ nguyên đầy đủ Switch + Bật/Tắt cho quản lý, Chỉ xem cho viewer) */}
        <View style={styles.devicesHeader}>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
            <Text style={styles.sectionTitle}>Thiết bị vườn ớt</Text>
            <View style={[styles.roleBadge, canControl ? styles.roleManager : styles.roleViewer]}>
              <Text style={[styles.roleBadgeText, canControl ? styles.roleManagerText : styles.roleViewerText]}>
                {canControl ? 'Quản lý • Bật/Tắt' : 'Chỉ xem'}
              </Text>
            </View>
          </View>
          {canControl && (
            <Pressable
              onPress={async () => {
                await sendHardwareCommandApi('ALL_OFF');
                hwStatus.refresh();
                Alert.alert('DỪNG KHẨN CẤP', 'Đã ngắt toàn bộ bơm, quạt và còi.');
              }}
              style={styles.allOffBtn}
            >
              <Ionicons name="hand-left" size={12} color="#ffffff" />
              <Text style={styles.allOffText}>Tắt tất cả</Text>
            </Pressable>
          )}
        </View>

        {canControl ? (
          <View style={styles.quickBar}>
            <View style={styles.quickToggleItem}>
              <Text style={styles.quickLabel}>Tự động tưới</Text>
              <Switch
                value={isAutoMode}
                onValueChange={handleToggleMode}
                trackColor={{ false: '#334155', true: '#16a34a' }}
                thumbColor="#ffffff"
              />
            </View>
            <View style={styles.quickDivider} />
            <View style={styles.quickToggleItem}>
              <Text style={styles.quickLabel}>Còi báo động</Text>
              <Switch
                value={buzzerOn}
                onValueChange={handleToggleBuzzer}
                trackColor={{ false: '#334155', true: '#d97706' }}
                thumbColor="#ffffff"
              />
            </View>
          </View>
        ) : (
          <View style={styles.viewerNotice}>
            <Ionicons name="eye-outline" size={16} color="#fcd34d" />
            <Text style={styles.viewerNoticeText}>
              Chế độ Chỉ xem (Người xem): bạn chỉ theo dõi trạng thái, không có quyền bật/tắt thiết bị.
            </Text>
          </View>
        )}

        <View style={styles.devicesGrid}>
          {devices.map((dev) => (
            <DeviceCard
              key={dev.id}
              device={dev}
              canControl={canControl}
              onSetPower={(turnOn) => handleSetDevicePower(dev.id, turnOn)}
              onQuickToggle={() => handleSetDevicePower(dev.id, !dev.active)}
              onPress={() => router.push(`/device/${dev.id}`)}
            />
          ))}
        </View>
      </ScrollView>
    </GardenBackground>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: 'transparent' },
  content: { padding: 14, paddingBottom: 34 },
  topStatusBar: { marginBottom: 10 },
  pillRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 6 },
  topPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: 999,
  },
  pillConnected: {
    backgroundColor: 'rgba(20, 83, 45, 0.78)',
    borderWidth: 1,
    borderColor: 'rgba(74, 222, 128, 0.35)',
  },
  pillConnectedText: { color: '#86efac', fontSize: 11, fontWeight: '700' },
  topPillDark: {
    backgroundColor: 'rgba(15, 23, 42, 0.78)',
    borderWidth: 1,
    borderColor: COLORS.border,
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: 999,
  },
  pillDarkText: { color: '#e2e8f0', fontSize: 11, fontWeight: '600' },
  topPillMode: {
    backgroundColor: 'rgba(88, 28, 135, 0.65)',
    borderWidth: 1,
    borderColor: 'rgba(192, 132, 252, 0.35)',
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: 999,
  },
  pillModeText: { color: '#e9d5ff', fontSize: 11, fontWeight: '700' },
  dot: { width: 7, height: 7, borderRadius: 4 },
  heroCard: {
    backgroundColor: COLORS.card,
    borderRadius: 22,
    padding: 16,
    borderWidth: 1,
    borderColor: COLORS.border,
    marginBottom: 12,
  },
  heroTop: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', gap: 10 },
  heroGreeting: { fontSize: 11.5, color: '#86efac', fontWeight: '600' },
  heroTitle: { fontSize: 18, fontWeight: '800', color: COLORS.text, marginTop: 2 },
  scorePill: {
    backgroundColor: 'rgba(22, 163, 74, 0.28)',
    borderWidth: 1,
    borderColor: 'rgba(74, 222, 128, 0.4)',
    borderRadius: 14,
    paddingHorizontal: 11,
    paddingVertical: 7,
    alignItems: 'center',
  },
  scoreNum: { color: '#4ade80', fontSize: 14, fontWeight: '800' },
  scoreSub: { color: '#cbd5e1', fontSize: 9.5, fontWeight: '600' },
  heroAdviceBox: {
    marginTop: 12,
    backgroundColor: 'rgba(30, 41, 59, 0.65)',
    borderRadius: 14,
    padding: 10,
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.08)',
  },
  heroAdviceTitle: { color: '#ffffff', fontSize: 12.5, fontWeight: '700' },
  heroAdviceText: { color: '#cbd5e1', fontSize: 11, marginTop: 2, lineHeight: 15 },
  metricsGrid: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'space-between', gap: 10, marginBottom: 14 },
  metricBox: {
    width: '48.5%',
    backgroundColor: COLORS.card,
    borderRadius: 18,
    padding: 13,
    borderWidth: 1,
    borderColor: COLORS.border,
  },
  metricBoxDanger: {
    backgroundColor: 'rgba(69, 10, 10, 0.78)',
    borderColor: 'rgba(239, 68, 68, 0.6)',
  },
  metricTop: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'flex-start', gap: 6 },
  metricIcon: { width: 28, height: 28, borderRadius: 9, alignItems: 'center', justifyContent: 'center' },
  metricValRow: { flexDirection: 'row', alignItems: 'baseline', marginTop: 6 },
  metricValue: { fontSize: 20, fontWeight: '800', color: COLORS.text },
  metricUnit: { fontSize: 11.5, fontWeight: '600', color: COLORS.textMuted },
  metricLabel: { flex: 1, fontSize: 10, fontWeight: '700', color: COLORS.textMuted },
  metricSub: { fontSize: 10, color: COLORS.textMuted, marginTop: 4 },
  cameraCard: {
    backgroundColor: COLORS.card,
    borderRadius: 22,
    padding: 14,
    borderWidth: 1,
    borderColor: COLORS.border,
    marginBottom: 16,
  },
  cameraHeader: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 10, gap: 6 },
  liveRow: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  liveBadge: { flexDirection: 'row', alignItems: 'center', gap: 4, backgroundColor: 'rgba(220,38,38,0.22)', paddingHorizontal: 8, paddingVertical: 3, borderRadius: 999 },
  liveDot: { width: 6, height: 6, borderRadius: 3, backgroundColor: '#ef4444' },
  liveText: { color: '#f87171', fontSize: 10, fontWeight: '800' },
  cameraSub: { fontSize: 11, color: COLORS.textMuted, marginTop: 3 },
  aiBtn: { backgroundColor: COLORS.primary, borderRadius: 10, paddingHorizontal: 10, paddingVertical: 6 },
  aiBtnText: { color: '#ffffff', fontSize: 11, fontWeight: '700' },
  cameraImg: { width: '100%', height: 190, borderRadius: 14, backgroundColor: '#0f172a' },
  legendWrap: { flexDirection: 'row', flexWrap: 'wrap', gap: 6, marginTop: 10 },
  legendChip: { flexDirection: 'row', alignItems: 'center', gap: 6, borderWidth: 1, borderRadius: 999, paddingHorizontal: 10, paddingVertical: 5 },
  legendBox: { width: 10, height: 10, borderWidth: 2, borderRadius: 2 },
  legendText: { fontSize: 11, fontWeight: '600', color: COLORS.text },
  devicesHeader: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 10 },
  roleBadge: { paddingHorizontal: 8, paddingVertical: 3, borderRadius: 999 },
  roleManager: { backgroundColor: 'rgba(22, 163, 74, 0.25)', borderWidth: 1, borderColor: 'rgba(74, 222, 128, 0.35)' },
  roleViewer: { backgroundColor: 'rgba(245, 158, 11, 0.22)', borderWidth: 1, borderColor: 'rgba(252, 211, 77, 0.35)' },
  roleBadgeText: { fontSize: 10.5, fontWeight: '700' },
  roleManagerText: { color: '#4ade80' },
  roleViewerText: { color: '#fcd34d' },
  quickBar: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: COLORS.card,
    borderRadius: 16,
    paddingHorizontal: 14,
    paddingVertical: 10,
    borderWidth: 1,
    borderColor: COLORS.border,
    marginBottom: 12,
  },
  quickToggleItem: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 6,
  },
  quickDivider: { width: 1, height: 22, backgroundColor: COLORS.border, marginHorizontal: 10 },
  quickLabel: { fontSize: 12, fontWeight: '700', color: COLORS.text },
  viewerNotice: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    backgroundColor: 'rgba(120, 53, 15, 0.65)',
    borderColor: 'rgba(252, 211, 77, 0.4)',
    borderWidth: 1,
    borderRadius: 14,
    paddingHorizontal: 12,
    paddingVertical: 10,
    marginBottom: 12,
  },
  viewerNoticeText: { flex: 1, fontSize: 11.5, fontWeight: '600', color: '#fef3c7', lineHeight: 16 },
  allOffBtn: { flexDirection: 'row', alignItems: 'center', gap: 5, backgroundColor: COLORS.danger, paddingHorizontal: 12, paddingVertical: 7, borderRadius: 999 },
  allOffText: { color: '#ffffff', fontSize: 11, fontWeight: '800' },
  devicesGrid: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'space-between', gap: 10 },
  sectionTitle: { fontSize: 15, fontWeight: '700', color: COLORS.text },
});
