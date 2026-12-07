import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { FIVE_HOURS_MS, SEVEN_DAYS_MS, summarizeRecords } from './transcriptScanner.mjs';

const MAX_CODEX_FILES = 60;
const ALWAYS_INCLUDE_TOP_FILES = 25;

function round1(value) {
  return Math.round(value * 10) / 10;
}

function round2(value) {
  return Math.round(value * 100) / 100;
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

export function normalizePlanTier(raw) {
  if (!raw || typeof raw !== 'string') {
    return { tier: 'unknown', label: 'UNKNOWN' };
  }
  const cleaned = raw.trim();
  if (!cleaned) {
    return { tier: 'unknown', label: 'UNKNOWN' };
  }
  const lower = cleaned.toLowerCase().replace(/\s+/g, '_');

  const rules = [
    [/ultra/, 'ultra', 'ULTRA'],
    [/ultimate/, 'ultimate', 'ULTIMATE'],
    [/enterprise/, 'enterprise', 'ENTERPRISE'],
    [/team/, 'team', 'TEAM'],
    [/business/, 'business', 'BUSINESS'],
    [/max/, 'max', 'MAX'],
    [/plus|ai_plus/, 'plus', 'PLUS'],
    [/pro/, 'pro', 'PRO'],
    [/free/, 'free', 'FREE'],
  ];

  for (const [pattern, tier, label] of rules) {
    if (pattern.test(lower)) {
      return { tier, label };
    }
  }

  return {
    tier: lower,
    label: cleaned.toUpperCase().slice(0, 16),
  };
}

export function shortenCodexModelName(model) {
  if (!model || typeof model !== 'string') {
    return 'Codex';
  }
  const normalized = model.trim();
  if (!normalized) {
    return 'Codex';
  }
  return normalized.replace(/-codex$/i, '').slice(0, 28);
}

function readPlanTypeFromAuthFile(codexDir) {
  const authPath = path.join(codexDir, 'auth.json');
  try {
    if (!fs.existsSync(authPath)) {
      return null;
    }
    const raw = JSON.parse(fs.readFileSync(authPath, 'utf8'));
    const tokens = raw?.tokens;
    if (!tokens || typeof tokens !== 'object') {
      return null;
    }
    for (const key of ['id_token', 'access_token']) {
      const jwt = tokens[key];
      if (typeof jwt !== 'string' || !jwt.includes('.')) {
        continue;
      }
      const parts = jwt.split('.');
      if (parts.length < 2 || !parts[1]) {
        continue;
      }
      const padded = parts[1].replace(/-/g, '+').replace(/_/g, '/');
      const jsonStr = Buffer.from(padded, 'base64').toString('utf8');
      const claims = JSON.parse(jsonStr);
      const authClaim = claims?.['https://api.openai.com/auth'];
      const planType = authClaim?.chatgpt_plan_type;
      if (typeof planType === 'string' && planType.trim()) {
        return planType.trim();
      }
    }
  } catch {
    return null;
  }
  return null;
}

function walkSessionJsonlFiles(sessionsDir) {
  const results = [];
  if (!sessionsDir || !fs.existsSync(sessionsDir)) {
    return results;
  }
  const stack = [sessionsDir];
  while (stack.length > 0) {
    const current = stack.pop();
    let entries;
    try {
      entries = fs.readdirSync(current, { withFileTypes: true });
    } catch {
      continue;
    }
    for (const entry of entries) {
      const fullPath = path.join(current, entry.name);
      if (entry.isDirectory()) {
        stack.push(fullPath);
      } else if (entry.isFile() && entry.name.endsWith('.jsonl')) {
        try {
          const stat = fs.statSync(fullPath);
          results.push({
            filePath: fullPath,
            mtimeMs: stat.mtimeMs,
            size: stat.size,
          });
        } catch {
          // ignore transient/unreadable files
        }
      }
    }
  }
  results.sort((a, b) => b.mtimeMs - a.mtimeMs);
  return results;
}

function parseCodexSessionFile(filePath, fallbackTimestampMs) {
  let content = '';
  try {
    content = fs.readFileSync(filePath, 'utf8');
  } catch {
    return {
      records: [],
      latestModel: null,
      latestValidWindowRateLimit: null,
      latestRateLimit: null,
      latestTimestampMs: fallbackTimestampMs,
    };
  }

  const lines = content.split('\n');
  const records = [];
  let currentModel = null;
  let latestModel = null;
  let latestValidWindowRateLimit = null;
  let latestRateLimit = null;
  let latestTimestampMs = fallbackTimestampMs;

  for (const line of lines) {
    const trimmed = line.trim();
    if (!trimmed) {
      continue;
    }
    let parsed;
    try {
      parsed = JSON.parse(trimmed);
    } catch {
      continue;
    }
    if (!parsed || typeof parsed !== 'object') {
      continue;
    }

    const parsedTs = Date.parse(parsed.timestamp || '');
    const timestampMs = Number.isFinite(parsedTs) ? parsedTs : fallbackTimestampMs;
    if (timestampMs > latestTimestampMs) {
      latestTimestampMs = timestampMs;
    }

    const payload = parsed.payload;
    if (!payload || typeof payload !== 'object') {
      continue;
    }

    if (parsed.type === 'session_meta' || parsed.type === 'turn_context') {
      if (typeof payload.model === 'string' && payload.model.trim()) {
        currentModel = payload.model.trim();
        latestModel = currentModel;
      }
      continue;
    }

    if (parsed.type === 'event_msg' && payload.type === 'token_count') {
      const lastUsage = payload.info?.last_token_usage;
      if (lastUsage && typeof lastUsage === 'object') {
        const inputTokens = Number(lastUsage.input_tokens) || 0;
        const cachedInput = Math.min(inputTokens, Number(lastUsage.cached_input_tokens) || 0);
        const outputTokens = Number(lastUsage.output_tokens) || 0;
        const uncachedInput = Math.max(0, inputTokens - cachedInput);
        records.push({
          timestampMs,
          model: shortenCodexModelName(currentModel || 'codex'),
          inputTokens,
          cacheReadTokens: cachedInput,
          outputTokens,
          netTokens: uncachedInput + outputTokens,
          weightedTokens: uncachedInput + outputTokens + Math.round(cachedInput * 0.1),
          totalTokens: inputTokens + outputTokens,
        });
      }

      if (payload.rate_limits && typeof payload.rate_limits === 'object') {
        const rl = payload.rate_limits;
        const entry = {
          timestampMs,
          model: latestModel || currentModel || null,
          rateLimits: rl,
        };
        if (!latestRateLimit || timestampMs >= latestRateLimit.timestampMs) {
          latestRateLimit = entry;
        }
        const primaryWindow = Number(rl.primary?.window_minutes || 0);
        const secondaryWindow = Number(rl.secondary?.window_minutes || 0);
        if (primaryWindow > 0 || secondaryWindow > 0) {
          if (!latestValidWindowRateLimit || timestampMs >= latestValidWindowRateLimit.timestampMs) {
            latestValidWindowRateLimit = entry;
          }
        }
      }
    }
  }

  return {
    records,
    latestModel,
    latestValidWindowRateLimit,
    latestRateLimit,
    latestTimestampMs,
  };
}

function normalizeRateLimitBucket(rawBucket, nowMs) {
  if (!rawBucket || typeof rawBucket !== 'object') {
    return null;
  }
  const windowMinutes = Number(rawBucket.window_minutes);
  const rawUsed = Number(rawBucket.used_percent);
  if (!Number.isFinite(windowMinutes) || windowMinutes <= 0 || !Number.isFinite(rawUsed)) {
    return null;
  }

  const resetsAtSec = Number(rawBucket.resets_at);
  const resetAtMs = Number.isFinite(resetsAtSec) && resetsAtSec > 0 ? resetsAtSec * 1000 : NaN;
  const isReset = Number.isFinite(resetAtMs) && resetAtMs <= nowMs;

  if (isReset) {
    return {
      windowMinutes,
      usedPercent: 0,
      remainingPercent: 100,
      resetAt: null,
      resetInSeconds: null,
      resetText: '리셋됨',
      isReset: true,
    };
  }

  const usedPercent = clampPercent(rawUsed);
  const remainingPercent = clampPercent(100 - usedPercent);
  const resetAt = Number.isFinite(resetAtMs) ? new Date(resetAtMs).toISOString() : null;
  const resetInSeconds = Number.isFinite(resetAtMs) ? Math.max(0, Math.floor((resetAtMs - nowMs) / 1000)) : null;

  return {
    windowMinutes,
    usedPercent,
    remainingPercent,
    resetAt,
    resetInSeconds,
    resetText: resetInSeconds !== null ? formatDurationKo(resetInSeconds) : '대기 중',
    isReset: false,
  };
}

export class CodexScanner {
  constructor(options = {}) {
    if (options.codexDir) {
      this.codexDir = options.codexDir;
    } else if (options.homeDir) {
      this.codexDir = path.join(options.homeDir, '.codex');
    } else {
      this.codexDir = process.env.CODEX_HOME || path.join(os.homedir(), '.codex');
    }
    this.fileCache = new Map();
  }

  scan(nowMs = Date.now()) {
    if (!this.codexDir || !fs.existsSync(this.codexDir)) {
      return {
        detected: false,
        sessionFilesCount: 0,
        authPlanType: null,
        planType: null,
        planTierDetectedBy: 'config',
        hasRateLimit: false,
        fiveHourLimit: null,
        weeklyLimit: null,
        credits: null,
        activeModel: 'Codex',
        lastActivityAt: null,
        fiveHour: summarizeRecords([], nowMs - FIVE_HOURS_MS, nowMs),
        today: summarizeRecords([], nowMs, nowMs),
        weekly: summarizeRecords([], nowMs - SEVEN_DAYS_MS, nowMs),
      };
    }

    const authPlanType = readPlanTypeFromAuthFile(this.codexDir);
    const sessionsDir = path.join(this.codexDir, 'sessions');
    const allFiles = walkSessionJsonlFiles(sessionsDir);
    const weeklyCutoff = nowMs - SEVEN_DAYS_MS;

    const selectedFiles = [];
    for (let i = 0; i < allFiles.length && selectedFiles.length < MAX_CODEX_FILES; i += 1) {
      const f = allFiles[i];
      if (i < ALWAYS_INCLUDE_TOP_FILES || f.mtimeMs >= weeklyCutoff) {
        selectedFiles.push(f);
      }
    }

    const activePaths = new Set();
    const allRecords = [];
    let bestValidRateLimit = null;
    let bestAnyRateLimit = null;
    let latestModel = null;
    let latestModelTs = -Infinity;
    let lastActivityMs = -Infinity;

    for (const fileInfo of selectedFiles) {
      activePaths.add(fileInfo.filePath);
      const cached = this.fileCache.get(fileInfo.filePath);
      let parsed;
      if (cached && cached.mtimeMs === fileInfo.mtimeMs && cached.size === fileInfo.size) {
        parsed = cached.parsed;
      } else {
        parsed = parseCodexSessionFile(fileInfo.filePath, fileInfo.mtimeMs);
        this.fileCache.set(fileInfo.filePath, {
          mtimeMs: fileInfo.mtimeMs,
          size: fileInfo.size,
          parsed,
        });
      }

      if (parsed.latestTimestampMs > lastActivityMs) {
        lastActivityMs = parsed.latestTimestampMs;
      }
      if (parsed.latestModel && parsed.latestTimestampMs >= latestModelTs) {
        latestModelTs = parsed.latestTimestampMs;
        latestModel = parsed.latestModel;
      }
      if (
        parsed.latestValidWindowRateLimit &&
        (!bestValidRateLimit || parsed.latestValidWindowRateLimit.timestampMs >= bestValidRateLimit.timestampMs)
      ) {
        bestValidRateLimit = parsed.latestValidWindowRateLimit;
      }
      if (
        parsed.latestRateLimit &&
        (!bestAnyRateLimit || parsed.latestRateLimit.timestampMs >= bestAnyRateLimit.timestampMs)
      ) {
        bestAnyRateLimit = parsed.latestRateLimit;
      }
      for (const rec of parsed.records) {
        allRecords.push(rec);
      }
    }

    for (const key of this.fileCache.keys()) {
      if (!activePaths.has(key)) {
        this.fileCache.delete(key);
      }
    }

    const chosenRateLimitEntry = bestValidRateLimit || bestAnyRateLimit;
    const rl = chosenRateLimitEntry?.rateLimits || null;

    let fiveHourLimit = null;
    let weeklyLimit = null;
    if (rl) {
      for (const candidate of [rl.primary, rl.secondary]) {
        const normalized = normalizeRateLimitBucket(candidate, nowMs);
        if (!normalized) {
          continue;
        }
        if (normalized.windowMinutes > 0 && normalized.windowMinutes <= 360) {
          if (!fiveHourLimit || normalized.remainingPercent < fiveHourLimit.remainingPercent) {
            fiveHourLimit = normalized;
          }
        } else if (normalized.windowMinutes >= 1440) {
          if (!weeklyLimit || normalized.remainingPercent < weeklyLimit.remainingPercent) {
            weeklyLimit = normalized;
          }
        }
      }
    }

    let credits = null;
    if (rl?.credits && typeof rl.credits === 'object') {
      const bal = Number(rl.credits.balance);
      credits = {
        hasCredits: Boolean(rl.credits.has_credits),
        unlimited: Boolean(rl.credits.unlimited),
        balance: Number.isFinite(bal) ? round2(bal) : null,
      };
    }

    const officialPlan = typeof rl?.plan_type === 'string' && rl.plan_type.trim() ? rl.plan_type.trim() : null;
    const planType = officialPlan || authPlanType || null;
    const planTierDetectedBy = officialPlan ? 'official' : authPlanType ? 'auth' : 'config';

    const dayStart = new Date(nowMs);
    dayStart.setHours(0, 0, 0, 0);

    const fiveHour = summarizeRecords(allRecords, nowMs - FIVE_HOURS_MS, nowMs);
    const today = summarizeRecords(allRecords, dayStart.getTime(), nowMs);
    const weekly = summarizeRecords(allRecords, nowMs - SEVEN_DAYS_MS, nowMs);

    fiveHour.byModel = fiveHour.byModel.slice(0, 8);
    today.byModel = today.byModel.slice(0, 8);
    weekly.byModel = weekly.byModel.slice(0, 8);

    const detected = allFiles.length > 0 || Boolean(authPlanType);

    return {
      detected,
      sessionFilesCount: allFiles.length,
      authPlanType,
      planType,
      planTierDetectedBy,
      hasRateLimit: Boolean(fiveHourLimit || weeklyLimit),
      rateLimitTimestamp: chosenRateLimitEntry ? new Date(chosenRateLimitEntry.timestampMs).toISOString() : null,
      fiveHourLimit,
      weeklyLimit,
      credits,
      activeModel: shortenCodexModelName(chosenRateLimitEntry?.model || latestModel || 'Codex'),
      lastActivityAt: Number.isFinite(lastActivityMs) && lastActivityMs > 0 ? new Date(lastActivityMs).toISOString() : null,
      fiveHour,
      today,
      weekly,
    };
  }
}
