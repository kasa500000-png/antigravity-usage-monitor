import crypto from 'node:crypto';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

export const PLAN_PRESETS = {
  free: {
    fiveHourTokenBudget: 1_500_000,
    weeklyTokenBudget: 8_000_000,
  },
  pro: {
    fiveHourTokenBudget: 6_000_000,
    weeklyTokenBudget: 40_000_000,
  },
  ultra: {
    fiveHourTokenBudget: 20_000_000,
    weeklyTokenBudget: 150_000_000,
  },
};

export const DEFAULT_PORT = 47821;

export function resolveHomeDir(homeOverride) {
  return homeOverride || process.env.ANTIGRAVITY_MONITOR_HOME || os.homedir();
}

export function getMonitorDir(homeOverride) {
  const baseHome = resolveHomeDir(homeOverride);
  if (process.env.ANTIGRAVITY_MONITOR_HOME && !homeOverride) {
    return path.join(baseHome, '.antigravity-usage-monitor');
  }
  return path.join(baseHome, '.antigravity-usage-monitor');
}

export function getConfigPath(homeOverride) {
  return path.join(getMonitorDir(homeOverride), 'config.json');
}

export function getCliQuotaPath(homeOverride) {
  return path.join(getMonitorDir(homeOverride), 'cli-quota.json');
}

export function getDefaultDataRoots(homeOverride) {
  if (process.env.ANTIGRAVITY_BRAIN_DIRS && !homeOverride) {
    return process.env.ANTIGRAVITY_BRAIN_DIRS.split(path.delimiter)
      .map((entry) => entry.trim())
      .filter(Boolean);
  }
  const baseHome = homeOverride || os.homedir();
  return [
    path.join(baseHome, '.gemini', 'antigravity', 'brain'),
    path.join(baseHome, '.gemini', 'antigravity-cli', 'brain'),
    path.join(baseHome, '.gemini', 'antigravity-ide', 'brain'),
  ];
}

export function createDefaultConfig(homeOverride) {
  const envPort = Number.parseInt(process.env.BRIDGE_PORT || '', 10);
  const envToken = process.env.BRIDGE_AUTH_TOKEN;
  return {
    port: Number.isFinite(envPort) && envPort > 0 ? envPort : DEFAULT_PORT,
    requireAuth: Boolean(envToken),
    authToken: envToken || '',
    planTier: 'pro',
    fiveHourTokenBudget: PLAN_PRESETS.pro.fiveHourTokenBudget,
    weeklyTokenBudget: PLAN_PRESETS.pro.weeklyTokenBudget,
    calibration: {
      remainingPercent: null,
      calibratedAt: null,
      resetAt: null,
    },
    alertThresholds: [20, 10],
    dataRoots: getDefaultDataRoots(homeOverride),
  };
}

function normalizeThresholds(value) {
  if (!Array.isArray(value)) {
    return [20, 10];
  }
  const cleaned = value
    .map((n) => Number(n))
    .filter((n) => Number.isFinite(n) && n >= 0 && n <= 100);
  if (cleaned.length === 0) {
    return [20, 10];
  }
  return [...new Set(cleaned)].sort((a, b) => b - a);
}

function normalizeCalibration(raw) {
  if (!raw || typeof raw !== 'object') {
    return { remainingPercent: null, calibratedAt: null, resetAt: null };
  }
  const remaining =
    raw.remainingPercent === null || raw.remainingPercent === undefined || raw.remainingPercent === ''
      ? null
      : Math.max(0, Math.min(100, Number(raw.remainingPercent)));
  return {
    remainingPercent: Number.isFinite(remaining) ? remaining : null,
    calibratedAt: typeof raw.calibratedAt === 'string' && raw.calibratedAt ? raw.calibratedAt : null,
    resetAt: typeof raw.resetAt === 'string' && raw.resetAt ? raw.resetAt : null,
  };
}

