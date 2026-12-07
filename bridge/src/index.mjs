import { execFile } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { getCliQuotaPath } from './config.mjs';
import { createBridgeServer, getLanUrls } from './server.mjs';

const bridge = createBridgeServer();
const AGY_BIN_PATH = path.join(os.homedir(), '.local', 'bin', 'agy');
const CLI_REFRESH_INTERVAL_MS = 5 * 60 * 1000;
let cliRefreshInFlight = false;
let cliRefreshTimer = null;

function refreshOfficialCliQuotaOnce() {
  if (cliRefreshInFlight || !fs.existsSync(AGY_BIN_PATH)) {
    return;
  }
  cliRefreshInFlight = true;
  const quotaPath = getCliQuotaPath();
  const pyScript = `
import json, os, pty, select, signal, time
quota_path = ${JSON.stringify(quotaPath)}
try:
    before_mtime_ns = os.stat(quota_path).st_mtime_ns
except OSError:
    before_mtime_ns = 0

pid, fd = pty.fork()
if pid == 0:
    os.execvp(${JSON.stringify(AGY_BIN_PATH)}, [${JSON.stringify(AGY_BIN_PATH)}])
else:
    start = time.time()
    while time.time() - start < 12.0:
        r, _, _ = select.select([fd], [], [], 0.25)
        if r:
            try:
                os.read(fd, 4096)
            except OSError:
                break
        try:
            st = os.stat(quota_path)
            if st.st_mtime_ns > before_mtime_ns:
                with open(quota_path, 'r', encoding='utf-8') as f:
                    data = json.load(f)
                q = (data.get('payload') or {}).get('quota')
                if isinstance(q, dict) and len(q) > 0:
                    break
        except Exception:
            pass
    try:
        os.write(fd, b"\\x03\\x03")
        time.sleep(0.2)
        os.kill(pid, signal.SIGTERM)
    except Exception:
        pass
    try:
        os.waitpid(pid, os.WNOHANG)
    except Exception:
        pass
`;
  execFile('python3', ['-c', pyScript], { timeout: 20000 }, () => {
    cliRefreshInFlight = false;
  });
}

async function main() {
  const port = await bridge.start();
  const lanUrls = getLanUrls(port);
  console.log('Antigravity Usage Monitor Bridge running:');
  console.log(`  Local: http://127.0.0.1:${port}`);
  for (const url of lanUrls) {
    console.log(`  LAN:   ${url}`);
  }
  if (fs.existsSync(AGY_BIN_PATH)) {
    refreshOfficialCliQuotaOnce();
    cliRefreshTimer = setInterval(refreshOfficialCliQuotaOnce, CLI_REFRESH_INTERVAL_MS);
    cliRefreshTimer.unref?.();
  }
}

const shutdown = async () => {
  if (cliRefreshTimer) {
    clearInterval(cliRefreshTimer);
  }
  await bridge.stop();
  process.exit(0);
};

process.on('SIGINT', shutdown);
process.on('SIGTERM', shutdown);

main().catch((err) => {
  console.error('Failed to start bridge server:', err);
  process.exit(1);
});
