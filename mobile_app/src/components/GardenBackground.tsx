// src/components/GardenBackground.tsx
import React from 'react';
import { ImageBackground, StyleSheet, View } from 'react-native';

const CHILI_BG = require('../../assets/chili-garden-bg.jpg');

export function GardenBackground({ children }: { children: React.ReactNode }) {
  return (
    <ImageBackground source={CHILI_BG} style={styles.bg} resizeMode="cover">
      <View style={styles.scrim}>{children}</View>
    </ImageBackground>
  );
}

const styles = StyleSheet.create({
  bg: {
    flex: 1,
    backgroundColor: '#020617',
  },
  scrim: {
    flex: 1,
    backgroundColor: 'rgba(2, 6, 23, 0.45)',
  },
});
