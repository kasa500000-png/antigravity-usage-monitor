import React from 'react';
import { StyleSheet, Text, View } from 'react-native';
import type { AgentUsageSnapshot, UsageSnapshot } from '../types/usage';

interface Props {
  snapshot: UsageSnapshot | null;
  agent?: AgentUsageSnapshot | null;
}

function formatCompactTokens(tokens: number): string {
  if (tokens >= 1_000_000) {
    return `${(tokens / 1_000_000).toFixed(2)}M`;
  }
  if (tokens >= 1_000) {
    return `${(tokens / 1_000).toFixed(1)}K`;
  }
  return String(tokens);
}

export function WindowBreakdownCard({ snapshot, agent }: Props) {
  const target = agent || snapshot;
  if (!target) {
    return null;
  }

  return (
    <View style={styles.card}>
      <Text style={styles.title}>
        {agent ? `${agent.name} · ` : ''}기간별 토큰 및 모델 사용 내역
      </Text>

      <View style={styles.row}>
        <View style={styles.box}>
          <Text style={styles.boxLabel}>최근 5시간</Text>
          <Text style={styles.boxValue}>{formatCompactTokens(target.fiveHour.weightedTokens)}</Text>
          <Text style={styles.boxSub}>{target.fiveHour.invocations}회 호출</Text>
        </View>
        <View style={styles.box}>
          <Text style={styles.boxLabel}>오늘</Text>
          <Text style={styles.boxValue}>{formatCompactTokens(target.today.weightedTokens)}</Text>
          <Text style={styles.boxSub}>{target.today.invocations}회 호출</Text>
        </View>
        <View style={styles.box}>
          <Text style={styles.boxLabel}>최근 7일</Text>
          <Text style={styles.boxValue}>{formatCompactTokens(target.weekly.weightedTokens)}</Text>
          <Text style={styles.boxSub}>{target.weekly.invocations}회 호출</Text>
        </View>
      </View>

      <Text style={styles.sectionTitle}>5시간 모델별 비중</Text>
      {target.fiveHour.byModel.length === 0 ? (
        <Text style={styles.emptyText}>최근 5시간 내 모델 호출 기록이 없습니다.</Text>
      ) : (
        target.fiveHour.byModel.slice(0, 5).map((entry) => {
          const share =
            target.fiveHour.weightedTokens > 0
              ? Math.round((entry.weightedTokens / target.fiveHour.weightedTokens) * 100)
              : 0;
          return (
            <View key={entry.model} style={styles.modelItem}>
              <View style={styles.modelTop}>
                <Text style={styles.modelName}>{entry.model}</Text>
                <Text style={styles.modelMeta}>
                  {entry.invocations}회 · {formatCompactTokens(entry.weightedTokens)} ({share}%)
                </Text>
              </View>
              <View style={styles.modelTrack}>
                <View style={[styles.modelFill, { width: `${share}%` }]} />
              </View>
            </View>
          );
        })
      )}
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
  title: {
    color: '#F1F5F9',
    fontSize: 16,
    fontWeight: '700',
  },
  row: {
    flexDirection: 'row',
    gap: 8,
  },
  box: {
    flex: 1,
    backgroundColor: '#0F1520',
    borderColor: '#232D40',
    borderWidth: 1,
    borderRadius: 10,
    padding: 10,
  },
  boxLabel: {
    color: '#8B98B0',
    fontSize: 11,
  },
  boxValue: {
    color: '#F8FAFC',
    fontSize: 15,
    fontWeight: '700',
    marginTop: 4,
  },
  boxSub: {
    color: '#94A3B8',
    fontSize: 11,
    marginTop: 2,
  },
  sectionTitle: {
    color: '#CBD5E1',
    fontSize: 13,
    fontWeight: '600',
  },
  emptyText: {
    color: '#64748B',
    fontSize: 12,
  },
  modelItem: {
    gap: 4,
  },
  modelTop: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    gap: 8,
  },
  modelName: {
    color: '#E2E8F0',
    fontSize: 12,
    flex: 1,
  },
  modelMeta: {
    color: '#94A3B8',
    fontSize: 12,
  },
  modelTrack: {
    height: 6,
    borderRadius: 999,
    backgroundColor: '#1E293B',
    overflow: 'hidden',
  },
  modelFill: {
    height: '100%',
    borderRadius: 999,
    backgroundColor: '#60A5FA',
  },
});
