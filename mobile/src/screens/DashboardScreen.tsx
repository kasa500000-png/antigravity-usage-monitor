import React from 'react';
import { RefreshControl, ScrollView, StyleSheet, Text, View } from 'react-native';
import { GoogleAccountCard } from '../components/GoogleAccountCard';
import { NotificationPreviewCard } from '../components/NotificationPreviewCard';
import { QuotaGaugeCard } from '../components/QuotaGaugeCard';
import { WindowBreakdownCard } from '../components/WindowBreakdownCard';
import type { UsageMonitorState } from '../hooks/useUsageMonitor';

interface Props {
  monitor: UsageMonitorState;
}

export function DashboardScreen({ monitor }: Props) {
  const connectionLabel =
    monitor.settings.connectionMode === 'cloud'
      ? `클라우드 동기화됨${monitor.syncedHostName ? ` (${monitor.syncedHostName})` : ''}`
      : 'Mac 로컬 브릿지 연결됨';

  return (
    <ScrollView
      style={styles.scroll}
      contentContainerStyle={styles.content}
      refreshControl={
        <RefreshControl refreshing={monitor.loading} onRefresh={monitor.refreshNow} tintColor="#60A5FA" />
      }
    >
      <GoogleAccountCard
        session={monitor.cloudSession}
        connectionMode={monitor.settings.connectionMode}
        syncedHostName={monitor.syncedHostName}
        signingIn={monitor.signingIn}
        onSignIn={() => {
          void monitor.signInGoogle();
        }}
        onSignOut={() => {
          void monitor.signOutGoogle();
        }}
      />

      <QuotaGaugeCard
        snapshot={monitor.snapshot}
        connected={monitor.connected}
        connectionLabel={connectionLabel}
        error={monitor.error}
      />

      <NotificationPreviewCard
        snapshot={monitor.snapshot}
        ongoingBarEnabled={monitor.settings.ongoingBarEnabled}
        nativeNotificationAvailable={monitor.nativeNotificationAvailable}
        notificationPermissionGranted={monitor.notificationPermissionGranted}
        iosLiveActivityAvailable={monitor.iosLiveActivityAvailable}
        loading={monitor.loading}
        onToggleOngoingBar={(enabled) => {
          void monitor.toggleOngoingBar(enabled);
        }}
        onRequestNotificationPermission={() => {
          void monitor.requestNotificationAccess();
        }}
        onRefreshNow={() => {
          void monitor.refreshNow();
        }}
      />

      <WindowBreakdownCard snapshot={monitor.snapshot} />

      {monitor.snapshot?.cliQuota?.buckets?.length ? (
        <View style={styles.card}>
          <Text style={styles.cardTitle}>CLI 공식 쿼터 버킷</Text>
          {monitor.snapshot.cliQuota.buckets.map((bucket) => (
            <View key={bucket.bucketId} style={styles.bucketRow}>
              <Text style={styles.bucketName}>{bucket.bucketId}</Text>
              <Text style={styles.bucketVal}>남음 {bucket.remainingPercent}%</Text>
            </View>
          ))}
        </View>
      ) : null}

      <Text style={styles.footerText}>
        마지막 갱신: {monitor.lastUpdatedAt ? new Date(monitor.lastUpdatedAt).toLocaleTimeString('ko-KR') : '-'}
      </Text>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  scroll: {
    flex: 1,
  },
  content: {
    width: '100%',
    maxWidth: 680,
    alignSelf: 'center',
    padding: 16,
    gap: 12,
    paddingBottom: 32,
  },
  card: {
    backgroundColor: '#131A26',
    borderColor: '#232D40',
    borderWidth: 1,
    borderRadius: 16,
    padding: 16,
    gap: 8,
  },
  cardTitle: {
    color: '#F1F5F9',
    fontSize: 15,
    fontWeight: '700',
  },
  bucketRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    paddingVertical: 4,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: '#232D40',
  },
  bucketName: {
    color: '#CBD5E1',
    fontSize: 13,
  },
  bucketVal: {
    color: '#60A5FA',
    fontSize: 13,
    fontWeight: '700',
  },
  footerText: {
    color: '#64748B',
    fontSize: 12,
    textAlign: 'center',
  },
});
