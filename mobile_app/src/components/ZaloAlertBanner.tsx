// src/components/ZaloAlertBanner.tsx
import React, { useEffect, useRef } from 'react';
import { Animated, Platform, Pressable, StyleSheet, Text, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import type { EscalationAlertPayload } from '../types';

interface Props {
  alert: EscalationAlertPayload | null;
  onPress: () => void;
  onDismiss: () => void;
}

export function ZaloAlertBanner({ alert, onPress, onDismiss }: Props) {
  const slideAnim = useRef(new Animated.Value(-140)).current;

  useEffect(() => {
    if (!alert) return;
    slideAnim.setValue(-140);
    Animated.spring(slideAnim, {
      toValue: 0,
      useNativeDriver: true,
      tension: 75,
      friction: 10,
    }).start();

    const timer = setTimeout(() => {
      onDismiss();
    }, 6500);
    return () => clearTimeout(timer);
  }, [alert, onDismiss, slideAnim]);

  if (!alert) return null;

  const isCritical = alert.severity === 'critical' || alert.level >= 3;

  return (
    <Animated.View
      style={[
        styles.wrapper,
        {
          transform: [{ translateY: slideAnim }],
        },
      ]}
    >
      <Pressable onPress={onPress} style={styles.card}>
        <View style={[styles.avatar, isCritical && styles.avatarDanger]}>
          <Ionicons
            name={isCritical ? 'warning' : 'chatbubble-ellipses'}
            size={22}
            color="#ffffff"
          />
        </View>

        <View style={styles.bodyWrap}>
          <View style={styles.topRow}>
            <Text style={styles.sender}>AgriSmart Tin nhắn</Text>
            <Text style={styles.time}>{alert.time_hhmm || 'Vừa xong'}</Text>
          </View>
          <Text style={styles.title} numberOfLines={1}>
            {alert.title || 'Cảnh báo vườn ớt'}
          </Text>
          <Text style={styles.msg} numberOfLines={2}>
            {alert.body}
          </Text>
          <Text style={styles.hint}>Chạm để mở chi tiết &amp; phản hồi →</Text>
        </View>

        <Pressable
          onPress={(e) => {
            e.stopPropagation();
            onDismiss();
          }}
          hitSlop={10}
          style={styles.closeBtn}
        >
          <Ionicons name="close" size={16} color="#94a3b8" />
        </Pressable>
      </Pressable>
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  wrapper: {
    position: 'absolute',
    top: Platform.OS === 'ios' ? 52 : 36,
    left: 12,
    right: 12,
    zIndex: 9999,
  },
  card: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 11,
    backgroundColor: 'rgba(15, 23, 42, 0.96)',
    borderRadius: 18,
    padding: 13,
    borderWidth: 1,
    borderColor: 'rgba(56, 189, 248, 0.45)',
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 8 },
    shadowOpacity: 0.35,
    shadowRadius: 14,
    elevation: 12,
  },
  avatar: {
    width: 42,
    height: 42,
    borderRadius: 13,
    backgroundColor: '#0068ff',
    alignItems: 'center',
    justifyContent: 'center',
    marginTop: 2,
  },
  avatarDanger: {
    backgroundColor: '#dc2626',
  },
  bodyWrap: {
    flex: 1,
  },
  topRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    gap: 8,
  },
  sender: {
    fontSize: 11,
    fontWeight: '700',
    color: '#38bdf8',
  },
  time: {
    fontSize: 10.5,
    color: '#94a3b8',
  },
  title: {
    fontSize: 13.5,
    fontWeight: '800',
    color: '#ffffff',
    marginTop: 2,
  },
  msg: {
    fontSize: 12,
    color: '#e2e8f0',
    marginTop: 2,
    lineHeight: 16,
  },
  hint: {
    fontSize: 10.5,
    fontWeight: '700',
    color: '#4ade80',
    marginTop: 4,
  },
  closeBtn: {
    padding: 2,
  },
});
