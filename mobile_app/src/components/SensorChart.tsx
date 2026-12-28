// src/components/SensorChart.tsx
import React from 'react';
import { StyleSheet, Text, View } from 'react-native';
import Svg, { Line, Polyline } from 'react-native-svg';
import { COLORS } from '../constants/config';
import type { SensorReading } from '../types';

interface Props {
  data: SensorReading[];
  metric?: 'temperature' | 'humidity' | 'soil' | 'lux';
  title?: string;
  color?: string;
}

export function SensorChart({
  data,
  metric = 'temperature',
  title = 'Biểu đồ cảm biến',
  color = COLORS.primary,
}: Props) {
  const width = 300;
  const height = 130;
  const pad = 12;

  const slice = data.slice(-20);
  const values = slice.map((d) => Number(d[metric] ?? 0));
  const minVal = values.length ? Math.min(...values) : 0;
  const maxVal = values.length ? Math.max(...values) : 100;
  const range = maxVal - minVal || 1;

  const points = values
    .map((v, idx) => {
      const x =
        values.length === 1
          ? width / 2
          : pad + (idx / (values.length - 1)) * (width - pad * 2);
      const y = height - pad - ((v - minVal) / range) * (height - pad * 2);
      return `${x.toFixed(1)},${y.toFixed(1)}`;
    })
    .join(' ');

  return (
    <View style={styles.box}>
      <View style={styles.header}>
        <Text style={styles.title}>{title}</Text>
        {values.length > 0 && (
          <Text style={[styles.latest, { color }]}>
            Hiện tại: {values[values.length - 1]}
          </Text>
        )}
      </View>

      {values.length === 0 ? (
        <Text style={styles.empty}>Chưa có dữ liệu biểu đồ</Text>
      ) : (
        <Svg width="100%" height={height} viewBox={`0 0 ${width} ${height}`}>
          <Line x1={pad} y1={pad} x2={width - pad} y2={pad} stroke="rgba(255,255,255,0.12)" strokeWidth="1" />
          <Line x1={pad} y1={height / 2} x2={width - pad} y2={height / 2} stroke="rgba(255,255,255,0.12)" strokeWidth="1" />
          <Line x1={pad} y1={height - pad} x2={width - pad} y2={height - pad} stroke="rgba(255,255,255,0.12)" strokeWidth="1" />
          <Polyline fill="none" stroke={color} strokeWidth="2.5" points={points} />
        </Svg>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  box: {
    backgroundColor: COLORS.card,
    borderRadius: 16,
    padding: 14,
    borderWidth: 1,
    borderColor: COLORS.border,
  },
  header: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 8,
  },
  title: {
    fontSize: 14,
    fontWeight: '700',
    color: COLORS.text,
  },
  latest: {
    fontSize: 13,
    fontWeight: '700',
  },
  empty: {
    textAlign: 'center',
    color: COLORS.textMuted,
    paddingVertical: 30,
    fontSize: 13,
  },
});