export function normalizeConfig(raw = {}, homeOverride) {
  const defaults = createDefaultConfig(homeOverride);
  const planTier = PLAN_PRESETS[raw.planTier] ? raw.planTier : defaults.planTier;
  const preset = PLAN_PRESETS[planTier];

  const port = Number.isFinite(Number(raw.port)) && Number(raw.port) > 0 ? Number(raw.port) : defaults.port;
  const requireAuth = typeof raw.requireAuth === 'boolean' ? raw.requireAuth : defaults.requireAuth;
  let authToken = typeof raw.authToken === 'string' ? raw.authToken : defaults.authToken;
  if (requireAuth && !authToken) {
    authToken = crypto.randomBytes(16).toString('hex');
  }

  const fiveHourTokenBudget =
    Number.isFinite(Number(raw.fiveHourTokenBudget)) && Number(raw.fiveHourTokenBudget) > 0
      ? Number(raw.fiveHourTokenBudget)
      : preset.fiveHourTokenBudget;

  const weeklyTokenBudget =
    Number.isFinite(Number(raw.weeklyTokenBudget)) && Number(raw.weeklyTokenBudget) > 0
      ? Number(raw.weeklyTokenBudget)
      : preset.weeklyTokenBudget;

  const dataRoots =
    Array.isArray(raw.dataRoots) && raw.dataRoots.length > 0
      ? raw.dataRoots.filter((item) => typeof item === 'string' && item.trim().length > 0)
      : defaults.dataRoots;

  return {
    port,
    requireAuth,
    authToken,
    planTier,
    fiveHourTokenBudget,
    weeklyTokenBudget,
    calibration: normalizeCalibration(raw.calibration),
    alertThresholds: normalizeThresholds(raw.alertThresholds),
    dataRoots,
  };
}

export function loadConfig(homeOverride) {
  const configPath = getConfigPath(homeOverride);
  try {
    const rawText = fs.readFileSync(configPath, 'utf8');
    const parsed = JSON.parse(rawText);
    return normalizeConfig(parsed, homeOverride);
  } catch {
    return createDefaultConfig(homeOverride);
  }
}

export function saveConfig(nextConfig, homeOverride) {
  const monitorDir = getMonitorDir(homeOverride);
  fs.mkdirSync(monitorDir, { recursive: true });
  const normalized = normalizeConfig(nextConfig, homeOverride);
  const configPath = getConfigPath(homeOverride);
  fs.writeFileSync(configPath, JSON.stringify(normalized, null, 2) + '\n', 'utf8');
  return normalized;
}

export function mergeConfig(currentConfig, patch = {}, homeOverride) {
  const next = { ...currentConfig };

  if (patch.planTier && PLAN_PRESETS[patch.planTier]) {
    next.planTier = patch.planTier;
    if (patch.fiveHourTokenBudget === undefined) {
      next.fiveHourTokenBudget = PLAN_PRESETS[patch.planTier].fiveHourTokenBudget;
    }
    if (patch.weeklyTokenBudget === undefined) {
      next.weeklyTokenBudget = PLAN_PRESETS[patch.planTier].weeklyTokenBudget;
    }
  }

  if (patch.fiveHourTokenBudget !== undefined) {
    next.fiveHourTokenBudget = Number(patch.fiveHourTokenBudget);
  }
  if (patch.weeklyTokenBudget !== undefined) {
    next.weeklyTokenBudget = Number(patch.weeklyTokenBudget);
  }
  if (patch.port !== undefined) {
    next.port = Number(patch.port);
  }
  if (patch.requireAuth !== undefined) {
    next.requireAuth = Boolean(patch.requireAuth);
  }
  if (patch.authToken !== undefined) {
    next.authToken = String(patch.authToken);
  }
  if (patch.alertThresholds !== undefined) {
    next.alertThresholds = patch.alertThresholds;
  }
  if (patch.dataRoots !== undefined) {
    next.dataRoots = patch.dataRoots;
  }
  if (patch.calibration !== undefined) {
    next.calibration =
      patch.calibration === null
        ? { remainingPercent: null, calibratedAt: null, resetAt: null }
        : {
            ...currentConfig.calibration,
            ...patch.calibration,
          };
  }

  return saveConfig(next, homeOverride);
}

export function hasValidQuotaPayload(payload) {
  const quotaObj = payload?.quota;
  if (!quotaObj || typeof quotaObj !== 'object') {
    return false;
  }
  return Object.values(quotaObj).some(
    (entry) =>
      entry &&
      typeof entry === 'object' &&
      !entry.disabled &&
      Number.isFinite(Number(entry.remaining_fraction))
  );
}

export function loadCliQuotaCache(homeOverride) {
  const cachePath = getCliQuotaPath(homeOverride);
  try {
    const parsed = JSON.parse(fs.readFileSync(cachePath, 'utf8'));
    if (!parsed || typeof parsed !== 'object') {
      return null;
    }
    return parsed;
  } catch {
    return null;
  }
}

export function saveCliQuotaCache(payload, homeOverride) {
  if (!hasValidQuotaPayload(payload)) {
    const existing = loadCliQuotaCache(homeOverride);
    if (existing) {
      return existing;
    }
    return null;
  }
  const monitorDir = getMonitorDir(homeOverride);
  fs.mkdirSync(monitorDir, { recursive: true });
  const record = {
    receivedAt: new Date().toISOString(),
    payload,
  };
  fs.writeFileSync(getCliQuotaPath(homeOverride), JSON.stringify(record, null, 2) + '\n', 'utf8');
  return record;
}
