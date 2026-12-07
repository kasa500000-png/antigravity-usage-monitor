#!/usr/bin/env node
import { loadConfig } from '../src/config.mjs';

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

async function main() {
  const raw = await readStdin();
  let payload = {};
  try {
    payload = raw.trim() ? JSON.parse(raw) : {};
  } catch {
    payload = {};
  }

  const config = loadConfig();
  const headers = { 'Content-Type': 'application/json' };
  if (config.requireAuth && config.authToken) {
    headers.Authorization = `Bearer ${config.authToken}`;
  }

  try {
    await fetch(`http://127.0.0.1:${config.port}/api/ingest/hook`, {
      method: 'POST',
      headers,
      body: JSON.stringify(payload),
      signal: AbortSignal.timeout(800),
    });
  } catch {
    // Bridge offline should never block Antigravity agent execution.
  }

  process.stdout.write('{}\n');
}

main().catch(() => {
  process.stdout.write('{}\n');
  process.exit(0);
});
