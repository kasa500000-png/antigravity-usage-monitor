import React from 'react';
import { StyleSheet, Text, View } from 'react-native';
import type { AgentUsageSnapshot, UsageSnapshot } from '../types/usage';
import { getTierColors } from './AgentSelectorBar';

interface Props {
  snapshot: UsageSnapshot | null;
  agent?: AgentUsageSnapshot | null;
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

function formatPlanBadge(sourceLabel: string, planTierLabel: string): string {
  const shortSource = sourceLabel
    .replace('CLI 공식 쿼터', '공식 쿼터')
    .replace('Codex 공식 쿼터', '공식 쿼터')
    .replace('로컬 추정', '추정');
  return `${shortSource} · ${planTierLabel}`;
}

export function QuotaGaugeCard({ snapshot, agent, connected, connectionLabel, error }: Props) {
  const activeAgent = agent || (snapshot?.agents && snapshot.agents[0]) || null;
  const target = activeAgent || snapshot;

  const hasFiveHourQuota = activeAgent ? activeAgent.hasFiveHourQuota : true;
  const hasWeeklyQuota = activeAgent ? activeAgent.hasWeeklyQuota : true;

  const cli5hBucket = !activeAgent
    ? snapshot?.cliQuota?.buckets?.find((b) => /(^|[-_])5h($|[-_])/i.test(b.bucketId))
    : undefined;
  const cliWeeklyBucket = !activeAgent
    ? snapshot?.cliQuota?.buckets?.find((b) => /weekly|7d/i.test(b.bucketId))
    : undefined;

  const fiveHourRemainingRaw = hasFiveHourQuota
    ? (target?.fiveHour?.remainingPercent ?? cli5hBucket?.remainingPercent ?? target?.remainingPercent ?? null)
    : null;
  const fiveHourRemaining = fiveHourRemainingRaw !== null ? Math.round(fiveHourRemainingRaw) : null;
  const fiveHourUsed =
    fiveHourRemainingRaw !== null
      ? Math.round(target?.fiveHour?.usedPercent ?? 100 - fiveHourRemainingRaw)
      : null;
  const fiveHourResetText = target?.fiveHour?.resetText || target?.resetText || '-';
  const fiveHourColor = resolveRemainingColor(fiveHourRemaining);

  const weeklyRemainingRaw = hasWeeklyQuota
    ? (target?.weekly?.remainingPercent ?? cliWeeklyBucket?.remainingPercent ?? null)
    : null;
  const weeklyRemaining = weeklyRemainingRaw !== null ? Math.round(weeklyRemainingRaw) : null;
  const weeklyUsed =
    weeklyRemainingRaw !== null
      ? Math.round(target?.weekly?.usedPercent ?? 100 - weeklyRemainingRaw)
      : null;
  const weeklyResetText = target?.weekly?.resetText || (weeklyRemaining !== null ? '주간 주기' : '-');
  const weeklyColor = resolveRemainingColor(weeklyRemaining);

  const rawTier = activeAgent?.planTier || snapshot?.planTier || 'pro';
  const tierLabel =
    activeAgent?.planTierLabel ||
    snapshot?.planTierLabel ||
    String(rawTier).replace(/Google AI\s*/i, '').trim().toUpperCase();
  const tierColors = getTierColors(rawTier);

  return (
    <View style={styles.card}>
      <View style={styles.topRow}>
        <View style={styles.connRow}>
          <View style={[styles.dot, { backgroundColor: connected ? '#22C55E' : '#EF4444' }]} />
          <Text style={styles.connText} numberOfLines={1} ellipsizeMode="middle">
            {connected ? connectionLabel || '연결됨' : '연결 대기/오류'}
          </Text>
        </View>
        {target ? (
          <View style={[styles.badge, { backgroundColor: tierColors.bg, borderColor: tierColors.border }]}>
            <Text style={[styles.badgeText, { color: tierColors.text }]} numberOfLines={1}>
              {formatPlanBadge(target.sourceLabel, tierLabel)}
            </Text>
          </View>
        ) : null}
      </View>

      <View style={styles.splitRow}>
        {hasFiveHourQuota ? (
          <View style={styles.splitPanel}>
            <View style={[styles.panelAccent, { backgroundColor: fiveHourColor }]} />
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
            <View style={styles.metaRow}>
              <Text style={styles.usedText}>사용 {fiveHourUsed !== null ? `${fiveHourUsed}%` : '--%'}</Text>
              <Text style={styles.resetText} numberOfLines={1}>
                리셋 {fiveHourResetText}
              </Text>
            </View>
          </View>
        ) : (
          <View style={styles.splitPanel}>
            <View style={[styles.panelAccent, { backgroundColor: tierColors.text }]} />
            <Text style={styles.label}>요금제 윈도우</Text>
            <Text style={[styles.planHeroValue, { color: tierColors.text }]} numberOfLines={1}>
              {tierLabel}
            </Text>
            <Text style={styles.planSubText}>주간 통합 쿼터</Text>
            <View style={styles.metaRow}>
              {activeAgent?.credits?.balance !== null && activeAgent?.credits?.balance !== undefined ? (
                <Text style={styles.usedText}>잔여 크레딧 {activeAgent.credits.balance}</Text>
              ) : (
                <Text style={styles.usedText}>5시간 제한 없음</Text>
              )}
              <Text style={styles.resetText} numberOfLines={1}>
                {activeAgent?.planTierDetectedBy === 'official' ? '공식 등급 자동감지' : '계정 등급 연동'}
              </Text>
            </View>
          </View>
        )}

        <View style={styles.splitPanel}>
          <View style={[styles.panelAccent, { backgroundColor: weeklyColor }]} />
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
          <View style={styles.metaRow}>
            <Text style={styles.usedText}>사용 {weeklyUsed !== null ? `${weeklyUsed}%` : '--%'}</Text>
            <Text style={styles.resetText} numberOfLines={1}>
              리셋 {weeklyResetText}
            </Text>
          </View>
        </View>
      </View>

      <View style={styles.metricsGrid}>
        <View style={styles.metricBox}>
          <Text style={styles.metricLabel}>5시간 호출</Text>
          <Text style={styles.metricValue}>{target ? `${target.fiveHour.invocations}회` : '-'}</Text>
        </View>
        <View style={styles.metricBox}>
          <Text style={styles.metricLabel}>주간 호출</Text>
          <Text style={styles.metricValue}>{target ? `${target.weekly.invocations}회` : '-'}</Text>
        </View>
        <View style={[styles.metricBox, styles.modelBox]}>
          <Text style={styles.metricLabel}>활성 모델</Text>
          <Text style={styles.metricValue} numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.85}>
            {target?.activeModel || '-'}
          </Text>
        </View>
      </View>

      {error ? <Text style={styles.errorText}>{error}</Text> : null}
    </View>
  );
}

