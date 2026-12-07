#!/usr/bin/env node
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
export const HOOK_NAME = 'antigravity-usage-monitor';

function parseArgs(argv) {
  const opts = {
    apply: false,
    cli: false,
    forceStatusline: false,
    home: os.homedir(),
  };

  for (let i = 0; i < argv.length; i += 1) {
    const arg = argv[i];
    if (arg === '--apply') {
      opts.apply = true;
    } else if (arg === '--dry-run') {
      opts.apply = false;
    } else if (arg === '--cli') {
      opts.cli = true;
    } else if (arg === '--force-statusline') {
      opts.forceStatusline = true;
    } else if (arg === '--home' && argv[i + 1]) {
      opts.home = argv[i + 1];
      i += 1;
    }
  }

  return opts;
}

function readJsonSafe(filePath, fallback = {}) {
  if (!fs.existsSync(filePath)) {
    return { exists: false, data: fallback };
  }
  const content = fs.readFileSync(filePath, 'utf8').trim();
  if (!content) {
    return { exists: true, data: fallback };
  }
  return { exists: true, data: JSON.parse(content) };
}

function backupIfExists(filePath) {
  if (fs.existsSync(filePath)) {
    fs.copyFileSync(filePath, `${filePath}.bak`);
  }
}

export function installAntigravityIntegration({
  apply = false,
  cli = false,
  forceStatusline = false,
  home = os.homedir(),
} = {}) {
  const hookCollectorPath = path.resolve(__dirname, 'hook-collector.mjs');
  const statuslineCollectorPath = path.resolve(__dirname, 'statusline-collector.mjs');

  const hooksPath = path.join(home, '.gemini', 'config', 'hooks.json');
  const cliDir = path.join(home, '.gemini', 'antigravity-cli');
  const cliSettingsPath = path.join(cliDir, 'settings.json');

  const hookCommand = `node "${hookCollectorPath}"`;
  const statuslineCommand = `node "${statuslineCollectorPath}"`;

  const { exists: hooksExists, data: currentHooks } = readJsonSafe(hooksPath, {});
  const nextHooks = {
    ...currentHooks,
    [HOOK_NAME]: {
      PostInvocation: [
        {
          hooks: [
            {
              type: 'command',
              command: hookCommand,
              timeout: 5,
            },
          ],
        },
      ],
      Stop: [
        {
          hooks: [
            {
              type: 'command',
              command: hookCommand,
              timeout: 5,
            },
          ],
        },
      ],
    },
  };

  const shouldConfigureCli = cli || fs.existsSync(cliDir);
  let cliAction = 'skipped (antigravity-cli dir not found; pass --cli to create)';
  let nextCliSettings = null;
  let cliExists = false;

  if (shouldConfigureCli) {
    const cliRead = readJsonSafe(cliSettingsPath, {});
    cliExists = cliRead.exists;
    const currentCli = cliRead.data;

    if (currentCli.statusLine && !forceStatusline) {
      cliAction = 'preserved existing statusLine (pass --force-statusline to overwrite)';
    } else {
      nextCliSettings = {
        ...currentCli,
        statusLine: {
          type: 'command',
          command: statuslineCommand,
          stack_with_default: true,
        },
      };
      cliAction = cliExists ? 'updated statusLine in settings.json' : 'created settings.json with statusLine';
    }
  }

  if (apply) {
    fs.mkdirSync(path.dirname(hooksPath), { recursive: true });
    if (hooksExists) {
      backupIfExists(hooksPath);
    }
    fs.writeFileSync(hooksPath, JSON.stringify(nextHooks, null, 2) + '\n', 'utf8');

    if (nextCliSettings) {
      fs.mkdirSync(path.dirname(cliSettingsPath), { recursive: true });
      if (cliExists) {
        backupIfExists(cliSettingsPath);
      }
      fs.writeFileSync(cliSettingsPath, JSON.stringify(nextCliSettings, null, 2) + '\n', 'utf8');
    }
  }

  return {
    applied: apply,
    hooksPath,
    hooksConfig: nextHooks,
    cliSettingsPath,
    cliAction,
    cliSettings: nextCliSettings,
  };
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const opts = parseArgs(process.argv.slice(2));
  const result = installAntigravityIntegration(opts);
  console.log(
    result.applied
      ? '[APPLIED] Antigravity integration installed.'
      : '[DRY-RUN] Preview (pass --apply to write files):'
  );
  console.log(`- Hooks file: ${result.hooksPath}`);
  console.log(`- CLI statusLine: ${result.cliAction}`);
  if (!result.applied) {
    console.log(JSON.stringify(result.hooksConfig, null, 2));
  }
}
