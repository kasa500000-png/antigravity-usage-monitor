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

  const agentCount = monitor.snapshot?.agents?.length ?? 0;
  const headerTitle = agentCount > 1 ? `Agent Usage (${agentCount})` : 'Antigravity Usage';
  const headerStatusText =
    monitor.cloudSession?.email ||
    (monitor.settings.connectionMode === 'local' ? '로컬 브릿지' : '로그인 필요');

  return (
    <SafeAreaView style={styles.container} edges={['top', 'bottom', 'left', 'right']}>
      <StatusBar style="light" />

      <View style={styles.header}>
        <View style={styles.headerInner}>
          <View style={styles.titleRow}>
            <View style={styles.brandWrap}>
              <View style={styles.brandMark}>
                <View style={styles.brandRingOuter} />
                <View style={styles.brandCore} />
              </View>
              <Text style={styles.headerTitle} numberOfLines={1}>
                {headerTitle}
              </Text>
            </View>
            <View style={styles.accountBadge}>
              <View
                style={[
                  styles.accountDot,
                  { backgroundColor: monitor.connected ? '#22C55E' : '#64748B' },
                ]}
              />
              <Text style={styles.accountBadgeText} numberOfLines={1} ellipsizeMode="middle">
                {headerStatusText}
              </Text>
            </View>
          </View>

          <View style={styles.tabBar}>
            <Pressable
              style={[styles.tabBtn, activeTab === 'dashboard' && styles.tabBtnActive]}
              onPress={() => setActiveTab('dashboard')}
            >
              <Text style={[styles.tabText, activeTab === 'dashboard' && styles.tabTextActive]}>
                대시보드
              </Text>
            </Pressable>
            <Pressable
              style={[styles.tabBtn, activeTab === 'settings' && styles.tabBtnActive]}
              onPress={() => setActiveTab('settings')}
            >
              <Text style={[styles.tabText, activeTab === 'settings' && styles.tabTextActive]}>
                설정 및 연동
              </Text>
            </Pressable>
          </View>
        </View>
      </View>

      <View style={styles.bodyWrap}>
        {activeTab === 'dashboard' ? (
          <DashboardScreen monitor={monitor} />
        ) : (
          <SettingsScreen monitor={monitor} />
        )}
      </View>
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
    backgroundColor: '#070B14',
  },
  header: {
    paddingHorizontal: 16,
    paddingTop: 10,
    paddingBottom: 12,
    borderBottomWidth: 1,
    borderBottomColor: '#1A2334',
    backgroundColor: '#0A0F1A',
  },
  headerInner: {
    width: '100%',
    maxWidth: 680,
    alignSelf: 'center',
    gap: 10,
  },
  titleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 10,
  },
  brandWrap: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    flexShrink: 1,
  },
  brandMark: {
    width: 22,
    height: 22,
    borderRadius: 7,
    backgroundColor: '#0F172A',
    borderWidth: 1.5,
    borderColor: '#22C55E',
    alignItems: 'center',
    justifyContent: 'center',
  },
  brandRingOuter: {
    position: 'absolute',
    width: 12,
    height: 12,
    borderRadius: 6,
    borderWidth: 1.5,
    borderColor: '#38BDF8',
  },
  brandCore: {
    width: 4,
    height: 4,
    borderRadius: 2,
    backgroundColor: '#FFFFFF',
  },
  headerTitle: {
    color: '#F8FAFC',
    fontSize: 19,
    fontWeight: '800',
    letterSpacing: -0.3,
  },
  accountBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    backgroundColor: '#131A26',
    borderColor: '#232D40',
    borderWidth: 1,
    borderRadius: 999,
    paddingHorizontal: 10,
    paddingVertical: 5,
    maxWidth: 190,
    flexShrink: 1,
  },
  accountDot: {
    width: 6,
    height: 6,
    borderRadius: 3,
  },
  accountBadgeText: {
    color: '#93C5FD',
    fontSize: 11,
    fontWeight: '600',
    flexShrink: 1,
  },
  tabBar: {
    flexDirection: 'row',
    backgroundColor: '#111827',
    borderColor: '#1F2937',
    borderWidth: 1,
    borderRadius: 12,
    padding: 4,
    gap: 4,
  },
  tabBtn: {
    flex: 1,
    paddingVertical: 8,
    borderRadius: 9,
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
  bodyWrap: {
    flex: 1,
  },
});
