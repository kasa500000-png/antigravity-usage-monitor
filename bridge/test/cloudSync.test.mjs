import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import test from 'node:test';
import { CloudSyncManager, compactSnapshotForCloud } from '../src/cloudSync.mjs';
import { createBridgeServer } from '../src/server.mjs';

function makeTempHome() {
  return fs.mkdtempSync(path.join(os.tmpdir(), 'ag-cloud-sync-test-'));
}

test('CloudSyncManager refreshes expired token and pushes Firestore snapshot', async () => {
  const homeDir = makeTempHome();
  const requests = [];

  const mockFetch = async (url, init = {}) => {
    requests.push({ url: String(url), method: init.method || 'GET', body: init.body || '' });
    if (String(url).includes('securetoken.googleapis.com')) {
      return {
        ok: true,
        status: 200,
        async json() {
          return {
            id_token: 'fresh-id-token',
            refresh_token: 'rotated-refresh-token',
            expires_in: '3600',
            user_id: 'uid-123',
          };
        },
      };
    }
    if (String(url).includes('firestore.googleapis.com')) {
      return {
        ok: true,
        status: 200,
        async json() {
          return { name: 'projects/test-proj/databases/(default)/documents/users/uid-123/usage/latest' };
        },
        async text() {
          return '{}';
        },
      };
    }
    throw new Error(`Unexpected URL: ${url}`);
  };

  const manager = new CloudSyncManager({
    homeDir,
    firebaseConfig: {
      apiKey: 'test-key',
      authDomain: 'test.firebaseapp.com',
      projectId: 'test-proj',
      webClientId: 'test-client',
    },
    fetchFn: mockFetch,
    minPushIntervalMs: 0,
  });

  manager.setAuth({
    uid: 'uid-123',
    email: 'tester@example.com',
    refreshToken: 'initial-refresh-token',
    idToken: 'expired-token',
    expiresAt: Date.now() - 10_000,
  });

  const pushRes = await manager.pushSnapshot(
    {
      source: 'transcript_estimate',
      usedPercent: 42,
      remainingPercent: 58,
      resetText: '3시간 10분 후',
      activeModel: 'Gemini 4 Hydrogen',
      planTier: 'pro',
      fiveHour: { invocations: 12 },
      weekly: { usedPercent: 25 },
    },
    { force: true }
  );

  assert.equal(pushRes.ok, true);
  assert.equal(requests.length, 2);
  assert.ok(requests[0].url.includes('securetoken.googleapis.com'));
  assert.ok(requests[1].url.includes('users/uid-123/usage/latest'));
  assert.equal(requests[1].method, 'PATCH');
  assert.equal(manager.getStatus().signedIn, true);
  assert.equal(manager.getStatus().email, 'tester@example.com');
  assert.equal(manager.getStatus().lastError, null);
});

test('Bridge /api/cloud/auth, /api/cloud/status, and /cloud-login work end to end', async () => {
  const homeDir = makeTempHome();
  const brainDir = path.join(homeDir, '.gemini', 'antigravity', 'brain');
  fs.mkdirSync(brainDir, { recursive: true });

  const mockFetch = async () => ({
    ok: true,
    status: 200,
    async json() {
      return {};
    },
    async text() {
      return '{}';
    },
  });

  const bridge = createBridgeServer({
    homeDir,
    fetchFn: mockFetch,
    initialConfig: {
      port: 0,
      requireAuth: false,
      dataRoots: [brainDir],
    },
    rescanIntervalMs: 60_000,
  });

  const port = await bridge.start(0, '127.0.0.1');
  try {
    const loginHtmlRes = await fetch(`http://127.0.0.1:${port}/cloud-login`);
    assert.equal(loginHtmlRes.status, 200);
    const html = await loginHtmlRes.text();
    assert.ok(html.includes('Google 계정으로 연결'));

    const authRes = await fetch(`http://127.0.0.1:${port}/api/cloud/auth`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        uid: 'uid-abc',
        email: 'user@gmail.com',
        refreshToken: 'refresh-abc',
        idToken: 'valid-id-token',
        expiresInSec: 3600,
      }),
    });
    assert.equal(authRes.status, 200);
    const authJson = await authRes.json();
    assert.equal(authJson.ok, true);
    assert.equal(authJson.status.signedIn, true);
    assert.equal(authJson.status.email, 'user@gmail.com');

    const statusRes = await fetch(`http://127.0.0.1:${port}/api/cloud/status`);
    const statusJson = await statusRes.json();
    assert.equal(statusJson.signedIn, true);
    assert.equal(statusJson.uid, 'uid-abc');

    const logoutRes = await fetch(`http://127.0.0.1:${port}/api/cloud/logout`, { method: 'POST' });
    const logoutJson = await logoutRes.json();
    assert.equal(logoutJson.status.signedIn, false);
  } finally {
    await bridge.stop();
  }
});

