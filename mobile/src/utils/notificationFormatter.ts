import type { AgentUsageSnapshot, StatusLevel, UsageSnapshot } from '../types/usage';

export interface FormattedAgentBarSummary {
  id: string;
  name: string;
  shortName: string;
  planTierLabel: string;
  primaryLabel: string;
  primaryRemaining: number;
  primaryAccentColor: string;
  hasFiveHourQuota: boolean;
  fiveHourRemaining: number | null;
  fiveHourResetText: string;
  fiveHourAccentColor: string;
  hasWeeklyQuota: boolean;
  weeklyRemaining: number | null;
  weeklyResetText: string;
  weeklyAccentColor: string;
  activeModel: string;
  sourceLabel: string;
  creditsLabel: string | null;
}

export interface FormattedOngoingNotification {
  title: string;
  subtitle: string;
  body: string;
  progressMax: number;
  progressCurrent: number;
  accentColor: string;
  statusLevel: StatusLevel;
  fiveHourRemaining: number;
  fiveHourResetText: string;
  fiveHourAccentColor: string;
  weeklyRemaining: number;
  weeklyResetText: string;
  weeklyAccentColor: string;
  activeModel: string;
  sourceLabel: string;
  isMultiAgent: boolean;
  agents: FormattedAgentBarSummary[];
}

function getLevelForRemaining(remaining: number): StatusLevel {
  if (remaining <= 10) {
    return 'critical';
  }
  if (remaining <= 20) {
    return 'warning';
  }
  return 'ok';
}

function normalizeTierLabel(raw?: string | null): string {
  const cleaned = String(raw || 'pro')
    .replace(/Google AI\s*/i, '')
    .trim();
  if (!cleaned) {
    return 'PRO';
  }
  return cleaned.toUpperCase();
}

function clampPct(value: number | null | undefined, fallback = 0): number {
  const n = Number(value);
  if (!Number.isFinite(n)) {
    return fallback;
  }
  return Math.max(0, Math.min(100, Math.round(n)));
}

export interface AlertTrackerState {
  firedThresholds: number[];
  wasDepletedOrLow: boolean;
  lastRemainingPercent: number | null;
}

export type MultiAgentAlertTrackerState = Record<string, AlertTrackerState>;

export interface ThresholdAlertItem {
  agentId?: string;
  agentName?: string;
  kind: 'low_quota' | 'reset_recovered';
  title: string;
  body: string;
  threshold?: number;
}

export interface ThresholdAlertDecision {
  alerts: ThresholdAlertItem[];
  nextState: AlertTrackerState;
}

export interface MultiAgentThresholdAlertDecision {
  alerts: ThresholdAlertItem[];
  nextState: MultiAgentAlertTrackerState;
}

export function getAccentColor(statusLevel: StatusLevel): string {
  switch (statusLevel) {
    case 'critical':
      return '#EF4444';
    case 'warning':
      return '#F59E0B';
    default:
      return '#22C55E';
  }
}

export function getAgentsFromSnapshot(snapshot: UsageSnapshot): AgentUsageSnapshot[] {
  if (Array.isArray(snapshot.agents) && snapshot.agents.length > 0) {
    return snapshot.agents;
  }

  const cli5h = snapshot.cliQuota?.buckets?.find((b) => /(^|[-_])5h($|[-_])/i.test(b.bucketId));
  const cliWeekly = snapshot.cliQuota?.buckets?.find((b) => /weekly|7d/i.test(b.bucketId));

  const fiveHourRemaining =
    snapshot.fiveHour?.remainingPercent ?? cli5h?.remainingPercent ?? snapshot.remainingPercent;
  const weeklyRemaining =
    snapshot.weekly?.remainingPercent ?? cliWeekly?.remainingPercent ?? snapshot.remainingPercent;

  return [
    {
      id: 'antigravity',
      name: 'Antigravity',
      shortName: 'AGY',
      accentColor: '#22C55E',
      detected: true,
      source: snapshot.source,
      sourceLabel: snapshot.sourceLabel,
      planTier: snapshot.planTier,
      planTierLabel: snapshot.planTierLabel || normalizeTierLabel(snapshot.planTier),
      planTierDetectedBy: snapshot.planTierDetectedBy || (snapshot.cliQuota?.planTier ? 'official' : 'config'),
      hasFiveHourQuota: true,
      hasWeeklyQuota: true,
      remainingPercent: snapshot.remainingPercent,
      usedPercent: snapshot.usedPercent,
      primaryBucketId: snapshot.primaryBucketId,
      resetAt: snapshot.resetAt,
      resetInSeconds: snapshot.resetInSeconds,
      resetText: snapshot.resetText,
      statusLevel: snapshot.statusLevel,
      activeModel: snapshot.activeModel,
      credits: null,
      buckets: snapshot.cliQuota?.buckets || [],
      fiveHour: {
        ...snapshot.fiveHour,
        remainingPercent: fiveHourRemaining,
      },
      weekly: {
        ...snapshot.weekly,
        remainingPercent: weeklyRemaining,
      },
      today: snapshot.today,
    },
  ];
}

