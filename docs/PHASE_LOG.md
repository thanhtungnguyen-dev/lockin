# LockIn — Phase Log

## Completed Foundations (Pre-Rebrand OnTap Waves 1–6 & Wave A/B)
- Offline MediaPipe Focus Guard (3D head pose, phone detection, away detection, Web Worker offload, CPU fallback).
- Posture Guard (45s threshold), Drowsiness detection, Hand Gesture controls, Focus Quality % scoring, and dedicated 15s Phone Warning with multi-signal gaze fusion.
- Spaced-repetition board, Plan Kanban board, Quick Review modal, Command Palette (`Ctrl+K`), Mini Floating Clock, Weekly Review Report, Daily Review Cap, and JSON/CSV backup & bulk import.

## LockIn Đợt 1 — Phases 0–4 (Completed & Verified 2026-12-01)
- **Phase 0 (LockIn Rebrand, Startup Controls & Zero-Data-Loss Packaging):** Rebranded user-facing app & installers to **LockIn** while preserving `appId: com.ntung.ontap` and `ontap:v2` storage; added `getStartupStatus()`, `--minimized` tray launch, and unified `setTitleBarTheme`.
- **Phase 1 (Strict In-Month Calendar):** Pure Monday-first `1..daysInMonth` calendar grid with `4 | 5 | 6` dynamic rows and zero spillover dates.
- **Phase 2 & 3 (Theme Engine & Global Background Studio):** `light | dark | auto` theme engine + `<GlobalBackground />` + `<AppearanceStudio />` (`original`, `solid`, `gradient`, `image`, `video`, `cover`/`stretch`, IndexedDB & `/__lockin_media/` HTTP `206` streaming).
- **Phase 4 (Adaptive Glass Material Studio & Visual Hardening):** 5 glass presets + `custom` sliders, single-level column backdrop blur, readability floor, and FocusRoom frosted backing card.

## LockIn Đợt 2 — Luminous Glass & Phases 6–7 (Completed & Verified 2026-12-01)
- **Luminous Glass Upgrade:** Added `--glass-saturate` (`1.48` Frosted, `1.72` Crystal), 135° specular `--glass-sheen`, and `--glass-highlight-soft` multi-edge inset highlights while keeping fresh `original` defaults untouched.
- **Phase 6 (Focus Guard 2.0, Study Profiles & Mandatory Paper-Study Protection):** Added 5 Study Profiles (`mixed`, `digital`, `paper`, `video_lecture`, `custom`), 6 independent rule toggles (`phone`/`away`/`lookingAway` ON; `headDown`/`drowsiness`/`posture` OFF opt-in), one-time `focusGuardVersion: 2` migration, and hard head-down paper/book protection (`test-focus-guard-v2.mjs` 8/8).
- **Phase 7 (15-Tier LockIn Rank System):** Added canonical lifetime focus progression (`Rookie` `0h` → `Zenith` `10,000h`), 15 original `useId()`-scoped SVG emblems, 6 milestones, TitleBar rank pill + NavRail `Rank` route, and full-viewport deferred `<RankUpOverlay />` (`test-rank.mjs` 6/6).

## LockIn Đợt 3 — Phases 5, 8, 9 & Final v1.0.0 Release (Completed & Verified 2026-12-01)
- **Phase 5 (100% Offline Procedural Ambient Studio — `src/lib/ambient.ts`, `src/components/AmbientStudio.tsx`):**
  - Expanded Web Audio engine to `12` distinct procedural sound layers across `4` categories (`rain`, `nature`, `cozy`, `focus`) and `9` curated multi-layer presets (`rainy_night`, `deep_focus`, `cozy_cafe`, `forest_escape`, `midnight_coding`, `quiet_library`, `ocean_retreat`, `stormy_evening`, `zen_mode`) with shared `DynamicsCompressorNode` anti-clipping limiter, voice ducking, custom saved mixes, Focus session continuity (`startWithFocus`, `pauseDuringBreaks`, `continueAfterFocus`, `autoRestoreOnLaunch: false`), and zero audio file upload complexity (`test-ambient-studio.mjs` 5/5).
- **Phase 8 (Study Scenes — `src/lib/study-scenes.ts`, `src/components/StudyScenesPanel.tsx`):**
  - Implemented `6` curated offline built-in scenes (`rainy_night`, `morning_cafe`, `forest_retreat`, `midnight_coding`, `deep_work`, `minimal_workspace`), custom scene CRUD (save current, rename, duplicate, delete), 1-click Restore Previous (`previousSceneSnapshot`), reference-safe media cleanup (`collectReferencedMediaKeys`), and a strict privacy invariant guaranteeing scenes never enable the camera or flip Focus Guard toggles (`test-study-scenes.mjs` 6/6).
- **Phase 9 (Performance Profiles, Bundle Splitting & Final Release Polish — `src/lib/performance.ts`, `vite.config.ts`, `electron/main.cjs`, `docs/*`, `README.md`):**
  - Added `3` Performance Profiles synced to `:root[data-perf]`: `ultra` (Default, `40px` max blur), `balanced` (`24px` max blur), and `battery_saver` (`12px` max blur cap, `--glass-sheen: none`, video wallpaper paused, decorative rank/dial motion disabled), while honoring OS `prefers-reduced-motion` automatically without a redundant manual toggle.
  - Added `'rank'` to Electron `VALID_NAV_VIEWS`, split `motion` into its own chunk (`index.js` reduced from `838.60 kB` to `710.92 kB`), hardened `.ambient-*` dark-token contrast inside live FocusRoom (`data-scene="running|paused|break"`), completed full release documentation (`README.md`, `ASSET_LICENSES.md`, `PERFORMANCE_REPORT.md`, `RELEASE_CHECKLIST.md`, `KNOWN_ISSUES.md`), and built final NSIS + Portable Windows executables.
