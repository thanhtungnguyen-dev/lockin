// Frame-time bench for the music VFX in headless Edge against the production build (dist/).
// Headless rendering keeps rAF at a steady vsync even when the desktop window would be occluded,
// so the numbers reflect the renderer cost, not what else is on screen. Audio uses the
// analyzer's breathing fallback (no WASAPI loopback in a headless browser).
// Usage: node scripts/vfx-fps-bench.mjs <outJson>
import { chromium } from 'playwright-core';
import { createServer } from 'node:http';
import { readFile, writeFile } from 'node:fs/promises';
import { extname, join, resolve } from 'node:path';

const dist = resolve('dist');
const types = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.svg': 'image/svg+xml', '.png': 'image/png', '.woff2': 'font/woff2', '.json': 'application/json', '.webp': 'image/webp', '.mp3': 'audio/mpeg' };
const server = createServer(async (req, res) => {
  const raw = decodeURIComponent(new URL(req.url, 'http://x').pathname);
  const path = raw === '/' ? '/index.html' : raw;
  try {
    const body = await readFile(join(dist, path));
    res.writeHead(200, { 'content-type': types[extname(path)] ?? 'application/octet-stream' });
    res.end(body);
  } catch {
    res.writeHead(404).end();
  }
}).listen(0, '127.0.0.1');
await new Promise((r) => server.once('listening', r));
const origin = `http://127.0.0.1:${server.address().port}`;

const browser = await chromium.launch({ channel: 'msedge', headless: true, args: ['--enable-gpu-rasterization', '--ignore-gpu-blocklist'] });
const context = await browser.newContext({ viewport: { width: 1440, height: 900 }, deviceScaleFactor: 1.25 });
await context.addInitScript(() => {
  const raw = sessionStorage.getItem('__seed');
  if (!raw) return;
  const p = JSON.parse(raw);
  const prev = JSON.parse(localStorage.getItem('ontap:v2') ?? '{}');
  prev.settings = { ...(prev.settings ?? {}), ...p.settings, effects: { ...(prev.settings?.effects ?? {}), ...p.effects } };
  localStorage.setItem('ontap:v2', JSON.stringify(prev));
});
const page = await context.newPage();
await page.goto(origin);
await page.waitForTimeout(1500);

const results = {};
const cases = [
  ['off (baseline)', 'ultra', 'off'],
  ['ultra aurora', 'ultra', 'aurora'],
  ['ultra wave', 'ultra', 'wave'],
  ['ultra bokeh', 'ultra', 'bokeh'],
  ['ultra raindrop', 'ultra', 'raindrop'],
  ['ultra crt', 'ultra', 'crt'],
  ['ultra cinema (Ultra Mix)', 'ultra', 'cinema'],
  ['balanced cinema', 'balanced', 'cinema'],
  ['minimal cinema', 'minimal', 'cinema'],
];
for (const [label, tier, mode] of cases) {
  await page.evaluate((s) => sessionStorage.setItem('__seed', JSON.stringify(s)), {
    settings: { youtubeUrl: 'https://www.youtube.com/watch?v=jfKfPfyJRdk', musicVfxMode: mode, musicVfxIntensity: 'vivid', musicVfxShake: true, sound: false, notifications: false },
    effects: { tier, debugHud: false, autoQuality: false },
  });
  await page.reload();
  await page.waitForTimeout(2500);
  results[label] = await page.evaluate(
    () =>
      new Promise((done) => {
        const d = [];
        let last = 0;
        const f = (t) => {
          if (last) d.push(t - last);
          last = t;
          if (d.length < 600) requestAnimationFrame(f);
          else {
            d.sort((a, b) => a - b);
            const q = (p) => Math.round(d[Math.min(d.length - 1, Math.ceil(p * d.length) - 1)] * 10) / 10;
            done({ frames: d.length, p50: q(0.5), p95: q(0.95), p99: q(0.99), over16_7: d.filter((x) => x > 16.7).length, audio: document.querySelector('[data-testid="music-reactive-bg"]')?.getAttribute('data-audio') ?? null });
          }
        };
        requestAnimationFrame(f);
      }),
  );
  console.log(label.padEnd(26), JSON.stringify(results[label]));
}
await writeFile(process.argv[2] ?? 'vfx-fps-bench.json', JSON.stringify(results, null, 2));
await browser.close();
server.close();
