import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import test from 'node:test';
import ts from 'typescript';

function loadTsModule(relativePath) {
  const fullPath = path.resolve(import.meta.dirname, '..', relativePath);
  const source = fs.readFileSync(fullPath, 'utf8');
  const compiled = ts.transpileModule(source, {
    compilerOptions: {
      module: ts.ModuleKind.CommonJS,
      target: ts.ScriptTarget.ES2022,
      esModuleInterop: true,
    },
  });
  const mod = { exports: {} };
  const fn = new Function('exports', 'module', compiled.outputText);
  fn(mod.exports, mod);
  return mod.exports;
}

const formatter = loadTsModule('src/utils/notificationFormatter.ts');

function makeSnapshot(overrides = {}) {
  return {
    generatedAt: '2026-12-06T12:00:00Z',
    source: 'cli_quota',
    sourceLabel: 'CLI 공식 쿼터',
    planTier: 'pro',
    usedPercent: 26,
    remainingPercent: 74,
    primaryBucketId: 'gemini-5h',
    resetAt: '2026-12-06T15:00:00Z',
    resetInSeconds: 10800,
    resetText: '3시간 후',
    statusLevel: 'ok',
    activeModel: 'Gemini 4 Neon',
    weekly: {
      usedPercent: 10,
      remainingPercent: 90,
      budgetTokens: 40_000_000,
      invocations: 20,
      inputTokens: 0,
      cacheReadTokens: 0,
      outputTokens: 0,
      netTokens: 0,
      weightedTokens: 0,
      totalTokens: 0,
      earliestEventAt: null,
      latestEventAt: null,
      byModel: [],
    },
    fiveHour: {
      budgetTokens: 6_000_000,
      remainingPercent: 74,
      usedPercent: 26,
      resetText: '3시간 후',
      invocations: 12,
      inputTokens: 0,
      cacheReadTokens: 0,
      outputTokens: 0,
      netTokens: 0,
      weightedTokens: 0,
      totalTokens: 0,
      earliestEventAt: null,
      latestEventAt: null,
      byModel: [],
    },
    today: {
      invocations: 12,
      inputTokens: 0,
      cacheReadTokens: 0,
      outputTokens: 0,
      netTokens: 0,
      weightedTokens: 0,
      totalTokens: 0,
      earliestEventAt: null,
      latestEventAt: null,
      byModel: [],
    },
    cliQuota: null,
    lastHookEvent: null,
    scanMeta: { transcriptFilesCount: 1, totalRecordsScanned: 12 },
    notification: {
      title: '5시간 남음 74% · 주간 남음 90%',
      shortLabel: '5h 74% · 주간 90%',
      body: '5h 리셋 3시간 후 · 주간 리셋 5일 후 · Gemini 4 Neon',
      progressMax: 100,
      progressCurrent: 74,
      statusLevel: 'ok',
    },
    ...overrides,
  };
}

test('formatOngoingNotification formats progress, title, and status accent colors', () => {
  const okResult = formatter.formatOngoingNotification(makeSnapshot());
  assert.equal(okResult.progressCurrent, 74);
  assert.equal(okResult.accentColor, '#22C55E');
  assert.equal(okResult.fiveHourRemaining, 74);
  assert.equal(okResult.weeklyRemaining, 90);
  assert.equal(okResult.fiveHourAccentColor, '#22C55E');
  assert.equal(okResult.weeklyAccentColor, '#22C55E');

  const critResult = formatter.formatOngoingNotification(
    makeSnapshot({
      remainingPercent: 8,
      usedPercent: 92,
      fiveHour: {
        budgetTokens: 6_000_000,
        remainingPercent: 8,
        usedPercent: 92,
        resetText: '3시간 후',
        invocations: 12,
        inputTokens: 0,
        cacheReadTokens: 0,
        outputTokens: 0,
        netTokens: 0,
        weightedTokens: 0,
        totalTokens: 0,
        earliestEventAt: null,
        latestEventAt: null,
        byModel: [],
      },
      statusLevel: 'critical',
      notification: undefined,
    })
  );
  assert.equal(critResult.title, '5시간 남음 8% · 주간 남음 90%');
  assert.equal(critResult.accentColor, '#EF4444');
  assert.equal(critResult.fiveHourAccentColor, '#EF4444');
  assert.equal(critResult.weeklyAccentColor, '#22C55E');
});

test('evaluateThresholdAlerts fires once per threshold crossing and fires reset recovery', () => {
  let state = formatter.createInitialAlertState();

  // Normal state -> no alert
  let res = formatter.evaluateThresholdAlerts(makeSnapshot({ remainingPercent: 50 }), [20, 10], state);
  assert.equal(res.alerts.length, 0);
  state = res.nextState;

  // Drops to 18% -> fires 20% alert once
  res = formatter.evaluateThresholdAlerts(makeSnapshot({ remainingPercent: 18 }), [20, 10], state);
  assert.equal(res.alerts.length, 1);
  assert.equal(res.alerts[0].kind, 'low_quota');
  assert.equal(res.alerts[0].threshold, 20);
  state = res.nextState;

  // Stays at 15% -> deduplicated, no repeat alert
  res = formatter.evaluateThresholdAlerts(makeSnapshot({ remainingPercent: 15 }), [20, 10], state);
  assert.equal(res.alerts.length, 0);
  state = res.nextState;

  // Drops to 7% -> fires 10% alert
  res = formatter.evaluateThresholdAlerts(makeSnapshot({ remainingPercent: 7 }), [20, 10], state);
  assert.equal(res.alerts.length, 1);
  assert.equal(res.alerts[0].threshold, 10);
  state = res.nextState;

  // Resets back to 100% -> fires reset recovery alert
  res = formatter.evaluateThresholdAlerts(makeSnapshot({ remainingPercent: 100 }), [20, 10], state);
  assert.equal(res.alerts.length, 1);
  assert.equal(res.alerts[0].kind, 'reset_recovered');
});

