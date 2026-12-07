export function renderWebUiHtml() {
  return `<!doctype html>
<html lang="ko">
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1" />
  <title>Antigravity Usage Monitor</title>
  <style>
    :root {
      --bg: #0b0f17;
      --card: #131a26;
      --border: #232d40;
      --text: #e8eef8;
      --muted: #8b98b0;
      --ok: #22c55e;
      --warn: #f59e0b;
      --crit: #ef4444;
      --accent: #60a5fa;
    }
    * { box-sizing: border-box; }
    body {
      margin: 0;
      font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif;
      background: var(--bg);
      color: var(--text);
      padding: 20px 16px 40px;
    }
    .container { max-width: 760px; margin: 0 auto; display: grid; gap: 16px; }
    .header { display: flex; justify-content: space-between; align-items: center; flex-wrap: wrap; gap: 8px; }
    h1 { font-size: 20px; margin: 0; }
    .badge {
      font-size: 12px;
      padding: 4px 10px;
      border-radius: 999px;
      background: #1d283b;
      color: var(--accent);
      border: 1px solid var(--border);
    }
    .card {
      background: var(--card);
      border: 1px solid var(--border);
      border-radius: 14px;
      padding: 16px;
    }
    .big-row { display: flex; justify-content: space-between; align-items: baseline; margin-bottom: 10px; }
    .big-pct { font-size: 36px; font-weight: 700; }
    .muted { color: var(--muted); font-size: 13px; }
    .bar-bg {
      height: 12px;
      background: #1e293b;
      border-radius: 999px;
      overflow: hidden;
      margin: 8px 0 12px;
    }
    .bar-fill {
      height: 100%;
      background: var(--ok);
      transition: width 0.3s ease, background 0.3s ease;
    }
    .grid { display: grid; grid-template-columns: repeat(auto-fit, minmax(150px, 1fr)); gap: 10px; }
    .metric { background: #0f1520; border: 1px solid var(--border); border-radius: 10px; padding: 10px 12px; }
    .metric-label { font-size: 12px; color: var(--muted); }
    .metric-value { font-size: 17px; font-weight: 600; margin-top: 4px; }
    .notif-preview {
      background: #0d131d;
      border: 1px solid #2d3a52;
      border-radius: 12px;
      padding: 12px 14px;
    }
    .notif-top { display: flex; justify-content: space-between; font-size: 12px; color: var(--muted); margin-bottom: 6px; }
    .notif-title { font-size: 14px; font-weight: 600; margin-bottom: 4px; }
    .notif-body { font-size: 13px; color: #cbd5e1; margin-bottom: 8px; }
    .row { display: flex; gap: 8px; flex-wrap: wrap; align-items: center; }
    input, select, button {
      background: #0f1520;
      color: var(--text);
      border: 1px solid var(--border);
      border-radius: 8px;
      padding: 8px 10px;
      font-size: 14px;
    }
    button {
      background: #2563eb;
      border-color: #2563eb;
      cursor: pointer;
      font-weight: 600;
    }
    button.secondary { background: #1d283b; border-color: var(--border); }
    table { width: 100%; border-collapse: collapse; font-size: 13px; margin-top: 8px; }
    th, td { text-align: left; padding: 6px 4px; border-bottom: 1px solid var(--border); }
    th { color: var(--muted); font-weight: 500; }
    code { background: #0f1520; padding: 2px 6px; border-radius: 6px; font-size: 12px; }
  </style>
</head>
<body>
  <div class="container">
    <div class="header">
      <h1>Antigravity Usage Monitor</h1>
      <span id="connBadge" class="badge">연결 중...</span>
    </div>

    <div class="card">
      <div class="big-row">
        <div>
          <div class="muted">남은 사용량 (5시간 기준)</div>
          <div class="big-pct" id="remainPct">--%</div>
        </div>
        <div style="text-align:right">
          <div class="badge" id="sourceBadge">-</div>
          <div class="muted" style="margin-top:6px" id="resetText">리셋: -</div>
        </div>
      </div>
      <div class="bar-bg"><div id="mainBar" class="bar-fill" style="width:0%"></div></div>
      <div class="grid">
        <div class="metric"><div class="metric-label">사용 비율</div><div class="metric-value" id="usedPct">--%</div></div>
        <div class="metric"><div class="metric-label">5시간 호출</div><div class="metric-value" id="calls5h">-</div></div>
        <div class="metric"><div class="metric-label">주간 사용 추정</div><div class="metric-value" id="weeklyPct">--%</div></div>
        <div class="metric"><div class="metric-label">활성 모델</div><div class="metric-value" id="activeModel">-</div></div>
      </div>
    </div>

    <div class="card">
      <div class="muted" style="margin-bottom:8px">Android 상단 알림바 미리보기</div>
      <div class="notif-preview">
        <div class="notif-top"><span>Antigravity Usage</span><span id="notifStatus">LIVE</span></div>
        <div class="notif-title" id="notifTitle">-</div>
        <div class="notif-body" id="notifBody">-</div>
        <div class="bar-bg" style="height:8px;margin:4px 0 0"><div id="notifBar" class="bar-fill" style="width:0%"></div></div>
      </div>
    </div>

    <div class="card">
      <div class="muted" style="margin-bottom:8px">Google 계정 클라우드 동기화 (집 밖 LTE/5G 연동)</div>
      <div class="row" style="justify-content:space-between">
        <span id="cloudStatusText" class="muted">상태 확인 중...</span>
        <a href="/cloud-login"><button type="button" id="cloudLoginBtn">Google 계정 연결</button></a>
      </div>
    </div>

    <div class="card">
      <div class="muted" style="margin-bottom:8px">모바일 앱 연동 주소 (같은 Wi-Fi)</div>
      <div class="row">
        <code id="lanUrl">확인 중...</code>
        <button class="secondary" onclick="copyLan()">주소 복사</button>
      </div>
    </div>

    <div class="card">
      <div class="muted" style="margin-bottom:8px">App 사용량 기준치 보정 (Settings에서 본 남은 % 입력)</div>
      <div class="row">
        <select id="planTier">
          <option value="free">Free / AI Plus</option>
          <option value="pro">Google AI Pro</option>
          <option value="ultra">Google AI Ultra</option>
        </select>
        <input id="calRemain" type="number" min="0" max="100" step="1" placeholder="현재 남은 % (예: 72)" style="width:180px" />
        <button onclick="saveCalibration()">보정 적용</button>
        <button class="secondary" onclick="resetCalibration()">보정 초기화</button>
      </div>
      <div id="calStatus" class="muted" style="margin-top:8px"></div>
    </div>

    <div class="card">
      <div class="muted">최근 5시간 모델별 사용량</div>
      <table>
        <thead><tr><th>모델</th><th>호출</th><th>가중 토큰</th></tr></thead>
        <tbody id="modelRows"></tbody>
      </table>
    </div>
  </div>

  <script>
    const fmtNum = (n) => Number(n || 0).toLocaleString('ko-KR');
    const colorByStatus = (status) => status === 'critical' ? '#ef4444' : status === 'warning' ? '#f59e0b' : '#22c55e';

    function renderUsage(u) {
      document.getElementById('remainPct').textContent = u.remainingPercent + '%';
      document.getElementById('usedPct').textContent = u.usedPercent + '%';
      document.getElementById('sourceBadge').textContent = u.sourceLabel + ' · ' + String(u.planTier || 'pro').toUpperCase();
      document.getElementById('resetText').textContent = '리셋: ' + u.resetText;
      document.getElementById('calls5h').textContent = fmtNum(u.fiveHour.invocations) + '회';
      document.getElementById('weeklyPct').textContent = u.weekly.usedPercent + '%';
      document.getElementById('activeModel').textContent = u.activeModel;

      const color = colorByStatus(u.statusLevel);
      const mainBar = document.getElementById('mainBar');
      mainBar.style.width = u.usedPercent + '%';
      mainBar.style.background = color;

      document.getElementById('notifTitle').textContent = u.notification.title;
      document.getElementById('notifBody').textContent = u.notification.body;
      const notifBar = document.getElementById('notifBar');
      notifBar.style.width = u.notification.progressCurrent + '%';
      notifBar.style.background = color;

      const tbody = document.getElementById('modelRows');
      tbody.innerHTML = (u.fiveHour.byModel || []).map((m) =>
        '<tr><td>' + m.model + '</td><td>' + m.invocations + '</td><td>' + fmtNum(m.weightedTokens) + '</td></tr>'
      ).join('') || '<tr><td colspan="3" class="muted">최근 5시간 기록이 없습니다.</td></tr>';
    }

    async function loadInitial() {
      const [health, usage, cfg, cloud] = await Promise.all([
        fetch('/api/health').then((r) => r.json()),
        fetch('/api/usage').then((r) => r.json()),
        fetch('/api/config').then((r) => r.json()),
        fetch('/api/cloud/status').then((r) => r.json()).catch(() => null),
      ]);
      document.getElementById('lanUrl').textContent = (health.lanUrls && health.lanUrls[0]) || location.origin;
      document.getElementById('planTier').value = cfg.planTier || 'pro';
      if (cloud && cloud.signedIn) {
        document.getElementById('cloudStatusText').textContent = '연결됨: ' + (cloud.email || cloud.uid);
        document.getElementById('cloudLoginBtn').textContent = '연결 관리';
      } else {
        document.getElementById('cloudStatusText').textContent = '미연결 — 로그인하면 외부 모바일 데이터에서도 조회 가능';
      }
      renderUsage(usage);
    }

    function connectSse() {
      const es = new EventSource('/api/stream');
      es.addEventListener('usage', (ev) => {
        document.getElementById('connBadge').textContent = '실시간 연결됨';
        renderUsage(JSON.parse(ev.data));
      });
      es.onerror = () => {
        document.getElementById('connBadge').textContent = '재연결 중...';
      };
    }

    async function saveCalibration() {
      const planTier = document.getElementById('planTier').value;
      const val = document.getElementById('calRemain').value;
      const body = { planTier };
      if (val !== '') {
        body.calibration = {
          remainingPercent: Number(val),
          calibratedAt: new Date().toISOString(),
        };
      }
      await fetch('/api/config', {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(body),
      });
      document.getElementById('calStatus').textContent = '설정이 반영되었습니다.';
    }

    async function resetCalibration() {
      await fetch('/api/config', {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ calibration: null }),
      });
      document.getElementById('calRemain').value = '';
      document.getElementById('calStatus').textContent = '보정이 초기화되었습니다.';
    }

    function copyLan() {
      const txt = document.getElementById('lanUrl').textContent;
      navigator.clipboard?.writeText(txt);
    }

    loadInitial().then(connectSse);
  </script>
</body>
</html>`;
}
