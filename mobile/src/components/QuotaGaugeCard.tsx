import React from 'react';
import { StyleSheet, Text, View } from 'react-native';
import type { UsageSnapshot } from '../types/usage';
import { getAccentColor } from '../utils/notificationFormatter';

interface Props {
  snapshot: UsageSnapshot | null;
  connected: boolean;
  connectionLabel?: string;
  error: string | null;
}

function resolveRemainingColor(remaining: number | null): string {
  if (remaining === null) {
    return '#64748B';
  }
  if (remaining <= 10) {
    return '#EF4444';
  }
  if (remaining <= 20) {
    return '#F59E0B';
  }
  return '#22C55E';
}

export function QuotaGaugeCard({ snapshot, connected, connectionLabel, error }: Props) {
  const cli5hBucket = snapshot?.cliQuota?.buckets?.find((b) => /(^|[-_])5h($|[-_])/i.test(b.bucketId));
  const cliWeeklyBucket = snapshot?.cliQuota?.buckets?.find((b) => /weekly|7d/i.test(b.bucketId));

  const fiveHourRemainingRaw =
    snapshot?.fiveHour?.remainingPercent ?? cli5hBucket?.remainingPercent ?? snapshot?.remainingPercent ?? null;
  const fiveHourRemaining = fiveHourRemainingRaw !== null ? Math.round(fiveHourRemainingRaw) : null;
  const fiveHourUsed =
    fiveHourRemainingRaw !== null
      ? Math.round(snapshot?.fiveHour?.usedPercent ?? 100 - fiveHourRemainingRaw)
      : null;
  const fiveHourResetText = snapshot?.fiveHour?.resetText || snapshot?.resetText || '-';
  const fiveHourColor = resolveRemainingColor(fiveHourRemaining);

  const weeklyRemainingRaw =
    snapshot?.weekly?.remainingPercent ?? cliWeeklyBucket?.remainingPercent ?? null;
  const weeklyRemaining = weeklyRemainingRaw !== null ? Math.round(weeklyRemainingRaw) : null;
  const weeklyUsed =
    weeklyRemainingRaw !== null
      ? Math.round(snapshot?.weekly?.usedPercent ?? 100 - weeklyRemainingRaw)
      : null;
  const weeklyResetText = snapshot?.weekly?.resetText || (weeklyRemaining !== null ? '주간 주기' : '-');
  const weeklyColor = resolveRemainingColor(weeklyRemaining);

  return (
    <View style={styles.card}>
      <View style={styles.topRow}>
        <View style={styles.connRow}>
          <View style={[styles.dot, { backgroundColor: connected ? '#22C55E' : '#EF4444' }]} />
          <Text style={styles.connText}>
            {connected ? connectionLabel || '연결됨' : '연결 대기/오류'}
          </Text>
        </View>
        {snapshot ? (
          <View style={styles.badge}>
            <Text style={styles.badgeText}>
              {snapshot.sourceLabel} · {snapshot.planTier.toUpperCase()}
            </Text>
          </View>
        ) : null}
      </View>

      <View style={styles.splitRow}>
        <View style={styles.splitPanel}>
          <Text style={styles.label}>5시간 남은 잔량</Text>
          <Text style={[styles.heroValue, { color: fiveHourColor }]}>
            {fiveHourRemaining !== null ? `${fiveHourRemaining}%` : '--%'}
          </Text>
          <View style={styles.barTrack}>
            <View
              style={[
                styles.barFill,
                {
                  width: `${fiveHourRemaining ?? 0}%`,
                  backgroundColor: fiveHourColor,
                },
              ]}
            />
          </View>
          <Text style={styles.usedText}>사용 {fiveHourUsed !== null ? `${fiveHourUsed}%` : '--%'}</Text>
          <Text style={styles.resetText} numberOfLines={1}>
            리셋: {fiveHourResetText}
          </Text>
        </View>

        <View style={styles.splitPanel}>
          <Text style={styles.label}>일주일 남은 잔량</Text>
          <Text style={[styles.heroValue, { color: weeklyColor }]}>
            {weeklyRemaining !== null ? `${weeklyRemaining}%` : '--%'}
          </Text>
          <View style={styles.barTrack}>
            <View
              style={[
                styles.barFill,
                {
                  width: `${weeklyRemaining ?? 0}%`,
                  backgroundColor: weeklyColor,
                },
              ]}
            />
          </View>
          <Text style={styles.usedText}>사용 {weeklyUsed !== null ? `${weeklyUsed}%` : '--%'}</Text>
          <Text style={styles.resetText} numberOfLines={1}>
            리셋: {weeklyResetText}
          </Text>
        </View>
      </View>

      <View style={styles.metricsGrid}>
        <View style={styles.metricBox}>
          <Text style={styles.metricLabel}>5시간 호출</Text>
          <Text style={styles.metricValue}>{snapshot ? `${snapshot.fiveHour.invocations}회` : '-'}</Text>
        </View>
        <View style={styles.metricBox}>
          <Text style={styles.metricLabel}>주간 호출</Text>
          <Text style={styles.metricValue}>
            {snapshot ? `${snapshot.weekly.invocations}회` : '-'}
          </Text>
        </View>
        <View style={styles.metricBox}>
          <Text style={styles.metricLabel}>활성 모델</Text>
          <Text style={styles.metricValue} numberOfLines={1}>
            {snapshot?.activeModel || '-'}
          </Text>
        </View>
      </View>

      {error ? <Text style={styles.errorText}>{error}</Text> : null}
    </View>
  );
}

