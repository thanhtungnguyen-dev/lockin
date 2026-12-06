# LockIn — Architecture & Product Decisions

## 1. Preserve Internal Storage & App IDs Across Rebrand
- **Decision:** Keep `"appId": "com.ntung.ontap"` in `package.json` and `STORAGE_KEY = 'ontap:v2'` (plus `LEGACY_STORAGE_KEY = 'spaced-board:v1'`) in `src/store.ts`, while updating all user-facing names, shortcuts, installers, and backup exports to **LockIn**.
- **Rationale:** Guarantees 100% zero-reset upgrade continuity for existing Electron `userData` directories and `localStorage` state, while `src/lib/backup.ts` exports `app: 'lockin'` and imports both `lockin` and legacy `OnTap`/`ontap` backups.

## 2. Background Fit Default & Toggle
- **Decision:** Default custom image/video backgrounds to `fit: 'cover'` and expose a 1-click toggle to `fit: 'stretch'` paired with aspect-distortion quality hints (`evaluateMediaQuality()`).
- **Rationale:** Preserves framing across arbitrary monitor ratios by default while letting users opt into full-frame stretch when desired.

## 3. Reference-Safe Custom Media Storage Without `localStorage` Base64
- **Decision:** Store uploaded background images/videos in Electron `userData/media` (served via `/__lockin_media/` with HTTP `200` and `206` Range support) or IndexedDB (`lockin-media-v1`) on Web, and guard deletions with `collectReferencedMediaKeys()` across active background, recent list, saved Study Scenes, and `previousSceneSnapshot`.
- **Rationale:** Prevents `localStorage` quota exhaustion and ensures custom wallpapers referenced by saved Study Scenes are never orphaned when removed from the Recent list.

## 4. Glass Readability Protection & Single-Level Luminous Glass
- **Decision:** Keep `readabilityProtection: true` by default and apply `backdrop-filter: blur(var(--glass-blur)) saturate(var(--glass-saturate))`, 135° `--glass-sheen`, and multi-edge specular highlights strictly to single-level outer panels while inner cards use `--glass-surface-strong` with zero nested `backdrop-filter`.
- **Rationale:** Achieves crisp, luminous glass over wallpapers without GPU overdraw or blurred card text, while leaving fresh installs on clean `original` defaults.

## 5. Focus Guard 2.0 Safe Defaults, Study Profiles & Mandatory Paper-Study Protection
- **Decision:** Default `phone`, `away`, and `lookingAway` ON while keeping `headDown`, `drowsiness`, and `posture` OFF (opt-in), backed by 5 Study Profiles (`mixed`, `digital`, `paper`, `video_lecture`, `custom`), one-time `focusGuardVersion: 2` migration, and a hard rule that `headDownMonitoringEnabled === false` blocks all downward-pitch/downward-gaze/seated-head-dip penalties.
- **Rationale:** Protects students reading books or writing notes on paper from false-positive distraction alerts.

## 6. Honest, Non-Punitive 15-Tier LockIn Rank System
- **Decision:** Derive rank strictly from `computeCanonicalLifetimeFocusSec(state.focus.daily)` across 15 tiers (`Rookie` `0h` → `Zenith` `10,000h`) with zero rank decay, zero camera/quality penalties, silent initial seeding of `celebratedRanks`, and deferred `<RankUpOverlay />` outside active Focus blocks.
- **Rationale:** Rewards cumulative deep work honestly without interrupting active study sessions.

## 7. Pure Offline Procedural Web Audio Ambient Studio (No Audio File Upload)
- **Decision:** Implement the 12-layer Ambient Sound Studio and 9 presets exclusively via procedural Web Audio synthesis (`src/lib/ambient.ts`) routed through a shared `DynamicsCompressorNode` limiter and voice-ducking bus, omitting local audio file upload/import, and defaulting `autoRestoreOnLaunch: false` so app launches stay silent unless opted in.
- **Rationale:** Eliminates copyright risk, storage bloat, and file-management clutter while delivering instant, zero-seam, multi-layer offline soundscapes.

## 8. Privacy-Safe Study Scenes & Hardware-Aware Performance Profiles
- **Decision:** Bundle visual/audio workspace presets into 1-click Study Scenes (with `previousSceneSnapshot` undo) under a hard invariant that scenes never enable the camera or alter Focus Guard rule flags. Default Performance Profile to **`ultra`** (`40px` max blur), alongside `balanced` (`24px`) and `battery_saver` (`12px` blur cap, no glass sheen, paused video wallpaper, minimal aura motion), while honoring OS `prefers-reduced-motion` automatically without a redundant manual toggle.
- **Rationale:** Gives desktop users full visual fidelity out of the box, 1-click laptop battery savings when unplugged, and strict respect for both camera privacy and OS accessibility preferences.

## 9. Daily leaderboard with built-in rivals (on); real friends in v1.1
- **Decision:** The daily leaderboard and its "rank slam" are on (`FEATURES.friendsLeaderboard = true`). In the rank slam, your card pops out in 3D and everyone's minutes count up. Then the card slams into its new place, the rows you passed get knocked, and a shockwave runs along the row. Reaching the podium adds a prism skin and confetti. Beating #1 adds a gold "Final Boss down" moment. Until accounts exist, the board is you plus 10 built-in rivals with joke names, presented as rivals, not friends. The board counts today's focus only and starts over at midnight. Rivals grow with your focus today but stop at fixed ceilings 10 minutes apart: #10 at 1h, #5 at 1h50, and #1 "Final Boss - Trùm Cuối" at 2h30. The Rank view has a third tab, "Bảng xếp hạng ngày".
- **Rationale:** An empty board gives no pull. With rivals and an honest "minutes to pass" figure (based on the rival's cap, not their moving number), every session past the first hour moves you up. The board resets every day. Fake *friends* would be dishonest, but named rivals are not. v1.1 swaps them for real friends through `FriendsSource`: `docs/v1.1-friends-leaderboard.md`.

