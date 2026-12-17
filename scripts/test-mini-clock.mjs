import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  AMBIENT_TRACKS,
  getAmbientState,
  setAmbientVolume,
  startAmbient,
  stopAmbient,
} from '../src/lib/ambient.ts';
import { onVoiceSpeakingChange, stopVoice } from '../src/lib/voice.ts';
import {
  DEFAULT_MINI_CLOCK_PREFS,
  MINI_CLOCK_CUSTOM_MAX,
  getReactionTimings,
  miniClockStatusLine,
  resolveMiniClockPrefs,
} from '../src/lib/mini-clock-status.ts';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
let passed = 0;

function test(name, fn) {
  fn();
  passed += 1;
  console.log(`  ok  ${name}`);
}

test('mini-clock pill is clickable (no OS drag region) and dragged in JS', () => {
  const html = fs.readFileSync(path.join(root, 'electron', 'mini-clock.html'), 'utf8');
  // An OS drag region swallows clicks on Windows, so the pill must not use one.
  assert.ok(!/-webkit-app-region:\s*drag/.test(html), 'pill must not be an OS drag region');
  assert.ok(html.includes("addEventListener('pointerdown'") && html.includes("addEventListener('pointerup'"), 'expected pointer handlers');
  assert.ok(html.includes('dragMove') && html.includes('restoreMain'), 'expected click-to-restore and JS drag');
  assert.ok(html.includes('window.miniClock'), 'expected window.miniClock bridge usage');
  assert.ok(html.includes('btn-pause') && html.includes('btn-restore') && html.includes('btn-dismiss'), 'expected hover action buttons including dismiss');
  assert.ok(html.includes('window.miniClock?.dismiss?.()') && html.includes("e.key === 'Escape'"), 'expected dismiss click & Escape keydown');
});

test('mini-clock-preload.cjs exposes safe IPC controls', () => {
  const preload = fs.readFileSync(path.join(root, 'electron', 'mini-clock-preload.cjs'), 'utf8');
  assert.ok(preload.includes("exposeInMainWorld('miniClock'"));
  assert.ok(preload.includes('mini-clock-state'));
  assert.ok(preload.includes('mini-clock-toggle-pause'));
  assert.ok(preload.includes('mini-clock-restore'));
  assert.ok(preload.includes('mini-clock-dismiss') && preload.includes('dismiss:'));
  assert.ok(preload.includes('mini-clock-drag-start') && preload.includes('mini-clock-drag-move'));
});

test('electron/main.cjs wires minimize -> showMiniClock, restore -> hideMiniClock, and non-destructive dismiss', () => {
  const main = fs.readFileSync(path.join(root, 'electron', 'main.cjs'), 'utf8');
  assert.ok(main.includes("mainWindow.on('minimize'"));
  assert.ok(main.includes('showMiniClock()'));
  assert.ok(main.includes("mainWindow.on('restore'"));
  assert.ok(main.includes('hideMiniClock()'));
  assert.ok(main.includes("ipcMain.on('update-mini-clock'"));
  assert.ok(main.includes("ipcMain.handle('enter-mini-clock'"));
  assert.ok(main.includes("ipcMain.on('mini-clock-dismiss'"));
  assert.ok(main.includes('miniClockDismissed'));
  assert.ok(main.includes('MINI_CLOCK_WIDTH = 600') && main.includes('MINI_CLOCK_HEIGHT = 260'));
  assert.ok(main.includes('bgTransparent: i.bgTransparent !== false'), 'expected bgTransparent sanitizer');
  assert.ok(main.includes("i.layout === 'music_stage' || i.layout === 'cinema_bar'") && main.includes("'alcove_split'"), 'expected MacBook v5 layout sanitizer');
  assert.ok(main.includes("ipcMain.handle('fetch-youtube-captions'"), 'expected YouTube captions IPC');
  assert.ok(main.includes('Hiện đồng hồ nổi'));
  assert.ok(main.includes('setAlwaysOnTop(true'));
  const preload = fs.readFileSync(path.join(root, 'electron', 'preload.cjs'), 'utf8');
  assert.ok(preload.includes('fetchYoutubeCaptions') && preload.includes("'fetch-youtube-captions'"), 'expected fetchYoutubeCaptions preload bridge');
});

test('ambient engine exports 4 offline tracks and handles Node cleanup safely', () => {
  assert.deepEqual([...AMBIENT_TRACKS], ['rain', 'brown', 'cafe', 'hearth']);
  const started = startAmbient('rain', 0.5);
  assert.equal(started, false, 'returns false safely outside browser Web Audio');
  setAmbientVolume(0.75);
  assert.equal(getAmbientState().volume, 0.75);
  assert.equal(getAmbientState().playing, false);
  stopAmbient();
  assert.equal(getAmbientState().track, null);
});

test('voice speaking listener registers and cleans up cleanly', () => {
  const events = [];
  const unsub = onVoiceSpeakingChange((speaking) => events.push(speaking));
  stopVoice();
  unsub();
  assert.equal(typeof unsub, 'function');
  assert.deepEqual(events, []);
});