const styles = StyleSheet.create({
  card: {
    backgroundColor: '#131A26',
    borderColor: '#232D40',
    borderWidth: 1,
    borderRadius: 16,
    padding: 16,
    gap: 12,
  },
  topRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  connRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  dot: {
    width: 8,
    height: 8,
    borderRadius: 4,
  },
  connText: {
    color: '#CBD5E1',
    fontSize: 12,
    fontWeight: '600',
  },
  badge: {
    backgroundColor: '#1D283B',
    borderRadius: 999,
    paddingHorizontal: 10,
    paddingVertical: 4,
  },
  badgeText: {
    color: '#60A5FA',
    fontSize: 11,
    fontWeight: '600',
  },
  splitRow: {
    flexDirection: 'row',
    gap: 10,
  },
  splitPanel: {
    flex: 1,
    backgroundColor: '#0F1520',
    borderColor: '#232D40',
    borderWidth: 1,
    borderRadius: 12,
    padding: 12,
    gap: 6,
  },
  label: {
    color: '#8B98B0',
    fontSize: 12,
    fontWeight: '600',
  },
  heroValue: {
    fontSize: 32,
    fontWeight: '800',
  },
  usedText: {
    color: '#E8EEF8',
    fontSize: 13,
    fontWeight: '700',
  },
  resetText: {
    color: '#94A3B8',
    fontSize: 12,
  },
  barTrack: {
    height: 10,
    borderRadius: 999,
    backgroundColor: '#1E293B',
    overflow: 'hidden',
  },
  barFill: {
    height: '100%',
    borderRadius: 999,
  },
  metricsGrid: {
    flexDirection: 'row',
    gap: 8,
  },
  metricBox: {
    flex: 1,
    backgroundColor: '#0F1520',
    borderColor: '#232D40',
    borderWidth: 1,
    borderRadius: 10,
    padding: 10,
  },
  metricLabel: {
    color: '#8B98B0',
    fontSize: 11,
  },
  metricValue: {
    color: '#F1F5F9',
    fontSize: 14,
    fontWeight: '700',
    marginTop: 4,
  },
  errorText: {
    color: '#FCA5A5',
    fontSize: 12,
    backgroundColor: '#2A1419',
    padding: 8,
    borderRadius: 8,
  },
});
