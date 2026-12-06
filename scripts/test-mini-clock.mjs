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
  assert.ok(main.includes('MINI_CLOCK_WIDTH = 248'));
  assert.ok(main.includes('Hiện đồng hồ nổi'));
  assert.ok(main.includes('setAlwaysOnTop(true'));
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

console.log(`mini-clock & ambient tests: ${passed}/${passed} PASS`);
