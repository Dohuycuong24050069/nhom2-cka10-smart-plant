// app/(tabs)/history.tsx
import React, { useState } from 'react';
import { FlatList, Pressable, StyleSheet, Text, View } from 'react-native';
import { usePolling } from '../../src/hooks/usePolling';
import { getAiHistoryApi, getSprayLogsApi } from '../../src/api/devices';
import { GardenBackground } from '../../src/components/GardenBackground';
import { COLORS } from '../../src/constants/config';

export default function HistoryScreen() {
  const [tab, setTab] = useState<'spray' | 'ai'>('spray');
  const sprayLogs = usePolling(() => getSprayLogsApi(1, 20), 8000);
  const aiLogs = usePolling(() => getAiHistoryApi(20), 8000);

  return (
    <GardenBackground>
      <View style={styles.container}>
      <View style={styles.tabs}>
        <Pressable onPress={() => setTab('spray')} style={[styles.tab, tab === 'spray' && styles.tabActive]}>
          <Text style={[styles.tabText, tab === 'spray' && styles.tabTextActive]}>Lịch sử phun</Text>
        </Pressable>
        <Pressable onPress={() => setTab('ai')} style={[styles.tab, tab === 'ai' && styles.tabActive]}>
          <Text style={[styles.tabText, tab === 'ai' && styles.tabTextActive]}>Nhận diện AI</Text>
        </Pressable>
      </View>

      {tab === 'spray' ? (
        <FlatList
          data={sprayLogs.data || []}
          keyExtractor={(item) => String(item.id)}
          refreshing={sprayLogs.loading}
          onRefresh={sprayLogs.refresh}
          contentContainerStyle={styles.list}
          ListEmptyComponent={<Text style={styles.empty}>Chưa có lịch sử phun/tưới.</Text>}
          renderItem={({ item }) => (
            <View style={styles.card}>
              <Text style={styles.title}>{item.pump_name} • {item.duration_sec}s</Text>
              <Text style={styles.sub}>{item.note || item.action_type}</Text>
              <Text style={styles.meta}>{item.time} • {item.source}</Text>
            </View>
          )}
        />
      ) : (
        <FlatList
          data={aiLogs.data || []}
          keyExtractor={(item) => String(item.id)}
          refreshing={aiLogs.loading}
          onRefresh={aiLogs.refresh}
          contentContainerStyle={styles.list}
          ListEmptyComponent={<Text style={styles.empty}>Chưa có sự kiện nhận diện AI.</Text>}
          renderItem={({ item }) => (
            <View style={styles.card}>
              <Text style={styles.title}>
                {item.label} ({Math.round(item.confidence * 100)}%)
              </Text>
              <Text style={styles.sub}>{item.action_taken || `Cây: ${item.crop}`}</Text>
              <Text style={styles.meta}>{item.time}</Text>
            </View>
          )}
        />
      )}
      </View>
    </GardenBackground>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: 'transparent', padding: 16 },
  tabs: { flexDirection: 'row', backgroundColor: COLORS.card, borderRadius: 12, padding: 4, marginBottom: 12, borderWidth: 1, borderColor: COLORS.border },
  tab: { flex: 1, paddingVertical: 8, borderRadius: 9, alignItems: 'center' },
  tabActive: { backgroundColor: COLORS.primary },
  tabText: { fontSize: 13, fontWeight: '600', color: COLORS.textMuted },
  tabTextActive: { color: '#ffffff' },
  list: { paddingBottom: 24 },
  card: { backgroundColor: COLORS.card, borderRadius: 14, padding: 14, marginBottom: 10, borderWidth: 1, borderColor: COLORS.border },
  title: { fontSize: 14, fontWeight: '700', color: COLORS.text },
  sub: { fontSize: 12, color: COLORS.textMuted, marginTop: 4 },
  meta: { fontSize: 11, color: COLORS.textMuted, marginTop: 4 },
  empty: { textAlign: 'center', color: COLORS.textMuted, marginTop: 40 },
});