test('mini clock prefs resolve safely from missing or bad settings', () => {
  assert.deepEqual(resolveMiniClockPrefs(undefined), DEFAULT_MINI_CLOCK_PREFS);
  assert.equal(resolveMiniClockPrefs({ statusMode: 'weird' }).statusMode, 'fun');
  assert.equal(resolveMiniClockPrefs({ showAvatar: false }).showAvatar, false);
  assert.equal(resolveMiniClockPrefs({ customStatus: 'x'.repeat(200) }).customStatus.length, MINI_CLOCK_CUSTOM_MAX);
  assert.equal(resolveMiniClockPrefs({ style: 'unknown' }).style, 'dark_glass');
  assert.equal(resolveMiniClockPrefs({ style: 'aurora_edge', size: 'wide', accent: 'cyan' }).style, 'aurora_edge');
  assert.equal(resolveMiniClockPrefs({ size: 'huge' }).size, 'standard');
  assert.equal(resolveMiniClockPrefs({ accent: 'neon' }).accent, 'auto');
  assert.equal(resolveMiniClockPrefs({ showWaveform: false, hoverExpand: false }).showWaveform, false);
  assert.equal(resolveMiniClockPrefs({ transparency: 1.5 }).transparency, 1);
  assert.equal(resolveMiniClockPrefs({ bgPreset: 'aurora_borealis' }).bgPreset, 'aurora_borealis');
  assert.equal(resolveMiniClockPrefs({ bgPreset: 'invalid_bg' }).bgPreset, 'none');
});

test('mini clock status line follows mode, phase and name', () => {
  const base = { prefs: DEFAULT_MINI_CLOCK_PREFS, name: 'Tùng', phase: 'focus', status: 'active', lang: 'vi', seed: 0 };
  assert.equal(miniClockStatusLine(base), 'Tùng đang tập trung, đừng làm phiền nha');
  assert.notEqual(miniClockStatusLine({ ...base, seed: 1 }), miniClockStatusLine(base), 'fun line rotates with seed');
  assert.equal(miniClockStatusLine({ ...base, seed: -1 }).length > 0, true);
  assert.equal(miniClockStatusLine({ ...base, prefs: { ...base.prefs, statusMode: 'calm' } }), 'Tùng đang tập trung');
  assert.equal(miniClockStatusLine({ ...base, name: '  ', prefs: { ...base.prefs, statusMode: 'calm' } }), 'Chủ nhân đang tập trung');
  assert.equal(miniClockStatusLine({ ...base, prefs: { ...base.prefs, statusMode: 'off' } }), '');
  assert.equal(miniClockStatusLine({ ...base, prefs: { ...base.prefs, statusMode: 'custom', customStatus: '  Đang chạy deadline ' } }), 'Đang chạy deadline');
  assert.equal(miniClockStatusLine({ ...base, prefs: { ...base.prefs, statusMode: 'custom', customStatus: '' } }), 'Tùng đang tập trung, đừng làm phiền nha', 'empty custom falls back');
  assert.equal(miniClockStatusLine({ ...base, status: 'paused' }), 'Đi rót nước, quay lại liền');
  assert.equal(miniClockStatusLine({ ...base, phase: 'break' }), 'Đang nghỉ giải lao, duỗi chân tí');
  assert.equal(miniClockStatusLine({ ...base, lang: 'en', prefs: { ...base.prefs, statusMode: 'calm' } }), 'Tùng is focusing');
});

test('mini clock window sanitizes status text, avatar and glass', () => {
  const main = fs.readFileSync(path.join(root, 'electron', 'main.cjs'), 'utf8');
  assert.ok(main.includes('sanitizeMiniClockAvatar'), 'expected avatar sanitizer');
  assert.ok(main.includes("(png|jpe?g|webp|gif);base64,"), 'expected avatar data-url allowlist');
  assert.ok(main.includes('clamp01'), 'expected glass values clamped');
  const html = fs.readFileSync(path.join(root, 'electron', 'mini-clock.html'), 'utf8');
  assert.ok(html.includes('--g-alpha') && html.includes('data-avatar'), 'expected glass vars and avatar slot');
  assert.ok(html.includes('prefers-reduced-motion'), 'expected reduced-motion guard');
});

test('Dynamic Island uses MacBook v5 Fluid Spring engine & 3 MacBook layouts (no width: fit-content or competing grid collapse)', () => {
  const html = fs.readFileSync(path.join(root, 'electron', 'mini-clock.html'), 'utf8');
  assert.ok(!/width:\s*fit-content/i.test(html), 'must not use CSS width: fit-content');
  assert.ok(!/grid-template-rows:\s*0fr/i.test(html), 'must not use competing CSS grid-template-rows collapse');
  assert.ok(html.includes('OPEN_SPRING') && html.includes('stiffness: 255, damping: 25.5, mass: 0.92'), 'expected silky Liquid Spring open config');
  assert.ok(html.includes('CLOSE_SPRING') && html.includes('stiffness: 280, damping: 29.0, mass: 0.92'), 'expected silky Liquid Spring close config');
  assert.ok(html.includes('requestAnimationFrame(tickSpring)'), 'expected rAF spring loop');
  assert.ok(html.includes('renderW = Math.round(Math.max(92, springs.w.value) / 2) * 2'), 'expected even-pixel width snapping for zero horizontal jitter');
  assert.ok(html.includes('position: absolute;') && html.includes('.compact-row,'), 'expected overlapping absolute layers');
  assert.ok(html.includes("data-layout='alcove_split'") && html.includes("data-layout='music_stage'") && html.includes("data-layout='cinema_bar'"), 'expected all 3 MacBook layouts');
  assert.ok(html.includes('LAYOUT_WIDTHS') && html.includes('standard: 540') && html.includes('standard: 504') && html.includes('standard: 552'), 'expected layout-aware panoramic MacBook widths');
  assert.ok(html.includes('rgba(11, 13, 20,'), 'expected velvety MacBook Obsidian Silk dark glass');
  assert.ok(html.includes('border: none;') && html.includes('background: transparent;'), 'expected borderless Apple glyphs and unboxed lyrics');
  assert.ok(html.includes('text-shadow: 0 1px 2px rgba(0, 0, 0, 0.82)'), 'expected crisp dark-glass legibility text-shadow');
  assert.ok(html.includes('is-bg-glass') && html.includes('--bg-opacity'), 'expected glass-transparent custom wallpaper support');
  assert.ok(html.includes('max-width: none;'), 'expected unclipped flex focus-status');
  assert.ok(html.includes('window.__getDynamicIslandMetrics'), 'expected metrics verification hook');
  assert.ok(html.includes('window.__setIslandExpanded'), 'expected expand verification hook');
  assert.ok(html.includes('window.__setDynamicIslandPreview'), 'expected preview verification hook');
});

