# LockIn — Performance & Smoothness Report (v1.0.0 — Wave 2 Polish)

All figures below are **observed measurements** captured from the production Vite 8 build and automated Chromium Playwright profiling (`1440×900`, System Chrome with `--enable-precise-memory-info`) on `2026-12-02`.

## 1. Production Bundle Breakdown (`npm run build`)
- **Modules Transformed:** `2,671` modules in `1.71s` (`0` TypeScript errors).
- **Root Bundle Reduction (Wave 2):** Isolating `TitleBarClock` and `SettingsClockPreview`, removing per-second `<AnimatePresence>` DOM churn in `TitleBar`, and memoizing hot subtrees reduced the main entry bundle from `710.92 kB` (`219.48 kB` gzip) to **`704.81 kB` (`217.01 kB` gzip)**.

| Asset / Chunk | Minified Size | Gzip Size | Role |
| --- | --- | --- | --- |
| `dist/index.html` | `1.13 kB` | `0.67 kB` | App entry shell |
| `dist/assets/index-*.css` | `193.64 kB` | `29.86 kB` | Unified Light/Dark/Luminous Glass/Rank/Ambient/Containment stylesheet |
| `dist/assets/index-*.js` | `704.81 kB` | `217.01 kB` | Core React 19 + Board/Plan/Focus shell + procedural Ambient engine |
| `dist/assets/vision.worker-*.js` | `156.79 kB` | — | Dedicated Web Worker entry for offline camera AI |
| `dist/assets/vision_bundle-*.js` | `153.71 kB` | `45.31 kB` | MediaPipe Tasks Vision wrapper |
| `dist/assets/motion-*.js` | `150.78 kB` | `51.13 kB` | Shared Motion spring/layout runtime |
| `dist/assets/SettingsView-*.js` | `74.44 kB` | `16.28 kB` | Lazy Settings, Appearance, Study Scenes & Focus Guard 2.0 UI |
| `dist/assets/WeeklyReportModal-*.js` | `12.56 kB` | `4.25 kB` | Lazy 7-day analytics modal |
| `dist/assets/CalendarView-*.js` | `8.39 kB` | `2.82 kB` | Lazy strict Monday-first monthly calendar |
| `dist/assets/QuickReviewModal-*.js` | `7.42 kB` | `2.63 kB` | Lazy flashcard quick-review modal |
| `dist/assets/RankProfileView-*.js` | `7.24 kB` | `2.28 kB` | Lazy 15-tier Rank Profile & collection |
| `dist/assets/CommandPalette-*.js` | `6.91 kB` | `2.56 kB` | Lazy `Ctrl+K` command palette |
| `dist/assets/RankUpOverlay-*.js` | `2.99 kB` | `1.19 kB` | Lazy 3-stage Rank-Up celebration overlay |

## 2. Cold Boot & Idle Memory Telemetry (`1440×900`)
Measured on fresh launch (`background.kind = 'original'`, `glass.preset = 'original'`, `performanceProfile = 'ultra'`):
- **`domInteractive`:** `91.5–110.5 ms`
- **`loadEventEnd`:** `1,571.4–1,622.2 ms`
- **Initial Live DOM Nodes:** `852` elements
- **Initial JS Heap (`usedJSHeapSize` / `totalJSHeapSize`):** `29.46 MB` / `45.39 MB`

## 3. Runtime Profile Comparison (`ultra` vs `balanced` vs `battery_saver`)
Measured under active load (`Rainy Night` Study Scene + custom dark gradient + Glass Studio + live Focus session timer + multi-layer procedural Web Audio mixer running `45` consecutive `requestAnimationFrame` samples per profile):

| Profile | `data-perf` | Max Blur Cap | Resolved `--glass-blur` | `--glass-sheen` | Video Wallpaper | Rank / Dial Aura | Used JS Heap | Frame `p50` | Frame `p95` |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| **Ultra (Default)** | `ultra` | `40px` | `20px` | Active (`135deg` gradient) | Enabled | Full (`enhanced` cap) | `52.60 MB` | `6.9 ms` | `7.1 ms` |
| **Balanced** | `balanced` | `24px` | `20px` | Active (`135deg` gradient) | Enabled | Balanced (`balanced` cap) | `40.65 MB` | `6.9 ms` | `7.1 ms` |
| **Battery Saver** | `battery_saver` | `12px` | `12px` (capped) | Disabled (`none`) | Paused (static fallback) | Minimal (`animation: none`) | `63.98 MB` | `6.9 ms` | `7.1 ms` |