function summarizeAgentBar(agent: AgentUsageSnapshot): FormattedAgentBarSummary {
  const planTierLabel = agent.planTierLabel || normalizeTierLabel(agent.planTier);
  const fhRaw = agent.fiveHour?.remainingPercent;
  const wkRaw = agent.weekly?.remainingPercent;

  const hasFiveHourQuota = Boolean(agent.hasFiveHourQuota && fhRaw !== null && fhRaw !== undefined);
  const hasWeeklyQuota = Boolean(agent.hasWeeklyQuota && wkRaw !== null && wkRaw !== undefined);

  const fiveHourRemaining = hasFiveHourQuota ? clampPct(fhRaw) : null;
  const weeklyRemaining = hasWeeklyQuota ? clampPct(wkRaw) : null;

  const primaryRemaining =
    fiveHourRemaining !== null && weeklyRemaining !== null
      ? Math.min(fiveHourRemaining, weeklyRemaining)
      : fiveHourRemaining ?? weeklyRemaining ?? clampPct(agent.remainingPercent, 100);

  let primaryLabel = `${agent.shortName} · ${planTierLabel}`;
  if (fiveHourRemaining !== null && weeklyRemaining === null) {
    primaryLabel = `${agent.shortName} 5h · ${planTierLabel}`;
  } else if (weeklyRemaining !== null && fiveHourRemaining === null) {
    primaryLabel = `${agent.shortName} 주간 · ${planTierLabel}`;
  }

  const creditsLabel =
    agent.credits?.balance !== null && agent.credits?.balance !== undefined
      ? `크레딧 ${agent.credits.balance}`
      : null;

  return {
    id: agent.id,
    name: agent.name,
    shortName: agent.shortName,
    planTierLabel,
    primaryLabel,
    primaryRemaining,
    primaryAccentColor: getAccentColor(getLevelForRemaining(primaryRemaining)),
    hasFiveHourQuota,
    fiveHourRemaining,
    fiveHourResetText: agent.fiveHour?.resetText || agent.resetText || '-',
    fiveHourAccentColor: getAccentColor(getLevelForRemaining(fiveHourRemaining ?? 100)),
    hasWeeklyQuota,
    weeklyRemaining,
    weeklyResetText: agent.weekly?.resetText || '-',
    weeklyAccentColor: getAccentColor(getLevelForRemaining(weeklyRemaining ?? 100)),
    activeModel: agent.activeModel || agent.name,
    sourceLabel: agent.sourceLabel || '공식 쿼터',
    creditsLabel,
  };
}

function formatCompactAgentSegment(summary: FormattedAgentBarSummary): string {
  if (summary.hasFiveHourQuota && summary.fiveHourRemaining !== null && summary.hasWeeklyQuota && summary.weeklyRemaining !== null) {
    return `${summary.shortName} 5h ${summary.fiveHourRemaining}% · 주${summary.weeklyRemaining}%`;
  }
  if (summary.hasWeeklyQuota && summary.weeklyRemaining !== null) {
    return `${summary.shortName} 주간 ${summary.weeklyRemaining}%`;
  }
  if (summary.hasFiveHourQuota && summary.fiveHourRemaining !== null) {
    return `${summary.shortName} 5h ${summary.fiveHourRemaining}%`;
  }
  return `${summary.shortName} ${summary.primaryRemaining}%`;
}

