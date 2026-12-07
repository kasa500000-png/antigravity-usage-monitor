#!/usr/bin/env node
import fs from 'node:fs';
import { loadConfig, saveCliQuotaCache } from '../src/config.mjs';
import { shortenModelName } from '../src/usageAggregator.mjs';

function readStdin() {
  return new Promise((resolve) => {
    let data = '';
    process.stdin.setEncoding('utf8');
    process.stdin.on('data', (chunk) => {
      data += chunk;
    });
    process.stdin.on('end', () => resolve(data));
    process.stdin.on('error', () => resolve(''));
  });
}

function formatStatusLine(payload) {
  const model = shortenModelName(payload?.model?.display_name || payload?.model?.id || 'Gemini');
  const ctxPct = payload?.context_window?.used_percentage;
  const ctxPart = Number.isFinite(Number(ctxPct)) ? `ctx ${Math.round(Number(ctxPct))}%` : '';

  let quotaPart = '';
  const quotaObj = payload?.quota;
  if (quotaObj && typeof quotaObj === 'object') {
    const activeFractions = Object.values(quotaObj)
      .filter((entry) => entry && !entry.disabled && Number.isFinite(Number(entry.remaining_fraction)))
      .map((entry) => Number(entry.remaining_fraction));
    if (activeFractions.length > 0) {
      const minRemain = Math.round(Math.min(...activeFractions) * 100);
      quotaPart = `남음 ${minRemain}%`;
    }
  }

  return [model, ctxPart, quotaPart].filter(Boolean).join(' | ');
}

async function main() {
  const raw = await readStdin();
  let payload = {};
  try {
    payload = raw.trim() ? JSON.parse(raw) : {};
  } catch {
    payload = {};
  }

  try {
    saveCliQuotaCache(payload);
  } catch {
    // ignore disk errors
  }

  const config = loadConfig();
  const headers = { 'Content-Type': 'application/json' };
  if (config.requireAuth && config.authToken) {
    headers.Authorization = `Bearer ${config.authToken}`;
  }

  try {
    await fetch(`http://127.0.0.1:${config.port}/api/ingest/statusline`, {
      method: 'POST',
      headers,
      body: JSON.stringify(payload),
      signal: AbortSignal.timeout(800),
    });
  } catch {
    // Bridge might not be running; do not block Antigravity CLI status line.
  }

  const output = formatStatusLine(payload);
  if (output) {
    process.stdout.write(output + '\n');
  }
}

main().catch(() => {
  process.exit(0);
});
