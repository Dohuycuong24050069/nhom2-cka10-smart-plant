// src/components/AlertItem.tsx
import React from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { COLORS } from '../constants/config';
import type { AlertItemData } from '../types';

export function AlertItem({ item }: { item: AlertItemData }) {
  const map = {
    danger: { bg: COLORS.dangerLight, color: COLORS.danger, icon: 'alert-circle' as const },
    warning: { bg: COLORS.warningLight, color: COLORS.warning, icon: 'warning' as const },
    info: { bg: COLORS.infoLight, color: COLORS.info, icon: 'information-circle' as const },
  }[item.level];

  return (
    <View style={[styles.row, { backgroundColor: map.bg }]}>
      <Ionicons name={map.icon} size={20} color={map.color} />
      <View style={styles.content}>
        <Text style={styles.msg}>{item.message}</Text>
        {item.time ? <Text style={styles.time}>{item.time}</Text> : null}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  row: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 10,
    borderRadius: 14,
    padding: 12,
    marginBottom: 8,
  },
  content: {
    flex: 1,
  },
  msg: {
    fontSize: 13,
    fontWeight: '600',
    color: COLORS.text,
  },
  time: {
    fontSize: 11,
    color: COLORS.textMuted,
    marginTop: 2,
  },
});
