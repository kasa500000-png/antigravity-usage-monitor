import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import test from 'node:test';
import { HOOK_NAME, installAntigravityIntegration } from '../scripts/install-antigravity.mjs';
import { uninstallAntigravityIntegration } from '../scripts/uninstall-antigravity.mjs';

test('installer merges hooks and CLI statusLine without clobbering existing entries, and uninstaller cleans up', () => {
  const tempHome = fs.mkdtempSync(path.join(os.tmpdir(), 'agy-install-'));
  try {
    const configDir = path.join(tempHome, '.gemini', 'config');
    const cliDir = path.join(tempHome, '.gemini', 'antigravity-cli');
    fs.mkdirSync(configDir, { recursive: true });
    fs.mkdirSync(cliDir, { recursive: true });

    const existingHooks = {
      'user-custom-hook': {
        PreToolUse: [{ matcher: 'run_command', hooks: [{ type: 'command', command: 'echo ok' }] }],
      },
    };
    const hooksPath = path.join(configDir, 'hooks.json');
    fs.writeFileSync(hooksPath, JSON.stringify(existingHooks, null, 2), 'utf8');

    const installed = installAntigravityIntegration({
      apply: true,
      cli: true,
      home: tempHome,
    });

    assert.equal(installed.applied, true);
    const afterHooks = JSON.parse(fs.readFileSync(hooksPath, 'utf8'));
    assert.ok(afterHooks['user-custom-hook']);
    assert.ok(afterHooks[HOOK_NAME]);
    assert.ok(afterHooks[HOOK_NAME].PostInvocation);
    assert.ok(afterHooks[HOOK_NAME].Stop);

    const cliSettingsPath = path.join(cliDir, 'settings.json');
    const afterCli = JSON.parse(fs.readFileSync(cliSettingsPath, 'utf8'));
    assert.match(afterCli.statusLine.command, /statusline-collector\.mjs/);

    const uninstalled = uninstallAntigravityIntegration({ home: tempHome });
    assert.equal(uninstalled.removedHook, true);
    assert.equal(uninstalled.removedStatusLine, true);

    const cleanHooks = JSON.parse(fs.readFileSync(hooksPath, 'utf8'));
    assert.ok(cleanHooks['user-custom-hook']);
    assert.equal(cleanHooks[HOOK_NAME], undefined);

    const cleanCli = JSON.parse(fs.readFileSync(cliSettingsPath, 'utf8'));
    assert.equal(cleanCli.statusLine, undefined);
  } finally {
    fs.rmSync(tempHome, { recursive: true, force: true });
  }
});
