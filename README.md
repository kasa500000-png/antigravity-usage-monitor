# Antigravity Usage Monitor

> **Unofficial Community Open-Source Tool**: This project is **not** affiliated with or endorsed by Google. It monitors your own local Google Antigravity (`agy` CLI / App / IDE) usage on your computer and syncs it to your phone.

Google Antigravity(CLI / App / IDE)의 **5시간 남은 잔량**과 **일주일 남은 잔량**, 리셋 카운트다운을 PC에서 실시간 수집해 **모바일 대시보드**, **Android 상단 고정 알림바**, **iOS Live Activity**로 확인할 수 있는 셀프호스팅 오픈소스 프로젝트입니다.

Monitor your real **5-hour remaining quota** and **weekly remaining quota** from Google Antigravity on your workstation, and view them remotely on your phone via either **Local LAN / Tailscale** or your own **Self-Hosted Firebase Spark (free) project**.

---

## Preview / 미리보기 (v1.2.0)

<p align="center">
  <img src="./mobile/store-assets/feature-graphic-1024x500.png" alt="Antigravity Usage Monitor v1.2.0 Banner" width="760" />
</p>

<table>
  <tr>
    <td align="center">
      <img src="./mobile/store-assets/screenshot-1-dashboard.png" alt="5시간 · 주간 남은 잔량 대시보드" width="300" /><br />
      <sub><b>5시간 · 주간 분리 대시보드</b></sub>
    </td>
    <td align="center">
      <img src="./mobile/store-assets/screenshot-2-notification.png" alt="Android 상단 분리 막대바 & 연동 설정" width="300" /><br />
      <sub><b>Android 상단 분리 막대바 &amp; 연동 설정</b></sub>
    </td>
  </tr>
</table>

---

## Architecture / 동작 구조

```text
┌──────────────────────────────────────────────────────────────────────┐
│ Workstation (macOS / Linux)                                          │
│  ├─ Antigravity CLI (`agy`) ──▶ statusLine JSON (5h & weekly %)      │
│  ├─ Antigravity App / IDE   ──▶ hooks.json + transcript.jsonl        │
│  └─ Companion Bridge (`node bridge/src/index.mjs`, port 47821)       │
│        ├─ GET /             Real-time Web Dashboard                  │
│        ├─ GET /api/usage    Split 5h & Weekly JSON snapshot          │
│        ├─ GET /api/stream   Server-Sent Events (SSE)                 │
│        └─ CloudSyncManager  (Optional) Sync to YOUR Firebase         │
└──────────────────────────┬──────────────────────────┬────────────────┘
                           │ Option 1: LAN/Tailscale  │ Option 2: Self-Hosted
                           │ (Zero cloud setup)       │ Firebase (LTE/5G)
┌──────────────────────────▼──────────────────────────▼────────────────┐
│ Mobile App (`mobile/`, React Native + Expo Prebuild)                 │
│  ├─ Split Dashboard: 5시간 남은 잔량 (%) & 일주일 남은 잔량 (%)      │
│  ├─ Android: Pinned Ongoing Notification Bar + 20%/10% Low Alerts    │
│  └─ iOS:     Dynamic Island & Lock Screen Live Activity templates    │
└──────────────────────────────────────────────────────────────────────┘
```

### Quota Data Priority
1. **`cli_quota` (Official Server Quota)**: Uses `agy` CLI `statusLine` payload (`quota.gemini-5h`, `quota.gemini-weekly`, `reset_time`, `plan_tier`). On macOS/Linux, the Bridge daemon refreshes `agy` automatically every 5 minutes without sending LLM prompts.
2. **`calibrated`**: Manual baseline `%` calibration for App-only users (`transcript.jsonl` token delta subtracted from baseline).
3. **`transcript_estimate`**: Rolling 5h/7d estimate from local `PLANNER_RESPONSE` token logs (`input + output + cache_read * 0.1`).

---

## 1. Quick Start — Local LAN / Tailscale Mode (No Firebase Needed)

