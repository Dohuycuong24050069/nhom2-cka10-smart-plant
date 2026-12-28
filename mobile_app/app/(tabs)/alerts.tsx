// app/(tabs)/alerts.tsx
import React, { useEffect, useState } from 'react';
import {
  Alert,
  FlatList,
  Image,
  Linking,
  Pressable,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { usePolling } from '../../src/hooks/usePolling';
import {
  acknowledgeAlertApi,
  getAlertConfigApi,
  getAlertHistoryApi,
  getAlertsApi,
  getAlertStateApi,
  simulateAlertApi,
} from '../../src/api/alerts';
import { AlertItem } from '../../src/components/AlertItem';
import { GardenBackground } from '../../src/components/GardenBackground';
import { BASE_URL, COLORS } from '../../src/constants/config';
import { useAuth } from '../../src/context/AuthContext';
import { triggerLocalAlertNotification } from '../../src/services/notifications';
import type { EscalationAlertPayload } from '../../src/types';

export default function AlertsScreen() {
  const { canControl } = useAuth();
  const [busy, setBusy] = useState(false);
  const [livePayload, setLivePayload] = useState<EscalationAlertPayload | null>(null);
  const [securityPhone, setSecurityPhone] = useState('0900000000');

  const alertState = usePolling(() => getAlertStateApi(), 4000);
  const escalationHist = usePolling(() => getAlertHistoryApi(20), 6000);
  const actionLogs = usePolling(() => getAlertsApi(15), 8000);

  useEffect(() => {
    getAlertConfigApi()
      .then((cfg) => {
        if (cfg?.security_phone) setSecurityPhone(cfg.security_phone);
      })
      .catch(() => {});
  }, []);

  // Kết nối WebSocket realtime /ws/alerts
  useEffect(() => {
    const wsUrl = BASE_URL.replace(/^http/i, 'ws') + '/ws/alerts';
    let ws: WebSocket | null = null;
    let timer: ReturnType<typeof setTimeout> | null = null;
    let alive = true;

    function connect() {
      if (!alive) return;
      try {
        ws = new WebSocket(wsUrl);
        ws.onmessage = (evt) => {
          try {
            const payload = JSON.parse(evt.data) as EscalationAlertPayload;
            if (payload && (payload.title || payload.event_type)) {
              setLivePayload(payload);
              alertState.refresh();
              escalationHist.refresh();
            }
          } catch {
            // Bỏ qua lỗi parse JSON
          }
        };
        ws.onclose = () => {
          if (alive) timer = setTimeout(connect, 4000);
        };
      } catch {
        // Bỏ qua lỗi WebSocket
      }
    }
    connect();
    return () => {
      alive = false;
      if (timer) clearTimeout(timer);
      ws?.close();
    };
  }, []);

  const latest = livePayload || alertState.data?.latest_notification || escalationHist.data?.[0] || null;
  const resolveImg = (url?: string) => {
    if (!url) return undefined;
    return url.startsWith('http') ? url : `${BASE_URL}${url}`;
  };

  const handleAck = async (action: string, snoozeMin?: number) => {
    setBusy(true);
    try {
      await acknowledgeAlertApi(action, snoozeMin);
      if (action === 'call_security') {
        Linking.openURL(`tel:${securityPhone}`);
      } else {
        Alert.alert('Thành công', 'Đã gửi phản hồi cảnh báo.');
      }
      setLivePayload(null);
      alertState.refresh();
      escalationHist.refresh();
    } catch (err: any) {
      Alert.alert('Lỗi', err?.response?.data?.detail || err?.message || 'Không gửi được phản hồi.');
    } finally {
      setBusy(false);
    }
  };

  const handleSimulate = async (level: number) => {
    setBusy(true);
    try {
      const payload = await simulateAlertApi(level, 'ladybug');
      setLivePayload(payload);
      await triggerLocalAlertNotification(payload);
      alertState.refresh();
      escalationHist.refresh();
    } catch (err: any) {
      Alert.alert('Lỗi mô phỏng', err?.response?.data?.detail || err?.message || 'Không mô phỏng được.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <GardenBackground>
      <FlatList
        style={styles.container}
      contentContainerStyle={styles.list}
      data={actionLogs.data || []}
      keyExtractor={(item) => item.id}
      refreshing={actionLogs.loading}
      onRefresh={() => {
        alertState.refresh();
        escalationHist.refresh();
        actionLogs.refresh();
      }}
      ListHeaderComponent={
        <View style={{ marginBottom: 12 }}>
          {/* Trạng thái Cảnh báo Leo thang */}
          <View style={styles.escalateCard}>
            <View style={styles.rowBetween}>
              <Text style={styles.cardTitle}>Cảnh báo leo thang (0p → 3p → 5p → 10p)</Text>
              <Text style={styles.statePill}>
                {alertState.data?.state || 'IDLE'}
                {alertState.data?.alert_level ? ` • Cấp ${alertState.data.alert_level}` : ''}
              </Text>
            </View>

            {latest ? (
              <View style={styles.alertBox}>
                {latest.snapshot_url && (
                  <Image
                    source={{ uri: resolveImg(latest.snapshot_url) }}
                    style={styles.snapshotImg}
                    resizeMode="cover"
                  />
                )}
                <Text style={styles.alertTitle}>{latest.title}</Text>
                <Text style={styles.alertBody}>{latest.body}</Text>
                {latest.time_hhmm ? (
                  <Text style={styles.alertMeta}>
                    {latest.time_hhmm} • Đã qua {latest.elapsed_minutes ?? 0} phút
                  </Text>
                ) : null}

                {canControl && (
                  <View style={styles.btnGroup}>
                    <Pressable
                      disabled={busy}
                      onPress={() => handleAck('ack', 3)}
                      style={[styles.actBtn, { backgroundColor: COLORS.info }]}
                    >
                      <Text style={styles.actBtnText}>Đã tiếp nhận 3p</Text>
                    </Pressable>
                    <Pressable
                      disabled={busy}
                      onPress={() => handleAck('snooze_5m', 5)}
                      style={[styles.actBtn, { backgroundColor: COLORS.warning }]}
                    >
                      <Text style={styles.actBtnText}>Tắt nhắc 5p</Text>
                    </Pressable>
                    <Pressable
                      disabled={busy}
                      onPress={() => handleAck('snooze_10m', 10)}
                      style={[styles.actBtn, { backgroundColor: '#ea580c' }]}
                    >
                      <Text style={styles.actBtnText}>Tắt nhắc 10p</Text>
                    </Pressable>
                    <Pressable
                      disabled={busy}
                      onPress={() => handleAck('resolved')}
                      style={[styles.actBtn, { backgroundColor: COLORS.primary }]}
                    >
                      <Text style={styles.actBtnText}>Đã xử lý</Text>
                    </Pressable>
                    {latest.level >= 3 && (
                      <Pressable
                        disabled={busy}
                        onPress={() => handleAck('call_security')}
                        style={[styles.actBtn, { backgroundColor: COLORS.danger }]}
                      >
                        <Text style={styles.actBtnText}>Gọi bảo vệ</Text>
                      </Pressable>
                    )}
                  </View>
                )}
              </View>
            ) : (
              <Text style={styles.emptySmall}>Khu vực bình thường (IDLE).</Text>
            )}

            {canControl && (
              <View style={styles.simRow}>
                <Text style={styles.simLabel}>Test 3 cấp:</Text>
                {[
                  { lvl: 1, label: 'Cấp 1 (0p)' },
                  { lvl: 2, label: 'Cấp 2 (3p)' },
                  { lvl: 3, label: 'Cấp 3 (5p)' },
                ].map((item) => (
                  <Pressable
                    key={item.lvl}
                    disabled={busy}
                    onPress={() => handleSimulate(item.lvl)}
                    style={styles.simBtn}
                  >
                    <Text style={styles.simBtnText}>{item.label}</Text>
                  </Pressable>
                ))}
              </View>
            )}
          </View>

          <Text style={styles.sectionTitle}>Nhật ký lệnh & cảnh báo gần đây</Text>
        </View>
      }
      ListEmptyComponent={<Text style={styles.empty}>Không có cảnh báo nào.</Text>}
      renderItem={({ item }) => <AlertItem item={item} />}
      />
    </GardenBackground>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: 'transparent' },
  list: { padding: 16, paddingBottom: 24 },
  escalateCard: {
    backgroundColor: COLORS.card,
    borderRadius: 16,
    padding: 14,
    borderWidth: 1,
    borderColor: COLORS.border,
    marginBottom: 14,
  },
  rowBetween: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 10 },
  cardTitle: { fontSize: 13, fontWeight: '700', color: COLORS.text, flex: 1 },
  statePill: {
    fontSize: 11,
    fontWeight: '700',
    backgroundColor: 'rgba(30, 41, 59, 0.85)',
    color: COLORS.text,
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 999,
  },
  alertBox: { backgroundColor: COLORS.dangerLight, borderRadius: 12, padding: 12 },
  snapshotImg: { width: '100%', height: 140, borderRadius: 10, marginBottom: 8, backgroundColor: '#0f172a' },
  alertTitle: { fontSize: 14, fontWeight: '800', color: COLORS.danger },
  alertBody: { fontSize: 12, color: COLORS.text, marginTop: 4 },
  alertMeta: { fontSize: 11, color: COLORS.textMuted, marginTop: 4 },
  btnGroup: { flexDirection: 'row', flexWrap: 'wrap', gap: 6, marginTop: 10 },
  actBtn: { borderRadius: 8, paddingHorizontal: 10, paddingVertical: 6 },
  actBtnText: { color: '#ffffff', fontSize: 11, fontWeight: '700' },
  simRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    marginTop: 12,
    paddingTop: 10,
    borderTopWidth: 1,
    borderTopColor: COLORS.border,
  },
  simLabel: { fontSize: 12, color: COLORS.textMuted, fontWeight: '600' },
  simBtn: {
    borderWidth: 1,
    borderColor: COLORS.border,
    borderRadius: 8,
    paddingHorizontal: 10,
    paddingVertical: 5,
  },
  simBtnText: { fontSize: 12, fontWeight: '700', color: COLORS.text },
  sectionTitle: { fontSize: 14, fontWeight: '700', color: COLORS.text, marginBottom: 6 },
  emptySmall: { fontSize: 12, color: COLORS.textMuted, fontStyle: 'italic' },
  empty: { textAlign: 'center', color: COLORS.textMuted, marginTop: 24 },
});
