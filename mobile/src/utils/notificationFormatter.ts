import type { StatusLevel, UsageSnapshot } from '../types/usage';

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

export interface AlertTrackerState {
  firedThresholds: number[];
  wasDepletedOrLow: boolean;
  lastRemainingPercent: number | null;
}

export interface ThresholdAlertDecision {
  alerts: Array<{
    kind: 'low_quota' | 'reset_recovered';
    title: string;
    body: string;
    threshold?: number;
  }>;
  nextState: AlertTrackerState;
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

export function formatOngoingNotification(snapshot: UsageSnapshot): FormattedOngoingNotification {
  const remainRounded = Math.max(0, Math.min(100, Math.round(snapshot.remainingPercent)));
  const cli5h = snapshot.cliQuota?.buckets?.find((b) => /(^|[-_])5h($|[-_])/i.test(b.bucketId));
  const cliWeekly = snapshot.cliQuota?.buckets?.find((b) => /weekly|7d/i.test(b.bucketId));

  const fiveHourRemaining = Math.max(
    0,
    Math.min(100, Math.round(snapshot.fiveHour?.remainingPercent ?? cli5h?.remainingPercent ?? snapshot.remainingPercent))
  );
  const weeklyRemaining = Math.max(
    0,
    Math.min(100, Math.round(snapshot.weekly?.remainingPercent ?? cliWeekly?.remainingPercent ?? snapshot.remainingPercent))
  );

  const fiveHourResetText = snapshot.fiveHour?.resetText || snapshot.resetText || '-';
  const weeklyResetText = snapshot.weekly?.resetText || '-';
  const activeModel = snapshot.activeModel || 'Gemini';
  const sourceLabel = snapshot.sourceLabel || 'CLI 공식 쿼터';

  const title = snapshot.notification?.title || `5시간 남음 ${fiveHourRemaining}% · 주간 남음 ${weeklyRemaining}%`;
  const subtitle = `${sourceLabel} · ${String(snapshot.planTier || 'pro').toUpperCase()}`;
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
  };
}

export function createInitialAlertState(): AlertTrackerState {
  return {
    firedThresholds: [],
    wasDepletedOrLow: false,
    lastRemainingPercent: null,
  };
}

export function evaluateThresholdAlerts(
  snapshot: UsageSnapshot,
  thresholds: number[],
  prevState: AlertTrackerState
): ThresholdAlertDecision {
  const sortedDesc = [...new Set(thresholds)]
    .filter((n) => Number.isFinite(n) && n > 0 && n < 100)
    .sort((a, b) => b - a);

  const remain = snapshot.remainingPercent;
  const alerts: ThresholdAlertDecision['alerts'] = [];
  let fired = [...prevState.firedThresholds];

  // Detect reset recovery (jumped back up >= 80% after previously dropping <= lowest threshold or <= 20%)
  const recoveryJump =
    prevState.lastRemainingPercent !== null &&
    prevState.wasDepletedOrLow &&
    remain >= 80 &&
    remain - prevState.lastRemainingPercent >= 30;

  if (recoveryJump) {
    fired = [];
    alerts.push({
      kind: 'reset_recovered',
      title: 'Antigravity 사용량 리셋 완료',
      body: `남은 사용량이 ${Math.round(remain)}%로 회복되었습니다. (${snapshot.sourceLabel})`,
    });
  } else {
    // Clear thresholds that are no longer crossed if usage recovered moderately
    fired = fired.filter((t) => remain <= t);

    // Trigger only the lowest newly crossed threshold to avoid double popup spam
    const newlyCrossed = sortedDesc.filter((t) => remain <= t && !fired.includes(t));
    if (newlyCrossed.length > 0) {
      const lowestNew = newlyCrossed[newlyCrossed.length - 1];
      for (const t of newlyCrossed) {
        fired.push(t);
      }
      alerts.push({
        kind: 'low_quota',
        threshold: lowestNew,
        title: `Antigravity 잔여량 ${Math.round(remain)}% 남음`,
        body: `설정한 임계치(${lowestNew}%) 이하입니다. 리셋: ${snapshot.resetText}`,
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
