import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { FIREBASE_CONFIG, isFirebaseConfigured, loadFirebaseConfig } from './firebaseConfig.mjs';

export function getCloudAuthPath(homeOverride) {
  if (homeOverride) {
    return path.join(homeOverride, '.config', 'antigravity-usage-monitor', 'cloud-auth.json');
  }
  return path.join(os.homedir(), '.config', 'antigravity-usage-monitor', 'cloud-auth.json');
}

export function loadCloudAuth(homeOverride) {
  const filePath = getCloudAuthPath(homeOverride);
  try {
    if (!fs.existsSync(filePath)) {
      return null;
    }
    const raw = JSON.parse(fs.readFileSync(filePath, 'utf8'));
    if (!raw || typeof raw !== 'object' || !raw.uid || !raw.refreshToken) {
      return null;
    }
    return {
      uid: String(raw.uid),
      email: raw.email ? String(raw.email) : null,
      displayName: raw.displayName ? String(raw.displayName) : null,
      photoUrl: raw.photoUrl ? String(raw.photoUrl) : null,
      refreshToken: String(raw.refreshToken),
      idToken: raw.idToken ? String(raw.idToken) : '',
      expiresAt: Number(raw.expiresAt || 0),
    };
  } catch {
    return null;
  }
}

export function saveCloudAuth(auth, homeOverride) {
  const filePath = getCloudAuthPath(homeOverride);
  fs.mkdirSync(path.dirname(filePath), { recursive: true });
  const payload = {
    uid: String(auth.uid),
    email: auth.email ? String(auth.email) : null,
    displayName: auth.displayName ? String(auth.displayName) : null,
    photoUrl: auth.photoUrl ? String(auth.photoUrl) : null,
    refreshToken: String(auth.refreshToken),
    idToken: auth.idToken ? String(auth.idToken) : '',
    expiresAt: Number(auth.expiresAt || 0),
  };
  fs.writeFileSync(filePath, `${JSON.stringify(payload, null, 2)}\n`, { mode: 0o600 });
  try {
    fs.chmodSync(filePath, 0o600);
  } catch {
    // ignore on filesystems that do not support chmod
  }
  return payload;
}

export function clearCloudAuth(homeOverride) {
  const filePath = getCloudAuthPath(homeOverride);
  try {
    if (fs.existsSync(filePath)) {
      fs.unlinkSync(filePath);
    }
  } catch {
    // ignore
  }
}

function toFirestoreFields(data) {
  const fields = {};
  for (const [key, value] of Object.entries(data)) {
    if (value === null || value === undefined) {
      fields[key] = { nullValue: null };
    } else if (typeof value === 'boolean') {
      fields[key] = { booleanValue: value };
    } else if (typeof value === 'number' && Number.isFinite(value)) {
      fields[key] = Number.isInteger(value) ? { integerValue: String(value) } : { doubleValue: value };
    } else {
      fields[key] = { stringValue: String(value) };
    }
  }
  return { fields };
}

function fromFirestoreFields(doc) {
  const fields = doc?.fields;
  if (!fields || typeof fields !== 'object') {
    return null;
  }
  const out = {};
  for (const [key, typed] of Object.entries(fields)) {
    if ('stringValue' in typed) {
      out[key] = typed.stringValue;
    } else if ('integerValue' in typed) {
      out[key] = Number(typed.integerValue);
    } else if ('doubleValue' in typed) {
      out[key] = Number(typed.doubleValue);
    } else if ('booleanValue' in typed) {
      out[key] = Boolean(typed.booleanValue);
    } else if ('nullValue' in typed) {
      out[key] = null;
    }
  }
  return out;
}

function compactWindowForCloud(win, includeByModel = true) {
  if (!win || typeof win !== 'object') {
    return null;
  }
  const byModel =
    includeByModel && Array.isArray(win.byModel)
      ? win.byModel.slice(0, 5).map((entry) => ({
          model: entry.model,
          invocations: entry.invocations || 0,
          weightedTokens: entry.weightedTokens || 0,
        }))
      : [];

  return {
    invocations: win.invocations || 0,
    weightedTokens: win.weightedTokens || 0,
    usedPercent: win.usedPercent ?? null,
    remainingPercent: win.remainingPercent ?? null,
    resetAt: win.resetAt ?? null,
    resetInSeconds: win.resetInSeconds ?? null,
    resetText: win.resetText ?? '-',
    bucketId: win.bucketId ?? null,
    ...(win.budgetTokens !== undefined ? { budgetTokens: win.budgetTokens } : {}),
    byModel,
  };
}

