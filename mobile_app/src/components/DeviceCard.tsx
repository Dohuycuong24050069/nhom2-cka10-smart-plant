// src/components/DeviceCard.tsx
import React from 'react';
import { Pressable, StyleSheet, Switch, Text, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { COLORS } from '../constants/config';
import type { Device } from '../types';

interface Props {
  device: Device;
  onPress?: () => void;
  onQuickToggle?: () => void;
  onSetPower?: (turnOn: boolean) => void;
  canControl?: boolean;
}

export function DeviceCard({
  device,
  onPress,
  onQuickToggle,
  onSetPower,
  canControl = false,
}: Props) {
  const iconName =
    device.type === 'sensor'
      ? 'analytics-outline'
      : device.type === 'fan'
        ? 'aperture-outline'
        : 'water-outline';

  const isControllable = device.type !== 'sensor';

  return (
    <Pressable
      onPress={onPress}
      style={({ pressed }) => [
        styles.card,
        device.active && styles.cardActive,
        pressed && { opacity: 0.94 },
      ]}
    >
      <View style={styles.topRow}>
        <View
          style={[
            styles.iconBox,
            { backgroundColor: device.active ? COLORS.primary : 'rgba(30, 41, 59, 0.9)' },
          ]}
        >
          <Ionicons
            name={iconName}
            size={20}
            color={device.active ? '#ffffff' : COLORS.textMuted}
          />
        </View>

        {isControllable && canControl && (onSetPower || onQuickToggle) ? (
          <View style={styles.switchWrap}>
            <Switch
              value={device.active}
              onValueChange={(val) => (onSetPower ? onSetPower(val) : onQuickToggle?.())}
              trackColor={{ false: '#334155', true: '#16a34a' }}
              thumbColor="#ffffff"
              accessibilityLabel={`Bật tắt ${device.name}`}
            />
          </View>
        ) : (
          <View style={[styles.readOnlyPill, device.active ? styles.readOnlyOn : styles.readOnlyOff]}>
            <Text style={[styles.readOnlyText, device.active && { color: COLORS.primaryDark }]}>
              {device.active ? 'Đang bật' : 'Đang tắt'}
            </Text>
          </View>
        )}
      </View>

      <Text style={styles.title} numberOfLines={2}>
        {device.name}
      </Text>
      <Text style={styles.desc} numberOfLines={2}>
        {device.lastValue || device.description}
      </Text>

      {isControllable && canControl && onSetPower && (
        <View style={styles.actionRow}>
          <Pressable
            onPress={(e) => {
              e.stopPropagation();
              onSetPower(true);
            }}
            style={[styles.miniBtn, device.active ? styles.miniOnActive : styles.miniOnIdle]}
          >
            <Text style={[styles.miniText, device.active ? { color: '#ffffff' } : { color: '#4ade80' }]}>
              Bật
            </Text>
          </Pressable>
          <Pressable
            onPress={(e) => {
              e.stopPropagation();
              onSetPower(false);
            }}
            style={[styles.miniBtn, !device.active ? styles.miniOffIdle : styles.miniOffActive]}
          >
            <Text style={[styles.miniText, !device.active ? { color: '#cbd5e1' } : { color: '#ffffff' }]}>
              Tắt
            </Text>
          </Pressable>
        </View>
      )}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  card: {
    backgroundColor: COLORS.card,
    borderRadius: 20,
    padding: 14,
    borderWidth: 1,
    borderColor: COLORS.border,
    width: '48.5%',
    justifyContent: 'space-between',
    minHeight: 154,
  },
  cardActive: {
    borderColor: '#22c55e',
    backgroundColor: 'rgba(20, 83, 45, 0.72)',
  },
  topRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 8,
  },
  iconBox: {
    width: 36,
    height: 36,
    borderRadius: 12,
    alignItems: 'center',
    justifyContent: 'center',
  },
  switchWrap: {
    alignItems: 'flex-end',
    justifyContent: 'center',
  },
  readOnlyPill: {
    paddingHorizontal: 9,
    paddingVertical: 4,
    borderRadius: 999,
  },
  readOnlyOn: {
    backgroundColor: 'rgba(22, 163, 74, 0.28)',
  },
  readOnlyOff: {
    backgroundColor: 'rgba(51, 65, 85, 0.75)',
  },
  readOnlyText: {
    fontSize: 10.5,
    fontWeight: '700',
    color: COLORS.textMuted,
  },
  title: {
    fontSize: 13.5,
    fontWeight: '700',
    color: COLORS.text,
    lineHeight: 18,
  },
  desc: {
    fontSize: 11,
    color: COLORS.textMuted,
    marginTop: 3,
    lineHeight: 15,
  },
  actionRow: {
    flexDirection: 'row',
    gap: 6,
    marginTop: 10,
  },
  miniBtn: {
    flex: 1,
    paddingVertical: 6,
    borderRadius: 10,
    alignItems: 'center',
    justifyContent: 'center',
  },
  miniOnActive: {
    backgroundColor: COLORS.primary,
  },
  miniOnIdle: {
    backgroundColor: 'rgba(22, 163, 74, 0.24)',
    borderWidth: 1,
    borderColor: 'rgba(74, 222, 128, 0.35)',
  },
  miniOffActive: {
    backgroundColor: COLORS.danger,
  },
  miniOffIdle: {
    backgroundColor: 'rgba(51, 65, 85, 0.7)',
  },
  miniText: {
    fontSize: 11.5,
    fontWeight: '700',
  },
});
