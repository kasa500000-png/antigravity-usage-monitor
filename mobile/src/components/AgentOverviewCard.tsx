import React from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import type { AgentUsageSnapshot } from '../types/usage';
import { getTierColors } from './AgentSelectorBar';

interface Props {
  agents: AgentUsageSnapshot[];
  connected: boolean;
  connectionLabel?: string;
  error: string | null;
  onSelectAgent: (id: string) => void;
}

function resolveRemainingColor(remaining: number | null | undefined): string {
  if (remaining === null || remaining === undefined) {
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

function QuotaProgressRow({
  label,
  remainingPercent,
  resetText,
}: {
  label: string;
  remainingPercent: number | null | undefined;
  resetText?: string;
}) {
  if (remainingPercent === null || remainingPercent === undefined) {
    return null;
  }
  const rounded = Math.max(0, Math.min(100, Math.round(remainingPercent)));
  const color = resolveRemainingColor(rounded);

  return (
    <View style={styles.barGroup}>
      <View style={styles.barTop}>
        <Text style={styles.barLabel}>{label}</Text>
        <View style={styles.barMeta}>
          <Text style={[styles.barPct, { color }]}>{rounded}%</Text>
          <Text style={styles.barReset}>리셋 {resetText || '-'}</Text>
        </View>
      </View>
      <View style={styles.barTrack}>
        <View style={[styles.barFill, { width: `${rounded}%`, backgroundColor: color }]} />
      </View>
    </View>
  );
}

export function AgentOverviewCard({
  agents,
  connected,
  connectionLabel,
  error,
  onSelectAgent,
}: Props) {
  return (
    <View style={styles.card}>
      <View style={styles.topRow}>
        <View style={styles.connRow}>
          <View style={[styles.dot, { backgroundColor: connected ? '#22C55E' : '#EF4444' }]} />
          <Text style={styles.connText} numberOfLines={1} ellipsizeMode="middle">
            {connected ? connectionLabel || '연결됨' : '연결 대기/오류'}
          </Text>
        </View>
        <View style={styles.countBadge}>
          <Text style={styles.countBadgeText}>Agent {agents.length}개 감시 중</Text>
        </View>
      </View>

      <View style={styles.agentList}>
        {agents.map((agent) => {
          const tierColors = getTierColors(agent.planTier);
          const fhRemain = agent.hasFiveHourQuota ? agent.fiveHour?.remainingPercent : null;
          const wkRemain = agent.hasWeeklyQuota ? agent.weekly?.remainingPercent : null;

          return (
            <Pressable
              key={agent.id}
              style={({ pressed }) => [styles.agentCard, pressed && styles.agentCardPressed]}
              onPress={() => onSelectAgent(agent.id)}
            >
              <View style={styles.agentHeader}>
                <View style={styles.agentTitleWrap}>
                  <View style={[styles.agentAccentDot, { backgroundColor: agent.accentColor || '#38BDF8' }]} />
                  <Text style={styles.agentName}>{agent.name}</Text>
                  <View
                    style={[
                      styles.tierPill,
                      { backgroundColor: tierColors.bg, borderColor: tierColors.border },
                    ]}
                  >
                    <Text style={[styles.tierPillText, { color: tierColors.text }]}>
                      {agent.planTierLabel}
                    </Text>
                  </View>
                </View>

                <View style={styles.sourcePill}>
                  <Text style={styles.sourcePillText}>{agent.sourceLabel}</Text>
                </View>
              </View>

              <View style={styles.barsWrap}>
                <QuotaProgressRow
                  label="5시간 남은 잔량"
                  remainingPercent={fhRemain}
                  resetText={agent.fiveHour?.resetText}
                />
                <QuotaProgressRow
                  label="일주일 남은 잔량"
                  remainingPercent={wkRemain}
                  resetText={agent.weekly?.resetText}
                />
              </View>

              <View style={styles.agentFooter}>
                <Text style={styles.modelText} numberOfLines={1}>
                  활성 모델: <Text style={styles.modelValue}>{agent.activeModel}</Text>
                </Text>
                <View style={styles.footerRight}>
                  {agent.credits?.balance !== null && agent.credits?.balance !== undefined ? (
                    <Text style={styles.creditsTag}>크레딧 {agent.credits.balance}</Text>
                  ) : null}
                  <Text style={styles.detailLink}>상세 ›</Text>
                </View>
              </View>
            </Pressable>
          );
        })}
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
  countBadge: {
    backgroundColor: '#17253B',
    borderColor: '#253A5E',
    borderWidth: 1,
    borderRadius: 999,
    paddingHorizontal: 10,
    paddingVertical: 3.5,
  },
  countBadgeText: {
    color: '#60A5FA',
    fontSize: 11,
    fontWeight: '700',
  },
  agentList: {
    gap: 10,
  },
  agentCard: {
    backgroundColor: '#0D131F',
    borderColor: '#222D40',
    borderWidth: 1,
    borderRadius: 14,
    padding: 14,
    gap: 11,
  },
  agentCardPressed: {
    opacity: 0.88,
    borderColor: '#3B82F6',
  },
  agentHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    flexWrap: 'wrap',
    gap: 8,
  },
  agentTitleWrap: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 7,
  },
  agentAccentDot: {
    width: 8,
    height: 8,
    borderRadius: 4,
  },
  agentName: {
    color: '#F8FAFC',
    fontSize: 16,
    fontWeight: '800',
  },
  tierPill: {
    borderWidth: 1,
    borderRadius: 999,
    paddingHorizontal: 8,
    paddingVertical: 2,
  },
  tierPillText: {
    fontSize: 11,
    fontWeight: '800',
  },
  sourcePill: {
    backgroundColor: '#131C2B',
    borderColor: '#253249',
    borderWidth: 1,
    borderRadius: 999,
    paddingHorizontal: 8,
    paddingVertical: 2.5,
  },
  sourcePillText: {
    color: '#93C5FD',
    fontSize: 11,
    fontWeight: '600',
  },
  barsWrap: {
    gap: 9,
  },
  barGroup: {
    gap: 5,
  },
  barTop: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'baseline',
    gap: 8,
  },
  barLabel: {
    color: '#E2E8F0',
    fontSize: 12.5,
    fontWeight: '700',
  },
  barMeta: {
    flexDirection: 'row',
    alignItems: 'baseline',
    gap: 8,
  },
  barPct: {
    fontSize: 15,
    fontWeight: '800',
  },
  barReset: {
    color: '#94A3B8',
    fontSize: 11.5,
  },
  barTrack: {
    height: 8,
    borderRadius: 999,
    backgroundColor: '#1E293B',
    overflow: 'hidden',
  },
  barFill: {
    height: '100%',
    borderRadius: 999,
  },
  agentFooter: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingTop: 4,
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: '#1F2937',
    gap: 8,
  },
  modelText: {
    color: '#94A3B8',
    fontSize: 12,
    flex: 1,
  },
  modelValue: {
    color: '#E2E8F0',
    fontWeight: '700',
  },
  footerRight: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  creditsTag: {
    color: '#38BDF8',
    fontSize: 11.5,
    fontWeight: '700',
  },
  detailLink: {
    color: '#60A5FA',
    fontSize: 12,
    fontWeight: '700',
  },
  errorText: {
    color: '#FCA5A5',
    fontSize: 12,
    backgroundColor: '#2A1419',
    padding: 8,
    borderRadius: 8,
  },
});