export function formatOngoingNotification(snapshot: UsageSnapshot): FormattedOngoingNotification {
  const agents = getAgentsFromSnapshot(snapshot);
  const agentSummaries = agents.map(summarizeAgentBar);
  const isMultiAgent = agentSummaries.length > 1;

  const primaryAgent = agentSummaries[0];
  const fiveHourRemaining = primaryAgent?.fiveHourRemaining ?? clampPct(snapshot.remainingPercent);
  const weeklyRemaining = primaryAgent?.weeklyRemaining ?? clampPct(snapshot.remainingPercent);
  const fiveHourResetText = primaryAgent?.fiveHourResetText || snapshot.resetText || '-';
  const weeklyResetText = primaryAgent?.weeklyResetText || '-';
  const activeModel = snapshot.activeModel || primaryAgent?.activeModel || 'Gemini';
  const sourceLabel = snapshot.sourceLabel || primaryAgent?.sourceLabel || 'CLI 공식 쿼터';

  if (isMultiAgent) {
    const minRemain = Math.min(...agentSummaries.map((a) => a.primaryRemaining));
    const overallStatus = getLevelForRemaining(minRemain);
    const title = snapshot.notification?.title || agentSummaries.map(formatCompactAgentSegment).join(' | ');
    const subtitle = agentSummaries.map((a) => `${a.name} ${a.planTierLabel}`).join(' · ');
    const body =
      snapshot.notification?.body ||
      agentSummaries.map((a) => `${a.shortName}(${a.planTierLabel}) ${a.activeModel}`).join(' · ');

    return {
      title,
      subtitle,
      body,
      progressMax: 100,
      progressCurrent: minRemain,
      accentColor: getAccentColor(overallStatus),
      statusLevel: overallStatus,
      fiveHourRemaining,
      fiveHourResetText,
      fiveHourAccentColor: getAccentColor(getLevelForRemaining(fiveHourRemaining)),
      weeklyRemaining,
      weeklyResetText,
      weeklyAccentColor: getAccentColor(getLevelForRemaining(weeklyRemaining)),
      activeModel,
      sourceLabel,
      isMultiAgent: true,
      agents: agentSummaries,
    };
  }

  const remainRounded = clampPct(snapshot.remainingPercent);
  const title = snapshot.notification?.title || `5시간 남음 ${fiveHourRemaining}% · 주간 남음 ${weeklyRemaining}%`;
  const subtitle = `${sourceLabel} · ${primaryAgent?.planTierLabel || normalizeTierLabel(snapshot.planTier)}`;
  const body =
    snapshot.notification?.body ||
    `5h 리셋 ${fiveHourResetText} · 주간 리셋 ${weeklyResetText} · ${activeModel}`;

  return {
    title,
    subtitle,
    body,
    progressMax: 100,
    progressCurrent: snapshot.notification?.progressCurrent ?? remainRounded,
    accentColor: getAccentColor(snapshot.statusLevel),
    statusLevel: snapshot.statusLevel,
    fiveHourRemaining,
    fiveHourResetText,
    fiveHourAccentColor: getAccentColor(getLevelForRemaining(fiveHourRemaining)),
    weeklyRemaining,
    weeklyResetText,
    weeklyAccentColor: getAccentColor(getLevelForRemaining(weeklyRemaining)),
    activeModel,
    sourceLabel,
    isMultiAgent: false,
    agents: agentSummaries,
  };
}

export function createInitialAlertState(): AlertTrackerState {
  return {
    firedThresholds: [],
    wasDepletedOrLow: false,
    lastRemainingPercent: null,
  };
}

export function createInitialMultiAgentAlertState(): MultiAgentAlertTrackerState {
  return {};
}

