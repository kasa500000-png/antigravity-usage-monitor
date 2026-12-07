import { formatDurationKo, normalizePlanTier } from './codexScanner.mjs';
import { FIVE_HOURS_MS, summarizeRecords } from './transcriptScanner.mjs';

export { formatDurationKo, normalizePlanTier };

const CLI_FRESH_MAX_AGE_MS = 6 * 60 * 60 * 1000;

function round1(value) {
  return Math.round(value * 10) / 10;
}

function clampPercent(value) {
  return Math.max(0, Math.min(100, round1(value)));
}

function trimWindowModels(windowStats, limit = 8) {
  if (!windowStats || !Array.isArray(windowStats.byModel)) {
    return windowStats;
  }
  return {
    ...windowStats,
    byModel: windowStats.byModel.slice(0, limit),
  };
}

export function shortenModelName(model) {
  if (!model || typeof model !== 'string') {
    return 'Gemini';
  }
  const normalized = model.trim();
  if (!normalized) {
    return 'Gemini';
  }
  const map = [
    [/gemini-4-neon/i, 'Gemini 4 Neon'],
    [/gemini-4-argon/i, 'Gemini 4 Argon'],
    [/gemini-4-carbon/i, 'Gemini 4 Carbon'],
    [/gemini-4-hydrogen/i, 'Gemini 4 Hydrogen'],
    [/gemini-3\.6-flash/i, 'Gemini 3.6 Flash'],
  ];
  for (const [pattern, label] of map) {
    if (pattern.test(normalized)) {
      return label;
    }
  }
  return normalized.replace(/\s*\((High|Medium|Low)\)\s*$/i, '').slice(0, 28);
}

function extractCliBuckets(cliState, nowMs) {
  if (!cliState || !cliState.payload || typeof cliState.payload !== 'object') {
    return null;
  }
  const receivedMs = Date.parse(cliState.receivedAt || '');
  if (!Number.isFinite(receivedMs) || nowMs - receivedMs > CLI_FRESH_MAX_AGE_MS) {
    return null;
  }
  const quotaObj = cliState.payload.quota;
  if (!quotaObj || typeof quotaObj !== 'object') {
    return null;
  }

  const buckets = [];
  for (const [bucketId, entry] of Object.entries(quotaObj)) {
    if (!entry || typeof entry !== 'object' || entry.disabled) {
      continue;
    }
    const fraction = Number(entry.remaining_fraction);
    if (!Number.isFinite(fraction)) {
      continue;
    }
    const resetAtMs = Date.parse(entry.reset_time || '');
    if (Number.isFinite(resetAtMs) && resetAtMs <= nowMs) {
      continue;
    }
    const resetInSeconds = Number.isFinite(resetAtMs)
      ? Math.max(0, Math.floor((resetAtMs - nowMs) / 1000))
      : Number.isFinite(Number(entry.reset_in_seconds))
        ? Math.max(0, Math.floor(Number(entry.reset_in_seconds) - (nowMs - receivedMs) / 1000))
        : null;

    const remainingPercent = clampPercent(fraction * 100);
    buckets.push({
      bucketId,
      remainingFraction: fraction,
      remainingPercent,
      usedPercent: clampPercent(100 - remainingPercent),
      resetTime: entry.reset_time || null,
      resetInSeconds,
    });
  }

  if (buckets.length === 0) {
    return null;
  }

  buckets.sort((a, b) => a.remainingFraction - b.remainingFraction);
  const pickBucket = (list, preferredId) => {
    if (list.length === 0) {
      return null;
    }
    const minVal = list[0].remainingFraction;
    const tied = list.filter((b) => b.remainingFraction === minVal);
    return tied.find((b) => b.bucketId.toLowerCase() === preferredId) || list[0];
  };
  const fiveHourBucket = pickBucket(
    buckets.filter((b) => /(^|[-_])5h($|[-_])/i.test(b.bucketId)),
    'gemini-5h'
  );
  const weeklyBucket = pickBucket(
    buckets.filter((b) => /weekly|7d/i.test(b.bucketId)),
    'gemini-weekly'
  );

  return {
    receivedAt: cliState.receivedAt,
    planTier: cliState.payload.plan_tier || null,
    email: cliState.payload.email || null,
    model: cliState.payload.model?.display_name || cliState.payload.model?.id || null,
    contextWindow: cliState.payload.context_window || null,
    cost: cliState.payload.cost || null,
    primary: buckets[0],
    fiveHourBucket,
    weeklyBucket,
    buckets,
  };
}