test('compactSnapshotForCloud strips unused fields and caps byModel to 5 entries', () => {
  const manyModels = Array.from({ length: 8 }, (_, idx) => ({
    model: `model-${idx}`,
    invocations: idx + 1,
    inputTokens: 1000 * (idx + 1),
    cacheReadTokens: 500,
    outputTokens: 200,
    netTokens: 1200,
    weightedTokens: 1250,
    totalTokens: 1700,
  }));

  const full = {
    generatedAt: '2026-12-07T07:00:00Z',
    source: 'cli_quota',
    sourceLabel: 'CLI 공식 쿼터',
    planTier: 'pro',
    planTierLabel: 'PRO',
    planTierDetectedBy: 'official',
    usedPercent: 28,
    remainingPercent: 72,
    primaryBucketId: 'gemini-5h',
    resetAt: null,
    resetInSeconds: 10800,
    resetText: '3시간 후',
    statusLevel: 'ok',
    activeModel: 'Gemini 4 Neon',
    agentCount: 1,
    agents: [
      {
        id: 'antigravity',
        name: 'Antigravity',
        shortName: 'AGY',
        detected: true,
        source: 'cli_quota',
        sourceLabel: 'CLI 공식 쿼터',
        planTier: 'pro',
        planTierLabel: 'PRO',
        planTierDetectedBy: 'official',
        hasFiveHourQuota: true,
        hasWeeklyQuota: true,
        remainingPercent: 72,
        usedPercent: 28,
        activeModel: 'Gemini 4 Neon',
        buckets: [],
        fiveHour: { invocations: 10, weightedTokens: 5000, remainingPercent: 72, usedPercent: 28, byModel: manyModels },
        weekly: { invocations: 20, weightedTokens: 15000, remainingPercent: 41, usedPercent: 59, byModel: manyModels },
        today: { invocations: 10, weightedTokens: 5000, byModel: manyModels },
      },
    ],
    fiveHour: { invocations: 10, weightedTokens: 5000, remainingPercent: 72, usedPercent: 28, byModel: manyModels },
    weekly: { invocations: 20, weightedTokens: 15000, remainingPercent: 41, usedPercent: 59, byModel: manyModels },
    today: { invocations: 10, weightedTokens: 5000, byModel: manyModels },
    cliQuota: { receivedAt: '2026-12-07T07:00:00Z', planTier: 'Pro', email: 'secret@example.com', model: 'Gemini', contextWindow: {}, cost: {}, buckets: [] },
    lastHookEvent: { eventName: 'x' },
    scanMeta: { transcriptFilesCount: 10, totalRecordsScanned: 500 },
    notification: { title: 't', shortLabel: 's', body: 'b', progressMax: 100, progressCurrent: 72, statusLevel: 'ok' },
  };

  const compact = compactSnapshotForCloud(full);
  assert.equal(compact.fiveHour.byModel.length, 5);
  assert.equal('inputTokens' in compact.fiveHour.byModel[0], false);
  assert.equal(compact.weekly.byModel.length, 0);
  assert.equal(compact.today.byModel.length, 0);
  assert.equal('email' in compact.cliQuota, false);
  assert.equal('scanMeta' in compact, false);
  assert.equal(compact.agents[0].fiveHour.byModel.length, 5);
  assert.equal(compact.agents[0].weekly.byModel.length, 0);
});

test('CloudSyncManager throttles pollCalibration and skips unchanged push within 15m heartbeat', async () => {
  const homeDir = makeTempHome();
  let getCount = 0;
  let patchCount = 0;

  const mockFetch = async (_url, init = {}) => {
    const method = init.method || 'GET';
    if (method === 'GET') {
      getCount += 1;
      return { ok: false, status: 404, async json() { return {}; }, async text() { return ''; } };
    }
    if (method === 'PATCH') {
      patchCount += 1;
      return { ok: true, status: 200, async json() { return {}; }, async text() { return '{}'; } };
    }
    return { ok: true, status: 200, async json() { return {}; }, async text() { return '{}'; } };
  };

  const manager = new CloudSyncManager({
    homeDir,
    firebaseConfig: { apiKey: 'k', authDomain: 'a', projectId: 'p', webClientId: 'w' },
    fetchFn: mockFetch,
    minPushIntervalMs: 0,
  });

  manager.setAuth({
    uid: 'uid-1',
    refreshToken: 'ref-1',
    idToken: 'tok-1',
    expiresAt: Date.now() + 3600_000,
  });

  // 1st calibration poll triggers GET; immediate 2nd call is throttled; force bypasses throttle
  const r1 = await manager.pollCalibration(() => {});
  const r2 = await manager.pollCalibration(() => {});
  const r3 = await manager.pollCalibration(() => {}, { force: true });
  assert.equal(r1.empty, true);
  assert.equal(r2.throttled, true);
  assert.equal(r3.empty, true);
  assert.equal(getCount, 2);

  // Unchanged snapshot skips 2nd push within 15m default heartbeat
  const sample = {
    source: 'cli_quota',
    usedPercent: 30,
    remainingPercent: 70,
    resetText: '2시간 후',
    activeModel: 'Gemini 4 Neon',
    planTier: 'pro',
    fiveHour: { invocations: 3, byModel: [] },
    weekly: { usedPercent: 20, byModel: [] },
    today: { byModel: [] },
  };
  await manager.pushSnapshot(sample);
  const skipped = await manager.pushSnapshot(sample);
  assert.equal(patchCount, 1);
  assert.equal(skipped.skipped, true);
});
