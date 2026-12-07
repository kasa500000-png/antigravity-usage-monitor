import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import test from 'node:test';
import { createDefaultConfig } from '../src/config.mjs';
import { createBridgeServer } from '../src/server.mjs';

test('Bridge HTTP API + SSE endpoints work end-to-end', async () => {
  const tempHome = fs.mkdtempSync(path.join(os.tmpdir(), 'agy-server-home-'));
  const brainDir = path.join(tempHome, '.gemini', 'antigravity', 'brain');
  const convLogDir = path.join(brainDir, 'conv-abc', '.system_generated', 'logs');
  fs.mkdirSync(convLogDir, { recursive: true });
  fs.writeFileSync(
    path.join(convLogDir, 'transcript.jsonl'),
    JSON.stringify({
      type: 'PLANNER_RESPONSE',
      created_at: new Date(Date.now() - 60_000).toISOString(),
      model: 'gemini-4-neon-high',
      input_tokens: 10_000,
      cache_read_tokens: 0,
      output_tokens: 2_000,
    }) + '\n',
    'utf8'
  );

  const initialConfig = createDefaultConfig(tempHome);
  initialConfig.dataRoots = [brainDir];

  const bridge = createBridgeServer({
    homeDir: tempHome,
    initialConfig,
    rescanIntervalMs: 60_000,
  });

  const port = await bridge.start(0, '127.0.0.1');
  const baseUrl = `http://127.0.0.1:${port}`;

  try {
    const healthRes = await fetch(`${baseUrl}/api/health`);
    assert.equal(healthRes.status, 200);
    const health = await healthRes.json();
    assert.equal(health.ok, true);
    assert.equal(health.port, port);

    const usageRes = await fetch(`${baseUrl}/api/usage`);
    assert.equal(usageRes.status, 200);
    const usage = await usageRes.json();
    assert.equal(usage.fiveHour.invocations, 1);
    assert.equal(usage.source, 'transcript_estimate');

    // Ingest CLI statusLine
    const ingestRes = await fetch(`${baseUrl}/api/ingest/statusline`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        plan_tier: 'Ultra',
        model: { display_name: 'Gemini 4 Neon (High)' },
        quota: {
          'gemini-5h': {
            remaining_fraction: 0.64,
            reset_in_seconds: 5400,
          },
        },
      }),
    });
    assert.equal(ingestRes.status, 200);
    const ingestJson = await ingestRes.json();
    assert.equal(ingestJson.source, 'cli_quota');
    assert.equal(ingestJson.remainingPercent, 64);

    // Regression: an "initializing" statusline payload without quota must NOT overwrite valid cli_quota
    const initIngestRes = await fetch(`${baseUrl}/api/ingest/statusline`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        agent_state: 'initializing',
        plan_tier: 'Google AI Pro',
        model: { display_name: 'Gemini 4 Neon (High)' },
      }),
    });
    assert.equal(initIngestRes.status, 200);
    const initIngestJson = await initIngestRes.json();
    assert.equal(initIngestJson.source, 'cli_quota');
    assert.equal(initIngestJson.remainingPercent, 64);

    // Ingest Hook
    const hookRes = await fetch(`${baseUrl}/api/ingest/hook`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        hookEventName: 'PostInvocation',
        modelName: 'gemini-4-neon-high',
        conversationId: 'conv-abc',
      }),
    });
    assert.equal(hookRes.status, 200);

    // Update config
    const cfgRes = await fetch(`${baseUrl}/api/config`, {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        planTier: 'ultra',
        calibration: { remainingPercent: 80, calibratedAt: new Date().toISOString() },
      }),
    });
    assert.equal(cfgRes.status, 200);
    const cfgJson = await cfgRes.json();
    assert.equal(cfgJson.config.planTier, 'ultra');

    // Verify SSE stream sends initial usage event
    const ac = new AbortController();
    const sseRes = await fetch(`${baseUrl}/api/stream`, { signal: ac.signal });
    assert.equal(sseRes.status, 200);
    const reader = sseRes.body.getReader();
    const { value } = await reader.read();
    const chunkText = new TextDecoder().decode(value);
    assert.match(chunkText, /event: usage/);
    assert.match(chunkText, /"remainingPercent":/);
    ac.abort();
  } finally {
    await bridge.stop();
    fs.rmSync(tempHome, { recursive: true, force: true });
  }
});
