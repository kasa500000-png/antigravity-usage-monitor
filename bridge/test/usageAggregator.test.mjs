import assert from 'node:assert/strict';
import test from 'node:test';
import { createDefaultConfig } from '../src/config.mjs';
import { buildUsageSnapshot, formatDurationKo } from '../src/usageAggregator.mjs';

test('formatDurationKo formats days, hours, minutes cleanly', () => {
  assert.equal(formatDurationKo(0), '곧 리셋');
  assert.equal(formatDurationKo(45), '1분 미만');
  assert.equal(formatDurationKo(12 * 60), '12분 후');
  assert.equal(formatDurationKo(3 * 3600 + 15 * 60), '3시간 15분 후');
  assert.equal(formatDurationKo(2 * 86400 + 4 * 3600), '2일 4시간 후');
});

test('buildUsageSnapshot prioritizes fresh CLI quota over transcript estimate', () => {
  const nowMs = Date.parse('2026-12-06T12:00:00Z');
  const config = createDefaultConfig('/tmp/unused');
  const scanResult = {
    transcriptFilesCount: 1,
    totalRecordsScanned: 1,
    lastEvent: { conversationId: 'c1', model: 'gemini-4-neon-high', at: '2026-12-06T11:30:00Z' },
    fiveHour: {
      invocations: 4,
      inputTokens: 1000,
      cacheReadTokens: 0,
      outputTokens: 500,
      netTokens: 1500,
      weightedTokens: 1500,
      totalTokens: 1500,
      earliestEventAt: '2026-12-06T11:00:00Z',
      latestEventAt: '2026-12-06T11:30:00Z',
      byModel: [],
    },
    weekly: {
      invocations: 4,
      inputTokens: 1000,
      cacheReadTokens: 0,
      outputTokens: 500,
      netTokens: 1500,
      weightedTokens: 1500,
      totalTokens: 1500,
      earliestEventAt: '2026-12-06T11:00:00Z',
      latestEventAt: '2026-12-06T11:30:00Z',
      byModel: [],
    },
    today: { invocations: 4, weightedTokens: 1500, byModel: [] },
    records: [],
  };

  const cliState = {
    receivedAt: '2026-12-06T11:55:00Z',
    payload: {
      plan_tier: 'Pro',
      model: { display_name: 'Gemini 4 Neon (High)' },
      quota: {
        'gemini-5h': {
          remaining_fraction: 0.18,
          reset_time: '2026-12-06T14:30:00Z',
        },
        'gemini-weekly': {
          remaining_fraction: 0.85,
          reset_time: '2026-12-10T00:00:00Z',
        },
      },
    },
  };

  const snap = buildUsageSnapshot({ config, scanResult, cliState, nowMs });
  assert.equal(snap.source, 'cli_quota');
  assert.equal(snap.remainingPercent, 18);
  assert.equal(snap.usedPercent, 82);
  assert.equal(snap.fiveHour.remainingPercent, 18);
  assert.equal(snap.weekly.remainingPercent, 85);
  assert.equal(snap.fiveHour.resetText, '2시간 30분 후');
  assert.equal(snap.statusLevel, 'warning');
  assert.equal(snap.primaryBucketId, 'gemini-5h');
  assert.equal(snap.resetText, '2시간 30분 후');
  assert.equal(snap.notification.title, '5시간 남음 18% · 주간 남음 85%');
  assert.equal(snap.notification.progressCurrent, 18);
});

test('buildUsageSnapshot applies calibration delta for App users and marks critical <= 10%', () => {
  const nowMs = Date.parse('2026-12-06T12:00:00Z');
  const config = createDefaultConfig('/tmp/unused');
  config.fiveHourTokenBudget = 1_000_000;
  config.calibration = {
    remainingPercent: 20,
    calibratedAt: '2026-12-06T11:00:00Z',
    resetAt: '2026-12-06T14:00:00Z',
  };

  const records = [
    {
      conversationId: 'c1',
      timestampMs: Date.parse('2026-12-06T10:30:00Z'), // before calibration -> ignored in delta
      model: 'gemini-4-neon-high',
      inputTokens: 50_000,
      cacheReadTokens: 0,
      outputTokens: 50_000,
      netTokens: 100_000,
      weightedTokens: 100_000,
      totalTokens: 100_000,
    },
    {
      conversationId: 'c1',
      timestampMs: Date.parse('2026-12-06T11:30:00Z'), // after calibration -> 12% of 1M
      model: 'gemini-4-neon-high',
      inputTokens: 100_000,
      cacheReadTokens: 0,
      outputTokens: 20_000,
      netTokens: 120_000,
      weightedTokens: 120_000,
      totalTokens: 120_000,
    },
  ];

  const scanResult = {
    transcriptFilesCount: 1,
    totalRecordsScanned: 2,
    lastEvent: { conversationId: 'c1', model: 'gemini-4-neon-high', at: '2026-12-06T11:30:00Z' },
    fiveHour: {
      invocations: 2,
      weightedTokens: 220_000,
      earliestEventAt: '2026-12-06T10:30:00Z',
      byModel: [],
    },
    weekly: { invocations: 2, weightedTokens: 220_000, byModel: [] },
    today: { invocations: 2, weightedTokens: 220_000, byModel: [] },
    records,
  };

  const snap = buildUsageSnapshot({ config, scanResult, nowMs });
  assert.equal(snap.source, 'calibrated');
  assert.equal(snap.remainingPercent, 8);
  assert.equal(snap.usedPercent, 92);
  assert.equal(snap.statusLevel, 'critical');
});
