# LockIn — v1.0.0 Complete Test & Packaging Evidence (Wave 2 Final Build — 2026-12-02)

## 1. Automated Unit Test Suites (`npm run test` — `206/206` PASS across 15 Suites)
Command: `npm run test` (Exit Code `0`)

| Suite | Passed | Coverage Highlights |
| --- | --- | --- |
| `scripts/test-focus-guard.mjs` | `29/29` | 3D Euler head pose, ARKit eye gaze, 15s phone fusion vs 90s distraction split, desk-object suppression, default head-down paper study vs opt-in `headDownMonitoringEnabled`, 5-min away auto-pause |
| `scripts/test-gestures-drowsy.mjs` | `46/46` | Drowsiness PERCLOS/microsleep/nod/yawn, swipe & palm→fist gestures, offline VI+EN voice manifest |
| `scripts/test-posture-quality.mjs` | `22/22` | 10s upright calibration, slouch/hunch/tilt detection, FocusQualityTracker scoring |
| `scripts/test-backup-priority.mjs` | `16/16` | `lockin` + legacy `OnTap`/`ontap` backup import, card priorities, CSV/TSV/Markdown bulk import |
| `scripts/test-plan.mjs` | `16/16` | Plan Kanban moves, checklists, estimates, keyboard DnD accessibility |
| `scripts/test-mini-clock.mjs` | `5/5` | 248×72 floating mini-clock (`#btn-pause`, `#btn-restore`, `#btn-dismiss` + `Escape`), `miniClock.dismiss` IPC, `miniClockDismissed` non-destructive hide gating, Tray re-show, offline ambient API |
| `scripts/test-focus-warning.mjs` | `15/15` | Strict focus warning escalation & emergency exit |
| `scripts/test-weekly-report.mjs` | `11/11` | 7-day rolling focus & review analytics |
| `scripts/test-review-cap.mjs` | `8/8` | Daily review cap & overflow queue |
| `scripts/test-calendar.mjs` | `6/6` | Strict Monday-first monthly grid (`4 | 5 | 6` rows, zero Nov/Jan spillover, leap years) |
| `scripts/test-appearance.mjs` | `7/7` | 5 distinct `GLASS_PRESETS`, luminous `--glass-saturate` / `--glass-sheen` / `--glass-highlight-soft`, readability protection floors, DPI-safe resolution recommender, quality warnings, deep-merge migration |
| `scripts/test-focus-guard-v2.mjs` | `8/8` | Focus Guard 2.0 safe defaults (`phone`/`away`/`lookingAway` ON, `headDown`/`drowsiness`/`posture` OFF), `focusGuardVersion: 2` one-time migration, 120s mandatory head-down paper-study protection, independent rule disablement, 5 Study Profiles, live `updateConfig` |
| `scripts/test-rank.mjs` | `6/6` | All 15 tiers (`rookie` `0h` → `zenith` `10,000h`), exact `±1s` boundary checks across all 15 ranks, `computeCanonicalLifetimeFocusSec` sanitization, `detectRankUp` deduplication, atomic `FOCUS_STOP` `creditedSec`, 6 rank milestones |
| `scripts/test-ambient-studio.mjs` | `5/5` | 12 procedural layers across 4 categories (`rain`, `nature`, `cozy`, `focus`), 9 curated multi-layer presets, backward-compatible `startAmbient`/`stopAmbient`, `syncAmbientEngine` volume clamping & snapshot, deep-merge settings |
| `scripts/test-study-scenes.mjs` | `6/6` | 6 offline built-in scenes, custom scene CRUD, `applyStudySceneToSettings` + `restorePreviousScene` round-trip, hard privacy rule (never flips camera/Focus Guard flags), `collectReferencedMediaKeys` asset protection, `performanceProfile: 'ultra'` default & blur/sheen caps |
| **Total** | **`206/206`** | **100% Pass** |

## 2. Typecheck, Production Build, Lint & Static Craft Audit
- **Production Build (`npm run build` / `tsc -b && vite build`):** Exit `0` (`2,671` modules transformed in `1.71s`, `0` TypeScript errors; `index.css` `193.64 kB` / `29.86 kB` gzip; `index.js` `704.81 kB` / `217.01 kB` gzip; `motion.js` `150.78 kB` / `51.13 kB` gzip; `vision_bundle.js` `153.71 kB` / `45.31 kB` gzip; `vision.worker.js` `156.79 kB`; lazy chunks for `SettingsView` `74.44 kB`, `WeeklyReportModal` `12.56 kB`, `CalendarView` `8.39 kB`, `QuickReviewModal` `7.42 kB`, `RankProfileView` `7.24 kB`, `CommandPalette` `6.91 kB`, `RankUpOverlay` `2.99 kB`).
- **Linter (`npx oxlint src electron --quiet`):** Exit `0` (**0 errors** across `86` files).
- **UI/UX Static & Anti-AI Audit (`design_audit.py --file src`):** **100.0/100 (0 `[ISSUE]`, 0 `[WARN]`) across EVERY SINGLE FILE in `src/`** (including `PlanDoneAsk.tsx`, `App.tsx`, `TitleBar.tsx`, `SettingsView.tsx`, `FocusRoom.tsx`, `AmbientStudio.tsx`, `StudyScenesPanel.tsx`, `RankBadge.tsx`, `RankProfileView.tsx`, `RankUpOverlay.tsx`, `styles.css`, and `styles/focus-scene.css`).