export function compactSnapshotForCloud(snapshot) {
  if (!snapshot || typeof snapshot !== 'object') {
    return snapshot;
  }

  const agents = Array.isArray(snapshot.agents)
    ? snapshot.agents.map((agent) => ({
        id: agent.id,
        name: agent.name,
        shortName: agent.shortName,
        accentColor: agent.accentColor,
        detected: Boolean(agent.detected),
        source: agent.source,
        sourceLabel: agent.sourceLabel,
        planTier: agent.planTier,
        planTierLabel: agent.planTierLabel,
        planTierDetectedBy: agent.planTierDetectedBy,
        hasFiveHourQuota: Boolean(agent.hasFiveHourQuota),
        hasWeeklyQuota: Boolean(agent.hasWeeklyQuota),
        remainingPercent: agent.remainingPercent,
        usedPercent: agent.usedPercent,
        primaryBucketId: agent.primaryBucketId ?? null,
        resetAt: agent.resetAt ?? null,
        resetInSeconds: agent.resetInSeconds ?? null,
        resetText: agent.resetText ?? '-',
        statusLevel: agent.statusLevel,
        activeModel: agent.activeModel,
        credits: agent.credits ?? null,
        lastActivityAt: agent.lastActivityAt ?? null,
        buckets: Array.isArray(agent.buckets) ? agent.buckets : [],
        fiveHour: compactWindowForCloud(agent.fiveHour, true),
        weekly: compactWindowForCloud(agent.weekly, false),
        today: compactWindowForCloud(agent.today, false),
      }))
    : undefined;

  const cliQuota = snapshot.cliQuota
    ? {
        receivedAt: snapshot.cliQuota.receivedAt || null,
        planTier: snapshot.cliQuota.planTier || null,
        model: snapshot.cliQuota.model || null,
        buckets: Array.isArray(snapshot.cliQuota.buckets) ? snapshot.cliQuota.buckets : [],
      }
    : null;

  return {
    generatedAt: snapshot.generatedAt,
    source: snapshot.source,
    sourceLabel: snapshot.sourceLabel,
    planTier: snapshot.planTier,
    planTierLabel: snapshot.planTierLabel,
    planTierDetectedBy: snapshot.planTierDetectedBy,
    usedPercent: snapshot.usedPercent,
    remainingPercent: snapshot.remainingPercent,
    primaryBucketId: snapshot.primaryBucketId ?? null,
    resetAt: snapshot.resetAt ?? null,
    resetInSeconds: snapshot.resetInSeconds ?? null,
    resetText: snapshot.resetText ?? '-',
    statusLevel: snapshot.statusLevel,
    activeModel: snapshot.activeModel,
    ...(snapshot.agentCount !== undefined ? { agentCount: snapshot.agentCount } : {}),
    ...(agents ? { agents } : {}),
    fiveHour: compactWindowForCloud(snapshot.fiveHour, true),
    weekly: compactWindowForCloud(snapshot.weekly, false),
    today: compactWindowForCloud(snapshot.today, false),
    cliQuota,
    notification: snapshot.notification || null,
  };
}

export class CloudSyncManager {
  constructor(options = {}) {
    this.homeOverride = options.homeDir;
    this.firebaseConfig = options.firebaseConfig || loadFirebaseConfig(this.homeOverride);
    this.fetchFn = options.fetchFn || globalThis.fetch;
    this.configured = isFirebaseConfigured(this.firebaseConfig);
    this.enabled = options.enabled !== false && this.configured;
    this.minPushIntervalMs = options.minPushIntervalMs ?? 30_000;
    this.heartbeatIntervalMs = options.heartbeatIntervalMs ?? 15 * 60_000;
    this.calibrationPollIntervalMs = options.calibrationPollIntervalMs ?? 5 * 60_000;
    this.auth = loadCloudAuth(this.homeOverride);
    this.lastPushAt = null;
    this.lastPushMs = 0;
    this.lastCalibrationPollMs = 0;
    this.lastSnapshotBytes = null;
    this.lastPushHash = '';
    this.lastError = null;
    this.lastAppliedCalibrationAt = null;
    this.pushInFlight = null;
  }

  getStatus() {
    return {
      configured: this.configured,
      enabled: this.enabled,
      signedIn: Boolean(this.auth?.uid && this.auth?.refreshToken),
      uid: this.auth?.uid || null,
      email: this.auth?.email || null,
      displayName: this.auth?.displayName || null,
      photoUrl: this.auth?.photoUrl || null,
      projectId: this.firebaseConfig.projectId || null,
      lastPushAt: this.lastPushAt,
      lastSnapshotBytes: this.lastSnapshotBytes,
      lastError: this.lastError,
    };
  }