const styles = StyleSheet.create({
  card: {
    backgroundColor: '#121926',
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
    flexWrap: 'wrap',
    gap: 8,
  },
  connRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    flexShrink: 1,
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
    flexShrink: 1,
  },
  badge: {
    borderWidth: 1,
    borderRadius: 999,
    paddingHorizontal: 9,
    paddingVertical: 3.5,
  },
  badgeText: {
    fontSize: 11,
    fontWeight: '700',
  },
  splitRow: {
    flexDirection: 'row',
    gap: 10,
  },
  splitPanel: {
    flex: 1,
    backgroundColor: '#0D131F',
    borderColor: '#222D40',
    borderWidth: 1,
    borderRadius: 14,
    padding: 12,
    gap: 6,
    overflow: 'hidden',
  },
  panelAccent: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    height: 3,
  },
  label: {
    color: '#94A3B8',
    fontSize: 12,
    fontWeight: '700',
    marginTop: 2,
  },
  heroValue: {
    fontSize: 34,
    fontWeight: '800',
    letterSpacing: -0.5,
  },
  planHeroValue: {
    fontSize: 28,
    fontWeight: '800',
    letterSpacing: -0.3,
    marginTop: 2,
  },
  planSubText: {
    color: '#E2E8F0',
    fontSize: 12,
    fontWeight: '600',
  },
  barTrack: {
    height: 9,
    borderRadius: 999,
    backgroundColor: '#1E293B',
    overflow: 'hidden',
  },
  barFill: {
    height: '100%',
    borderRadius: 999,
  },
  metaRow: {
    gap: 2,
    marginTop: 2,
  },
  usedText: {
    color: '#E2E8F0',
    fontSize: 12.5,
    fontWeight: '700',
  },
  resetText: {
    color: '#94A3B8',
    fontSize: 11.5,
  },
  metricsGrid: {
    flexDirection: 'row',
    gap: 8,
  },
  metricBox: {
    flex: 1,
    backgroundColor: '#0D131F',
    borderColor: '#222D40',
    borderWidth: 1,
    borderRadius: 11,
    padding: 10,
  },
  modelBox: {
    flex: 1.45,
  },
  metricLabel: {
    color: '#8B98B0',
    fontSize: 11,
  },
  metricValue: {
    color: '#F1F5F9',
    fontSize: 13.5,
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
