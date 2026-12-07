import { execFile } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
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
  const pyScript = `
import os, pty, select, signal, time
pid, fd = pty.fork()
if pid == 0:
    os.execvp(${JSON.stringify(AGY_BIN_PATH)}, [${JSON.stringify(AGY_BIN_PATH)}])
else:
    start = time.time()
    while time.time() - start < 4.5:
        r, _, _ = select.select([fd], [], [], 0.3)
        if r:
            try:
                os.read(fd, 4096)
            except OSError:
                break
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
  execFile('python3', ['-c', pyScript], { timeout: 15000 }, () => {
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
