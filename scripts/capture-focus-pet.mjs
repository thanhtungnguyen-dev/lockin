import assert from 'node:assert/strict';
import { mkdir } from 'node:fs/promises';
import { resolve } from 'node:path';
import { chromium } from 'playwright-core';
import { createEmptyState } from '../src/store.ts';

const output = resolve(process.argv[2] ?? 'focus-pet-evidence');
const baseUrl = process.env.LOCKIN_URL ?? 'http://127.0.0.1:5173';
const browser = await chromium.launch({
  executablePath: process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE,
  args: ['--no-sandbox'],
});
await mkdir(output, { recursive: true });
const errors = [];
const scores = [];
const viewport = { width: 1440, height: 900 };

async function openRoom(hours, language = 'vi', settings = {}, contextOptions = {}) {
  const state = createEmptyState(language);
  Object.assign(state.settings, {
    language, theme: 'dark', themeMode: 'dark', performanceProfile: 'ultra',
    rankEffectIntensity: 'enhanced', focusGuardEnabled: false, notifications: false,
  }, settings);
  state.focus.daily = { '2026-09-01': hours * 3600 };
  const context = await browser.newContext({ viewport, ...contextOptions });
  const page = await context.newPage();
  page.on('pageerror', (error) => errors.push(error.message));
  await page.addInitScript((snapshot) => {
    if (!sessionStorage.getItem('capture-seeded')) {
      localStorage.setItem('ontap:v2', JSON.stringify(snapshot));
      sessionStorage.setItem('capture-seeded', '1');
    }
  }, state);
  await page.clock.setFixedTime(new Date('2026-12-03T17:00:00Z'));
  await page.goto(baseUrl);
  await page.locator('.titlebar-focus-chip').click();
  await page.getByTestId('focus-start-btn').click();
  await page.getByTestId('focus-pause-btn').waitFor();
  return { page, context };
}

async function completeFocus(page) {
  await page.clock.setFixedTime(new Date('2026-12-03T17:26:00Z'));
  const dialog = page.getByTestId('celebration-dialog');
  await dialog.waitFor();
  assert.equal(await dialog.getAttribute('data-celebration-mode'), 'focus');
  return dialog;
}

async function capture(page, name) {
  await page.screenshot({ path: resolve(output, name), scale: 'css' });
}

async function sampleFrames(page, name) {
  const stats = await page.evaluate(() => new Promise((done) => {
    const deltas = [];
    let start;
    let last;
    function tick(now) {
      start ??= now;
      if (last !== undefined) deltas.push(now - last);
      last = now;
      if (now - start < 2400) {
        requestAnimationFrame(tick);
        return;
      }
      const sorted = deltas.slice().sort((a, b) => a - b);
      done({
        fps: Math.round(1000 * deltas.length / (now - start) * 10) / 10,
        p95Ms: sorted[Math.floor(sorted.length * 0.95)],
      });
    }
    requestAnimationFrame(tick);
  }));
  scores.push({ name, ...stats });
}

