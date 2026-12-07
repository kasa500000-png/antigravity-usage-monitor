import React from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import type { AgentUsageSnapshot } from '../types/usage';

interface Props {
  agents: AgentUsageSnapshot[];
  selectedAgentId: 'all' | string;
  onSelectAgent: (id: 'all' | string) => void;
}

export function getTierColors(tier: string): { text: string; bg: string; border: string } {
  const normalized = String(tier || '').toLowerCase();
  if (normalized === 'ultra' || normalized === 'ultimate' || normalized === 'max') {
    return {
      text: '#C084FC',
      bg: 'rgba(168, 85, 247, 0.16)',
      border: 'rgba(192, 132, 252, 0.4)',
    };
  }
  if (normalized === 'pro') {
    return {
      text: '#38BDF8',
      bg: 'rgba(56, 189, 248, 0.14)',
      border: 'rgba(56, 189, 248, 0.4)',
    };
  }
  if (normalized === 'plus') {
    return {
      text: '#34D399',
      bg: 'rgba(16, 185, 129, 0.15)',
      border: 'rgba(52, 211, 153, 0.4)',
    };
  }
  if (normalized === 'team' || normalized === 'enterprise' || normalized === 'business') {
    return {
      text: '#FBBF24',
      bg: 'rgba(245, 158, 11, 0.15)',
      border: 'rgba(251, 191, 36, 0.4)',
    };
  }
  return {
    text: '#CBD5E1',
    bg: 'rgba(148, 163, 184, 0.14)',
    border: 'rgba(148, 163, 184, 0.3)',
  };
}

export function AgentSelectorBar({ agents, selectedAgentId, onSelectAgent }: Props) {
  if (agents.length === 0) {
    return null;
  }

  if (agents.length === 1) {
    const sole = agents[0];
    const tierStyle = getTierColors(sole.planTier);
    return (
      <View style={styles.singleBar}>
        <View style={styles.singleLeft}>
          <View style={[styles.agentDot, { backgroundColor: sole.accentColor || '#22C55E' }]} />
          <Text style={styles.singleName}>{sole.name}</Text>
        </View>
        <View style={styles.singleRight}>
          <View style={[styles.tierPill, { backgroundColor: tierStyle.bg, borderColor: tierStyle.border }]}>
            <Text style={[styles.tierPillText, { color: tierStyle.text }]}>{sole.planTierLabel}</Text>
          </View>
          <Text style={styles.detectedHint}>
            {sole.planTierDetectedBy === 'config' ? '설정 등급' : '등급 자동감지'}
          </Text>
        </View>
      </View>
    );
  }

  return (
    <ScrollView
      horizontal
      showsHorizontalScrollIndicator={false}
      contentContainerStyle={styles.scrollContent}
    >
      <Pressable
        style={[styles.tabPill, selectedAgentId === 'all' && styles.tabPillActive]}
        onPress={() => onSelectAgent('all')}
      >
        <Text style={[styles.tabText, selectedAgentId === 'all' && styles.tabTextActive]}>
          전체 요약 ({agents.length})
        </Text>
      </Pressable>

      {agents.map((agent) => {
        const active = selectedAgentId === agent.id;
        const tierStyle = getTierColors(agent.planTier);
        return (
          <Pressable
            key={agent.id}
            style={[styles.tabPill, active && styles.tabPillActive]}
            onPress={() => onSelectAgent(agent.id)}
          >
            <View style={[styles.agentDot, { backgroundColor: agent.accentColor || '#60A5FA' }]} />
            <Text style={[styles.tabText, active && styles.tabTextActive]}>{agent.name}</Text>
            <View
              style={[
                styles.tierPill,
                active
                  ? { backgroundColor: 'rgba(255,255,255,0.18)', borderColor: 'rgba(255,255,255,0.35)' }
                  : { backgroundColor: tierStyle.bg, borderColor: tierStyle.border },
              ]}
            >
              <Text style={[styles.tierPillText, { color: active ? '#FFFFFF' : tierStyle.text }]}>
                {agent.planTierLabel}
              </Text>
            </View>
          </Pressable>
        );
      })}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  scrollContent: {
    flexDirection: 'row',
    gap: 8,
    paddingVertical: 2,
  },
  singleBar: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    backgroundColor: '#121926',
    borderColor: '#232D40',
    borderWidth: 1,
    borderRadius: 12,
    paddingHorizontal: 14,
    paddingVertical: 9,
  },
  singleLeft: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  singleName: {
    color: '#F1F5F9',
    fontSize: 13.5,
    fontWeight: '700',
  },
  singleRight: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  detectedHint: {
    color: '#94A3B8',
    fontSize: 11.5,
    fontWeight: '600',
  },
  tabPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 7,
    backgroundColor: '#121926',
    borderColor: '#232D40',
    borderWidth: 1,
    borderRadius: 999,
    paddingHorizontal: 13,
    paddingVertical: 8,
  },
  tabPillActive: {
    backgroundColor: '#2563EB',
    borderColor: '#3B82F6',
  },
  agentDot: {
    width: 7,
    height: 7,
    borderRadius: 3.5,
  },
  tabText: {
    color: '#CBD5E1',
    fontSize: 13,
    fontWeight: '700',
  },
  tabTextActive: {
    color: '#FFFFFF',
  },
  tierPill: {
    borderWidth: 1,
    borderRadius: 999,
    paddingHorizontal: 7,
    paddingVertical: 1.5,
  },
  tierPillText: {
    fontSize: 10.5,
    fontWeight: '800',
    letterSpacing: 0.3,
  },
});