## 3. Playwright End-to-End, Focus Glass Consistency & Smoothness Verification (`1440×900`, System Chrome)
### Wave 2 Script (`verify_lockin_v4.py`) — **Exit `0`, Console errors: `0`, Page errors: `0`**
- **Zero-Cost Closed FocusRoom (`is-hidden`):** Confirmed computed `visibility: "hidden"`, `.focus-room-left` `backdropFilter: "none"`, `.focus-side-card` `backdropFilter: "none"`, and `.global-bg-layer` `contain: "strict"` both on default canvas and under active Crystal Glass + custom wallpaper (`lockin_perf_crystal_board.png`).
- **Focus Room Glass Consistency (`idle` vs `running`, Light & Dark):**
  1. `lockin_v4_focus_idle_glass.png` — Light + Wallpaper + Crystal Glass (`data-scene="off"`): `.focus-room-overlay` `backgroundColor = "rgba(0, 0, 0, 0)"`, `.focus-scene` `opacity = "0"`, `leftBf = "blur(17px) saturate(1.72)"`, text color `oklch(0.18 0.03 265)`.
  2. `lockin_v4_focus_running_glass.png` — Light + Wallpaper + Crystal Glass (`data-scene="running"`): `.focus-room-overlay` stays `"rgba(0, 0, 0, 0)"`, `.focus-scene` stays `"0"`, `<GlobalBackground />` wallpaper shines through (`bgImgVisible: true`), and `.focus-room-left` + `.ambient-layer-card.is-active` keep identical Light Crystal surfaces and dark text (`oklch(0.18 0.03 265)` — zero opaque night-scene override).
  3. `lockin_v4_focus_dark_running_glass.png` — Dark + Wallpaper + Crystal Glass (`data-scene="running"`): `.focus-room-overlay` stays `"rgba(0, 0, 0, 0)"`, `.focus-scene` stays `"0"`, and text uses crisp light ink (`oklch(0.945 0.008 80)`).
- **Smoothness & Debounced Persistence Telemetry:**
  - Board scroll (`59` rAF samples): `p50 = 6.9 ms`, `p95 = 7.0 ms`, `p99 = 7.1 ms`.
  - Navigation latencies: `Settings → FocusRoom` `208.5 ms`, `FocusRoom → Board` `278.3 ms`, `Board → Calendar` `525.0 ms`, `Calendar → Rank` `549.5 ms`, `Rank → Settings` `473.1 ms`.
  - Immediate `page.reload()` right after clicking `frosted` glass flushed the `250ms` debounced `saveState` synchronously via `beforeunload`/`pagehide` (`glassPreset = 'frosted'` preserved).

### Complete Visual Artifacts (`C:\Users\ntung\.gemini\antigravity\brain\f7771036-dc91-4109-9ed0-8615c5290316\`)
- **Wave 2 (`lockin_v4_*.png` & `lockin_perf_*.png`):**
  - `lockin_v4_focus_idle_glass.png` — Light Crystal Glass Focus Room before starting Focus (`data-scene="off"`)
  - `lockin_v4_focus_running_glass.png` — Light Crystal Glass Focus Room while Focus runs (`data-scene="running"`)
  - `lockin_v4_focus_dark_running_glass.png` — Dark Crystal Glass Focus Room while Focus runs (`data-scene="running"`)
  - `lockin_perf_crystal_board.png` — Crystal Glass Board with zero-cost hidden FocusRoom
- **Đợt 3 (`lockin_v3_*.png`):** `lockin_v3_ambient_studio_focus.png`, `lockin_v3_study_scenes.png`, `lockin_v3_scene_applied_board.png`, `lockin_v3_performance_settings.png`
- **Đợt 2 (`lockin_v2_*.png`):** `lockin_v2_crystal_glass_board.png`, `lockin_v2_frosted_glass_board.png`, `lockin_v2_rank_profile.png`, `lockin_v2_rank_up_modal.png`, `lockin_v2_focus_guard_settings.png`
- **Đợt 1 (`lockin_v1_*.png`):** `lockin_v1_settings_studio.png`, `lockin_v1_board_glass_wallpaper.png`, `lockin_v1_calendar_dec2026.png`, `lockin_v1_focus_same_bg.png`, `lockin_v1_dark_midnight_glass.png`

## 4. Isolated Electron v4 Mini-Clock Dismiss & Continuity Smoke Test (`electron_smoke_v4.mjs`)
Executed with isolated `--user-data-dir` and clean `electronApp.quit()`:
```json
{
  "initialMiniState": {
    "exists": true,
    "visible": true,
    "bounds": { "x": 1268, "y": 720, "width": 248, "height": 72 }
  },
  "afterClickDismissAnd1_6sTick": {
    "miniVisible": false,
    "chipRunning": true,
    "sessionStatus": "active"
  },
  "afterReenterMiniClock": {
    "miniVisible": true
  },
  "afterEscapeDismissAnd1_3sTick": {
    "miniVisible": false,
    "chipRunning": true
  }
}
```

## 5. Final Rebuilt Windows v1.0.0 Release Packages (`release\`)
1. **NSIS Installer (`npm run app:dist`):**
   - Path: `C:\Users\ntung\.gemini\antigravity\scratch\spaced-board\release\LockIn Setup 1.0.0.exe`
   - Size: `159,798,672` bytes (~152.40 MB)
   - Timestamp: `2026-12-02 07:14:08` (`12/2/2026 7:14:08 AM`)
2. **Portable Executable (`npm run app:portable`):**
   - Path: `C:\Users\ntung\.gemini\antigravity\scratch\spaced-board\release\LockIn-Portable-1.0.0.exe`
   - Size: `140,176,641` bytes (~133.68 MB)
   - Timestamp: `2026-12-02 07:19:57` (`12/2/2026 7:19:57 AM`)