  setAuth(authPayload) {
    if (!authPayload?.uid || !authPayload?.refreshToken) {
      throw new Error('uid and refreshToken are required');
    }
    const expiresInSec = Number(authPayload.expiresInSec || 3600);
    const saved = saveCloudAuth(
      {
        uid: authPayload.uid,
        email: authPayload.email || null,
        displayName: authPayload.displayName || null,
        photoUrl: authPayload.photoUrl || null,
        refreshToken: authPayload.refreshToken,
        idToken: authPayload.idToken || '',
        expiresAt: authPayload.expiresAt || Date.now() + expiresInSec * 1000,
      },
      this.homeOverride
    );
    this.auth = saved;
    this.lastError = null;
    this.lastPushHash = '';
    return this.getStatus();
  }

  logout() {
    clearCloudAuth(this.homeOverride);
    this.auth = null;
    this.lastPushAt = null;
    this.lastPushMs = 0;
    this.lastPushHash = '';
    this.lastError = null;
    return this.getStatus();
  }

  async ensureIdToken(forceRefresh = false) {
    if (!this.auth?.refreshToken) {
      throw new Error('Not signed in to Google cloud sync');
    }
    const now = Date.now();
    if (!forceRefresh && this.auth.idToken && this.auth.expiresAt - 120_000 > now) {
      return this.auth.idToken;
    }

    const tokenUrl = `https://securetoken.googleapis.com/v1/token?key=${encodeURIComponent(this.firebaseConfig.apiKey)}`;
    const body = new URLSearchParams({
      grant_type: 'refresh_token',
      refresh_token: this.auth.refreshToken,
    }).toString();

    const res = await this.fetchFn(tokenUrl, {
      method: 'POST',
      headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
      body,
    });
    const json = await res.json();
    if (!res.ok || !json.id_token) {
      const msg = json?.error?.message || `Token refresh failed (${res.status})`;
      throw new Error(msg);
    }

    const expiresInSec = Number(json.expires_in || 3600);
    this.auth = saveCloudAuth(
      {
        ...this.auth,
        uid: json.user_id || this.auth.uid,
        refreshToken: json.refresh_token || this.auth.refreshToken,
        idToken: json.id_token,
        expiresAt: Date.now() + expiresInSec * 1000,
      },
      this.homeOverride
    );
    return this.auth.idToken;
  }

  async firestoreRequest(docPath, options = {}, retried = false) {
    const idToken = await this.ensureIdToken(retried);
    const url = `https://firestore.googleapis.com/v1/projects/${encodeURIComponent(this.firebaseConfig.projectId)}/databases/(default)/documents/${docPath}`;
    const res = await this.fetchFn(url, {
      ...options,
      headers: {
        'Content-Type': 'application/json',
        ...(options.headers || {}),
        Authorization: `Bearer ${idToken}`,
      },
    });
    if (res.status === 401 && !retried) {
      return this.firestoreRequest(docPath, options, true);
    }
    return res;
  }