function evaluateSingleAgentThreshold(
  params: {
    agentId: string;
    agentLabel: string;
    prefix?: string;
    remainingPercent: number;
    resetText: string;
    sourceLabel: string;
  },
  thresholds: number[],
  prevState: AlertTrackerState
): ThresholdAlertDecision {
  const sortedDesc = [...new Set(thresholds)]
    .filter((n) => Number.isFinite(n) && n > 0 && n < 100)
    .sort((a, b) => b - a);

  const remain = params.remainingPercent;
  const alerts: ThresholdAlertItem[] = [];
  let fired = [...prevState.firedThresholds];

  const recoveryJump =
    prevState.lastRemainingPercent !== null &&
    prevState.wasDepletedOrLow &&
    remain >= 80 &&
    remain - prevState.lastRemainingPercent >= 30;

  const titlePrefix = params.prefix ? `${params.prefix} ` : `${params.agentLabel} `;

  if (recoveryJump) {
    fired = [];
    alerts.push({
      agentId: params.agentId,
      agentName: params.agentLabel,
      kind: 'reset_recovered',
      title: `${titlePrefix}사용량 리셋 완료`,
      body: `남은 사용량이 ${Math.round(remain)}%로 회복되었습니다. (${params.sourceLabel})`,
    });
  } else {
    fired = fired.filter((t) => remain <= t);

    const newlyCrossed = sortedDesc.filter((t) => remain <= t && !fired.includes(t));
    if (newlyCrossed.length > 0) {
      const lowestNew = newlyCrossed[newlyCrossed.length - 1];
      for (const t of newlyCrossed) {
        fired.push(t);
      }
      alerts.push({
        agentId: params.agentId,
        agentName: params.agentLabel,
        kind: 'low_quota',
        threshold: lowestNew,
        title: `${titlePrefix}잔여량 ${Math.round(remain)}% 남음`,
        body: `설정한 임계치(${lowestNew}%) 이하입니다. 리셋: ${params.resetText}`,
      });
    }
  }

  const lowestThreshold = sortedDesc.length > 0 ? sortedDesc[sortedDesc.length - 1] : 20;
  return {
    alerts,
    nextState: {
      firedThresholds: fired,
      wasDepletedOrLow: recoveryJump ? false : prevState.wasDepletedOrLow || remain <= Math.max(20, lowestThreshold),
      lastRemainingPercent: remain,
    },
  };
}

export function evaluateThresholdAlerts(
  snapshot: UsageSnapshot,
  thresholds: number[],
  prevState: AlertTrackerState
): ThresholdAlertDecision {
  return evaluateSingleAgentThreshold(
    {
      agentId: 'antigravity',
      agentLabel: 'Antigravity',
      remainingPercent: snapshot.remainingPercent,
      resetText: snapshot.resetText,
      sourceLabel: snapshot.sourceLabel,
    },
    thresholds,
    prevState
  );
}

export function evaluateMultiAgentThresholdAlerts(
  snapshot: UsageSnapshot,
  thresholds: number[],
  prevState: MultiAgentAlertTrackerState
): MultiAgentThresholdAlertDecision {
  const agents = getAgentsFromSnapshot(snapshot);
  const nextState: MultiAgentAlertTrackerState = { ...prevState };
  const alerts: ThresholdAlertItem[] = [];

  for (const agent of agents) {
    const prev = prevState[agent.id] || createInitialAlertState();
    const tierLabel = agent.planTierLabel || normalizeTierLabel(agent.planTier);
    const decision = evaluateSingleAgentThreshold(
      {
        agentId: agent.id,
        agentLabel: agent.name,
        prefix: `[${agent.name} · ${tierLabel}]`,
        remainingPercent: agent.remainingPercent,
        resetText: agent.resetText,
        sourceLabel: agent.sourceLabel,
      },
      thresholds,
      prev
    );
    nextState[agent.id] = decision.nextState;
    for (const alert of decision.alerts) {
      alerts.push(alert);
    }
  }

  return { alerts, nextState };
}
