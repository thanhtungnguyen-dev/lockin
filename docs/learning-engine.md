# Learning Tab — StatQuest V5 Adaptive Engine Integration

LockIn integrates StatQuest V5 (`821f1a515af2451a8759ad365d7dd398ed1e3936`) as one additive, non-intrusive **`Học tập` (`Learning`)** tab alongside existing Board (Plan & Memory), Calendar, Focus Room, Rank, and Settings views.

## Streamlined Scope (Zero Parser Bloat)

- **Manual & Text-First**: Goals capture subject title, target outcome, learner level (`beginner` / `intermediate` / `advanced`), daily target minutes, optional target date, newline-separated topics, optional pasted plain study notes, and optional 1-click prefill from an unlinked open `PlanItem`.
- **No PDF / DOCX / OCR Dependencies**: No `pdfjs-dist`, `mammoth`, or `tesseract.js` packages are installed or loaded in LockIn.

## Boundary & Single-Authority Invariants

1. **Isolated 14-File Domain Engine (`src/domain/learning/`)**:
   - Pure TypeScript ES2023 modules with zero DOM, React, storage, camera, or network globals (`npx tsc -p tsconfig.learning-engine.json`).
   - Files: `portable-learning.ts`, `lockin-context.ts`, `adaptive-learning.ts`, `mission-generator.ts`, `progress.ts`, `study-records.ts`, `study-calendar.ts`, `mission-checklist.ts`, `learning-map.ts`, `credited-study-focus.ts`, `practical-recovery.ts`, `study-activity.ts`, `study-personalization.ts`, `types.ts`.
2. **Atomic Host Reducer Bridge (`src/lib/learning-host.ts` + `src/store.ts`)**:
   - Default route remains `'board'`; fresh profiles start completely empty (zero demo data).
   - `focus.daily` and LockIn's 15-tier Rank remain the sole authority for Focus time and progression. Learning never starts Focus Guard camera monitoring or derives mastery from camera quality.
   - `LEARNING_CREATE_PLAN_LINK` atomically adds the mission's `PlanItem` (via `lockInPlanDraft`) and persists `{ planItemId, goalId, missionId }` in `state.learning.planLinks` in one reducer transition.
   - Moving a linked `PlanItem` to `done` (`PLAN_MOVE`) never auto-completes a Learning mission; `PLAN_DELETE` and `LEARNING_DELETE_GOAL` automatically prune dangling `planLinks`.
   - Legacy `ontap:v2` data and backup envelopes hydrate cleanly via `normalizeLearningState`.

## Verification Gates

- `npx tsc -p tsconfig.learning-engine.json` — isolated non-DOM domain check
- `npm test` — runs all 17 suites including `scripts/test-learning-engine.mjs` and `scripts/test-learning-host.mjs`
- `npm run build` — full `tsc -b` + production Vite build (`LearningView` chunk ~24.8 kB raw / ~6.0 kB gzip)
- `npx oxlint src electron --quiet` — 0 lint errors
- `python .../design_audit.py --file src` — `100.0/100` static craft across `src/`