가장 빠르게 시작하는 방법입니다. 클라우드/Firebase 설정 없이 같은 Wi-Fi 또는 [Tailscale](https://tailscale.com)만으로 바로 연동됩니다.

```bash
git clone https://github.com/kasa500000-png/antigravity-usage-monitor.git
cd antigravity-usage-monitor

# (Optional, Recommended) Install official Antigravity CLI (`agy`) for exact 5h/weekly %
curl -fsSL https://antigravity.google/cli/install.sh | bash
agy --version

# Register Antigravity hooks & CLI statusLine collector
npm run install-hooks -- --cli

# Start Companion Bridge
npm run bridge
```

- Open `http://127.0.0.1:47821` (or `http://<LAN-IP>:47821`) in your desktop/mobile browser.
- To connect the mobile app in Local mode, switch to **설정 및 연동 → Mac 로컬 브릿지** and enter `http://<LAN-or-Tailscale-IP>:47821`.
- To revert hook/statusLine changes: `npm run uninstall-hooks`.

> **OS Compatibility Note**: The optional 5-minute background `agy` PTY refresher in `bridge/src/index.mjs` uses Python's POSIX `pty` module (**macOS / Linux** only). On Windows, local transcript scanning, hooks, and manual `agy` runs work, while automatic PTY refresh is skipped.

---

## 2. Remote LTE/5G Sync — Self-Hosted Firebase Setup (Free Spark Tier)

외부 LTE/5G 환경에서 Google 로그인만으로 원격 동기화하려면 **본인 명의의 무료 Firebase 프로젝트(Spark 요금제)**를 5분 만에 연결할 수 있습니다. (개인 키를 repo에 올리지 마세요.)

1. **Create a Firebase Project** in [Firebase Console](https://console.firebase.google.com/) (free Spark tier).
2. **Authentication → Sign-in method**: Enable **Google**. Note the Web SDK configuration (`apiKey`, `authDomain`, `projectId`) and the auto-created **Web Client ID**.
3. **Cloud Firestore**: Create `(default)` database in Production mode, then deploy [`firestore.rules`](./firestore.rules) so each signed-in user can read/write only their own `users/{uid}` documents.
4. **Register Android App (for Google Sign-In on Android)**:
   - Add an Android app matching your package ID (e.g., `com.example.antigravitymonitor`).
   - Add your debug/upload/Play App Signing **SHA-1** and **SHA-256** fingerprints in Firebase Project Settings.
5. **Configure Bridge (locally, never committed)**:
   ```bash
   cp bridge/.env.example bridge/.env
   # Edit bridge/.env with your FIREBASE_API_KEY, FIREBASE_AUTH_DOMAIN, FIREBASE_PROJECT_ID, FIREBASE_WEB_CLIENT_ID
   npm run bridge
   ```
   Then open `http://localhost:47821/cloud-login` in your browser and link your Google account once.
   *(Alternative: store credentials outside the repo in `~/.config/antigravity-usage-monitor/firebase-config.json` with `chmod 600`.)*

---

## 3. Building the Mobile App (`mobile/`)

```bash
cd mobile
npm install
cp .env.example .env.local
# Edit .env.local with your own Firebase keys & package/bundle IDs
```

### Android (Local Release / Debug Build)
```bash
npx expo prebuild --platform android
cd android && ./gradlew assembleRelease
```
Or build via Expo EAS:
```bash
npx eas-cli login
npx eas-cli build -p android --profile preview
```

### iOS (Live Activity & Dynamic Island)
SwiftUI templates are provided in `mobile/native/ios/UsageLiveActivity/`:
1. Run `npx expo prebuild --platform ios` on macOS with Xcode installed.
2. Open `mobile/ios/*.xcworkspace` in Xcode, create a **Widget Extension** (Include Live Activity), and attach `UsageActivityAttributes.swift` & `UsageLiveActivityWidget.swift`.
3. Include `UsageActivityAttributes.swift`, `UsageLiveActivityModule.swift`, and `UsageLiveActivityModule.m` in the main app target.

---

## Running Tests

```bash
npm test
```

## License

[MIT](./LICENSE)
