import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const BRIDGE_ENV_PATH = path.resolve(__dirname, '..', '.env');

function parseDotEnv(filePath) {
  const out = {};
  try {
    if (!fs.existsSync(filePath)) {
      return out;
    }
    const raw = fs.readFileSync(filePath, 'utf8');
    for (const line of raw.split(/\r?\n/)) {
      const trimmed = line.trim();
      if (!trimmed || trimmed.startsWith('#')) {
        continue;
      }
      const eqIdx = trimmed.indexOf('=');
      if (eqIdx <= 0) {
        continue;
      }
      const key = trimmed.slice(0, eqIdx).trim();
      let val = trimmed.slice(eqIdx + 1).trim();
      if (
        (val.startsWith('"') && val.endsWith('"')) ||
        (val.startsWith("'") && val.endsWith("'"))
      ) {
        val = val.slice(1, -1);
      }
      out[key] = val;
    }
  } catch {
    // ignore malformed or unreadable .env
  }
  return out;
}

function readJsonFileSafe(filePath) {
  try {
    if (!fs.existsSync(filePath)) {
      return null;
    }
    const parsed = JSON.parse(fs.readFileSync(filePath, 'utf8'));
    return parsed && typeof parsed === 'object' ? parsed : null;
  } catch {
    return null;
  }
}

export function getFirebaseConfigPath(homeOverride) {
  const baseHome = homeOverride || process.env.ANTIGRAVITY_MONITOR_HOME || os.homedir();
  return path.join(baseHome, '.config', 'antigravity-usage-monitor', 'firebase-config.json');
}

export function loadFirebaseConfig(homeOverride) {
  const envFile = parseDotEnv(BRIDGE_ENV_PATH);
  const homeJson = readJsonFileSafe(getFirebaseConfigPath(homeOverride)) || {};

  const apiKey = process.env.FIREBASE_API_KEY || envFile.FIREBASE_API_KEY || homeJson.apiKey || '';
  const projectId =
    process.env.FIREBASE_PROJECT_ID || envFile.FIREBASE_PROJECT_ID || homeJson.projectId || '';
  const authDomain =
    process.env.FIREBASE_AUTH_DOMAIN ||
    envFile.FIREBASE_AUTH_DOMAIN ||
    homeJson.authDomain ||
    (projectId ? `${projectId}.firebaseapp.com` : '');
  const webClientId =
    process.env.FIREBASE_WEB_CLIENT_ID ||
    envFile.FIREBASE_WEB_CLIENT_ID ||
    homeJson.webClientId ||
    '';

  return {
    apiKey: String(apiKey).trim(),
    authDomain: String(authDomain).trim(),
    projectId: String(projectId).trim(),
    webClientId: String(webClientId).trim(),
  };
}

export function isFirebaseConfigured(config) {
  return Boolean(config?.apiKey && config?.authDomain && config?.projectId);
}

export const FIREBASE_CONFIG = loadFirebaseConfig();