function resolveStatusLevel(remainingPercent, alertThresholds = [20, 10]) {
  const sorted = [...alertThresholds].sort((a, b) => a - b);
  const criticalThreshold = sorted[0] ?? 10;
  const warningThreshold = sorted[1] ?? sorted[0] ?? 20;

  if (remainingPercent <= criticalThreshold) {
    return 'critical';
  }
  if (remainingPercent <= warningThreshold) {
    return 'warning';
  }
  return 'ok';
}

function formatCompactAgentBar(agent) {
  const fh = agent.fiveHour?.remainingPercent;
  const wk = agent.weekly?.remainingPercent;
  if (agent.hasFiveHourQuota && Number.isFinite(fh) && agent.hasWeeklyQuota && Number.isFinite(wk)) {
    return `${agent.shortName} 5h ${Math.round(fh)}% · 주${Math.round(wk)}%`;
  }
  if (agent.hasWeeklyQuota && Number.isFinite(wk)) {
    return `${agent.shortName} 주간 ${Math.round(wk)}%`;
  }
  if (agent.hasFiveHourQuota && Number.isFinite(fh)) {
    return `${agent.shortName} 5h ${Math.round(fh)}%`;
  }
  return `${agent.shortName} ${Math.round(agent.remainingPercent)}%`;
}

function buildCodexAgentSnapshot(codexScan, alertThresholds) {
  const fh = codexScan.fiveHourLimit;
  const wk = codexScan.weeklyLimit;
  const hasFiveHourQuota = Boolean(fh);
  const hasWeeklyQuota = Boolean(wk);

  const candidates = [
    fh ? { bucketId: 'codex-5h', ...fh } : null,
    wk ? { bucketId: 'codex-weekly', ...wk } : null,
  ].filter(Boolean);

  candidates.sort((a, b) => a.remainingPercent - b.remainingPercent);
  const primary = candidates[0] || null;

  const remainingPercent = primary ? primary.remainingPercent : 100;
  const usedPercent = primary ? primary.usedPercent : 0;
  const resetAt = primary ? primary.resetAt : null;
  const resetInSeconds = primary ? primary.resetInSeconds : null;
  const resetText = primary ? primary.resetText : '세션 대기';
  const statusLevel = resolveStatusLevel(remainingPercent, alertThresholds);
  const planInfo = normalizePlanTier(codexScan.planType || '');

  const fiveHourWindow = trimWindowModels(codexScan.fiveHour, 8);
  const weeklyWindow = trimWindowModels(codexScan.weekly, 8);
  const todayWindow = trimWindowModels(codexScan.today, 8);

  return {
    id: 'codex',
    name: 'Codex',
    shortName: 'Codex',
    accentColor: '#38BDF8',
    detected: true,
    source: codexScan.hasRateLimit ? 'session_rate_limit' : 'transcript_estimate',
    sourceLabel: codexScan.hasRateLimit ? 'Codex 공식 쿼터' : 'Codex 로컬 세션',
    planTier: planInfo.tier,
    planTierLabel: planInfo.label,
    planTierDetectedBy: codexScan.planTierDetectedBy || 'config',
    hasFiveHourQuota,
    hasWeeklyQuota,
    remainingPercent,
    usedPercent,
    primaryBucketId: primary?.bucketId || null,
    resetAt,
    resetInSeconds,
    resetText,
    statusLevel,
    activeModel: codexScan.activeModel || 'Codex',
    credits: codexScan.credits || null,
    lastActivityAt: codexScan.lastActivityAt || codexScan.rateLimitTimestamp || null,
    buckets: candidates.map((b) => ({
      bucketId: b.bucketId,
      remainingPercent: b.remainingPercent,
      usedPercent: b.usedPercent,
      resetTime: b.resetAt,
      resetInSeconds: b.resetInSeconds,
    })),
    fiveHour: {
      usedPercent: hasFiveHourQuota ? fh.usedPercent : null,
      remainingPercent: hasFiveHourQuota ? fh.remainingPercent : null,
      resetAt: hasFiveHourQuota ? fh.resetAt : null,
      resetInSeconds: hasFiveHourQuota ? fh.resetInSeconds : null,
      resetText: hasFiveHourQuota ? fh.resetText : '주간 전용',
      bucketId: hasFiveHourQuota ? 'codex-5h' : null,
      ...fiveHourWindow,
    },
    weekly: {
      usedPercent: hasWeeklyQuota ? wk.usedPercent : null,
      remainingPercent: hasWeeklyQuota ? wk.remainingPercent : null,
      resetAt: hasWeeklyQuota ? wk.resetAt : null,
      resetInSeconds: hasWeeklyQuota ? wk.resetInSeconds : null,
      resetText: hasWeeklyQuota ? wk.resetText : '대기 중',
      bucketId: hasWeeklyQuota ? 'codex-weekly' : null,
      ...weeklyWindow,
    },
    today: todayWindow,
  };
}