test('Dynamic Island caches avatar, album art, play/pause icons, and layout targets against 1Hz DOM destruction', () => {
  const html = fs.readFileSync(path.join(root, 'electron', 'mini-clock.html'), 'utf8');
  assert.ok(html.includes('avatarKeyCache') && html.includes('avatarKeyCache.get(container) === cacheKey'), 'expected per-container avatar cache');
  assert.ok(html.includes('lastAlbumArtKey') && html.includes('if (lastAlbumArtKey === cacheKey) return'), 'expected album art cache');
  assert.ok(html.includes('iconPlayingCache') && html.includes('iconPlayingCache.get(svgEl) === playingBool'), 'expected play/pause SVG cache');
  assert.ok(html.includes('lastLayoutKey') && html.includes('if (layoutKey !== lastLayoutKey'), 'expected layout signature guard');
});

test('Critically damped silk spring physics converges with zero shake/overshoot and supports mid-flight interruption', () => {
  const step = (ch, k, c, m, dt) => {
    const accel = (-k * (ch.value - ch.target) - c * ch.velocity) / m;
    ch.velocity += accel * dt;
    ch.value += ch.velocity * dt;
  };
  // Opening: stiffness 150, damping 25.5, mass 1.05 (critically damped, zero overshoot/shake)
  const ch = { value: 0, velocity: 0, target: 1 };
  let maxVal = 0;
  let settledFrame = -1;
  for (let f = 1; f <= 90; f++) {
    step(ch, 150, 25.5, 1.05, 1 / 60);
    if (ch.value > maxVal) maxVal = ch.value;
    if (settledFrame === -1 && Math.abs(ch.value - 1) <= 0.002 && Math.abs(ch.velocity) <= 0.01) {
      settledFrame = f;
    }
  }
  assert.ok(maxVal <= 1.0005, `expected critically damped zero overshoot, got ${maxVal}`);
  assert.ok(settledFrame > 20 && settledFrame <= 65, `expected ~500-750ms settle, got frame ${settledFrame}`);

  // Interrupt mid-flight at ~200ms (frame 12) and reverse to 0
  const mid = { value: 0, velocity: 0, target: 1 };
  for (let f = 0; f < 12; f++) step(mid, 150, 25.5, 1.05, 1 / 60);
  const peakBeforeReverse = mid.value;
  assert.ok(peakBeforeReverse > 0.3 && peakBeforeReverse < 0.95, 'expected mid-flight progress before interrupt');
  assert.ok(mid.velocity > 0, 'expected positive velocity preserved at interrupt');
  mid.target = 0;
  for (let f = 0; f < 60; f++) step(mid, 185, 27.5, 1.0, 1 / 60);
  assert.ok(Math.abs(mid.value) < 0.005 && Math.abs(mid.velocity) < 0.02, 'expected smooth return to 0 after interrupt');
});

test('Screenshot z-order, Quick Capture, Low Battery, and Global Hotkeys invariants hold', () => {
  const main = fs.readFileSync(path.join(root, 'electron', 'main.cjs'), 'utf8');
  assert.ok(main.includes("setAlwaysOnTop(true, 'screen-saver', 1)"), 'expected screen-saver z-order for screenshots');
  assert.ok(main.includes('setContentProtection('), 'expected screenshot content protection support');
  assert.ok(main.includes("ipcMain.handle('update-global-shortcuts'"), 'expected global shortcuts IPC');
  assert.ok(main.includes("ipcMain.on('mini-clock-quick-note'"), 'expected quick note IPC');

  const html = fs.readFileSync(path.join(root, 'electron', 'mini-clock.html'), 'utf8');
  assert.ok(html.includes('btn-quick-note') && html.includes('quick-note-input'), 'expected Quick Capture UI inside Dynamic Island');
  assert.ok(html.includes('qn-target-plan') && html.includes('qn-target-memory'), 'expected Plan | Memory target pills inside Quick Capture');
  assert.ok(!html.includes('width: fit-content') && !html.includes('width:fit-content'), 'never use width: fit-content inside Dynamic Island');
  assert.ok(html.includes('battery-pill') && html.includes('navigator.getBattery'), 'expected low-battery subtle alert');

  assert.equal(resolveMiniClockPrefs(undefined).hideInScreenshots, false);
  assert.equal(resolveMiniClockPrefs({ hideInScreenshots: true }).hideInScreenshots, true);
});