try {
  const fire = await openRoom(303);
  const page = fire.page;
  const pause = page.getByTestId('focus-pause-btn');
  const pet = page.getByTestId('focus-pet');
  await page.locator('[data-testid="focus-pet"][data-mood="dropping"]').waitFor();
  await page.locator('[data-testid="focus-pet"][data-mood="idle"]').waitFor();
  const p = await pet.boundingBox();
  const b = await pause.boundingBox();
  assert.ok(Math.abs(p.x + p.width / 2 - b.x - b.width / 2) < 2);
  assert.ok(Math.abs(p.y + p.height - b.y) < 6);
  assert.equal(await pet.evaluate((node) => getComputedStyle(node).pointerEvents), 'none');
  await page.evaluate(() => document.fonts.ready);
  await capture(page, 'LockIn-Mochi-Idle.png');

  await pause.hover();
  await page.locator('[data-testid="focus-pet"][data-mood="pause-hover"]').waitFor();
  assert.match(await pet.innerText(), /biến mất/);
  await capture(page, 'LockIn-Mochi-Pause-Hover.png');
  await page.mouse.move(1400, 30);
  await pause.focus();
  await page.locator('[data-testid="focus-pet"][data-mood="pause-hover"]').waitFor();
  await page.mouse.move(1400, 30);
  assert.match(await pet.innerText(), /bận không/);
  await pause.press('Enter');
  await page.locator('[data-testid="focus-pet"][data-mood="poof"]').waitFor();
  await page.getByTestId('focus-resume-btn').waitFor();
  assert.equal(await pet.count(), 0);
  await page.getByTestId('focus-resume-btn').click();
  await page.locator('[data-testid="focus-pet"][data-mood="dropping"]').waitFor();

  for (const [style, hours, image] of [
    ['blazing-flame', 303, 'LockIn-Completion-Fire.png'],
    ['electric-orbit', 45, 'LockIn-Completion-Electric.png'],
    ['solar-inferno', 1230],
    ['prismatic-rainbow', 10300],
    ['metallic-spark', 9],
  ]) {
    const scenario = style === 'blazing-flame' ? fire : await openRoom(hours, 'en');
    const view = scenario.page;
    const dialog = await completeFocus(view);
    const canvas = view.getByTestId('celebration-fullscreen-vfx');
    assert.equal(await canvas.getAttribute('data-vfx'), style);
    assert.equal(await canvas.getAttribute('data-budget'), 'full');
    const dimensions = await canvas.evaluate((node) => [node.clientWidth, node.clientHeight, node.width, node.height]);
    assert.deepEqual(dimensions, [1440, 900, 1440, 900]);
    assert.equal(await canvas.evaluate((node) => getComputedStyle(node).pointerEvents), 'none');
    assert.equal(await dialog.locator('[data-mood="celebrating"]').count(), 1);
    await view.waitForTimeout(1550);
    const rim = await canvas.evaluate((node) => {
      const context = node.getContext('2d');
      return [context.getImageData(node.width / 2, 1, 1, 1).data[3],
        context.getImageData(node.width / 2, node.height - 2, 1, 1).data[3]];
    });
    assert.ok(rim.every((alpha) => alpha > 0), `${style}: visible top and bottom edges`);
    if (image) await capture(view, image);
    await sampleFrames(view, style);
    if (style === 'blazing-flame') {
      const visibility = await canvas.evaluate(async (node) => {
        const ctx = node.getContext('2d');
        let draws = 0;
        const clearRect = ctx.clearRect.bind(ctx);
        ctx.clearRect = (...args) => { draws++; clearRect(...args); };
        Object.defineProperty(document, 'hidden', { configurable: true, value: true });
        document.dispatchEvent(new Event('visibilitychange'));
        await new Promise((done) => setTimeout(done, 150));
        const backgroundDraws = draws;
        delete document.hidden;
        document.dispatchEvent(new Event('visibilitychange'));
        await new Promise((done) => setTimeout(done, 150));
        ctx.clearRect = clearRect;
        return [backgroundDraws, draws];
      });
      assert.equal(visibility[0], 0);
      assert.ok(visibility[1] > 0);
    }
    await dialog.locator('.celebration-actions .btn-primary').click();
    await dialog.waitFor({ state: 'detached' });
    if (style === 'blazing-flame') {
      await view.locator('[data-testid="focus-pet"][data-mood="sleepy"]').waitFor();
    }
    await scenario.context.close();
  }

  for (const [settings, contextOptions, expected] of [
    [{ rankEffectIntensity: 'off' }, {}, null],
    [{ rankEffectIntensity: 'minimal' }, {}, 'shockwave'],
    [{ performanceProfile: 'battery_saver' }, {}, 'shockwave'],
    [{ reducedMotionPref: 'reduce' }, {}, null],
    [{}, { reducedMotion: 'reduce' }, null],
  ]) {
    const scenario = await openRoom(45, 'en', { ...settings, focusPetEnabled: false }, contextOptions);
    assert.equal(await scenario.page.getByTestId('focus-pet').count(), 0);
    await completeFocus(scenario.page);
    const canvas = scenario.page.getByTestId('celebration-fullscreen-vfx');
    if (expected) {
      assert.equal(await canvas.getAttribute('data-budget'), expected);
    } else {
      assert.equal(await canvas.count(), 0);
    }
    await scenario.context.close();
  }
  const highDpi = await openRoom(45, 'en', {}, { deviceScaleFactor: 3 });
  await completeFocus(highDpi.page);
  const highDpiCanvas = highDpi.page.getByTestId('celebration-fullscreen-vfx');
  const backing = await highDpiCanvas.evaluate((node) => [node.width, node.height]);
  assert.ok(backing[0] > 1440 && backing[0] <= 2880 && backing[1] <= 1800);
  await sampleFrames(highDpi.page, 'electric-orbit (high DPI)');
  await highDpi.context.close();

  const guard = await openRoom(45, 'en', {
    focusGuardEnabled: true, focusGuardThresholdSec: 3,
  });
  await guard.page.waitForFunction(() => Boolean(window.__ontapGuardDebug));
  await guard.page.evaluate(() => {
    const start = Date.now();
    window.__ontapGuardDebug.inject(Array.from({ length: 20 }, (_, i) => ({
      timestampMs: start + i * 500, hasFace: false, hasPerson: false,
    })));
  });
  await guard.page.locator('.focus-warning-card [data-mood="alert"]').waitFor();
  await guard.context.close();

  const settings = await openRoom(45, 'en');
  await settings.page.getByTestId('focus-minimize-btn').click();
  await settings.page.locator('[data-nav="settings"]').click();
  const toggle = settings.page.getByRole('switch', { name: 'Mochi in the Focus Room' });
  assert.equal(await toggle.getAttribute('aria-checked'), 'true');
  await toggle.click();
  assert.equal(await toggle.getAttribute('aria-checked'), 'false');
  await settings.page.reload();
  await settings.page.locator('[data-nav="settings"]').click();
  assert.equal(await toggle.getAttribute('aria-checked'), 'false');
  await settings.context.close();

  assert.deepEqual(errors, []);
  console.table(scores);
} finally {
  await browser.close();
}
