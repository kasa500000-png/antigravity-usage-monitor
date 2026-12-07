#!/usr/bin/env node
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { HOOK_NAME } from './install-antigravity.mjs';

export function uninstallAntigravityIntegration({ home = os.homedir() } = {}) {
  const hooksPath = path.join(home, '.gemini', 'config', 'hooks.json');
  const cliSettingsPath = path.join(home, '.gemini', 'antigravity-cli', 'settings.json');
  let removedHook = false;
  let removedStatusLine = false;

  if (fs.existsSync(hooksPath)) {
    const raw = fs.readFileSync(hooksPath, 'utf8').trim();
    if (raw) {
      const parsed = JSON.parse(raw);
      if (parsed && Object.prototype.hasOwnProperty.call(parsed, HOOK_NAME)) {
        delete parsed[HOOK_NAME];
        fs.writeFileSync(hooksPath, JSON.stringify(parsed, null, 2) + '\n', 'utf8');
        removedHook = true;
      }
    }
  }

  if (fs.existsSync(cliSettingsPath)) {
    const raw = fs.readFileSync(cliSettingsPath, 'utf8').trim();
    if (raw) {
      const parsed = JSON.parse(raw);
      if (
        parsed?.statusLine?.command &&
        String(parsed.statusLine.command).includes('statusline-collector.mjs')
      ) {
        delete parsed.statusLine;
        fs.writeFileSync(cliSettingsPath, JSON.stringify(parsed, null, 2) + '\n', 'utf8');
        removedStatusLine = true;
      }
    }
  }

  return { removedHook, removedStatusLine, hooksPath, cliSettingsPath };
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const homeIdx = process.argv.indexOf('--home');
  const home = homeIdx !== -1 && process.argv[homeIdx + 1] ? process.argv[homeIdx + 1] : os.homedir();
  const result = uninstallAntigravityIntegration({ home });
  console.log('Antigravity integration uninstall complete:', result);
}
