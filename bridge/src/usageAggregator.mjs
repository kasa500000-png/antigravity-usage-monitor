import { FIVE_HOURS_MS, summarizeRecords } from './transcriptScanner.mjs';

const CLI_FRESH_MAX_AGE_MS = 6 * 60 * 60 * 1000;

function round1(value) {
  return Math.round(value * 10) / 10;
}

function clampPercent(value) {
  return Math.max(0, Math.min(100, round1(value)));
}

export function formatDurationKo(totalSeconds) {
  if (!Number.isFinite(totalSeconds) || totalSeconds <= 0) {
    return '곧 리셋';
  }
  const secs = Math.floor(totalSeconds);
  const days = Math.floor(secs / 86400);
  const hours = Math.floor((secs % 86400) / 3600);
  const minutes = Math.floor((secs % 3600) / 60);

  if (days > 0) {
    return hours > 0 ? `${days}일 ${hours}시간 후` : `${days}일 후`;
  }
  if (hours > 0) {
    return minutes > 0 ? `${hours}시간 ${minutes}분 후` : `${hours}시간 후`;
  }
  if (minutes > 0) {
    return `${minutes}분 후`;
  }
  return '1분 미만';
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

export function buildUsageSnapshot({
  config,
  scanResult,
  cliState = null,
  lastHookEvent = null,
  nowMs = Date.now(),
}) {
  const fiveHour = scanResult.fiveHour;
  const weekly = scanResult.weekly;
  const today = scanResult.today;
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

  const title = `5시간 남음 ${fiveHourRemainDisplay}% · 주간 남음 ${weeklyRemainDisplay}%`;
  const shortLabel = `5h ${fiveHourRemainDisplay}% · 주간 ${weeklyRemainDisplay}%`;
  const body = `5h 리셋 ${fiveHourResetText} · 주간 리셋 ${weeklyResetText} · ${activeModel}`;

  return {
    generatedAt: new Date(nowMs).toISOString(),
    source,
    sourceLabel: sourceLabelMap[source],
    planTier: cliQuota?.planTier || config.planTier,
    usedPercent,
    remainingPercent,
    primaryBucketId,
    resetAt,
    resetInSeconds,
    resetText,
    statusLevel,
    activeModel,
    weekly: {
      usedPercent: weeklyUsedPercent,
      remainingPercent: weeklyRemainingPercent,
      resetAt: weeklyResetAt,
      resetInSeconds: weeklyResetInSeconds,
      resetText: weeklyResetText,
      bucketId: cliQuota?.weeklyBucket?.bucketId || null,
      budgetTokens: config.weeklyTokenBudget,
      ...weekly,
    },
    fiveHour: {
      usedPercent: fiveHourUsedPercent,
      remainingPercent: fiveHourRemainingPercent,
      resetAt: fiveHourResetAt,
      resetInSeconds: fiveHourResetInSeconds,
      resetText: fiveHourResetText,
      bucketId: cliQuota?.fiveHourBucket?.bucketId || null,
      budgetTokens: config.fiveHourTokenBudget,
      ...fiveHour,
    },
    today,
    cliQuota,
    lastHookEvent,
    scanMeta: {
      transcriptFilesCount: scanResult.transcriptFilesCount,
      totalRecordsScanned: scanResult.totalRecordsScanned,
      lastEvent: scanResult.lastEvent,
    },
    notification: {
      title,
      shortLabel,
      body,
      progressMax: 100,
      progressCurrent: remainDisplay,
      statusLevel,
    },
  };
}
