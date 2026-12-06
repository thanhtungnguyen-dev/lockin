// Real Electron check for the v1.2 VFX engine.
// Usage: node scripts/vfx-electron-check.mjs <throwaway-user-data-dir> <screenshot-dir>
// Never point the first argument at the real profile (%APPDATA%\lockin).
import assert from 'node:assert/strict';
import { mkdirSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { _electron as electron } from 'playwright-core';

const userDataDir = resolve(process.argv[2] ?? '');
const outDir = resolve(process.argv[3] ?? '');
assert.ok(process.argv[2] && process.argv[3], 'usage: vfx-electron-check.mjs <userDataDir> <outDir>');
assert.ok(!/AppData\\Roaming\\lockin/i.test(userDataDir), 'refusing to use the real LockIn profile');
mkdirSync(userDataDir, { recursive: true });
mkdirSync(outDir, { recursive: true });

const MODES = ['aurora', 'wave', 'bokeh', 'raindrop', 'crt', 'cinema'];
const report = { modes: {}, fps: {}, checks: {} };

const app = await electron.launch({
  args: [
    '.',
    `--user-data-dir=${userDataDir}`,
    '--autoplay-policy=no-user-gesture-required',
    // Windows occlusion tracking stops rAF when other windows cover this one; measuring needs real frames.
    '--disable-features=CalculateNativeWinOcclusion',
    '--disable-backgrounding-occluded-windows',
  ],
  env: { ...process.env, LOCKIN_SKIP_SINGLE_INSTANCE: '1', VITE_DEV_SERVER_URL: '' },
});

/** Screenshot with a fallback to webContents.capturePage when CDP capture stalls. */
async function shot(win, name) {
  const path = resolve(outDir, `${name}.png`);
  try {
    await win.screenshot({ path, timeout: 8000 });
  } catch {
    const b64 = await app.evaluate(async ({ BrowserWindow }) => {
      const img = await BrowserWindow.getAllWindows()[0].webContents.capturePage();
      return img.toPNG().toString('base64');
    });
    writeFileSync(path, Buffer.from(b64, 'base64'));
  }
}

// The app saves its state on unload, so seeds are applied by an init script that runs
// before any app code on the next load.
await app.context().addInitScript(() => {
  const raw = sessionStorage.getItem('__vfxSeed');
  if (!raw) return;
  sessionStorage.removeItem('__vfxSeed');
  const p = JSON.parse(raw);
  {
    const raw = localStorage.getItem('ontap:v2');
    const state = raw ? JSON.parse(raw) : {};
    state.settings = { ...(state.settings ?? {}), ...p.settings };
    if (p.effects) state.settings.effects = { ...(state.settings.effects ?? {}), ...p.effects };
    if (p.daily) {
      state.focus = state.focus ?? {};
      state.focus.daily = { ...(state.focus.daily ?? {}), ...p.daily };
      state.stats = { ...(state.stats ?? {}), celebratedGoal: '' };
    }
    if (p.pet && state.rewards) {
      state.rewards.owned = Array.from(new Set([...(state.rewards.owned ?? []), p.pet]));
      state.rewards.equipped = { ...(state.rewards.equipped ?? {}), pet: p.pet };
    }
    localStorage.setItem('ontap:v2', JSON.stringify(state));
  }
});

/** Queue a state patch and reload the renderer. */
async function seed(win, patch) {
  await win.evaluate((p) => sessionStorage.setItem('__vfxSeed', JSON.stringify(p)), patch);
  await win.reload();
  await win.waitForLoadState('domcontentloaded');
  await win.waitForTimeout(1500);
}

/** Synthetic 120 BPM drum loop played to the speakers, so WASAPI loopback has real audio. */
async function startDrums(win) {
  await win.evaluate(() => {
    const w = window;
    if (w.__drums) return;
    const ctx = new AudioContext();
    const master = ctx.createGain();
    master.gain.value = 0.12;
    master.connect(ctx.destination);
    const period = 0.5;
    let next = ctx.currentTime + 0.1;
    const kick = (t) => {
      const o = ctx.createOscillator();
      const g = ctx.createGain();
      o.frequency.setValueAtTime(140, t);
      o.frequency.exponentialRampToValueAtTime(45, t + 0.12);
      g.gain.setValueAtTime(1, t);
      g.gain.exponentialRampToValueAtTime(0.001, t + 0.25);
      o.connect(g).connect(master);
      o.start(t);
      o.stop(t + 0.3);
    };
    const hat = (t) => {
      const len = Math.floor(ctx.sampleRate * 0.04);
      const buf = ctx.createBuffer(1, len, ctx.sampleRate);
      const d = buf.getChannelData(0);
      for (let i = 0; i < len; i++) d[i] = (Math.random() * 2 - 1) * (1 - i / len);
      const src = ctx.createBufferSource();
      const hp = ctx.createBiquadFilter();
      hp.type = 'highpass';
      hp.frequency.value = 7000;
      const g = ctx.createGain();
      g.gain.value = 0.35;
      src.buffer = buf;
      src.connect(hp).connect(g).connect(master);
      src.start(t);
    };
    const pad = ctx.createOscillator();
    const padGain = ctx.createGain();
    pad.type = 'triangle';
    pad.frequency.value = 220;
    padGain.gain.value = 0.05;
    pad.connect(padGain).connect(master);
    pad.start();
    const timer = setInterval(() => {
      while (next < ctx.currentTime + 0.3) {
        kick(next);
        hat(next + period / 2);
        next += period;
      }
    }, 50);
    w.__drums = { ctx, timer };
  });
}

async function front() {
  await app.evaluate(({ BrowserWindow }) => {
    const w = BrowserWindow.getAllWindows()[0];
    // Keep the test window above everything: an occluded window gets no rAF on Windows,
    // which would both zero the fps numbers and stall Playwright's stability checks.
    w.setAlwaysOnTop(true, 'screen-saver');
    w.show();
    w.moveTop();
    w.focus();
  });
}

/** Largest |--music-shake-x| / |--music-rot| over a short window (a single read often lands between beats). */
async function sampleShake(win, ms = 2500) {
  return win.evaluate(
    (dur) =>
      new Promise((done) => {
        let x = 0;
        let rot = 0;
        const t0 = performance.now();
        const id = setInterval(() => {
          const host = document.querySelector('.global-bg-layer') ?? document.querySelector('.music-reactive-bg') ?? document.documentElement;
          const cs = getComputedStyle(host);
          x = Math.max(x, Math.abs(parseFloat(cs.getPropertyValue('--music-shake-x')) || 0));
          rot = Math.max(rot, Math.abs(parseFloat(cs.getPropertyValue('--music-rot')) || 0));
          if (performance.now() - t0 > dur) {
            clearInterval(id);
            done({ maxShakePx: x, maxRotDeg: rot });
          }
        }, 16);
      }),
    ms,
  );
}

async function readHud(win) {
  return win.evaluate(() => document.querySelector('[data-testid="vfx-debug-hud"]')?.textContent ?? '');
}

function parseHud(text) {
  const fps = Number(/(\d+)\s*fps/.exec(text)?.[1] ?? NaN);
  const p = /p50\s*([\d.]+)\s*·\s*p95\s*([\d.]+)/.exec(text);
  return { fps, p50: p ? Number(p[1]) : NaN, p95: p ? Number(p[2]) : NaN, raw: text };
}

try {
  const win = await app.firstWindow();
  await win.waitForLoadState('domcontentloaded');
  await win.setViewportSize({ width: 1440, height: 900 }).catch(() => {});
  await win.waitForTimeout(1500);
  await front();

  const userData = await app.evaluate(({ app: a }) => a.getPath('userData'));
  report.checks.userData = userData;
  assert.equal(resolve(userData).toLowerCase(), userDataDir.toLowerCase(), 'app must run on the throwaway profile');

  const base = {
    settings: {
      youtubeUrl: 'https://www.youtube.com/watch?v=jfKfPfyJRdk',
      musicVfxIntensity: 'vivid',
      musicVfxShake: true,
      focusFullscreen: false,
      focusPetEnabled: true,
      notifications: false,
      voiceEnabled: false,
      sound: false,
    },
    effects: { tier: 'ultra', debugHud: true, autoQuality: true },
  };

  // ---- each music mode ----
  for (const mode of MODES) {
    await seed(win, { ...base, settings: { ...base.settings, musicVfxMode: mode } });
    await startDrums(win);
    await win.waitForTimeout(7000);
    const info = await win.evaluate(() => {
      const el = document.querySelector('[data-testid="music-reactive-bg"]');
      // Per-frame vars live on the consuming elements (not :root); the palette stays on :root.
      const cs = getComputedStyle(el ?? document.documentElement);
      return {
        present: Boolean(el),
        audio: el?.getAttribute('data-audio') ?? null,
        section: el?.getAttribute('data-section') ?? null,
        glow: cs.getPropertyValue('--music-glow').trim(),
        bass: cs.getPropertyValue('--music-bass').trim(),
        shakeX: cs.getPropertyValue('--music-shake-x').trim(),
        c1: cs.getPropertyValue('--music-c1').trim(),
      };
    });
    await shot(win, `mode-${mode}`);
    report.modes[mode] = { ...info, ...(await sampleShake(win)), hud: parseHud(await readHud(win)) };
  }

  // ---- fps at Ultra (cinema = heaviest) over ~11 s ----
  await seed(win, { ...base, settings: { ...base.settings, musicVfxMode: 'cinema' } });
  await startDrums(win);
  await front();
  await win.waitForTimeout(11000);
  report.fps.ultra = parseHud(await readHud(win));

  // ---- celebration (daily goal reached) ----
  const today = await win.evaluate(() => {
    const d = new Date();
    return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
  });
  await seed(win, { ...base, daily: { [today]: 6 * 3600 } });
  await win.waitForTimeout(450);
  report.checks.celebration = await win.evaluate(() =>
    Boolean(document.querySelector('[data-testid="celebration-fullscreen-vfx"]')),
  );
  await shot(win, 'celebration-burst');
  await win.waitForTimeout(1300);
  await shot(win, 'celebration-aura');
  await win.keyboard.press('Escape').catch(() => {});
  await win.waitForTimeout(400);

  // ---- rank-up preview ----
  await win.locator('[data-testid="titlebar-rank-pill"]').click().catch(() => {});
  await win.waitForTimeout(900);
  const previewBtn = win.locator('[data-testid^="rank-preview-btn-"]').nth(6);
  await previewBtn.scrollIntoViewIfNeeded().catch(() => {});
  await previewBtn.click().catch(() => {});
  await win.waitForTimeout(700);
  await shot(win, 'rank-up');
  await win.keyboard.press('Escape').catch(() => {});

  // ---- Visual Effects settings section ----
  await seed(win, { ...base, settings: { ...base.settings, musicVfxMode: 'bokeh' } });
  await win.getByRole('button', { name: /cài đặt|settings/i }).first().click().catch(() => {});
  await win.waitForTimeout(800);
  const section = win.locator('[data-testid="settings-visual-effects"]');
  await section.scrollIntoViewIfNeeded().catch(() => {});
  await win.waitForTimeout(1500);
  await section.screenshot({ path: resolve(outDir, 'settings-visual-effects.png') }).catch(() => {});
  report.checks.settingsSection = await section.count();

  // ---- Minimal tier fps ----
  await seed(win, { ...base, effects: { ...base.effects, tier: 'minimal' }, settings: { ...base.settings, musicVfxMode: 'cinema' } });
  await startDrums(win);
  await front();
  await win.waitForTimeout(11000);
  report.fps.minimal = parseHud(await readHud(win));
  report.checks.minimalAudio = await win.evaluate(
    () => document.querySelector('[data-testid="music-reactive-bg"]')?.getAttribute('data-audio') ?? null,
  );

  // ---- Exam mode: zero effects ----
  await seed(win, { ...base, settings: { ...base.settings, musicVfxMode: 'cinema' } });
  report.checks.examButtonProbe = await win.evaluate(
    () =>
      new Promise((done) => {
        const btn = [...document.querySelectorAll('button')].find((b) => /Chế độ thi|Exam mode/.test(b.textContent ?? ''));
        const rects = new Set();
        let frames = 0;
        const step = () => {
          const r = btn?.getBoundingClientRect();
          if (r) rects.add([r.x, r.y, r.width, r.height].map((v) => v.toFixed(2)).join(','));
          frames += 1;
          if (frames < 10) requestAnimationFrame(step);
          else done({ frames, distinctRects: rects.size });
        };
        requestAnimationFrame(step);
        setTimeout(() => done({ frames, distinctRects: rects.size, rafStalled: true }), 3000);
      }),
  );
  await win.evaluate(() => [...document.querySelectorAll('button')].find((b) => /Chế độ thi|Exam mode/.test(b.textContent ?? ''))?.click());
  await win.waitForTimeout(1200);
  report.checks.exam = await win.evaluate(() => ({
    examAttr: document.documentElement.dataset.exam,
    musicBg: Boolean(document.querySelector('[data-testid="music-reactive-bg"]')),
    hud: Boolean(document.querySelector('[data-testid="vfx-debug-hud"]')),
    canvases: document.querySelectorAll('canvas.music-reactive-canvas, canvas.rank-vfx-canvas, .celebration-fullscreen-vfx').length,
  }));
  await shot(win, 'exam-mode');
  // Plain DOM click: Playwright's stability wait needs rAF, which this check must not depend on.
  await win.evaluate(() => [...document.querySelectorAll('button[aria-pressed="true"]')].find((b) => /Chế độ thi|Exam mode/.test(b.textContent ?? ''))?.click());
  await win.waitForTimeout(800);
  report.checks.examOff = await win.evaluate(() => document.documentElement.dataset.exam);

  // ---- minimized window pauses ----
  await app.evaluate(({ BrowserWindow }) => BrowserWindow.getAllWindows()[0]?.minimize());
  await win.waitForTimeout(1200);
  report.checks.minimizedHud = await readHud(win);
  await app.evaluate(({ BrowserWindow }) => BrowserWindow.getAllWindows()[0]?.restore());
  await win.waitForTimeout(1200);
  report.checks.restoredHud = await readHud(win);
  await front();

  // ---- Focus Room with Mochi + headphones ----
  await seed(win, { ...base, pet: 'phones', settings: { ...base.settings, musicVfxMode: 'aurora' } });
  await startDrums(win);
  await win.getByRole('button', { name: 'Focus', exact: true }).first().evaluate((b) => b.click());
  await win.waitForTimeout(600);
  // The throwaway profile may still hold a running session from an earlier run.
  const startBtn = win.locator('[data-testid="focus-start-btn"]');
  if (await startBtn.count()) await startBtn.evaluate((b) => b.click());
  await win.waitForTimeout(3500);
  await shot(win, 'focus-room');
  report.checks.focusRoomScroll = await win.evaluate(() => {
    const els = [...document.querySelectorAll('.focus-room-overlay, .focus-room-overlay *')];
    return els.filter((e) => e.scrollHeight > e.clientHeight + 1 && ['auto', 'scroll'].includes(getComputedStyle(e).overflowY)).length;
  });
  report.checks.petRig = await win.evaluate(async () => {
    const read = () =>
    [...document.querySelectorAll('[data-testid="focus-pet"]')].map((p) => ({
      rig: p.getAttribute('data-rig'),
      head: p.style.getPropertyValue('--pet-head-y'),
      blink: p.style.getPropertyValue('--pet-blink'),
      expression: p.getAttribute('data-expression'),
    }));
    const a = read();
    await new Promise((r) => setTimeout(r, 400));
    return { a, b: read() };
  });
  await win.keyboard.press('Escape').catch(() => {});


  writeFileSync(resolve(outDir, 'report.json'), JSON.stringify(report, null, 2));
  console.log(JSON.stringify(report, null, 2));
  console.log('VFX_ELECTRON_CHECK_DONE');
} finally {
  await app.close();
}
