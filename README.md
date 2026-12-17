<div align="center">
  <img src="public/app-logos/neutral.png" alt="LockIn Mochi Logo" width="104" />
  <h1>LockIn — Focus, Plan & Spaced Study</h1>
  <p><strong>An offline-first Windows desktop workspace combining spaced repetition, adaptive study planning, on-device AI Focus Guard, WASAPI music-reactive VFX, and a 9-mood Duolingo-style Mochi companion.</strong></p>

  <p><a href="https://lockin-go.vercel.app"><img src="https://img.shields.io/badge/Launch_LockIn-Web_App-FF7A1A?style=for-the-badge&logo=vercel&logoColor=white" alt="Launch LockIn web app" /></a></p>
  <p><strong>Live web app:</strong> <a href="https://lockin-go.vercel.app">lockin-go.vercel.app</a></p>

  <p>
    <a href="#-visual-tour">Visual Tour</a> •
    <a href="#-core-features">Features</a> •
    <a href="#-quick-start--usage">Quick Start</a> •
    <a href="#-system-design">System Design</a> •
    <a href="#-problem-solving--engineering-challenges">Problem Solving</a> •
    <a href="#-tech-stack--trade-offs">Tech Stack</a> •
    <a href="#-interview-prep-qa">Interview Q&amp;A</a>
  </p>

  <p>
    <img src="https://img.shields.io/badge/Version-1.2.28-FF7A1A?style=for-the-badge" alt="Version 1.2.28" />
    <img src="https://img.shields.io/badge/Electron-45.5-47848F?style=for-the-badge&logo=electron&logoColor=white" alt="Electron 45" />
    <img src="https://img.shields.io/badge/React-19-087EA4?style=for-the-badge&logo=react&logoColor=white" alt="React 19" />
    <img src="https://img.shields.io/badge/TypeScript-7.0-3178C6?style=for-the-badge&logo=typescript&logoColor=white" alt="TypeScript" />
    <img src="https://img.shields.io/badge/Vite-8.3-646CFF?style=for-the-badge&logo=vite&logoColor=white" alt="Vite 8" />
    <img src="https://img.shields.io/badge/MediaPipe-On--Device_AI-0097A7?style=for-the-badge&logo=google&logoColor=white" alt="MediaPipe" />
    <img src="https://img.shields.io/badge/Tests-40_Suites_Passing-10B981?style=for-the-badge" alt="40 Test Suites" />
    <img src="https://img.shields.io/badge/License-Personal_Use_Only-EF4444?style=for-the-badge" alt="Personal Use Only License" />
  </p>
</div>

---

## 🎯 Why LockIn?

