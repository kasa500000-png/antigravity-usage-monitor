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
      --panel: #0f1520;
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
    .container { max-width: 820px; margin: 0 auto; display: grid; gap: 16px; }
    .header { display: flex; justify-content: space-between; align-items: center; flex-wrap: wrap; gap: 8px; }
    h1 { font-size: 20px; margin: 0; }
    .badge {
      font-size: 12px;
      padding: 4px 10px;
      border-radius: 999px;
      background: #1d283b;
      color: var(--accent);
      border: 1px solid var(--border);
      display: inline-flex;
      align-items: center;
      gap: 6px;
    }
    .tier-badge {
      font-size: 11px;
      font-weight: 700;
      padding: 2px 8px;
      border-radius: 999px;
      border: 1px solid currentColor;
      letter-spacing: 0.03em;
    }
    .agent-tabs {
      display: flex;
      gap: 8px;
      flex-wrap: wrap;
    }
    .agent-tab {
      background: var(--card);
      color: var(--muted);
      border: 1px solid var(--border);
      border-radius: 999px;
      padding: 7px 14px;
      font-size: 13px;
      font-weight: 700;
      cursor: pointer;
      display: inline-flex;
      align-items: center;
      gap: 6px;
    }
    .agent-tab.active {
      background: #1d4ed8;
      border-color: #2563eb;
      color: #ffffff;
    }
    .card {
      background: var(--card);
      border: 1px solid var(--border);
      border-radius: 14px;
      padding: 16px;
    }
    .overview-grid {
      display: grid;
      grid-template-columns: repeat(auto-fit, minmax(290px, 1fr));
      gap: 12px;
    }
    .agent-card {
      background: var(--panel);
      border: 1px solid var(--border);
      border-radius: 14px;
      padding: 14px;
      cursor: pointer;
      transition: border-color 0.2s ease;
    }
    .agent-card:hover { border-color: #3b82f6; }
    .split-grid {
      display: grid;
      grid-template-columns: repeat(auto-fit, minmax(220px, 1fr));
      gap: 10px;
      margin-bottom: 12px;
    }
    .split-panel {
      background: var(--panel);
      border: 1px solid var(--border);
      border-radius: 12px;
      padding: 12px;
    }
    .big-row { display: flex; justify-content: space-between; align-items: baseline; margin-bottom: 10px; gap: 8px; }
    .big-pct { font-size: 32px; font-weight: 800; }
    .muted { color: var(--muted); font-size: 13px; }
    .bar-bg {
      height: 10px;
      background: #1e293b;
      border-radius: 999px;
      overflow: hidden;
      margin: 8px 0 8px;
    }
    .bar-fill {
      height: 100%;
      background: var(--ok);
      transition: width 0.3s ease, background 0.3s ease;
    }
    .grid { display: grid; grid-template-columns: repeat(auto-fit, minmax(150px, 1fr)); gap: 10px; }
    .metric { background: var(--panel); border: 1px solid var(--border); border-radius: 10px; padding: 10px 12px; }
    .metric-label { font-size: 12px; color: var(--muted); }
    .metric-value { font-size: 17px; font-weight: 600; margin-top: 4px; }
    .notif-preview {
      background: #0d131d;
      border: 1px solid #2d3a52;
      border-radius: 12px;
      padding: 12px 14px;
      display: grid;
      gap: 8px;
    }
    .notif-top { display: flex; justify-content: space-between; font-size: 12px; color: var(--muted); }
    .notif-title { font-size: 14px; font-weight: 600; }
    .notif-body { font-size: 13px; color: #cbd5e1; }
    .row { display: flex; gap: 8px; flex-wrap: wrap; align-items: center; }
    input, select, button {
      background: var(--panel);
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
    code { background: var(--panel); padding: 2px 6px; border-radius: 6px; font-size: 12px; }
  </style>
</head>
<body>
  <div class="container">
    <div class="header">
      <h1>Coding Agent Usage Monitor</h1>
      <span id="connBadge" class="badge">연결 중...</span>
    </div>

    <div id="agentTabs" class="agent-tabs"></div>

    <div id="usageSection"></div>

    <div class="card">
      <div class="muted" style="margin-bottom:8px">Android 상단 알림바 미리보기</div>
      <div class="notif-preview">
        <div class="notif-top"><span>Antigravity Usage Monitor</span><span id="notifStatus">LIVE</span></div>
        <div class="notif-title" id="notifTitle">-</div>
        <div class="notif-body" id="notifBody">-</div>
        <div id="notifBars"></div>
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

    <div id="calibrationCard" class="card">
      <div class="muted" style="margin-bottom:8px">Antigravity App 사용량 기준치 보정 (Settings에서 본 남은 % 입력)</div>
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
      <div class="muted" id="modelTableTitle">최근 5시간 모델별 사용량</div>
      <table>
        <thead><tr><th>모델</th><th>호출</th><th>가중 토큰</th></tr></thead>
        <tbody id="modelRows"></tbody>
      </table>
    </div>
  </div>

  <script>
    const fmtNum = (n) => Number(n || 0).toLocaleString('ko-KR');
    const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;' }[c]));
    const colorByStatus = (status) => status === 'critical' ? '#ef4444' : status === 'warning' ? '#f59e0b' : '#22c55e';
    const colorByRemain = (pct) => {
      if (pct === null || pct === undefined || Number.isNaN(Number(pct))) return '#64748b';
      const n = Number(pct);
      return n <= 10 ? '#ef4444' : n <= 20 ? '#f59e0b' : '#22c55e';
    };
    const colorByTier = (tier) => {
      const t = String(tier || '').toLowerCase();
      if (t === 'ultra' || t === 'ultimate' || t === 'max') return '#a855f7';
      if (t === 'pro') return '#38bdf8';
      if (t === 'plus') return '#22c55e';
      if (t === 'team' || t === 'enterprise' || t === 'business') return '#f59e0b';
      return '#94a3b8';
    };

    let latestUsage = null;
    let selectedAgentId = null;

    function getAgents(u) {
      if (u && Array.isArray(u.agents) && u.agents.length > 0) return u.agents;
      if (!u) return [];
      return [{
        id: 'antigravity',
        name: 'Antigravity',
        shortName: 'AGY',
        sourceLabel: u.sourceLabel,
        planTier: u.planTier,
        planTierLabel: String(u.planTier || 'pro').toUpperCase(),
        hasFiveHourQuota: true,
        hasWeeklyQuota: true,
        remainingPercent: u.remainingPercent,
        usedPercent: u.usedPercent,
        statusLevel: u.statusLevel,
        activeModel: u.activeModel,
        fiveHour: u.fiveHour,
        weekly: u.weekly,
        today: u.today,
      }];
    }

    function selectAgent(id) {
      selectedAgentId = id;
      if (latestUsage) renderUsage(latestUsage);
    }

    function renderMiniBar(label, pct, resetText) {
      if (pct === null || pct === undefined) return '';
      const rounded = Math.round(Number(pct));
      const color = colorByRemain(rounded);
      return '<div style="margin-top:8px">' +
        '<div style="display:flex;justify-content:space-between;font-size:12px">' +
          '<span style="color:#cbd5e1;font-weight:600">' + esc(label) + '</span>' +
          '<span><strong style="color:' + color + '">' + rounded + '%</strong> <span class="muted">· ' + esc(resetText || '-') + '</span></span>' +
        '</div>' +
        '<div class="bar-bg" style="height:8px;margin:5px 0 0"><div class="bar-fill" style="width:' + rounded + '%;background:' + color + '"></div></div>' +
      '</div>';
    }

    function renderOverview(agents) {
      return '<div class="card"><div class="muted" style="margin-bottom:10px">감지된 Coding Agent (' + agents.length + '개) · 카드를 클릭하면 상세 내역을 봅니다</div>' +
        '<div class="overview-grid">' +
        agents.map((a) => {
          const tierColor = colorByTier(a.planTier);
          const fhHtml = a.hasFiveHourQuota ? renderMiniBar('5시간 남은 잔량', a.fiveHour?.remainingPercent, a.fiveHour?.resetText) : '';
          const wkHtml = a.hasWeeklyQuota ? renderMiniBar('일주일 남은 잔량', a.weekly?.remainingPercent, a.weekly?.resetText) : '';
          const creditHtml = a.credits?.balance !== null && a.credits?.balance !== undefined
            ? '<span class="badge" style="font-size:11px">크레딧 ' + fmtNum(a.credits.balance) + '</span>'
            : '';
          return '<div class="agent-card" onclick="selectAgent(\\'' + esc(a.id) + '\\')">' +
            '<div class="big-row" style="margin-bottom:4px">' +
              '<div style="display:flex;align-items:center;gap:8px">' +
                '<strong style="font-size:16px">' + esc(a.name) + '</strong>' +
                '<span class="tier-badge" style="color:' + tierColor + '">' + esc(a.planTierLabel || 'AUTO') + '</span>' +
              '</div>' +
              '<span class="badge" style="font-size:11px">' + esc(a.sourceLabel) + '</span>' +
            '</div>' +
            fhHtml + wkHtml +
            '<div style="display:flex;justify-content:space-between;align-items:center;margin-top:10px;gap:6px">' +
              '<span class="muted">활성 모델: <strong style="color:#e2e8f0">' + esc(a.activeModel) + '</strong></span>' +
              creditHtml +
            '</div>' +
          '</div>';
        }).join('') +
        '</div></div>';
    }

    function renderAgentDetail(a) {
      const tierColor = colorByTier(a.planTier);
      const fhRemain = a.hasFiveHourQuota && a.fiveHour?.remainingPercent !== null ? Math.round(a.fiveHour.remainingPercent) : null;
      const wkRemain = a.hasWeeklyQuota && a.weekly?.remainingPercent !== null ? Math.round(a.weekly.remainingPercent) : null;

      const leftPanel = fhRemain !== null
        ? '<div class="split-panel">' +
            '<div class="muted">5시간 남은 잔량</div>' +
            '<div class="big-pct" style="color:' + colorByRemain(fhRemain) + '">' + fhRemain + '%</div>' +
            '<div class="bar-bg"><div class="bar-fill" style="width:' + fhRemain + '%;background:' + colorByRemain(fhRemain) + '"></div></div>' +
            '<div class="muted">사용 ' + Math.round(a.fiveHour.usedPercent || 0) + '% · 리셋 ' + esc(a.fiveHour.resetText) + '</div>' +
          '</div>'
        : '<div class="split-panel">' +
            '<div class="muted">요금제 윈도우</div>' +
            '<div style="font-size:20px;font-weight:700;margin:8px 0">' + esc(a.planTierLabel) + ' · 주간 쿼터</div>' +
            '<div class="muted">' + (a.credits?.balance !== null && a.credits?.balance !== undefined ? ('잔여 크레딧: ' + fmtNum(a.credits.balance)) : '서버에서 주간 통합 한도를 제공합니다.') + '</div>' +
          '</div>';

      const rightPanel = wkRemain !== null
        ? '<div class="split-panel">' +
            '<div class="muted">일주일 남은 잔량</div>' +
            '<div class="big-pct" style="color:' + colorByRemain(wkRemain) + '">' + wkRemain + '%</div>' +
            '<div class="bar-bg"><div class="bar-fill" style="width:' + wkRemain + '%;background:' + colorByRemain(wkRemain) + '"></div></div>' +
            '<div class="muted">사용 ' + Math.round(a.weekly.usedPercent || 0) + '% · 리셋 ' + esc(a.weekly.resetText) + '</div>' +
          '</div>'
        : '';

      return '<div class="card">' +
        '<div class="big-row">' +
          '<div style="display:flex;align-items:center;gap:8px">' +
            '<strong style="font-size:18px">' + esc(a.name) + '</strong>' +
            '<span class="tier-badge" style="color:' + tierColor + '">' + esc(a.planTierLabel || 'AUTO') + '</span>' +
          '</div>' +
          '<span class="badge">' + esc(a.sourceLabel) + '</span>' +
        '</div>' +
        '<div class="split-grid">' + leftPanel + rightPanel + '</div>' +
        '<div class="grid">' +
          '<div class="metric"><div class="metric-label">5시간 호출</div><div class="metric-value">' + fmtNum(a.fiveHour?.invocations) + '회</div></div>' +
          '<div class="metric"><div class="metric-label">주간 호출</div><div class="metric-value">' + fmtNum(a.weekly?.invocations) + '회</div></div>' +
          '<div class="metric"><div class="metric-label">활성 모델</div><div class="metric-value">' + esc(a.activeModel) + '</div></div>' +
        '</div>' +
      '</div>';
    }

    function renderUsage(u) {
      latestUsage = u;
      const agents = getAgents(u);
      if (selectedAgentId === null) {
        selectedAgentId = agents.length > 1 ? 'all' : (agents[0]?.id || 'antigravity');
      } else if (selectedAgentId !== 'all' && !agents.some((a) => a.id === selectedAgentId)) {
        selectedAgentId = agents.length > 1 ? 'all' : (agents[0]?.id || 'antigravity');
      }

      const tabsEl = document.getElementById('agentTabs');
      if (agents.length > 1) {
        const allTab = '<button class="agent-tab ' + (selectedAgentId === 'all' ? 'active' : '') + '" onclick="selectAgent(\\'all\\')">전체 보기 (' + agents.length + ')</button>';
        const eachTabs = agents.map((a) =>
          '<button class="agent-tab ' + (selectedAgentId === a.id ? 'active' : '') + '" onclick="selectAgent(\\'' + esc(a.id) + '\\')">' +
            esc(a.name) + ' <span class="tier-badge" style="color:' + (selectedAgentId === a.id ? '#fff' : colorByTier(a.planTier)) + '">' + esc(a.planTierLabel) + '</span>' +
          '</button>'
        ).join('');
        tabsEl.innerHTML = allTab + eachTabs;
      } else if (agents.length === 1) {
        const a = agents[0];
        tabsEl.innerHTML = '<span class="badge">' + esc(a.name) + ' · 등급 자동감지: <strong>' + esc(a.planTierLabel) + '</strong></span>';
      } else {
        tabsEl.innerHTML = '';
      }

      const focusedAgent = selectedAgentId === 'all' ? agents[0] : agents.find((a) => a.id === selectedAgentId) || agents[0];
      const sectionEl = document.getElementById('usageSection');
      if (selectedAgentId === 'all' && agents.length > 1) {
        sectionEl.innerHTML = renderOverview(agents);
      } else if (focusedAgent) {
        sectionEl.innerHTML = renderAgentDetail(focusedAgent);
      }

      document.getElementById('notifTitle').textContent = u.notification.title;
      document.getElementById('notifBody').textContent = u.notification.body;
      const notifBarsEl = document.getElementById('notifBars');
      if (agents.length > 1) {
        notifBarsEl.innerHTML = agents.map((a) => {
          const pct = Math.round(a.remainingPercent);
          return renderMiniBar(a.name + ' (' + a.planTierLabel + ')', pct, a.resetText);
        }).join('');
      } else {
        const color = colorByStatus(u.statusLevel);
        notifBarsEl.innerHTML = '<div class="bar-bg" style="height:8px;margin:4px 0 0"><div class="bar-fill" style="width:' + u.notification.progressCurrent + '%;background:' + color + '"></div></div>';
      }

      const calCard = document.getElementById('calibrationCard');
      calCard.style.display = focusedAgent && focusedAgent.id !== 'antigravity' ? 'none' : 'block';

      const tableAgent = focusedAgent || u;
      document.getElementById('modelTableTitle').textContent = (focusedAgent ? focusedAgent.name + ' · ' : '') + '최근 5시간 모델별 사용량';
      const byModel = (tableAgent.fiveHour && tableAgent.fiveHour.byModel) || [];
      document.getElementById('modelRows').innerHTML = byModel.map((m) =>
        '<tr><td>' + esc(m.model) + '</td><td>' + m.invocations + '</td><td>' + fmtNum(m.weightedTokens) + '</td></tr>'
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