  async pushSnapshot(snapshot, { force = false } = {}) {
    if (!this.enabled || !this.auth?.uid || !this.auth?.refreshToken || !snapshot) {
      return { skipped: true };
    }

    const now = Date.now();
    const contentHash = JSON.stringify({
      source: snapshot.source,
      usedPercent: snapshot.usedPercent,
      remainingPercent: snapshot.remainingPercent,
      resetText: snapshot.resetText,
      calls5h: snapshot.fiveHour?.invocations || 0,
      weeklyUsed: snapshot.weekly?.usedPercent || 0,
      activeModel: snapshot.activeModel,
      planTier: snapshot.planTier,
      lastHookAt: snapshot.lastHookEvent?.receivedAt || null,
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

    const elapsed = now - this.lastPushMs;
    if (!force) {
      if (elapsed < this.minPushIntervalMs) {
        return { skipped: true };
      }
      if (contentHash === this.lastPushHash && elapsed < this.heartbeatIntervalMs) {
        return { skipped: true };
      }
    }

    if (this.pushInFlight) {
      return this.pushInFlight;
    }

    this.pushInFlight = (async () => {
      try {
        const updatedAt = new Date().toISOString();
        const compactedJson = JSON.stringify(compactSnapshotForCloud(snapshot));
        const snapshotBytes = Buffer.byteLength(compactedJson, 'utf8');
        const docBody = toFirestoreFields({
          snapshotJson: compactedJson,
          updatedAt,
          hostName: os.hostname(),
          email: this.auth.email || '',
          usedPercent: snapshot.usedPercent,
          remainingPercent: snapshot.remainingPercent,
          source: snapshot.source,
          activeModel: snapshot.activeModel,
          planTier: snapshot.planTier,
        });

        const res = await this.firestoreRequest(`users/${encodeURIComponent(this.auth.uid)}/usage/latest`, {
          method: 'PATCH',
          body: JSON.stringify(docBody),
        });
        if (!res.ok) {
          const errText = await res.text();
          throw new Error(`Firestore PATCH ${res.status}: ${errText.slice(0, 200)}`);
        }
        this.lastPushMs = Date.now();
        this.lastPushAt = updatedAt;
        this.lastSnapshotBytes = snapshotBytes;
        this.lastPushHash = contentHash;
        this.lastError = null;
        return { ok: true, updatedAt, snapshotBytes };
      } catch (err) {
        this.lastError = err instanceof Error ? err.message : String(err);
        return { ok: false, error: this.lastError };
      } finally {
        this.pushInFlight = null;
      }
    })();

    return this.pushInFlight;
  }

  async pollCalibration(onApplyCalibration, { force = false } = {}) {
    if (!this.enabled || !this.auth?.uid || !this.auth?.refreshToken || typeof onApplyCalibration !== 'function') {
      return { skipped: true };
    }
    const now = Date.now();
    if (!force && now - this.lastCalibrationPollMs < this.calibrationPollIntervalMs) {
      return { skipped: true, throttled: true };
    }
    this.lastCalibrationPollMs = now;
    try {
      const docPath = `users/${encodeURIComponent(this.auth.uid)}/calibration/pending`;
      const res = await this.firestoreRequest(docPath, { method: 'GET' });
      if (res.status === 404) {
        return { empty: true };
      }
      if (!res.ok) {
        return { ok: false, status: res.status };
      }
      const doc = await res.json();
      const parsed = fromFirestoreFields(doc);
      if (!parsed || !parsed.requestedAt) {
        return { empty: true };
      }
      if (parsed.requestedAt === this.lastAppliedCalibrationAt) {
        return { alreadyApplied: true };
      }
      this.lastAppliedCalibrationAt = String(parsed.requestedAt);

      const patch = {};
      if (parsed.planTier) {
        patch.planTier = String(parsed.planTier);
      }
      if (parsed.remainingPercent === null || parsed.remainingPercent === undefined || parsed.remainingPercent === '') {
        patch.calibration = { remainingPercent: null };
      } else if (Number.isFinite(Number(parsed.remainingPercent))) {
        patch.calibration = { remainingPercent: Number(parsed.remainingPercent) };
      }

      await onApplyCalibration(patch);
      await this.firestoreRequest(docPath, { method: 'DELETE' }).catch(() => {});
      return { ok: true, applied: patch };
    } catch {
      return { ok: false };
    }
  }
}

export function renderCloudLoginHtml(firebaseConfig = FIREBASE_CONFIG) {
  const configured = isFirebaseConfigured(firebaseConfig);
  const safeConfigJson = JSON.stringify({
    apiKey: firebaseConfig.apiKey || '',
    authDomain: firebaseConfig.authDomain || '',
    projectId: firebaseConfig.projectId || '',
  });

  return `<!doctype html>
<html lang="ko">
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1" />
  <title>Antigravity Usage Monitor - Google 계정 연결</title>
  <style>
    :root {
      --bg: #0b0f17;
      --card: #131a26;
      --border: #232d40;
      --text: #e8eef8;
      --muted: #8b98b0;
      --accent: #2563eb;
      --ok: #22c55e;
      --err: #ef4444;
    }
    * { box-sizing: border-box; }
    body {
      margin: 0;
      min-height: 100vh;
      display: grid;
      place-items: center;
      background: var(--bg);
      color: var(--text);
      font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif;
      padding: 20px;
    }
    .card {
      width: 100%;
      max-width: 440px;
      background: var(--card);
      border: 1px solid var(--border);
      border-radius: 16px;
      padding: 24px;
      display: grid;
      gap: 14px;
    }
    h1 { margin: 0; font-size: 20px; }
    p { margin: 0; color: var(--muted); font-size: 14px; line-height: 1.5; }
    .status {
      background: #0f1520;
      border: 1px solid var(--border);
      border-radius: 10px;
      padding: 12px;
      font-size: 13px;
      line-height: 1.5;
    }
    button {
      background: var(--accent);
      color: #fff;
      border: none;
      border-radius: 10px;
      padding: 12px 16px;
      font-size: 15px;
      font-weight: 700;
      cursor: pointer;
    }
    button.secondary {
      background: #1d283b;
      border: 1px solid var(--border);
      color: var(--text);
    }
    button:disabled { opacity: 0.6; cursor: not-allowed; }
    a { color: #60a5fa; font-size: 13px; text-decoration: none; }
  </style>
  <script src="https://www.gstatic.com/firebasejs/10.14.1/firebase-app-compat.js"></script>
  <script src="https://www.gstatic.com/firebasejs/10.14.1/firebase-auth-compat.js"></script>
</head>
<body>
  <div class="card">
    <h1>Google 계정 클라우드 연결</h1>
    <p>
      Mac 브릿지를 Google 계정에 연결하면 모바일 앱에서 동일한 Google 계정으로 로그인하기만 해도
      집 밖(LTE/5G)에서도 사용량과 상단 알림바가 자동 동기화됩니다.
    </p>
    <div id="statusBox" class="status">연결 상태 확인 중...</div>
    ${
      configured
        ? ''
        : '<div class="status" style="border-color:#92400e;color:#fde68a">Firebase 설정이 아직 없습니다. <code>bridge/.env</code> 또는 <code>~/.config/antigravity-usage-monitor/firebase-config.json</code>을 먼저 설정해 주세요. (LAN 직접 연결 모드는 별도 설정 없이 바로 사용 가능합니다.)</div>'
    }
    <button id="loginBtn" onclick="connectGoogle()" ${configured ? '' : 'disabled'}>Google 계정으로 연결</button>
    <button id="logoutBtn" class="secondary" onclick="disconnectGoogle()" style="display:none">연결 해제</button>
    <a href="/">← 대시보드로 돌아가기</a>
  </div>

  <script>
    const firebaseConfigured = ${configured ? 'true' : 'false'};
    const firebaseConfig = ${safeConfigJson};
    if (firebaseConfigured) {
      firebase.initializeApp(firebaseConfig);
    }

    async function refreshStatus() {
      try {
        const res = await fetch('/api/cloud/status');
        const data = await res.json();
        const box = document.getElementById('statusBox');
        const logoutBtn = document.getElementById('logoutBtn');
        if (data.signedIn) {
          box.innerHTML =
            '<strong style="color:#4ade80">연결됨: ' + (data.email || data.uid) + '</strong><br/>' +
            '마지막 동기화: ' + (data.lastPushAt ? new Date(data.lastPushAt).toLocaleString('ko-KR') : '대기 중') +
            (data.lastError ? '<br/><span style="color:#f87171">오류: ' + data.lastError + '</span>' : '');
          logoutBtn.style.display = 'block';
        } else {
          box.textContent = '아직 Google 계정이 연결되지 않았습니다.';
          logoutBtn.style.display = 'none';
        }
      } catch (err) {
        document.getElementById('statusBox').textContent = '상태 확인 실패: ' + err.message;
      }
    }

    async function connectGoogle() {
      const btn = document.getElementById('loginBtn');
      const box = document.getElementById('statusBox');
      btn.disabled = true;
      btn.textContent = 'Google 로그인 중...';
      try {
        const provider = new firebase.auth.GoogleAuthProvider();
        provider.setCustomParameters({ prompt: 'select_account' });
        const cred = await firebase.auth().signInWithPopup(provider);
        const user = cred.user;
        const idToken = await user.getIdToken(true);
        const refreshToken = user.refreshToken || cred.user.toJSON().stsTokenManager?.refreshToken;
        const res = await fetch('/api/cloud/auth', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            uid: user.uid,
            email: user.email,
            displayName: user.displayName,
            photoUrl: user.photoURL,
            idToken,
            refreshToken,
          }),
        });
        const result = await res.json();
        if (!res.ok || !result.ok) {
          throw new Error(result.error || '브릿지 저장 실패');
        }
        await refreshStatus();
      } catch (err) {
        box.innerHTML = '<span style="color:#f87171">연결 실패: ' + (err.message || err) + '</span>';
      } finally {
        btn.disabled = false;
        btn.textContent = 'Google 계정으로 연결';
      }
    }

    async function disconnectGoogle() {
      await fetch('/api/cloud/logout', { method: 'POST' });
      try { await firebase.auth().signOut(); } catch {}
      await refreshStatus();
    }

    refreshStatus();
  </script>
</body>
</html>`;
}
