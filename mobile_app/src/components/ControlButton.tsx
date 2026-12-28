// src/components/ControlButton.tsx
import React, { useState } from 'react';
import { ActivityIndicator, Alert, Pressable, StyleSheet, Text } from 'react-native';
import { COLORS } from '../constants/config';

interface Props {
  label: string;
  confirmTitle?: string;
  confirmMessage?: string;
  disabled?: boolean;
  danger?: boolean;
  onConfirm: () => Promise<void>;
}

export function ControlButton({
  label,
  confirmTitle = 'Xác nhận thao tác',
  confirmMessage = 'Bạn có chắc chắn muốn thực hiện lệnh điều khiển này?',
  disabled = false,
  danger = false,
  onConfirm,
}: Props) {
  const [busy, setBusy] = useState(false);

  const handlePress = () => {
    Alert.alert(confirmTitle, confirmMessage, [
      { text: 'Hủy', style: 'cancel' },
      {
        text: 'Xác nhận',
        style: danger ? 'destructive' : 'default',
        onPress: async () => {
          setBusy(true);
          try {
            await onConfirm();
          } finally {
            setBusy(false);
          }
        },
      },
    ]);
  };

  return (
    <Pressable
      onPress={handlePress}
      disabled={disabled || busy}
      style={({ pressed }) => [
        styles.btn,
        { backgroundColor: danger ? COLORS.danger : COLORS.primary },
        (disabled || busy) && styles.disabled,
        pressed && { opacity: 0.85 },
      ]}
    >
      {busy ? (
        <ActivityIndicator color="#ffffff" />
      ) : (
        <Text style={styles.text}>{label}</Text>
      )}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  btn: {
    borderRadius: 14,
    paddingVertical: 14,
    paddingHorizontal: 18,
    alignItems: 'center',
    justifyContent: 'center',
  },
  disabled: {
    opacity: 0.5,
  },
  text: {
    color: '#ffffff',
    fontSize: 15,
    fontWeight: '700',
  },
});