export function buildUsageSnapshot({
  config,
  scanResult,
  cliState = null,
  lastHookEvent = null,
  codexScan = null,
  nowMs = Date.now(),
}) {
  const fiveHour = trimWindowModels(scanResult.fiveHour, 8);
  const weekly = trimWindowModels(scanResult.weekly, 8);
  const today = trimWindowModels(scanResult.today, 8);
  const records = scanResult.records || [];

  const cliQuota = extractCliBuckets(cliState, nowMs);
  const calibration = config.calibration || { remainingPercent: null, calibratedAt: null, resetAt: null };
  const calibratedAtMs = Date.parse(calibration.calibratedAt || '');
  const calibratedResetMs = Date.parse(calibration.resetAt || '');
  const hasValidCalibration =
    calibration.remainingPercent !== null &&
    Number.isFinite(Number(calibration.remainingPercent)) &&
    Number.isFinite(calibratedAtMs) &&
    calibratedAtMs <= nowMs &&
    (!Number.isFinite(calibratedResetMs) || calibratedResetMs > nowMs);

  let source = 'transcript_estimate';
  let remainingPercent = 100;
  let usedPercent = 0;
  let resetAt = null;
  let resetInSeconds = null;
  let primaryBucketId = null;

  let fiveHourRemainingPercent = clampPercent(100 - clampPercent((fiveHour.weightedTokens / config.fiveHourTokenBudget) * 100));
  let fiveHourUsedPercent = clampPercent(100 - fiveHourRemainingPercent);
  let fiveHourResetAt = null;
  let fiveHourResetInSeconds = null;
  if (fiveHour.earliestEventAt) {
    const estResetMs = Date.parse(fiveHour.earliestEventAt) + FIVE_HOURS_MS;
    if (estResetMs > nowMs) {
      fiveHourResetAt = new Date(estResetMs).toISOString();
      fiveHourResetInSeconds = Math.floor((estResetMs - nowMs) / 1000);
    }
  }

  if (cliQuota?.fiveHourBucket) {
    fiveHourRemainingPercent = cliQuota.fiveHourBucket.remainingPercent;
    fiveHourUsedPercent = cliQuota.fiveHourBucket.usedPercent;
    fiveHourResetAt = cliQuota.fiveHourBucket.resetTime;
    fiveHourResetInSeconds = cliQuota.fiveHourBucket.resetInSeconds;
  } else if (hasValidCalibration) {
    const sinceCalibration = summarizeRecords(records, calibratedAtMs, nowMs);
    const deltaPct = (sinceCalibration.weightedTokens / config.fiveHourTokenBudget) * 100;
    fiveHourRemainingPercent = clampPercent(Number(calibration.remainingPercent) - deltaPct);
    fiveHourUsedPercent = clampPercent(100 - fiveHourRemainingPercent);

    if (Number.isFinite(calibratedResetMs)) {
      fiveHourResetAt = new Date(calibratedResetMs).toISOString();
      fiveHourResetInSeconds = Math.max(0, Math.floor((calibratedResetMs - nowMs) / 1000));
    }
  }
  const fiveHourResetText = fiveHourResetInSeconds !== null ? formatDurationKo(fiveHourResetInSeconds) : '대기 중';

  let weeklyUsedPercent = clampPercent((weekly.weightedTokens / config.weeklyTokenBudget) * 100);
  let weeklyRemainingPercent = clampPercent(100 - weeklyUsedPercent);
  let weeklyResetAt = null;
  let weeklyResetInSeconds = null;
  if (cliQuota?.weeklyBucket) {
    weeklyRemainingPercent = cliQuota.weeklyBucket.remainingPercent;
    weeklyUsedPercent = cliQuota.weeklyBucket.usedPercent;
    weeklyResetAt = cliQuota.weeklyBucket.resetTime;
    weeklyResetInSeconds = cliQuota.weeklyBucket.resetInSeconds;
  }
  const weeklyResetText = weeklyResetInSeconds !== null ? formatDurationKo(weeklyResetInSeconds) : '대기 중';

  if (cliQuota) {
    source = 'cli_quota';
    remainingPercent = cliQuota.primary.remainingPercent;
    usedPercent = cliQuota.primary.usedPercent;
    resetAt = cliQuota.primary.resetTime;
    resetInSeconds = cliQuota.primary.resetInSeconds;
    primaryBucketId = cliQuota.primary.bucketId;
  } else if (hasValidCalibration) {
    source = 'calibrated';
    remainingPercent = fiveHourRemainingPercent;
    usedPercent = fiveHourUsedPercent;
    resetAt = fiveHourResetAt;
    resetInSeconds = fiveHourResetInSeconds;
  } else {
    source = 'transcript_estimate';
    remainingPercent = fiveHourRemainingPercent;
    usedPercent = fiveHourUsedPercent;
    resetAt = fiveHourResetAt;
    resetInSeconds = fiveHourResetInSeconds;
  }

  const statusLevel = resolveStatusLevel(remainingPercent, config.alertThresholds);

  const activeModelRaw =
    cliQuota?.model ||
    lastHookEvent?.modelName ||
    scanResult.lastEvent?.model ||
    fiveHour.byModel[0]?.model ||
    'Gemini';
  const activeModel = shortenModelName(activeModelRaw);

  const remainDisplay = Math.round(remainingPercent);
  const fiveHourRemainDisplay = Math.round(fiveHourRemainingPercent);
  const weeklyRemainDisplay = Math.round(weeklyRemainingPercent);
  const resetText = resetInSeconds !== null ? formatDurationKo(resetInSeconds) : '대기 중';

  const sourceLabelMap = {
    cli_quota: 'CLI 공식 쿼터',
    calibrated: '보정됨',
    transcript_estimate: '로컬 추정',
  };

  const agyPlanRaw = cliQuota?.planTier || config.planTier;
  const agyPlanInfo = normalizePlanTier(agyPlanRaw);
  const agyPlanDetectedBy = cliQuota?.planTier ? 'official' : 'config';

  const weeklyWindow = {
    usedPercent: weeklyUsedPercent,
    remainingPercent: weeklyRemainingPercent,
    resetAt: weeklyResetAt,
    resetInSeconds: weeklyResetInSeconds,
    resetText: weeklyResetText,
    bucketId: cliQuota?.weeklyBucket?.bucketId || null,
    budgetTokens: config.weeklyTokenBudget,
    ...weekly,
  };

  const fiveHourWindow = {
    usedPercent: fiveHourUsedPercent,
    remainingPercent: fiveHourRemainingPercent,
    resetAt: fiveHourResetAt,
    resetInSeconds: fiveHourResetInSeconds,
    resetText: fiveHourResetText,
    bucketId: cliQuota?.fiveHourBucket?.bucketId || null,
    budgetTokens: config.fiveHourTokenBudget,
    ...fiveHour,
  };

  const antigravityAgent = {
    id: 'antigravity',
    name: 'Antigravity',
    shortName: 'AGY',
    accentColor: '#22C55E',
    detected: true,
    source,
    sourceLabel: sourceLabelMap[source],
    planTier: agyPlanInfo.tier,
    planTierLabel: agyPlanInfo.label,
    planTierDetectedBy: agyPlanDetectedBy,
    hasFiveHourQuota: true,
    hasWeeklyQuota: true,
    remainingPercent,
    usedPercent,
    primaryBucketId,
    resetAt,
    resetInSeconds,
    resetText,
    statusLevel,
    activeModel,
    credits: null,
    lastActivityAt: lastHookEvent?.receivedAt || fiveHour.latestEventAt || cliQuota?.receivedAt || null,
    buckets: (cliQuota?.buckets || []).map((b) => ({
      bucketId: b.bucketId,
      remainingPercent: b.remainingPercent,
      usedPercent: b.usedPercent,
      resetTime: b.resetTime,
      resetInSeconds: b.resetInSeconds,
    })),
    fiveHour: fiveHourWindow,
    weekly: weeklyWindow,
    today,
  };

  const agents = [antigravityAgent];
  if (codexScan?.detected) {
    agents.push(buildCodexAgentSnapshot(codexScan, config.alertThresholds));
  }

  let title = `5시간 남음 ${fiveHourRemainDisplay}% · 주간 남음 ${weeklyRemainDisplay}%`;
  let shortLabel = `5h ${fiveHourRemainDisplay}% · 주간 ${weeklyRemainDisplay}%`;
  let body = `5h 리셋 ${fiveHourResetText} · 주간 리셋 ${weeklyResetText} · ${activeModel}`;
  let notificationProgressCurrent = remainDisplay;
  let notificationStatusLevel = statusLevel;

  if (agents.length > 1) {
    title = agents.map(formatCompactAgentBar).join(' | ');
    shortLabel = agents.map((a) => `${a.shortName} ${Math.round(a.remainingPercent)}%`).join(' · ');
    body = agents.map((a) => `${a.shortName}(${a.planTierLabel}) ${a.activeModel}`).join(' · ');
    const minRemaining = Math.min(...agents.map((a) => a.remainingPercent));
    notificationProgressCurrent = Math.round(minRemaining);
    notificationStatusLevel = resolveStatusLevel(minRemaining, config.alertThresholds);
  }

  return {
    generatedAt: new Date(nowMs).toISOString(),
    source,
    sourceLabel: sourceLabelMap[source],
    planTier: agyPlanRaw,
    planTierLabel: agyPlanInfo.label,
    planTierDetectedBy: agyPlanDetectedBy,
    usedPercent,
    remainingPercent,
    primaryBucketId,
    resetAt,
    resetInSeconds,
    resetText,
    statusLevel,
    activeModel,
    weekly: weeklyWindow,
    fiveHour: fiveHourWindow,
    today,
    cliQuota,
    lastHookEvent,
    agentCount: agents.length,
    agents,
    scanMeta: {
      transcriptFilesCount: scanResult.transcriptFilesCount,
      totalRecordsScanned: scanResult.totalRecordsScanned,
      lastEvent: scanResult.lastEvent,
      codexSessionFilesCount: codexScan?.sessionFilesCount || 0,
    },
    notification: {
      title,
      shortLabel,
      body,
      progressMax: 100,
      progressCurrent: notificationProgressCurrent,
      statusLevel: notificationStatusLevel,
    },
  };
}
