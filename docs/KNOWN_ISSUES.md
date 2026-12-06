# LockIn — Known Issues & Hardware Verification Notes

## 1. Hardware-Gated Checks (`[MANUAL HARDWARE CHECK]`)
Automated Playwright E2E, Node unit suites (`206/206`), `design_audit.py` (`100.0/100` across **all** files in `src/`), and isolated Electron desktop smoke tests pass completely, while the following physical environment behaviors inherently require human/hardware verification on target machines:
- **`[MANUAL HARDWARE CHECK]` Windows Reboot Login Auto-Start (`--minimized`):** `app.setLoginItemSettings` and `getStartupStatus()` IPC were verified in Electron, and `electron/main.cjs` honors `--minimized` to boot silently to the system tray. Actual Windows session sign-out/reboot startup registration applies only to the installed `LockIn Setup 1.0.0.exe` binary on a physical Windows login cycle.
- **`[MANUAL HARDWARE CHECK]` Real Webcam Lighting & Desk Geometry Variance:** Focus Guard 2.0 head-pose, gaze-fusion phone detection, and mandatory head-down paper-study protection are verified across `37` deterministic unit scenarios (`test-focus-guard.mjs` + `test-focus-guard-v2.mjs`). Extreme backlighting, IR-only webcams, or ultra-wide side-mounted cameras should be spot-checked on physical hardware.
- **`[MANUAL HARDWARE CHECK]` Physical Speaker / Headphone Perceptual Balance:** The 12-layer procedural Web Audio synthesizer (`src/lib/ambient.ts`) includes a shared `DynamicsCompressorNode` limiter and smooth `setTargetAtTime` gain ramps, but perceived warmth of low-frequency `brown` noise and `thunder` rumble varies across laptop speakers vs. studio headphones.

## 2. Unsigned Windows Executables (SmartScreen Notice)
- Both `LockIn Setup 1.0.0.exe` and `LockIn-Portable-1.0.0.exe` are built with `CSC_IDENTITY_AUTO_DISCOVERY=false` (no commercial EV/OV Authenticode certificate configured). On first launch on a new Windows PC, Windows Defender SmartScreen may display an *"Unknown publisher"* prompt (`More info` → `Run anyway`).
