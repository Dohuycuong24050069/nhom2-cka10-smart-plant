// app/login.tsx
import React, { useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  KeyboardAvoidingView,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useAuth } from '../src/context/AuthContext';
import { registerApi } from '../src/api/auth';
import { GardenBackground } from '../src/components/GardenBackground';
import { COLORS, BASE_URL } from '../src/constants/config';

export default function LoginScreen() {
  const { login } = useAuth();
  const [mode, setMode] = useState<'login' | 'register'>('login');
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [fullName, setFullName] = useState('');
  const [email, setEmail] = useState('');
  const [phone, setPhone] = useState('');
  const [loading, setLoading] = useState(false);

  const handleSubmit = async () => {
    if (!username.trim() || !password) {
      Alert.alert('Thiếu thông tin', 'Vui lòng nhập tên đăng nhập và mật khẩu.');
      return;
    }
    setLoading(true);
    try {
      if (mode === 'login') {
        await login(username.trim(), password);
      } else {
        if (!fullName.trim() || !email.trim() || !phone.trim()) {
          Alert.alert('Thiếu thông tin', 'Vui lòng nhập đầy đủ Họ tên, Email và SĐT.');
          return;
        }
        await registerApi({
          username: username.trim(),
          password,
          full_name: fullName.trim(),
          email: email.trim(),
          phone: phone.trim(),
        });
        Alert.alert('Thành công', 'Đăng ký tài khoản thành công! Vui lòng đăng nhập.');
        setMode('login');
        setPassword('');
      }
    } catch (err: any) {
      Alert.alert('Lỗi', err?.response?.data?.detail || err?.message || 'Thao tác thất bại');
    } finally {
      setLoading(false);
    }
  };

  return (
    <GardenBackground>
      <KeyboardAvoidingView
        style={styles.container}
        behavior={Platform.OS === 'ios' ? 'padding' : undefined}
      >
        <ScrollView contentContainerStyle={styles.scroll} keyboardShouldPersistTaps="handled">
          <View style={styles.card}>
            <View style={styles.logoBox}>
              <Ionicons name="leaf" size={32} color="#ffffff" />
            </View>
            <Text style={styles.title}>AgriSmart</Text>
            <Text style={styles.subtitle}>
              Hệ thống nhận diện bệnh cây &amp; hỗ trợ chăm sóc thông minh
            </Text>

            <View style={styles.tabs}>
              <Pressable
                onPress={() => setMode('login')}
                style={[styles.tab, mode === 'login' && styles.tabActive]}
              >
                <Text style={[styles.tabText, mode === 'login' && styles.tabTextActive]}>
                  Đăng nhập
                </Text>
              </Pressable>
              <Pressable
                onPress={() => setMode('register')}
                style={[styles.tab, mode === 'register' && styles.tabActive]}
              >
                <Text style={[styles.tabText, mode === 'register' && styles.tabTextActive]}>
                  Đăng ký
                </Text>
              </Pressable>
            </View>

            <Text style={styles.label}>Tên đăng nhập</Text>
            <TextInput
              style={styles.input}
              value={username}
              onChangeText={setUsername}
              autoCapitalize="none"
              placeholder="vd: nongdan1 / nguoivanhanh / nguoixem"
              placeholderTextColor="#64748b"
            />

            <Text style={styles.label}>Mật khẩu</Text>
            <TextInput
              style={styles.input}
              value={password}
              onChangeText={setPassword}
              secureTextEntry
              placeholder="••••••"
              placeholderTextColor="#64748b"
            />

            {mode === 'register' && (
              <>
                <Text style={styles.label}>Họ và tên</Text>
                <TextInput
                  style={styles.input}
                  value={fullName}
                  onChangeText={setFullName}
                  placeholder="Nguyễn Văn A"
                  placeholderTextColor="#64748b"
                />
                <Text style={styles.label}>Email</Text>
                <TextInput
                  style={styles.input}
                  value={email}
                  onChangeText={setEmail}
                  keyboardType="email-address"
                  autoCapitalize="none"
                  placeholder="nongdan1@gmail.com"
                  placeholderTextColor="#64748b"
                />
                <Text style={styles.label}>Số điện thoại</Text>
                <TextInput
                  style={styles.input}
                  value={phone}
                  onChangeText={setPhone}
                  keyboardType="phone-pad"
                  placeholder="0901234567"
                  placeholderTextColor="#64748b"
                />
              </>
            )}

            <Pressable
              onPress={handleSubmit}
              disabled={loading}
              style={[styles.btn, loading && { opacity: 0.6 }]}
            >
              {loading ? (
                <ActivityIndicator color="#ffffff" />
              ) : (
                <Text style={styles.btnText}>
                  {mode === 'login' ? 'Đăng nhập' : 'Đăng ký tài khoản'}
                </Text>
              )}
            </Pressable>

            <Text style={styles.serverText}>Server: {BASE_URL}</Text>
          </View>
        </ScrollView>
      </KeyboardAvoidingView>
    </GardenBackground>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1 },
  scroll: { flexGrow: 1, justifyContent: 'center', padding: 20 },
  card: {
    backgroundColor: 'rgba(15, 23, 42, 0.84)',
    borderRadius: 28,
    padding: 24,
    borderWidth: 1,
    borderColor: COLORS.border,
  },
  logoBox: {
    width: 60,
    height: 60,
    borderRadius: 18,
    backgroundColor: COLORS.primary,
    alignItems: 'center',
    justifyContent: 'center',
    alignSelf: 'center',
    marginBottom: 12,
  },
  title: { fontSize: 22, fontWeight: '800', color: COLORS.text, textAlign: 'center' },
  subtitle: { fontSize: 12, color: COLORS.textMuted, textAlign: 'center', marginTop: 4, marginBottom: 18 },
  tabs: {
    flexDirection: 'row',
    backgroundColor: 'rgba(30, 41, 59, 0.9)',
    borderRadius: 14,
    padding: 4,
    marginBottom: 16,
  },
  tab: { flex: 1, paddingVertical: 8, borderRadius: 10, alignItems: 'center' },
  tabActive: { backgroundColor: COLORS.primary },
  tabText: { fontSize: 13, fontWeight: '600', color: COLORS.textMuted },
  tabTextActive: { color: '#ffffff' },
  label: { fontSize: 12, fontWeight: '600', color: '#cbd5e1', marginBottom: 4, marginTop: 10 },
  input: {
    borderWidth: 1,
    borderColor: COLORS.border,
    borderRadius: 14,
    paddingHorizontal: 12,
    paddingVertical: 11,
    fontSize: 14,
    color: COLORS.text,
    backgroundColor: 'rgba(30, 41, 59, 0.8)',
  },
  btn: {
    backgroundColor: COLORS.primary,
    borderRadius: 14,
    paddingVertical: 14,
    alignItems: 'center',
    marginTop: 20,
  },
  btnText: { color: '#ffffff', fontSize: 15, fontWeight: '700' },
  serverText: { fontSize: 11, color: COLORS.textMuted, textAlign: 'center', marginTop: 14 },
});