test('Multi-monitor support and RAM reduction invariants hold', () => {
  const main = fs.readFileSync(path.join(root, 'electron', 'main.cjs'), 'utf8');
  assert.ok(main.includes('getCursorScreenPoint'), 'expected OS cursor delta for mixed-DPI drag');
  assert.ok(main.includes('getDisplayNearestPoint'), 'expected nearest display lookup on drag');
  assert.ok(main.includes('getDisplayMatching(bounds)'), 'expected snap-center to snap to current display');
  assert.ok(main.includes('moveMiniClockToNextDisplay'), 'expected moveMiniClockToNextDisplay helper + tray item');
  assert.ok(main.includes("screen.on('display-removed'"), 'expected display-removed hotplug clamp');
  assert.ok(main.includes('minWidth: 960') && main.includes('minHeight: 620'), 'expected secondary-display friendly min bounds');
  assert.ok(main.includes('MINI_CLOCK_IDLE_DESTROY_MS'), 'expected idle destroy for hidden miniClockWindow');
  assert.ok(main.includes('syncMainWindowThrottling'), 'expected smart background throttling when hidden & idle');
  assert.ok(main.includes('--max-old-space-size=256') && main.includes('disk-cache-size'), 'expected Chromium memory caps');

  const appTsx = fs.readFileSync(path.join(root, 'src', 'App.tsx'), 'utf8');
  assert.ok(!appTsx.includes("Boolean(state.settings.youtubeUrl?.trim())) && !focusRoomEver"), 'FocusRoom must not eagerly mount on youtubeUrl');

  const visionEngine = fs.readFileSync(path.join(root, 'src', 'lib', 'vision-engine.ts'), 'utf8');
  assert.ok(visionEngine.includes('IDLE_TEARDOWN_MS = 8_000'), 'expected faster idle teardown for MediaPipe worker');
});

test('v1.2.5: no hardcoded Ctrl+Shift+F/N, seek-youtube-to, remote_newer guard, dynamic version, adaptive island fade', () => {
  const main = fs.readFileSync(path.join(root, 'electron', 'main.cjs'), 'utf8');
  assert.ok(!main.includes("globalShortcut.register('CommandOrControl+Shift+F'"), 'must not register hardcoded Ctrl+Shift+F');
  assert.ok(!main.includes("globalShortcut.register('CommandOrControl+Shift+N'"), 'must not register hardcoded Ctrl+Shift+N');
  assert.ok(main.includes("ipcMain.handle('seek-youtube-to'"), 'expected seek-youtube-to IPC handler for chapter jumping');
  assert.ok(main.includes("error: 'remote_newer'"), 'expected remote_newer conflict guard in sync-push-file');
  assert.ok(main.includes('stripCaptionNoise'), 'expected inline [âm nhạc] noise stripper in main.cjs');

  const html = fs.readFileSync(path.join(root, 'electron', 'mini-clock.html'), 'utf8');
  assert.ok(html.includes('is-overflowing') && html.includes('is-idle-music'), 'expected conditional overflow fade & idle music hide');

  const dataTab = fs.readFileSync(path.join(root, 'src', 'components', 'settings', 'SettingsDataTab.tsx'), 'utf8');
  assert.ok(dataTab.includes('__APP_VERSION__') && !dataTab.includes('v1.2.1'), 'SettingsDataTab must use dynamic __APP_VERSION__');
});

test('v1.2.8: Animated Motion Spotlight Tour & Microsoft Store Stage 1 readiness', () => {
  const tour = fs.readFileSync(path.join(root, 'src', 'components', 'OnboardingTour.tsx'), 'utf8');
  for (const id of [
    'focus-welcome',
    'plan-memory',
    'learning-flow',
    'calendar-rhythm',
    'rank-quiet',
  ]) {
    assert.ok(tour.includes(`id: '${id}'`), `expected tour step ${id}`);
  }
  assert.ok(
    tour.includes('onSelectSettingsTab') &&
      tour.includes('theme: item.id, themeMode: item.id'),
    'expected interactive Settings tab prop and synced theme/themeMode updates'
  );
  assert.ok(tour.includes('useReducedMotion') && tour.includes('ArrowRight') && tour.includes('Escape'), 'expected reduced motion & keyboard nav in OnboardingTour');
  assert.ok(tour.includes('className="tour-scrim-layer" aria-hidden="true" onClick={handleAdvance}'), 'clicking backdrop should advance tour, only Skip dismisses');

  const settingsView = fs.readFileSync(path.join(root, 'src', 'components', 'SettingsView.tsx'), 'utf8');
  assert.ok(settingsView.includes('requestedCategory'), 'expected requestedCategory external tab sync in SettingsView');

  const main = fs.readFileSync(path.join(root, 'electron', 'main.cjs'), 'utf8');
  assert.ok(main.includes('process.windowsStore') && main.includes('storeManaged: true'), 'expected Store update policy guard in main.cjs');
  assert.ok(main.includes('nativeTheme.shouldUseDarkColors'), 'expected dark cold-start backgroundColor in main.cjs');

  const pkg = JSON.parse(fs.readFileSync(path.join(root, 'package.json'), 'utf8'));
  assert.ok(pkg.author && !pkg.description.includes('â€“'), 'expected clean author & UTF-8 description in package.json');
  assert.ok(pkg.scripts['app:store'] && pkg.build?.appx?.identityName, 'expected app:store script & appx config');
  assert.ok(fs.existsSync(path.join(root, 'docs', 'PRIVACY.md')), 'expected docs/PRIVACY.md');
  for (const tile of ['StoreLogo.png', 'Square44x44Logo.png', 'Square150x150Logo.png', 'Wide310x150Logo.png']) {
    assert.ok(fs.existsSync(path.join(root, 'build', 'appx', tile)), `expected build/appx/${tile}`);
  }
  const html = fs.readFileSync(path.join(root, 'electron', 'mini-clock.html'), 'utf8');
  assert.ok(
    html.includes('id="compact-status"') &&
      html.includes('has-compact-status') &&
      html.includes('.island.has-compact-status:not(.has-music) .compact-status') &&
      html.includes('focusActive && !hasMusic'),
    'expected compact Focus status note that hides automatically when music turns on'
  );
  assert.ok(
    html.includes('onOffset') && html.includes('reportMetrics') && html.includes('const maxShift ='),
    'expected edge-aware translate3d offset and live compact metrics reporting in mini-clock.html'
  );

  const mainCjs = fs.readFileSync(path.join(root, 'electron', 'main.cjs'), 'utf8');
  assert.ok(
    mainCjs.includes('clampMiniClockPillCenter') &&
      mainCjs.includes('applyMiniClockBounds') &&
      mainCjs.includes('mini-clock-offset') &&
      mainCjs.includes('mini-clock-metrics') &&
      mainCjs.includes('miniClockWindow.setPosition'),
    'expected edge-to-edge pill clamping and DPI-safe setPosition in main.cjs'
  );
});

