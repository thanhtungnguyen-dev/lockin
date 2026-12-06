# LockIn — Asset & Dependency Licenses

LockIn is engineered to operate **100% offline** with zero copyrighted third-party ambient audio tracks or unattributed external media.

## 1. Ambient Audio Studio (`src/lib/ambient.ts`)
- **Source:** 100% original, real-time procedural Web Audio API synthesis authored in-repository (`12` layers across `rain`, `nature`, `cozy`, and `focus` + `9` curated multi-layer presets).
- **Audio Files Bundled for Ambient:** **`0` external audio files** (generated dynamically in memory using Web Audio noise buffers, biquad filters, LFO modulators, and a shared `DynamicsCompressorNode` anti-clipping limiter).
- **License:** First-party project code (no third-party sound recording royalties or attribution restrictions).

## 2. Assistant Voice Clips (`public/`)
- **Base inventory:** `139` bundled `.mp3` clips (`4.50 MB` total) in Vietnamese (`vi`) and English (`en`), generated offline via `scripts/generate-voice.mjs` for study kickoff, gentle distraction nudges, posture/drowsiness reminders, and session completion praise.
- **Network Requirement:** `0` runtime network calls; played locally from packaged static assets.

The Final Edition adds eight locally rendered reward and reminder MP3s. Vietnamese uses the Piper VAIS1000 medium voice trained on the VAIS-1000 corpus (CC BY 4.0). English uses the Piper Lessac medium voice. Only the rendered clips ship in LockIn. Model cards: https://huggingface.co/rhasspy/piper-voices/blob/main/vi/vi_VN/vais1000/medium/MODEL_CARD and https://huggingface.co/rhasspy/piper-voices/blob/main/en/en_US/lessac/medium/MODEL_CARD.

## 3. On-Device Computer Vision Runtime & Models (`public/`)
- **Package:** `@mediapipe/tasks-vision` (`^1.2.3`) — **Apache License 2.0** (Google LLC).
- **Bundled Files (`public/`):**
  - `2` WebAssembly binaries (`.wasm`, `27.97 MB`)
  - `2` MediaPipe task bundles (`.task`, `11.57 MB` — FaceLandmarker & GestureRecognizer)
  - `1` TFLite object detector model (`.tflite`, `6.92 MB` — EfficientDet-Lite0 for phone/person detection)
  - `2` worker loader scripts (`.js`, `0.64 MB`)
- **Privacy Guarantee:** Executed strictly inside a local Web Worker (`src/workers/vision.worker.ts`). Camera frames are processed in volatile memory and never recorded, persisted, or transmitted.

## 4. Typography, Icons & Vector Artwork
- **Font:** `@fontsource/be-vietnam-pro` (`^5.3.0`) — **SIL Open Font License 1.1** (`24` WOFF/WOFF2 font files bundled offline in `dist/assets/`).
- **UI Icons:** `lucide-react` (`^1.80.0`) — **ISC License**.
- **Brand & 15 Rank Emblems:** `100%` original inline SVG vector artwork authored in-repository (`src/components/AppLogo.tsx`, `src/components/RankBadge.tsx` with `15` unique geometric emblems from `Rookie` to `Zenith`, `build/icon.png`, and `2` `.svg` assets in `public/`, `0.01 MB`).

## 5. Core Open-Source Runtime Libraries (`package.json`)
| Package | Version | License |
| --- | --- | --- |
| `react` / `react-dom` | `^19.3.1` | MIT |
| `electron` | `^45.5.0` | MIT |
| `motion` | `^14.14.0` | MIT |
| `@dnd-kit/core`, `sortable`, `utilities` | `^6.3.1` / `^10.0.0` / `^3.2.2` | MIT |
| `canvas-confetti` | `^1.9.4` | ISC |
| `@mediapipe/tasks-vision` | `^1.2.3` | Apache-2.0 |
| `@fontsource/be-vietnam-pro` | `^5.3.0` | OFL-1.1 |
| `lucide-react` | `^1.80.0` | ISC |