> **Evolved from [StatQuest](https://github.com/thanhtungnguyen-dev/lockin/pulls):** StatQuest solved *deciding what to study next*. **LockIn** unifies that adaptive mission engine with a distraction-free Windows desktop environment—pairing spaced repetition, Kanban planning, real-time audio-reactive visuals, and privacy-first computer vision so students can stay in flow without cloud lock-in.

---

## 📸 Visual Tour

<table>
  <tr>
    <td width="50%" align="center">
      <a href="docs/screenshots/custom-theme-board.png"><img src="docs/screenshots/custom-theme-board.png" alt="Custom Wallpaper Board" width="100%" /></a><br />
      <strong>🎨 Custom Wallpaper + Luminous Glass (Board)</strong>
    </td>
    <td width="50%" align="center">
      <a href="docs/screenshots/custom-theme-focus.png"><img src="docs/screenshots/custom-theme-focus.png" alt="Custom Wallpaper Focus Room" width="100%" /></a><br />
      <strong>✨ Custom Wallpaper + Luminous Glass (Focus Room)</strong>
    </td>
  </tr>
  <tr>
    <td width="50%" align="center">
      <a href="docs/screenshots/focus-room.png"><img src="docs/screenshots/focus-room.png" alt="Focus Room" width="100%" /></a><br />
      <strong>🎯 Focus Room &amp; Living Ring</strong>
    </td>
    <td width="50%" align="center">
      <a href="docs/screenshots/board-dashboard.png"><img src="docs/screenshots/board-dashboard.png" alt="Board Dashboard" width="100%" /></a><br />
      <strong>📋 Spaced Board &amp; Streak Aura</strong>
    </td>
  </tr>
  <tr>
    <td width="50%" align="center">
      <a href="docs/screenshots/learning-glass.png"><img src="docs/screenshots/learning-glass.png" alt="Learning Glass" width="100%" /></a><br />
      <strong>🧠 Learning Tab (StatQuest V5) + Luminous Glass</strong>
    </td>
    <td width="50%" align="center">
      <a href="docs/screenshots/rank-holo.png"><img src="docs/screenshots/rank-holo.png" alt="Rank Holo" width="100%" /></a><br />
      <strong>🏆 15-Tier Holo Rank &amp; Progression</strong>
    </td>
  </tr>
  <tr>
    <td width="50%" align="center">
      <a href="docs/screenshots/collection-studio.png"><img src="docs/screenshots/collection-studio.png" alt="Collection Studio" width="100%" /></a><br />
      <strong>🧸 Mochi Collection Studio</strong>
    </td>
    <td width="50%" align="center">
      <a href="docs/screenshots/study-passport.png"><img src="docs/screenshots/study-passport.png" alt="Study Passport" width="100%" /></a><br />
      <strong>🪪 3D Holo Study Passport</strong>
    </td>
  </tr>
</table>

<div align="center">
  <h3>🎭 9-State Dynamic Mochi App Logo (Live Taskbar, Tray, TitleBar &amp; Favicon Sync)</h3>
  <a href="docs/screenshots/mochi-9-moods.png"><img src="docs/screenshots/mochi-9-moods.png" alt="9-State Mochi App Logo" width="72%" /></a>
</div>

---

## ✨ Core Features

| Area | Highlights |
| :--- | :--- |
| 🗂️ **Spaced-Repetition & Kanban Plan** | Multi-stage memory scheduling (`1d → 3d → 7d → 14d → 30d → Mastered`), daily review cap, priority flags, CSV/TSV/Markdown bulk import, `Ctrl+K` Command Palette, and Quick Review modal. |
| 🎨 **Full Workspace & Web Customization** | Runs as both a Windows desktop app and a customizable web workspace (`npm run dev` / `npm run build`): custom image or local HD video wallpapers (`Cover`/`Stretch`), Luminous Glass (`Original`, `Soft`, `Frosted`, `Crystal`, `Midnight`, `Custom` blur/dimming), 1-click Study Scenes + custom snapshots, Dark/Light/Auto themes, custom Focus intervals, and **English-first default** with instant `EN / VI` switching. |
| 🧠 **StatQuest V5 Adaptive Learning** | Isolated deterministic mission engine: manual study goals, daily mission generation, custom checklists, atomic Plan linking (`Send to Plan`), and 4-choice mastery feedback. |
| 🎵 **YouTube Audio-Reactive VFX v2** | Captures live system audio via Windows **WASAPI Loopback** (`setDisplayMediaRequestHandler`) without CORS hacks or microphones; splits **Bass / Mid / Treble** across 6 GPU-friendly modes (`Aurora`, `Silk Wave`, `Bokeh`, `Raindrop`, `Lo-fi CRT`, `Ultra Mix`), colour-tinted from YouTube thumbnails with 5s silence sleep. |
| 🎭 **9-Mood Mochi & Duolingo Nudges** | Evolves across `neutral`, `focus-1/3/5/7+`, and `miss-1/3/5/7+` (Ghost Mochi 👻), syncing TitleBar, Favicon, Windows Taskbar, System Tray, and sarcastic/playful bilingual (`VI` / `EN`) native Windows notifications. |
| 🛡️ **On-Device AI Focus Guard 2.0** | 100% local MediaPipe (`FaceLandmarker` + `ObjectDetector` + `GestureRecognizer`) inside a dedicated Web Worker; 5 Study Profiles (`Mixed`, `Digital`, `Paper & Books`, `Video Lecture`, `Custom`) with paper-study head-down protection. |
| 🎧 **Offline Ambient Studio & Voice** | 12 synthesized Web Audio sound layers (`rain`, `thunder`, `cafe`, `hearth`, `brown/pink noise`, etc.), 9 presets, anti-clipping compressor, and **147 offline VI/EN voice clips**. |
| 🏆 **Rank, Collection & Passport** | 15-tier **0h Rookie → 10,000h Zenith** progression, Mochi accessories with neck-rigged beat bobbing, 3D holographic Study Passport, and **Exam Mode** (one-click kill-switch for all VFX & audio). |
| 📊 **Daily Leaderboard, Insights & Exam Tools** | Daily & Friends Leaderboard with rank-slam animations, Forgetting Curve & Study Insights analytics, Exam Countdown tracker, Distraction Blocker, and synced Music Lyrics overlay. |

---

## 🚀 Quick Start & Usage

### Prerequisites
- **Node.js 22+** and **npm** (Windows 10/11 recommended for Electron desktop features; web UI runs cross-platform).

### Run & Build Commands

```powershell
# 1. Install dependencies
npm ci

# 2. Run in browser (Vite dev server)
npm run dev

# 3. Run full Electron desktop app in dev mode
npm run app:dev

# 4. Run all 40 unit test suites + isolated learning-engine typecheck
npx tsc -p tsconfig.learning-engine.json
npm test

# 5. Production bundle, lint & build Windows installers
npm run build
npm run lint
npm run app:dist       # -> release/LockIn Setup 1.2.28.exe
npm run app:portable   # -> release/LockIn-Portable-1.2.28.exe
```

### Daily Workflow & Shortcuts
- **`Ctrl + K`**: Open Command Palette (jump to any view, card, or action).
- **`Ctrl + Shift + F`**: Global hotkey to bring LockIn to front & open **Focus Room**.
- **`Ctrl + Shift + N`**: Global hotkey to quick-add a new card.
- **Workflow**: Set a learning goal in **Learning** → send tasks to **Plan** → launch **Focus Room** (`25/5`, `50/10`, `90/15`, or custom) with optional YouTube music + Ambient layers + Focus Guard → earn XP, Rank hours, and keep Mochi happy!

---

## 🏗️ System Design

### Multi-Process Desktop Architecture

```mermaid
flowchart LR
  subgraph Shell["🖥️ Electron Main Process (electron/main.cjs)"]
    Win["BrowserWindow + Mica + Multi-Res icon.ico"]
    Tray["System Tray + Global Shortcuts + Native Notifications"]
    Media["Local HTTP Server (200 & 206 Byte-Range Streaming)"]
    Bak["14-Day Rolling Auto-Backups (AppData/Roaming/lockin)"]
    Loopback["WASAPI Audio Loopback (setDisplayMediaRequestHandler)"]
  end

  subgraph Bridge["🔒 ContextBridge (preload.cjs)"]
    IPC["Strict Typed IPC (sandbox: true, contextIsolation: true)"]
  end

  subgraph Renderer["⚛️ React 19 + TypeScript Renderer (src/)"]
    State["Reducer + Schema Migrations (localStorage ontap:v2)"]
    Views["Board · Learning (StatQuest V5) · Calendar · Focus Room · Rank · Settings"]
    VFX["Audio-Reactive Canvas VFX + 12-Layer Web Audio + 9-Mood Logo Sync"]
  end

  subgraph Worker["🧠 Dedicated Web Worker (vision.worker.ts)"]
    MP["Offline MediaPipe WASM/TFLite (Face + Object + Gestures)"]
    FG["Focus Guard 2.0 (Hysteresis + Gaze/Pose Fusion)"]
  end

  Shell <-->|"Validated IPC"| Bridge
  Bridge <-->|"window.desktop"| Renderer
  Renderer <-->|"Zero-Egress postMessage"| Worker

  classDef shell fill:#1e293b,stroke:#38bdf8,color:#f8fafc
  classDef bridge fill:#312e81,stroke:#a78bfa,color:#f8fafc
  classDef ui fill:#064e3b,stroke:#34d399,color:#f8fafc
  classDef worker fill:#451a03,stroke:#fbbf24,color:#fef3c7
  class Win,Tray,Media,Bak,Loopback shell
  class IPC bridge
  class State,Views,VFX ui
  class MP,FG worker
```

### End-to-End Study & Motivation Loop

```mermaid
flowchart LR
  G["🎯 Study Goal"] --> L["🧠 StatQuest V5 Mission"]
  L -->|"Atomic Link"| P["📋 Plan / Memory Board"]
  P --> F["⏱️ Focus Room + AI Guard + Music VFX"]
  F -->|"Session Complete"| R["⚡ XP · 15-Tier Rank · 9-Mood Mochi"]
  R -->|"Sync"| OS["🪟 Taskbar · Tray · Duolingo Nudges"]
  R -->|"Persist"| B["💾 Auto-Backup & Mastery Update"]

  classDef step1 fill:#dbeafe,stroke:#2563eb,color:#1e3a8a
  classDef step2 fill:#ede9fe,stroke:#7c3aed,color:#4c1d95
  classDef step3 fill:#fef3c7,stroke:#d97706,color:#78350f
  classDef step4 fill:#d1fae5,stroke:#059669,color:#064e3b
  class G,L step1
  class P,F step2
  class R,OS step3
  class B step4
```

### Security & Privacy Invariants
- **Hardened Electron Renderer**: `nodeIntegration: false`, `contextIsolation: true`, `sandbox: true`, strict IPC sender validation (`event.sender === mainWindow?.webContents`), and regex-validated local filenames.
- **Zero-Egress Local AI**: Camera frames never leave the device; MediaPipe runs offline inside `vision.worker.ts` from bundled `public/ml/` WASM/TFLite models.
- **No Unsolicited Telemetry**: 100% of user state stays in `localStorage` (`ontap:v2`), IndexedDB, and rolling JSON backups in `userData/backups`.

---

## 🧩 Problem Solving & Engineering Challenges

| Challenge | Root Cause | Solution Implemented | Result / Verification |
| :--- | :--- | :--- | :--- |
| **1. YouTube `<iframe>` CORS blocks Web Audio `AnalyserNode`** | Cross-origin YouTube embeds forbid `createMediaElementSource` pixel/audio inspection in Chromium. | Enabled Windows **WASAPI Loopback** via Electron `session.setDisplayMediaRequestHandler({ audio: 'loopback' })`, routed into a 3-band (`Bass / Mid / Treble`) analyser with exponential smoothing and a 5s silence auto-sleep fallback. | Smooth 60fps audio-reactive Aurora/Silk/Bokeh/CRT visuals with zero microphone or external server. |
| **2. Camera Focus Guard false-positives during paper study** | Looking down at a notebook or tablet looks identical to "distracted head-down" in naive pose thresholds. | Combined 3D head-pose pitch/yaw/roll calibration, binocular ARKit eye-gaze metrics, stationary desk-object suppression, phone aspect-ratio geometry, and hysteresis + progressive backoff (`90s → +120s → +180s`). | Accurate `15s` phone detection while keeping paper/tablet study unflagged (`test-focus-guard.mjs`: 29 cases pass). |
| **3. Windows Taskbar icon & Action Center notification bugs** | Single PNG icons fall back to the Electron atom on Windows; shared `AppUserModelId` between dev & packaged builds causes notification clicks to spawn bare `electron.exe`. | Generated 7-size `build/icon.ico` (`16–256px`), passed `NativeImage` to `BrowserWindow` + `setIcon()`, isolated `com.ntung.ontap` vs `com.ntung.ontap.dev`, tracked `liveNotifications` against GC, and forced foreground activation on click. | Crisp custom Taskbar/Tray icons across all 9 Mochi moods and reliable one-click focus restore. |
| **4. Keeping 60fps with Glassmorphism + ML + Canvas VFX** | Running MediaPipe object/face detection on the UI thread drops React frame rates; heavy blur/particles drain laptops. | Offloaded MediaPipe to `vision.worker.ts`, capped device pixel ratio, built tiered Performance Profiles (`Ultra`, `Balanced`, `Battery Saver`), and added an instant **Exam Mode** kill-switch. | Smooth UI responsiveness even with live camera + music VFX active (`test-perf.mjs` + Vite bundle splitting). |
| **5. Local HD video wallpapers & safe offline persistence** | Loading multi-MB videos via base64/blob exhausts memory; `<video>` scrubbing requires HTTP byte-range headers. | Built a local static HTTP server (`/__lockin_media/`) in Electron supporting `200` & `206 Partial Content` streaming, paired with versioned state migrations and 14-day rolling backups. | Instant video wallpaper playback/seeking and zero-loss legacy state upgrades (`test-backup-priority.mjs`). |

---

## 🛠️ Tech Stack & Trade-Offs

| Technology | Why Chosen | Honest Trade-Off |
| :--- | :--- | :--- |
| **Electron 45 (Windows)** | Native WASAPI audio loopback, System Tray, global hotkeys, Windows Taskbar overlays, and `206` local media streaming—impossible in a plain browser tab. | Larger installer footprint (`~140–160 MB`) vs web-only PWA. |
| **React 19 + TypeScript** | Strict shared domain contracts between UI, learning engine, and Electron IPC without runtime bloat. | Static types don't validate corrupt `localStorage` JSON (mitigated via defensive runtime sanitizers). |
| **Vite 8 + Custom CSS Tokens** | Fast builds, manual code splitting, and zero-runtime-overhead OKLCH theme variables + Luminous Glass presets. | Requires explicit `design_audit.py` discipline to avoid CSS regressions. |
| **MediaPipe (Web Worker)** | Real-time face landmarks, gaze, and object detection 100% offline with zero API cost. | `~46 MB` bundled WASM/TFLite models in `public/ml/`. |
| **Deterministic Rules + Spaced Rep** | Explainable mission recommendations, reproducible unit tests, and instant offline execution. | Less flexible than an LLM tutor, though cleanly extensible if cloud sync/AI is added later. |

---

## 🎤 Interview Prep Q&A

<details>
<summary><strong>1. Why did you build this as an Electron desktop app instead of keeping it a Next.js web app?</strong></summary>

Web browsers sandbox system audio capture, global keyboard shortcuts, System Tray persistence, and native Windows notification foreground activation. Moving to Electron unlocked **WASAPI Loopback** for zero-CORS YouTube music reactivity, **14-day rolling filesystem backups**, **always-on-top mini clock**, and **Taskbar overlay badges**, while keeping the React 19 UI portable enough to still run in a browser via `npm run dev`.
</details>

<details>
<summary><strong>2. How do you secure Electron when loading media, YouTube embeds, and local files?</strong></summary>

LockIn enables `contextIsolation: true`, `sandbox: true`, and `nodeIntegration: false`. Only an explicit allowlist of methods is exposed via `contextBridge` in `electron/preload.cjs`. Every IPC handler in `electron/main.cjs` checks `event.sender === mainWindow?.webContents`, local media filenames are sanitized via `path.basename` + regex allowlists, and external links are restricted to `http(s)://` via `shell.openExternal`.
</details>

<details>
<summary><strong>3. How did you avoid false positives in your AI Focus Guard?</strong></summary>

Instead of a single naive threshold, Focus Guard 2.0 fuses 3D head pose (calibrated against the user's baseline laptop camera angle), binocular gaze (`eyeLookDown` / `eyeLookSide`), and object geometry checks (rejecting narrow chest straps or large tablets while catching phones held near the face or looked down at). It also applies temporal hysteresis (brief glances don't reset distraction timers, 1-frame occlusions don't drop confirmation) and progressive backoff.
</details>

<details>
<summary><strong>4. If you turn LockIn into a Full-Stack app next, how would you design the backend?</strong></summary>

Keep **local-first offline mode** as the zero-latency primary store, and layer an optional sync engine (e.g., **Supabase Postgres + Auth + Row-Level Security**):
- **Sync model**: Append-only study session / review event log + last-write-wins (`updatedAt` + `deviceId`) for settings/cards.
- **Server-authoritative leaderboards**: Compute XP, streaks, and Rank (`0h–10,000h`) via Postgres triggers/Edge Functions rather than trusting client totals.
- **Privacy boundary**: Never upload camera frames or raw local media wallpapers; sync only structured cards, plans, and study metrics.
</details>

---

## 📁 Project Structure & Verification

```text
lockin/
├── electron/            # Main process (main.cjs), secure preload (preload.cjs), branding badges
├── src/
│   ├── components/      # FocusRoom, Board, LearningView, RankProfileView, AppLogo, MusicReactiveBg
│   ├── hooks/           # useFocusGuard, useImmersiveFocus, useNow
│   ├── lib/             # StatQuest learning engine, app-logo-mood, mochi-notifications, ambient, rank
│   ├── workers/         # vision.worker.ts (MediaPipe Face/Object/Gestures)
│   └── styles/          # OKLCH tokens, Luminous Glass, focus scenes, dark theme
├── public/
│   ├── app-logos/       # 9 transparent 3D Mochi PNG states (neutral, focus-1/3/5/7, miss-1/3/5/7)
│   ├── ml/              # Bundled offline MediaPipe WASM & TFLite models
│   └── voices/          # 147 offline VI/EN voice clips
├── scripts/             # 40 automated Node unit test suites
└── docs/                # Detailed engineering docs, architecture decisions, & screenshots
```

| Check | Scope | Command |
| :--- | :--- | :--- |
| **Isolated Domain Typecheck** | Zero-DOM learning engine | `npx tsc -p tsconfig.learning-engine.json` |
| **Automated Test Suites** | **40 suites** (Focus Guard, StatQuest V5, Rank, VFX, 9-Mood Logo, Leaderboard, Lyrics, Backups) | `npm test` |
| **Production Build & Lint** | Full TypeScript + Vite 8 bundle + `oxlint` | `npm run build && npm run lint` |
| **Windows Packaging** | NSIS Installer + Portable `.exe` + Playwright Electron smoke test | `npm run app:dist && npm run app:portable` |

### Deep-Dive Docs
- [Project State](docs/PROJECT_STATE.md) · [Learning Engine (StatQuest V5)](docs/learning-engine.md) · [Architecture Decisions](docs/DECISIONS.md) · [Performance Report](docs/PERFORMANCE_REPORT.md) · [Privacy](docs/PRIVACY.md) · [Known Issues](docs/KNOWN_ISSUES.md)

---

<div align="center">
  <sub>Built by <strong>Thanh Tung Nguyen</strong> · Licensed for <a href="LICENSE">Personal &amp; Non-Commercial Use Only</a> · Commercial use requires written permission</sub>
</div>
