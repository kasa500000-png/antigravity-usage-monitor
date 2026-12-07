import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import test from 'node:test';
import { CodexScanner, normalizePlanTier } from '../src/codexScanner.mjs';

function makeFakeJwt(claims) {
  const header = Buffer.from(JSON.stringify({ alg: 'none', typ: 'JWT' })).toString('base64url');
  const payload = Buffer.from(JSON.stringify(claims)).toString('base64url');
  return `${header}.${payload}.sig`;
}

test('normalizePlanTier classifies pro, ultra, ultimate, plus, team, enterprise, free', () => {
  assert.deepEqual(normalizePlanTier('Google AI Pro'), { tier: 'pro', label: 'PRO' });
  assert.deepEqual(normalizePlanTier('Google AI Ultra'), { tier: 'ultra', label: 'ULTRA' });
  assert.deepEqual(normalizePlanTier('ultimate'), { tier: 'ultimate', label: 'ULTIMATE' });
  assert.deepEqual(normalizePlanTier('plus'), { tier: 'plus', label: 'PLUS' });
  assert.deepEqual(normalizePlanTier('team'), { tier: 'team', label: 'TEAM' });
  assert.deepEqual(normalizePlanTier('enterprise'), { tier: 'enterprise', label: 'ENTERPRISE' });
  assert.deepEqual(normalizePlanTier('free'), { tier: 'free', label: 'FREE' });
});

test('CodexScanner returns detected:false when codex directory does not exist', () => {
  const tmpHome = fs.mkdtempSync(path.join(os.tmpdir(), 'codex-absent-'));
  try {
    const scanner = new CodexScanner({ homeDir: tmpHome });
    const res = scanner.scan(Date.parse('2026-12-07T06:00:00Z'));
    assert.equal(res.detected, false);
    assert.equal(res.sessionFilesCount, 0);
  } finally {
    fs.rmSync(tmpHome, { recursive: true, force: true });
  }
});

test('CodexScanner parses weekly-only Pro rate_limits + credits and model token usage', () => {
  const tmpHome = fs.mkdtempSync(path.join(os.tmpdir(), 'codex-pro-'));
  try {
    const codexDir = path.join(tmpHome, '.codex');
    const sessionDir = path.join(codexDir, 'sessions', '2026', '12', '07');
    fs.mkdirSync(sessionDir, { recursive: true });

    const nowMs = Date.parse('2026-12-07T06:00:00Z');
    const resetsAtSec = Math.floor((nowMs + 2 * 86400 * 1000) / 1000);

    const lines = [
      JSON.stringify({
        timestamp: '2026-12-07T04:00:00Z',
        type: 'turn_context',
        payload: { model: 'gpt-6.2-astra' },
      }),
      JSON.stringify({
        timestamp: '2026-12-07T04:01:00Z',
        type: 'event_msg',
        payload: {
          type: 'token_count',
          info: {
            last_token_usage: {
              input_tokens: 10_000,
              cached_input_tokens: 8_000,
              output_tokens: 500,
            },
          },
          rate_limits: {
            limit_id: 'codex',
            plan_type: 'pro',
            primary: { used_percent: 90.0, window_minutes: 10080, resets_at: resetsAtSec },
            secondary: null,
            credits: { has_credits: true, unlimited: false, balance: '594.928' },
          },
        },
      }),
    ];

    fs.writeFileSync(path.join(sessionDir, 'rollout-1.jsonl'), lines.join('\n') + '\n', 'utf8');

    const scanner = new CodexScanner({ homeDir: tmpHome });
    const res = scanner.scan(nowMs);
    assert.equal(res.detected, true);
    assert.equal(res.hasRateLimit, true);
    assert.equal(res.planType, 'pro');
    assert.equal(res.planTierDetectedBy, 'official');
    assert.equal(res.fiveHourLimit, null);
    assert.equal(res.weeklyLimit.remainingPercent, 10);
    assert.equal(res.weeklyLimit.usedPercent, 90);
    assert.equal(res.weeklyLimit.resetText, '2일 후');
    assert.deepEqual(res.credits, { hasCredits: true, unlimited: false, balance: 594.93 });
    assert.equal(res.activeModel, 'gpt-6.2-astra');
    assert.equal(res.fiveHour.invocations, 1);
    assert.equal(res.fiveHour.byModel[0].model, 'gpt-6.2-astra');
  } finally {
    fs.rmSync(tmpHome, { recursive: true, force: true });
  }
});

test('CodexScanner parses 5h+weekly limits, expired reset recovery, and auth.json JWT plan fallback', () => {
  const tmpHome = fs.mkdtempSync(path.join(os.tmpdir(), 'codex-plus-'));
  try {
    const codexDir = path.join(tmpHome, '.codex');
    const sessionDir = path.join(codexDir, 'sessions');
    fs.mkdirSync(sessionDir, { recursive: true });

    fs.writeFileSync(
      path.join(codexDir, 'auth.json'),
      JSON.stringify({
        tokens: {
          id_token: makeFakeJwt({
            'https://api.openai.com/auth': {
              chatgpt_plan_type: 'plus',
            },
          }),
        },
      }),
      'utf8'
    );

    const nowMs = Date.parse('2026-12-07T06:00:00Z');
    const expired5hSec = Math.floor((nowMs - 60_000) / 1000);
    const activeWeeklySec = Math.floor((nowMs + 3 * 3600 * 1000) / 1000);

    const lines = [
      JSON.stringify({
        timestamp: '2026-12-07T05:00:00Z',
        type: 'event_msg',
        payload: {
          type: 'token_count',
          info: { last_token_usage: { input_tokens: 1000, cached_input_tokens: 0, output_tokens: 100 } },
          rate_limits: {
            limit_id: 'codex',
            plan_type: null,
            primary: { used_percent: 60.0, window_minutes: 300, resets_at: expired5hSec },
            secondary: { used_percent: 25.0, window_minutes: 10080, resets_at: activeWeeklySec },
          },
        },
      }),
    ];

    fs.writeFileSync(path.join(sessionDir, 'rollout-2.jsonl'), lines.join('\n') + '\n', 'utf8');

    const scanner = new CodexScanner({ homeDir: tmpHome });
    const res = scanner.scan(nowMs);
    assert.equal(res.detected, true);
    assert.equal(res.planType, 'plus');
    assert.equal(res.planTierDetectedBy, 'auth');
    assert.equal(res.fiveHourLimit.remainingPercent, 100);
    assert.equal(res.fiveHourLimit.resetText, '리셋됨');
    assert.equal(res.weeklyLimit.remainingPercent, 75);
    assert.equal(res.weeklyLimit.resetText, '3시간 후');
  } finally {
    fs.rmSync(tmpHome, { recursive: true, force: true });
  }
});
