// app/(tabs)/settings.tsx
import React, { useState } from 'react';
import { Alert, Pressable, StyleSheet, Text, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useAuth } from '../../src/context/AuthContext';
import { useAlertNotifications } from '../../src/context/AlertNotificationContext';
import { GardenBackground } from '../../src/components/GardenBackground';
import { BASE_URL, COLORS } from '../../src/constants/config';

export default function SettingsScreen() {
  const { user, logout } = useAuth();
  const { pushToken, tokenRegistered, sendTestZaloMessage } = useAlertNotifications();
  const [testing, setTesting] = useState(false);

  const handleLogout = () => {
    Alert.alert('Đăng xuất', 'Bạn có chắc chắn muốn đăng xuất?', [
      { text: 'Hủy', style: 'cancel' },
      { text: 'Đăng xuất', style: 'destructive', onPress: () => logout() },
    ]);
  };

  const handleTestNotify = async () => {
    setTesting(true);
    try {
      await sendTestZaloMessage();
    } finally {
      setTesting(false);
    }
  };

  return (
    <GardenBackground>
      <View style={styles.container}>
        <View style={styles.card}>
          <Text style={styles.label}>Tài khoản đang đăng nhập</Text>
          <Text style={styles.name}>{user?.full_name || user?.username}</Text>
          <Text style={styles.meta}>@{user?.username} • Quyền: {user?.role}</Text>
        </View>

        <View style={styles.card}>
          <Text style={styles.label}>Máy chủ Backend</Text>
          <Text style={styles.meta}>{BASE_URL}</Text>
          <Text style={[styles.label, { marginTop: 12 }]}>
            Thông báo về điện thoại (kiểu Zalo) {tokenRegistered ? '• Đã đồng bộ Backend' : ''}
          </Text>
          <Text style={styles.meta} numberOfLines={2}>
            {pushToken || 'Đang dùng thông báo hệ thống + WebSocket realtime'}
          </Text>

          <Pressable
            onPress={handleTestNotify}
            disabled={testing}
            style={[styles.testBtn, testing && { opacity: 0.6 }]}
          >
            <Ionicons name="chatbubble-ellipses-outline" size={16} color="#ffffff" />
            <Text style={styles.testBtnText}>
              {testing ? 'Đang gửi...' : 'Gửi thử thông báo về điện thoại'}
            </Text>
          </Pressable>
        </View>

        <Pressable onPress={handleLogout} style={styles.logoutBtn}>
          <Text style={styles.logoutText}>Đăng xuất</Text>
        </Pressable>
      </View>
    </GardenBackground>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: 'transparent', padding: 16 },
  card: {
    backgroundColor: COLORS.card,
    borderRadius: 16,
    padding: 16,
    borderWidth: 1,
    borderColor: COLORS.border,
    marginBottom: 14,
  },
  label: { fontSize: 12, color: COLORS.textMuted, fontWeight: '600' },
  name: { fontSize: 18, fontWeight: '800', color: COLORS.text, marginTop: 4 },
  meta: { fontSize: 13, color: COLORS.text, marginTop: 4 },
  testBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    backgroundColor: '#0068ff',
    borderRadius: 12,
    paddingVertical: 11,
    marginTop: 14,
  },
  testBtnText: { color: '#ffffff', fontSize: 13.5, fontWeight: '700' },
  logoutBtn: {
    backgroundColor: COLORS.danger,
    borderRadius: 14,
    paddingVertical: 14,
    alignItems: 'center',
    marginTop: 10,
  },
  logoutText: { color: '#ffffff', fontSize: 15, fontWeight: '700' },
});
