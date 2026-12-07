import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import test from 'node:test';
import { TranscriptScanner } from '../src/transcriptScanner.mjs';

test('TranscriptScanner filters 5h and 7d rolling windows and ignores malformed lines', () => {
  const tempRoot = fs.mkdtempSync(path.join(os.tmpdir(), 'agy-scanner-'));
  try {
    const now = Date.parse('2026-12-06T12:00:00Z');
    const convDir = path.join(tempRoot, 'conv-1', '.system_generated', 'logs');
    fs.mkdirSync(convDir, { recursive: true });

    const lines = [
      JSON.stringify({
        type: 'USER_INPUT',
        created_at: '2026-12-06T11:30:00Z',
        content: 'hello',
      }),
      JSON.stringify({
        type: 'PLANNER_RESPONSE',
        created_at: '2026-12-06T11:00:00Z', // 1h ago (inside 5h & 7d)
        model: 'gemini-4-neon-high',
        input_tokens: 1000,
        cache_read_tokens: 2000,
        output_tokens: 500,
      }),
      JSON.stringify({
        type: 'PLANNER_RESPONSE',
        created_at: '2026-12-05T10:00:00Z', // 26h ago (outside 5h, inside 7d)
        model: 'gemini-4-argon-medium',
        input_tokens: 3000,
        cache_read_tokens: 0,
        output_tokens: 1000,
      }),
      JSON.stringify({
        type: 'PLANNER_RESPONSE',
        created_at: '2026-11-20T10:00:00Z', // >7d ago (excluded from both)
        model: 'gemini-4-neon-high',
        input_tokens: 9999,
        cache_read_tokens: 0,
        output_tokens: 1,
      }),
      '{"type":"PLANNER_RESPONSE","broken_trailing_line":',
    ];

    const logFile = path.join(convDir, 'transcript.jsonl');
    fs.writeFileSync(logFile, lines.join('\n') + '\n', 'utf8');

    const scanner = new TranscriptScanner([tempRoot]);
    const first = scanner.scan(now);

    assert.equal(first.transcriptFilesCount, 1);
    assert.equal(first.totalRecordsScanned, 3);
    assert.equal(first.fiveHour.invocations, 1);
    assert.equal(first.fiveHour.netTokens, 1500);
    assert.equal(first.fiveHour.weightedTokens, 1700); // 1000 + 500 + 0.1*2000
    assert.equal(first.weekly.invocations, 2);
    assert.equal(first.weekly.netTokens, 5500);
    assert.equal(first.weekly.byModel[0].model, 'gemini-4-argon-medium');

    // Second scan with unchanged file reuses cache
    const second = scanner.scan(now);
    assert.equal(second.fiveHour.weightedTokens, 1700);
  } finally {
    fs.rmSync(tempRoot, { recursive: true, force: true });
  }
});
