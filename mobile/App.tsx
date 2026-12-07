import { StatusBar } from 'expo-status-bar';
import React, { useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { SafeAreaProvider, SafeAreaView } from 'react-native-safe-area-context';
import { useUsageMonitor } from './src/hooks/useUsageMonitor';
import { DashboardScreen } from './src/screens/DashboardScreen';
import { SettingsScreen } from './src/screens/SettingsScreen';

type TabKey = 'dashboard' | 'settings';

function AppShell() {
  const [activeTab, setActiveTab] = useState<TabKey>('dashboard');
  const monitor = useUsageMonitor();

  return (
    <SafeAreaView style={styles.container} edges={['top', 'bottom', 'left', 'right']}>
      <StatusBar style="light" />

      <View style={styles.header}>
        <View style={styles.titleRow}>
          <Text style={styles.headerTitle}>Antigravity Usage</Text>
          <View style={styles.accountBadge}>
            <Text style={styles.accountBadgeText} numberOfLines={1}>
              {monitor.cloudSession?.email ||
                (monitor.settings.connectionMode === 'local' ? '로컬 브릿지' : '로그인 필요')}
            </Text>
          </View>
        </View>
        <View style={styles.tabBar}>
          <Pressable
            style={[styles.tabBtn, activeTab === 'dashboard' && styles.tabBtnActive]}
            onPress={() => setActiveTab('dashboard')}
          >
            <Text style={[styles.tabText, activeTab === 'dashboard' && styles.tabTextActive]}>대시보드</Text>
          </Pressable>
          <Pressable
            style={[styles.tabBtn, activeTab === 'settings' && styles.tabBtnActive]}
            onPress={() => setActiveTab('settings')}
          >
            <Text style={[styles.tabText, activeTab === 'settings' && styles.tabTextActive]}>설정 및 연동</Text>
          </Pressable>
        </View>
      </View>

      {activeTab === 'dashboard' ? (
        <DashboardScreen monitor={monitor} />
      ) : (
        <SettingsScreen monitor={monitor} />
      )}
    </SafeAreaView>
  );
}

export default function App() {
  return (
    <SafeAreaProvider>
      <AppShell />
    </SafeAreaProvider>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: '#0B0F17',
  },
  header: {
    paddingHorizontal: 16,
    paddingTop: 8,
    paddingBottom: 12,
    borderBottomWidth: 1,
    borderBottomColor: '#1E293B',
    gap: 10,
  },
  headerTitle: {
    color: '#F8FAFC',
    fontSize: 20,
    fontWeight: '800',
  },
  titleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
  },
  accountBadge: {
    backgroundColor: '#131A26',
    borderColor: '#232D40',
    borderWidth: 1,
    borderRadius: 999,
    paddingHorizontal: 10,
    paddingVertical: 4,
    maxWidth: 190,
  },
  accountBadgeText: {
    color: '#93C5FD',
    fontSize: 11,
    fontWeight: '600',
  },
  tabBar: {
    flexDirection: 'row',
    backgroundColor: '#131A26',
    borderRadius: 10,
    padding: 4,
    gap: 4,
  },
  tabBtn: {
    flex: 1,
    paddingVertical: 8,
    borderRadius: 8,
    alignItems: 'center',
  },
  tabBtnActive: {
    backgroundColor: '#2563EB',
  },
  tabText: {
    color: '#94A3B8',
    fontSize: 13,
    fontWeight: '700',
  },
  tabTextActive: {
    color: '#FFFFFF',
  },
});