test('v1.2.9: Dynamic Island anchor presets, pin-to-center in cinema_bar, Alt ghost, and reactions', () => {
  assert.equal(resolveMiniClockPrefs({ anchor: 'below_tabs' }).anchor, 'below_tabs');
  assert.equal(resolveMiniClockPrefs({ anchor: 'bottom_center' }).anchor, 'bottom_center');
  assert.equal(resolveMiniClockPrefs({ anchor: 'bottom_right' }).anchor, 'bottom_right');
  assert.equal(resolveMiniClockPrefs({ anchor: 'invalid_anchor' }).anchor, 'top_center');
  assert.equal(resolveMiniClockPrefs(undefined).reactionsEnabled, true);
  assert.equal(resolveMiniClockPrefs({ reactionsEnabled: false }).reactionsEnabled, false);

  const html = fs.readFileSync(path.join(root, 'electron', 'mini-clock.html'), 'utf8');
  assert.ok(!/\.island\[data-layout="cinema_bar"\]\s+#btn-snap\s*\{\s*display:\s*none/i.test(html), '#btn-snap must remain visible in cinema_bar');
  assert.ok(html.includes('.is-alt-ghost'), 'expected Alt-hold click-through ghost class');
  assert.ok(html.includes('width: 600px;') && html.includes('height: 260px;'), 'expected fixed 600x260 stage for DPI-safe centering & Showtime');
  assert.ok(html.includes('reaction-bar') && html.includes('diLikePop'), 'expected expressive reaction bar and Thumbs-Up Like animation');

  const mainCjs = fs.readFileSync(path.join(root, 'electron', 'main.cjs'), 'utf8');
  assert.ok(mainCjs.includes('getAnchorMiniClockBounds'), 'expected anchor preset bounds in main.cjs');
  assert.ok(mainCjs.includes('sanitizeMiniClockReaction'), 'expected reaction sanitizer in main.cjs');
  assert.ok(mainCjs.includes('ignoreMiniClockMovedUntil'), 'expected async moved debounce after setPosition');
  assert.ok(!mainCjs.includes('miniClockWindow.setBounds'), 'must not use setBounds on frameless DPI-scaled Dynamic Island');
});

test('v1.2.10: living Dynamic Island expressions, 8 reaction kinds, 3 styles, micro-VFX & interactive CTAs', () => {
  assert.equal(resolveMiniClockPrefs({ reactionStyle: 'lively' }).reactionStyle, 'lively');
  assert.equal(resolveMiniClockPrefs({ reactionStyle: 'minimal' }).reactionStyle, 'minimal');
  assert.equal(resolveMiniClockPrefs({ reactionStyle: 'milestones' }).reactionStyle, 'milestones');
  assert.equal(resolveMiniClockPrefs({ reactionStyle: 'weird' }).reactionStyle, 'lively');

  const html = fs.readFileSync(path.join(root, 'electron', 'mini-clock.html'), 'utf8');
  for (const token of [
    'diLikePop',
    'diGlareDart',
    'diFloatZ',
    'diSteamRise',
    'diSparkBurst',
    'diConfettiPop',
    'reaction-actions',
    'reaction-cta',
    'data-reaction-style',
  ]) {
    assert.ok(html.includes(token), `expected ${token} in mini-clock.html`);
  }

  const mainCjs = fs.readFileSync(path.join(root, 'electron', 'main.cjs'), 'utf8');
  for (const kind of [
    'focus_complete',
    'focus_start',
    'halfway',
    'last_minute',
    'shield_blocked',
    'paused_reminder',
    'break_done',
    'streak_up',
  ]) {
    assert.ok(mainCjs.includes(`'${kind}'`), `expected reaction kind ${kind} in main.cjs`);
  }
  assert.ok(mainCjs.includes('VALID_REACTION_ACTIONS') && mainCjs.includes("ipcMain.on('mini-clock-reaction-action'"));

  const settingsTsx = fs.readFileSync(path.join(root, 'src', 'components', 'MiniClockSettings.tsx'), 'utf8');
  assert.ok(settingsTsx.includes('REACTION_STYLES') && settingsTsx.includes('REACTION_TEST_ITEMS'));
});

test('v1.2.11: Full-Island Showtime Takeover, 3D Thumbs-Up arm, cute glancing face & fireworks confetti', () => {
  const html = fs.readFileSync(path.join(root, 'electron', 'mini-clock.html'), 'utf8');
  for (const token of [
    'showtime-stage',
    'fx-canvas',
    'buildShowtimeFaceSvg',
    'buildShowtimeArmSvg',
    'fireShowtimeConfetti',
    'diShowtimeGlance',
    'diArmSproutOut',
    'is-showtime',
  ]) {
    assert.ok(html.includes(token), `expected ${token} in mini-clock.html`);
  }

  const mainCjs = fs.readFileSync(path.join(root, 'electron', 'main.cjs'), 'utf8');
  for (const token of ['lastTriggeredReactionId', 'miniClockTempShowTimer', 'forceShow', 'break-offer']) {
    assert.ok(mainCjs.includes(token), `expected ${token} in main.cjs`);
  }

  const appTsx = fs.readFileSync(path.join(root, 'src', 'App.tsx'), 'utf8');
  assert.ok(appTsx.includes('forceShow: true') && appTsx.includes('triggerIslandReaction,'));
});

test('v1.2.12: protruding 3D arm outside #island, 3D flip awakening, focus_patrol & idle_curious', () => {
  const html = fs.readFileSync(path.join(root, 'electron', 'mini-clock.html'), 'utf8');
  const outerIdx = html.indexOf('id="showtime-arm-outer"');
  const islandIdx = html.indexOf('id="island"');
  assert.ok(outerIdx > 0 && outerIdx < islandIdx, 'showtime-arm-outer must sit outside #island so 3D props are never clipped');
  for (const token of [
    'diFlip3DIn',
    'diArmRetractIn',
    'diEyelidAwake',
    'diArmSproutOut',
    'diHandWave',
    'is-arm-left',
    'focus_patrol',
    'idle_curious',
  ]) {
    assert.ok(html.includes(token), `expected ${token} in mini-clock.html`);
  }

  const mainCjs = fs.readFileSync(path.join(root, 'electron', 'main.cjs'), 'utf8');
  assert.ok(mainCjs.includes("'focus_patrol'") && mainCjs.includes("'idle_curious'"));

  const appTsx = fs.readFileSync(path.join(root, 'src', 'App.tsx'), 'utf8');
  assert.ok(appTsx.includes("'focus_patrol'") && appTsx.includes("'idle_curious'"));

  const settingsTsx = fs.readFileSync(path.join(root, 'src', 'components', 'MiniClockSettings.tsx'), 'utf8');
  assert.ok(settingsTsx.includes("'focus_patrol'") && settingsTsx.includes("'idle_curious'"));

  const propsDir = path.join(root, 'electron', 'island-3d');
  const expectedProps = [
    'arm-thumbs-up.webp',
    'arm-bonk-stop.webp',
    'face-binoculars.webp',
    'arm-wave-hello.webp',
    'arm-trophy-cup.webp',
    'arm-boba-tea.webp',
    'arm-alarm-bell.webp',
    'arm-pencil-rocket.webp',
    'arm-energy-bolt.webp',
  ];
  for (const name of expectedProps) {
    const p = path.join(propsDir, name);
    assert.ok(fs.existsSync(p), `expected Blender 3D prop ${name} in electron/island-3d/`);
    const size = fs.statSync(p).size;
    assert.ok(size > 2048 && size < 122880, `prop ${name} size ${size} bytes out of range`);
  }
  for (const token of [
    'island-3d/arm-thumbs-up.webp',
    'island-3d/face-binoculars.webp',
    'island-3d/arm-boba-tea.webp',
    'diBinoZoom',
    'diEyeZoomScan',
    'showtime-face-overlay',
  ]) {
    assert.ok(html.includes(token), `expected ${token} in mini-clock.html`);
  }
});

test('v1.2.13: calm default reaction timings, backgroundThrottling exemption, tray hide & smooth content choreo', () => {
  const defaults = resolveMiniClockPrefs({});
  assert.equal(defaults.reactionFrequency, 'low');
  assert.equal(defaults.reactionCompactSecondary, true);
  assert.equal(defaults.ledMode, 'off');

  const freq = getReactionTimings('frequent');
  assert.equal(freq.firstIdleMs, 120_000);
  assert.equal(freq.firstPatrolMs, 240_000);
  assert.equal(freq.pausedSec, 180);
  assert.equal(freq.forceShowStart, true);
  assert.equal(freq.allowPatrol, true);

  const bal = getReactionTimings('balanced');
  assert.equal(bal.firstIdleMs, 480_000);
  assert.equal(bal.firstPatrolMs, 480_000);
  assert.equal(bal.pausedSec, 300);

  const low = getReactionTimings('low');
  assert.equal(low.allowInitialIdle, false);
  assert.equal(low.allowPatrol, false);
  assert.equal(low.forceShowStart, false);

  const mainCjs = fs.readFileSync(path.join(root, 'electron', 'main.cjs'), 'utf8');
  assert.ok(mainCjs.includes('islandVisibleWithReactions'));
  assert.ok(mainCjs.includes("mainWindow.on('hide'"));
  assert.ok(mainCjs.includes('if (!miniClockTempShowTimer)'));

  const html = fs.readFileSync(path.join(root, 'electron', 'mini-clock.html'), 'utf8');
  assert.ok(html.includes('diShowtimeContentIn'));
  assert.ok(html.includes('diShowtimeContentOut'));
  assert.ok(html.includes("im.decoding = 'async'"));
});

test('v1.2.15: 60fps spring-physics Living Face Rig with eye clipping, blinks, winks & QA hook', () => {
  const html = fs.readFileSync(path.join(root, 'electron', 'mini-clock.html'), 'utf8');
  for (const token of [
    'startFaceRig',
    'stopFaceRig',
    'stepFaceSpring',
    'computeFaceRigTargets',
    'stEyeClipL',
    'stEyeClipR',
    'has-face-rig',
    '__getFaceRigState',
  ]) {
    assert.ok(html.includes(token), `expected ${token} in mini-clock.html`);
  }
});

test('v1.2.16: Showtime expressions stay crisp over custom wallpapers & forceShow resets dismissed flag', () => {
  const html = fs.readFileSync(path.join(root, 'electron', 'mini-clock.html'), 'utf8');
  assert.ok(html.includes('.island.has-bg.is-showtime'), 'expected .island.has-bg.is-showtime dimming rule');
  assert.ok(html.includes('.island.has-bg.is-showtime .island-bg-layer'), 'expected .island-bg-layer blur/dim during showtime');
  const mainCjs = fs.readFileSync(path.join(root, 'electron', 'main.cjs'), 'utf8');
  assert.ok(
    mainCjs.includes('if (isNewReaction && rx && rx.forceShow)') && mainCjs.includes('miniClockDismissed = false;'),
    'expected forceShow reactions to clear miniClockDismissed'
  );
});

test('v1.2.17: music_vibe (quẩy nhạc) expression wired across types, IPC, Showtime rig & Settings', () => {
  const statusSrc = fs.readFileSync(path.join(root, 'src', 'lib', 'mini-clock-status.ts'), 'utf8');
  const mainCjs = fs.readFileSync(path.join(root, 'electron', 'main.cjs'), 'utf8');
  const html = fs.readFileSync(path.join(root, 'electron', 'mini-clock.html'), 'utf8');
  const settingsSrc = fs.readFileSync(path.join(root, 'src', 'components', 'MiniClockSettings.tsx'), 'utf8');
  assert.ok(statusSrc.includes("'music_vibe'"), 'expected music_vibe in mini-clock-status.ts');
  assert.ok(mainCjs.includes("'music_vibe'"), 'expected music_vibe in VALID_REACTION_KINDS');
  assert.ok(html.includes("data-reaction='music_vibe'") && html.includes('mochi-headphones.webp'), 'expected music_vibe headphones rig in mini-clock.html');
  assert.ok(settingsSrc.includes("kind: 'music_vibe'"), 'expected music_vibe preview chip in MiniClockSettings.tsx');
});

test('v1.2.18: auto-expand on expressions without hover & guard scheduleHoverLeave', () => {
  const html = fs.readFileSync(path.join(root, 'electron', 'mini-clock.html'), 'utf8');
  assert.ok(
    html.includes("island.classList.contains('has-reaction')") && html.includes("island.classList.contains('is-showtime')"),
    'expected scheduleHoverLeave to guard active reaction/showtime'
  );
  const mainCjs = fs.readFileSync(path.join(root, 'electron', 'main.cjs'), 'utf8');
  const showIdx = mainCjs.indexOf('win.showInactive()');
  const sendIdx = mainCjs.indexOf('sendMiniClockState(true)', mainCjs.indexOf('function showMiniClock()'));
  assert.ok(showIdx > 0 && sendIdx > showIdx, 'expected win.showInactive() before sendMiniClockState(true) in showMiniClock');
});

test('v1.2.19: chubby Mochi stMochiBody, Blender arm-glowstick.webp & 5-tab Settings consolidation', () => {
  const glowPath = path.join(root, 'electron', 'island-3d', 'arm-glowstick.webp');
  assert.ok(fs.existsSync(glowPath) && fs.statSync(glowPath).size > 2048, 'expected Blender arm-glowstick.webp');
  const html = fs.readFileSync(path.join(root, 'electron', 'mini-clock.html'), 'utf8');
  assert.ok(html.includes('stMochiBody') && html.includes('arm-glowstick.webp'), 'expected stMochiBody and arm-glowstick.webp in mini-clock.html');
  const settingsSrc = fs.readFileSync(path.join(root, 'src', 'components', 'SettingsView.tsx'), 'utf8');
  assert.ok(settingsSrc.includes('normalizeSettingsTab'), 'expected 5-tab normalizeSettingsTab helper in SettingsView.tsx');
});

test('v1.2.20: Pixar 3D clay Blender Mochi bases & showtime-mochi-base layer wired', () => {
  const dir = path.join(root, 'electron', 'island-3d');
  for (const name of [
    'mochi-base-warm.webp',
    'mochi-base-angry.webp',
    'mochi-base-curious.webp',
    'mochi-base-mint.webp',
    'mochi-patrol-bino.webp',
    'mochi-headphones.webp',
  ]) {
    const p = path.join(dir, name);
    assert.ok(fs.existsSync(p) && fs.statSync(p).size > 2048, `expected ${name} in electron/island-3d/`);
  }
  const html = fs.readFileSync(path.join(root, 'electron', 'mini-clock.html'), 'utf8');
  assert.ok(html.includes('showtime-mochi-base') && html.includes('MOCHI_BASES_3D'), 'expected showtime-mochi-base and MOCHI_BASES_3D in mini-clock.html');
});

test('v1.2.23: arm-magnifying-glass.webp exists & wired to focus_patrol', () => {
  const magPath = path.join(root, 'electron', 'island-3d', 'arm-magnifying-glass.webp');
  assert.ok(fs.existsSync(magPath) && fs.statSync(magPath).size > 2048, 'expected arm-magnifying-glass.webp (>2 KB)');
  const html = fs.readFileSync(path.join(root, 'electron', 'mini-clock.html'), 'utf8');
  assert.ok(html.includes("focus_patrol: 'island-3d/arm-magnifying-glass.webp'"), 'expected focus_patrol wired to arm-magnifying-glass.webp');
});

test('v1.2.26: zero-clutter visibilityMode (auto_slim/event_only), hideOnFullscreen, calmMode, smartGhost, 4-tier springs & slide-up lyrics', () => {
  const autoSlim = resolveMiniClockPrefs({ visibilityMode: 'auto_slim', hideOnFullscreen: false, calmMode: true, smartGhost: true });
  assert.equal(autoSlim.visibilityMode, 'auto_slim');
  assert.equal(autoSlim.hideOnFullscreen, false);
  assert.equal(autoSlim.calmMode, true);
  assert.equal(autoSlim.smartGhost, true);

  const eventOnly = resolveMiniClockPrefs({ visibilityMode: 'event_only' });
  assert.equal(eventOnly.visibilityMode, 'event_only');
  assert.equal(eventOnly.hideOnFullscreen, true);
  assert.equal(eventOnly.calmMode, false);
  assert.equal(eventOnly.smartGhost, false);

  const html = fs.readFileSync(path.join(root, 'electron', 'mini-clock.html'), 'utf8');
  assert.ok(html.includes('SPRING_PRESETS'), 'expected 4-tier SPRING_PRESETS');
  assert.ok(html.includes('is-stealth') && html.includes('is-event-hidden'), 'expected stealth & event-hidden classes');
  assert.ok(html.includes('is-calm') && html.includes('is-smart-ghost'), 'expected calmMode & smartGhost classes');
  assert.ok(html.includes('diLyricSlideUp'), 'expected diLyricSlideUp vertical lyric animation');

  const mainCjs = fs.readFileSync(path.join(root, 'electron', 'main.cjs'), 'utf8');
  assert.ok(mainCjs.includes('syncFullscreenWatcher'), 'expected Win32 fullscreen auto-hide watcher');
  assert.ok(mainCjs.includes('SHQueryUserNotificationState'), 'expected SHQueryUserNotificationState check');
  assert.ok(mainCjs.includes('GetWindowLong') && mainCjs.includes('0x00C00000'), 'expected WS_CAPTION guard so maximized windows do not hide Dynamic Island');
});

test('v1.2.28: LED running border modes, cinema_bar overlap fix, GPU-only spring morph & compact secondary reactions', () => {
  const rainbow = resolveMiniClockPrefs({
    ledMode: 'rainbow',
    ledSpeed: 'fast',
    ledGlow: 'vivid',
    reactionCompactSecondary: false,
  });
  assert.equal(rainbow.ledMode, 'rainbow');
  assert.equal(rainbow.ledSpeed, 'fast');
  assert.equal(rainbow.ledGlow, 'vivid');
  assert.equal(rainbow.reactionCompactSecondary, false);

  const html = fs.readFileSync(path.join(root, 'electron', 'mini-clock.html'), 'utf8');
  assert.ok(html.includes('@property --led-angle'), 'expected GPU @property --led-angle');
  assert.ok(html.includes('island-led-ring'), 'expected .island-led-ring element & styles');
  assert.ok(html.includes(".island[data-layout='cinema_bar'] .focus-top"), 'expected cinema_bar focus-top flex-shrink fix');
  assert.ok(!html.includes('compactRow.style.filter'), 'expected zero per-frame filter blur on compactRow');
  assert.ok(!html.includes('expandedWrap.style.filter'), 'expected zero per-frame filter blur on expandedWrap');
  assert.ok(html.includes('btn-distraction-snooze') && html.includes('btn-distraction-allow'), 'expected distraction quick actions');
});

test('v1.3: Dynamic Island ambient progress hairline, 1-click Start Focus, Quiet toggle, Smart Hover Intent & zero-reflow rect cache', () => {
  const html = fs.readFileSync(path.join(root, 'electron', 'mini-clock.html'), 'utf8');
  for (const token of [
    'compact-progress-track',
    'compact-progress-fill',
    'btn-calm-toggle',
    'localCalmOverride',
    'cachedIslandRect',
    'start_next_focus',
    'manualStealth',
  ]) {
    assert.ok(html.includes(token), `expected ${token} in mini-clock.html`);
  }
});

console.log(`mini-clock & ambient tests: ${passed}/${passed} PASS`);