## 4. Wave 2 Smoothness, Interaction & Consistency Benchmarks (`verify_lockin_v4.py`)
Measured in headless Chrome (`1440×900`) over a full-resolution custom wallpaper + **Crystal** glass (`blur(17px) saturate(1.72)`):

### A. Frame Pacing & View-Switch Latency
| Workload | Metric | Observed Value | Notes |
| --- | --- | --- | --- |
| **Board Column/Card Scroll (Crystal Glass + Wallpaper)** | `59` rAF samples | `p50 = 6.9 ms`, `p95 = 7.0 ms`, `p99 = 7.1 ms` | Locked at VSync (~142 Hz) thanks to `.global-bg-layer { contain: strict; transform: translateZ(0) }` & `.column/.card-shell { contain: layout style }` |
| **Crystal Glass Transparency Slider Sweep (Headless CPU Raster)** | `59` rAF samples (`input` + `change`) | `p50 = 41.7 ms`, `p95 = 215.4 ms`, `p99 = 792.1 ms` | Headless Chrome software rasterizer re-computes full-viewport `17px` backdrop-blur on every synthetic step without hardware GPU compositing; debounced `saveState` (`250ms`) prevents synchronous `localStorage` JSON serialization per step |
| **Navigation: Settings → FocusRoom Open** | Click to `.is-open` + rAF | `208.5 ms` | Tightened from `0.42s` to `0.22s` (`FocusRoom.tsx` + `VIEW_TRANSITION = 0.18s`) |
| **Navigation: FocusRoom → Board** | Click to `.column` + rAF | `278.3 ms` | Immediate unhide with zero-cost `.focus-room-overlay.is-hidden` |
| **Navigation: Board → Calendar → Rank → Settings (AnimatePresence `mode="wait"`)** | Click to target view ready + rAF | `525.0 ms` / `549.5 ms` / `473.1 ms` | Includes `AnimatePresence mode="wait"` exit (`180ms`) + Vite dev module evaluation + enter frame; lazy chunks preload automatically after `1,600ms` idle |

### B. Zero-Cost Closed FocusRoom & Focus Glass Consistency
- **Closed FocusRoom (`is-hidden`):** Verified computed `visibility: "hidden"`, `.focus-room-left` `backdropFilter: "none"`, and `.focus-side-card` `backdropFilter: "none"` both on default canvas and under active Crystal Glass + custom wallpaper (zero off-screen backdrop-blur compositing cost while working on Board/Calendar/Rank/Settings).
- **Focus Glass Consistency (`idle` vs `running`):**
  - **Light + Wallpaper + Crystal Glass (`idle` → `running`):** `.focus-room-overlay` stays `rgba(0, 0, 0, 0)`, `.focus-scene` stays `opacity: 0`, `<GlobalBackground />` remains visible, and `.focus-room-left` text color stays identical (`oklch(0.18 0.03 265)` idle vs `oklch(0.18 0.03 265)` running) with translucent Light Crystal surfaces (`rgba(255, 252, 247, 0.42)` panel / `rgba(255, 252, 247, 0.68)` active ambient card).
  - **Dark + Wallpaper + Crystal Glass (`running`):** `.focus-room-overlay` stays `rgba(0, 0, 0, 0)`, `.focus-scene` stays `opacity: 0`, and text uses crisp light ink (`oklch(0.945 0.008 80)`).
- **1Hz Clock Isolation & Debounced Persistence:**
  - `TitleBarClock` and `SettingsClockPreview` own their 1Hz `useNow(1000)` hooks locally while `App.tsx` ticks every `15,000ms` when idle (`-93%` idle root renders).
  - `saveState(state)` is debounced by `250ms` with synchronous flush on `beforeunload`, `pagehide`, and `visibilitychange` — verified via immediate `page.reload()` right after switching glass preset (`glassPreset = 'frosted'` preserved with zero data loss).
