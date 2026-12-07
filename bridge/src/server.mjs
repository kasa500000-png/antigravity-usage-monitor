import fs from 'node:fs';
import http from 'node:http';
import os from 'node:os';
import { CloudSyncManager, renderCloudLoginHtml } from './cloudSync.mjs';
import {
  getCliQuotaPath,
  loadCliQuotaCache,
  loadConfig,
  mergeConfig,
  saveCliQuotaCache,
} from './config.mjs';
import { CodexScanner } from './codexScanner.mjs';
import { TranscriptScanner } from './transcriptScanner.mjs';
import { buildUsageSnapshot } from './usageAggregator.mjs';
import { renderWebUiHtml } from './webUi.mjs';

const VERSION = '1.3.0';

export function getLanUrls(port) {
  const urls = [];
  const nets = os.networkInterfaces();
  for (const entries of Object.values(nets)) {
    for (const net of entries || []) {
      if (net.family === 'IPv4' && !net.internal) {
        urls.push(`http://${net.address}:${port}`);
      }
    }
  }
  if (urls.length === 0) {
    urls.push(`http://127.0.0.1:${port}`);
  }
  return urls;
}

function readJsonBody(req, maxBytes = 1024 * 1024) {
  return new Promise((resolve, reject) => {
    let size = 0;
    const chunks = [];
    req.on('data', (chunk) => {
      size += chunk.length;
      if (size > maxBytes) {
        reject(new Error('Payload too large'));
        req.destroy();
        return;
      }
      chunks.push(chunk);
    });
    req.on('end', () => {
      if (chunks.length === 0) {
        resolve({});
        return;
      }
      try {
        resolve(JSON.parse(Buffer.concat(chunks).toString('utf8')));
      } catch {
        reject(new Error('Invalid JSON body'));
      }
    });
    req.on('error', reject);
  });
}

function sendJson(res, statusCode, data) {
  res.writeHead(statusCode, {
    'Content-Type': 'application/json; charset=utf-8',
    'Cache-Control': 'no-store',
  });
  res.end(JSON.stringify(data));
}

function setCorsHeaders(res) {
  res.setHeader('Access-Control-Allow-Origin', '*');
  res.setHeader('Access-Control-Allow-Methods', 'GET, POST, PUT, OPTIONS');
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type, Authorization');
}