test('multi-agent formatting and independent per-agent threshold alerts work together', () => {
  const multiSnapshot = makeSnapshot({
    agentCount: 2,
    agents: [
      {
        id: 'antigravity',
        name: 'Antigravity',
        shortName: 'AGY',
        detected: true,
        source: 'cli_quota',
        sourceLabel: 'CLI 공식 쿼터',
        planTier: 'ultra',
        planTierLabel: 'ULTRA',
        planTierDetectedBy: 'official',
        hasFiveHourQuota: true,
        hasWeeklyQuota: true,
        remainingPercent: 72,
        usedPercent: 28,
        primaryBucketId: 'gemini-5h',
        resetAt: null,
        resetInSeconds: 10800,
        resetText: '3시간 후',
        statusLevel: 'ok',
        activeModel: 'Gemini 4 Neon',
        credits: null,
        buckets: [],
        fiveHour: { remainingPercent: 72, usedPercent: 28, resetText: '3시간 후', invocations: 5, inputTokens: 0, cacheReadTokens: 0, outputTokens: 0, netTokens: 0, weightedTokens: 0, totalTokens: 0, earliestEventAt: null, latestEventAt: null, byModel: [] },
        weekly: { remainingPercent: 41, usedPercent: 59, resetText: '5일 후', invocations: 20, inputTokens: 0, cacheReadTokens: 0, outputTokens: 0, netTokens: 0, weightedTokens: 0, totalTokens: 0, earliestEventAt: null, latestEventAt: null, byModel: [] },
        today: { invocations: 5, inputTokens: 0, cacheReadTokens: 0, outputTokens: 0, netTokens: 0, weightedTokens: 0, totalTokens: 0, earliestEventAt: null, latestEventAt: null, byModel: [] },
      },
      {
        id: 'codex',
        name: 'Codex',
        shortName: 'Codex',
        detected: true,
        source: 'session_rate_limit',
        sourceLabel: 'Codex 공식 쿼터',
        planTier: 'pro',
        planTierLabel: 'PRO',
        planTierDetectedBy: 'official',
        hasFiveHourQuota: false,
        hasWeeklyQuota: true,
        remainingPercent: 10,
        usedPercent: 90,
        primaryBucketId: 'codex-weekly',
        resetAt: null,
        resetInSeconds: 259200,
        resetText: '3일 후',
        statusLevel: 'critical',
        activeModel: 'gpt-6.2-astra',
        credits: { hasCredits: true, unlimited: false, balance: 594.93 },
        buckets: [],
        fiveHour: { remainingPercent: null, usedPercent: null, resetText: '주간 전용', invocations: 2, inputTokens: 0, cacheReadTokens: 0, outputTokens: 0, netTokens: 0, weightedTokens: 0, totalTokens: 0, earliestEventAt: null, latestEventAt: null, byModel: [] },
        weekly: { remainingPercent: 10, usedPercent: 90, resetText: '3일 후', invocations: 18, inputTokens: 0, cacheReadTokens: 0, outputTokens: 0, netTokens: 0, weightedTokens: 0, totalTokens: 0, earliestEventAt: null, latestEventAt: null, byModel: [] },
        today: { invocations: 2, inputTokens: 0, cacheReadTokens: 0, outputTokens: 0, netTokens: 0, weightedTokens: 0, totalTokens: 0, earliestEventAt: null, latestEventAt: null, byModel: [] },
      },
    ],
    notification: {
      title: 'AGY 5h 72% · 주41% | Codex 주간 10%',
      shortLabel: 'AGY 41% · Codex 10%',
      body: 'AGY(ULTRA) Gemini 4 Neon · Codex(PRO) gpt-6.2-astra',
      progressMax: 100,
      progressCurrent: 10,
      statusLevel: 'critical',
    },
  });

  const formatted = formatter.formatOngoingNotification(multiSnapshot);
  assert.equal(formatted.isMultiAgent, true);
  assert.equal(formatted.agents.length, 2);
  assert.equal(formatted.agents[0].primaryRemaining, 41);
  assert.equal(formatted.agents[1].primaryLabel, 'Codex 주간 · PRO');
  assert.equal(formatted.agents[1].primaryRemaining, 10);
  assert.equal(formatted.progressCurrent, 10);

  const tracker = formatter.createInitialMultiAgentAlertState();
  const alertRes = formatter.evaluateMultiAgentThresholdAlerts(multiSnapshot, [20, 10], tracker);
  assert.equal(alertRes.alerts.length, 1);
  assert.equal(alertRes.alerts[0].agentId, 'codex');
  assert.equal(alertRes.alerts[0].title, '[Codex · PRO] 잔여량 10% 남음');
});
