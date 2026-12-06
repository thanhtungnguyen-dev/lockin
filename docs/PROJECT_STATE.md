# LockIn — Project State

**Product Name:** LockIn – Focus, Plan & Spaced Study (`v1.0.0`)
**Status:** Đợt 1 (Phases 0–4), Đợt 2 (Luminous Glass + Phases 6–7) & Đợt 3 (Phases 5, 8, 9 — Final Release) Complete & Verified (`206/206` unit tests across 15 suites, `100.0/100` design audit, Playwright E2E, Electron v3 smoke, NSIS + Portable builds)
**Platform:** Electron 45.5 (Windows NSIS & Portable) + Vite 8 / React 19 / TypeScript
**Internal Compatibility IDs:** `appId: com.ntung.ontap`, `localStorage: ontap:v2` (legacy `spaced-board:v1` auto-migrated — zero user data loss)

## Active Architecture
- **Rebrand & Desktop Shell (`package.json`, `electron/main.cjs`, `electron/preload.cjs`, `src/components/AppLogo.tsx`, `src/components/TitleBar.tsx`, `src/components/NavRail.tsx`)**
  - User-facing brand unified to **LockIn** across window title, TitleBar, system tray, notifications, backups, and Windows NSIS/Portable installers (`LockIn Setup 1.0.0.exe`, `LockIn-Portable-1.0.0.exe`).
  - Primary navigation (`board`, `calendar`, `focus`, `rank`, `settings` — all whitelisted in `VALID_NAV_VIEWS`) plus TitleBar Rank pill (`[data-testid="titlebar-rank-pill"]`).
  - Startup & tray controls (`setLaunchAtStartup`, `getStartupStatus`, `--minimized` launch-to-tray support) and unified `setTitleBarTheme({ dark, transparent } | 'light' | 'dark')` IPC.
  - Local HTTP media endpoint (`/__lockin_media/<assetKey>`) supporting `200 OK` and `206 Partial Content` byte-range streaming.
- **State, Persistence & Reference-Safe Media (`src/types.ts`, `src/store.ts`, `src/lib/backup.ts`, `src/lib/study-scenes.ts`)**
  - Deep-merged `Settings` covering `themeMode`, `background`, `glass`, `ambient` (`AmbientSettings` with `autoRestoreOnLaunch: false` boot safety), `studyScenes`, `activeSceneId`, `previousSceneSnapshot`, `performanceProfile` (default `'ultra'`), Focus Guard 2.0 rules, and `rankEffectIntensity`.
  - `collectReferencedMediaKeys()` protects custom media assets referenced across active `background`, `background.recent`, saved `studyScenes`, or `previousSceneSnapshot` from premature deletion.
- **Strict Calendar Engine (`src/lib/calendar.ts`, `src/components/CalendarView.tsx`)**
  - Pure Monday-first monthly grid builder (`buildStrictMonthGrid`, `shiftYearMonth`) rendering strictly `1..daysInMonth` with `4 | 5 | 6` dynamic rows and zero spillover dates.
- **Global Background, Luminous Glass & Performance Profiles (`src/lib/appearance.ts`, `src/lib/performance.ts`, `src/components/GlobalBackground.tsx`, `src/components/AppearanceStudio.tsx`, `src/styles.css`)**
  - Single-mount `<GlobalBackground />` (`original`, `solid`, `gradient`, `image`, `video`) + 6 luminous glass modes (`original`, `soft`, `frosted`, `crystal`, `midnight`, `custom`) with `--glass-saturate`, 135° `--glass-sheen`, and multi-edge specular highlights.
  - 3 Performance Profiles synced to `:root[data-perf]`: **Ultra (`ultra`, Default — `40px` max blur)**, **Balanced (`balanced` — `24px` max blur)**, and **Battery Saver (`battery_saver` — `12px` max blur, sheen disabled, video paused, decorative aura motion disabled)**; OS `prefers-reduced-motion` is honored automatically.
- **Procedural Ambient Sound Studio (`src/lib/ambient.ts`, `src/components/AmbientStudio.tsx`)**
  - 100% offline Web Audio synthesizer with `12` layers (`rain`, `heavy_rain`, `thunder`, `forest`, `wind`, `ocean`, `hearth`, `cafe`, `library`, `brown`, `pink`, `fan`) across `4` categories, `9` curated presets, custom saved mixes, `DynamicsCompressorNode` anti-clipping limiter, voice ducking, and Focus session continuity controls (`startWithFocus`, `pauseDuringBreaks`, `continueAfterFocus`, `autoRestoreOnLaunch`).
- **Study Scenes (`src/lib/study-scenes.ts`, `src/components/StudyScenesPanel.tsx`)**
  - `6` curated offline built-in scenes (`rainy_night`, `morning_cafe`, `forest_retreat`, `midnight_coding`, `deep_work`, `minimal_workspace`) + custom scene save/rename/duplicate/delete + 1-click Restore Previous (`previousSceneSnapshot`).
  - Hard privacy invariant: applying or restoring a Study Scene never enables the camera or alters Focus Guard rule toggles.
- **Focus Guard 2.0 & 15-Tier LockIn Rank System (`src/lib/study-profiles.ts`, `src/lib/focus-guard.ts`, `src/lib/rank.ts`, `src/components/RankBadge.tsx`, `src/components/RankProfileView.tsx`, `src/components/RankUpOverlay.tsx`)**
  - Safe defaults (`phone`, `away`, `lookingAway` ON; `headDown`, `drowsiness`, `posture` opt-in OFF), 5 Study Profiles, mandatory head-down paper-study protection, and 15-tier lifetime rank progression (`Rookie` `0h` → `Zenith` `10,000h`) with 15 bespoke SVG emblems.

## Automated Verification Suites (`npm test` — `206/206` Passing across 15 Suites)
- `scripts/test-focus-guard.mjs` (29/29)
- `scripts/test-gestures-drowsy.mjs` (46/46)
- `scripts/test-posture-quality.mjs` (22/22)
- `scripts/test-backup-priority.mjs` (16/16)
- `scripts/test-plan.mjs` (16/16)
- `scripts/test-mini-clock.mjs` (5/5)
- `scripts/test-focus-warning.mjs` (15/15)
- `scripts/test-weekly-report.mjs` (11/11)
- `scripts/test-review-cap.mjs` (8/8)
- `scripts/test-calendar.mjs` (6/6)
- `scripts/test-appearance.mjs` (7/7)
- `scripts/test-focus-guard-v2.mjs` (8/8)
- `scripts/test-rank.mjs` (6/6)
- `scripts/test-ambient-studio.mjs` (5/5)
- `scripts/test-study-scenes.mjs` (6/6)