export function createBridgeServer(options = {}) {
  const homeOverride = options.homeDir;
  let config = options.initialConfig || loadConfig(homeOverride);
  const scanner = new TranscriptScanner(config.dataRoots);
  const codexScanner = new CodexScanner({
    homeDir: homeOverride,
    codexDir: options.codexDir,
  });
  const cloudSync =
    options.cloudSync ||
    new CloudSyncManager({
      homeDir: homeOverride,
      enabled: options.enableCloudSync !== false,
      fetchFn: options.fetchFn,
    });
  let cliState = loadCliQuotaCache(homeOverride);
  let lastCliQuotaMtimeMs = 0;
  try {
    lastCliQuotaMtimeMs = fs.statSync(getCliQuotaPath(homeOverride)).mtimeMs;
  } catch {
    lastCliQuotaMtimeMs = 0;
  }
  let lastHookEvent = null;
  let lastSnapshotHash = '';
  let latestSnapshot = null;

  const sseClients = new Set();
  const startedAt = Date.now();
  const rescanIntervalMs = options.rescanIntervalMs ?? 15000;

  function computeSnapshot(nowMs = Date.now()) {
    try {
      const stat = fs.statSync(getCliQuotaPath(homeOverride));
      if (stat.mtimeMs !== lastCliQuotaMtimeMs) {
        lastCliQuotaMtimeMs = stat.mtimeMs;
        cliState = loadCliQuotaCache(homeOverride);
      }
    } catch {
      // cli-quota.json may not exist yet
    }
    const scanResult = scanner.scan(nowMs);
    const codexScan = codexScanner.scan(nowMs);
    latestSnapshot = buildUsageSnapshot({
      config,
      scanResult,
      cliState,
      lastHookEvent,
      codexScan,
      nowMs,
    });
    return latestSnapshot;
  }

  function snapshotSignature(snapshot) {
    return JSON.stringify({
      source: snapshot.source,
      usedPercent: snapshot.usedPercent,
      remainingPercent: snapshot.remainingPercent,
      resetText: snapshot.resetText,
      calls5h: snapshot.fiveHour.invocations,
      weeklyUsed: snapshot.weekly.usedPercent,
      lastHookAt: snapshot.lastHookEvent?.receivedAt || null,
      activeModel: snapshot.activeModel,
      planTier: snapshot.planTier,
      agents: (snapshot.agents || []).map((a) => ({
        id: a.id,
        planTier: a.planTier,
        remainingPercent: a.remainingPercent,
        fh: a.fiveHour?.remainingPercent ?? null,
        wk: a.weekly?.remainingPercent ?? null,
        activeModel: a.activeModel,
        lastActivityAt: a.lastActivityAt || null,
      })),
    });
  }

  function broadcastIfChanged(force = false) {
    const snapshot = computeSnapshot();
    const sig = snapshotSignature(snapshot);
    const changed = force || sig !== lastSnapshotHash;
    if (changed) {
      lastSnapshotHash = sig;
      const payload = `event: usage\ndata: ${JSON.stringify(snapshot)}\n\n`;
      for (const res of sseClients) {
        try {
          res.write(payload);
        } catch {
          sseClients.delete(res);
        }
      }
    }
    void cloudSync.pushSnapshot(snapshot, { force });
    return snapshot;
  }

  function isAuthorized(req) {
    if (!config.requireAuth || !config.authToken) {
      return true;
    }
    const header = req.headers.authorization || '';
    if (header === `Bearer ${config.authToken}`) {
      return true;
    }
    const reqUrl = new URL(req.url || '/', 'http://localhost');
    return reqUrl.searchParams.get('token') === config.authToken;
  }

  // Initial scan on creation
  computeSnapshot();
  lastSnapshotHash = snapshotSignature(latestSnapshot);

  const server = http.createServer(async (req, res) => {
    setCorsHeaders(res);

    if (req.method === 'OPTIONS') {
      res.writeHead(204);
      res.end();
      return;
    }

    const reqUrl = new URL(req.url || '/', 'http://localhost');
    const pathname = reqUrl.pathname;

    if (req.method === 'GET' && pathname === '/') {
      res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' });
      res.end(renderWebUiHtml());
      return;
    }

    if (req.method === 'GET' && pathname === '/cloud-login') {
      res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' });
      res.end(renderCloudLoginHtml(cloudSync.firebaseConfig));
      return;
    }

    if (pathname.startsWith('/api/') && !isAuthorized(req)) {
      sendJson(res, 401, { ok: false, error: 'Unauthorized' });
      return;
    }

    if (req.method === 'GET' && pathname === '/api/cloud/status') {
      sendJson(res, 200, cloudSync.getStatus());
      return;
    }

    if (req.method === 'POST' && pathname === '/api/cloud/auth') {
      try {
        const body = await readJsonBody(req);
        const status = cloudSync.setAuth(body);
        const snapshot = computeSnapshot();
        const pushResult = await cloudSync.pushSnapshot(snapshot, { force: true });
        sendJson(res, 200, {
          ok: true,
          status: cloudSync.getStatus(),
          pushResult,
        });
      } catch (err) {
        sendJson(res, 400, { ok: false, error: err.message });
      }
      return;
    }

    if (req.method === 'POST' && pathname === '/api/cloud/logout') {
      const status = cloudSync.logout();
      sendJson(res, 200, { ok: true, status });
      return;
    }

    if (req.method === 'GET' && pathname === '/api/health') {
      const address = server.address();
      const activePort = typeof address === 'object' && address ? address.port : config.port;
      sendJson(res, 200, {
        ok: true,
        version: VERSION,
        port: activePort,
        hostName: os.hostname(),
        lanUrls: getLanUrls(activePort),
        uptimeSec: Math.floor((Date.now() - startedAt) / 1000),
      });
      return;
    }

    if (req.method === 'GET' && pathname === '/api/usage') {
      const snapshot = computeSnapshot();
      sendJson(res, 200, snapshot);
      return;
    }

    if (req.method === 'GET' && pathname === '/api/stream') {
      res.writeHead(200, {
        'Content-Type': 'text/event-stream; charset=utf-8',
        'Cache-Control': 'no-cache, no-transform',
        Connection: 'keep-alive',
      });
      sseClients.add(res);
      const snapshot = computeSnapshot();
      res.write(`event: usage\ndata: ${JSON.stringify(snapshot)}\n\n`);

      req.on('close', () => {
        sseClients.delete(res);
      });
      return;
    }

    if (req.method === 'GET' && pathname === '/api/config') {
      const safeConfig = { ...config, authToken: config.requireAuth ? '***' : '' };
      sendJson(res, 200, safeConfig);
      return;
    }

    if (req.method === 'PUT' && pathname === '/api/config') {
      try {
        const body = await readJsonBody(req);
        config = mergeConfig(config, body, homeOverride);
        scanner.setDataRoots(config.dataRoots);
        const snapshot = broadcastIfChanged(true);
        sendJson(res, 200, { ok: true, config, snapshot });
      } catch (err) {
        sendJson(res, 400, { ok: false, error: err.message });
      }
      return;
    }

    if (req.method === 'POST' && pathname === '/api/ingest/statusline') {
      try {
        const body = await readJsonBody(req);
        cliState = saveCliQuotaCache(body, homeOverride);
        const snapshot = broadcastIfChanged(true);
        sendJson(res, 200, { ok: true, source: snapshot.source, remainingPercent: snapshot.remainingPercent });
      } catch (err) {
        sendJson(res, 400, { ok: false, error: err.message });
      }
      return;
    }

    if (req.method === 'POST' && pathname === '/api/ingest/hook') {
      try {
        const body = await readJsonBody(req);
        lastHookEvent = {
          eventName: body.hookEventName || 'unknown',
          modelName: body.modelName || null,
          conversationId: body.conversationId || null,
          receivedAt: new Date().toISOString(),
        };
        const snapshot = broadcastIfChanged(true);
        sendJson(res, 200, { ok: true, remainingPercent: snapshot.remainingPercent });
      } catch (err) {
        sendJson(res, 400, { ok: false, error: err.message });
      }
      return;
    }

    sendJson(res, 404, { ok: false, error: 'Not found' });
  });

  const rescanTimer = setInterval(() => {
    broadcastIfChanged(false);
    void cloudSync.pollCalibration((patch) => {
      config = mergeConfig(config, patch, homeOverride);
      scanner.setDataRoots(config.dataRoots);
      broadcastIfChanged(true);
    });
  }, rescanIntervalMs);
  rescanTimer.unref?.();

  const heartbeatTimer = setInterval(() => {
    for (const res of sseClients) {
      try {
        res.write(': heartbeat\n\n');
      } catch {
        sseClients.delete(res);
      }
    }
  }, 25000);
  heartbeatTimer.unref?.();

  server.on('close', () => {
    clearInterval(rescanTimer);
    clearInterval(heartbeatTimer);
    for (const res of sseClients) {
      try {
        res.end();
      } catch {
        // ignore
      }
    }
    sseClients.clear();
  });

  return {
    server,
    getConfig: () => config,
    getSnapshot: () => computeSnapshot(),
    start(port = config.port, host = options.host || '0.0.0.0') {
      return new Promise((resolve, reject) => {
        server.once('error', reject);
        server.listen(port, host, () => {
          server.removeListener('error', reject);
          const addr = server.address();
          resolve(typeof addr === 'object' && addr ? addr.port : port);
        });
      });
    },
    stop() {
      return new Promise((resolve) => {
        server.close(() => resolve());
      });
    },
  };
}
