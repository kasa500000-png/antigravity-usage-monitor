import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import test from 'node:test';
import { CloudSyncManager } from '../src/cloudSync.mjs';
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
