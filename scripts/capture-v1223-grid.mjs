import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { chromium } from 'playwright';

const ROOT = path.resolve(import.meta.dirname, '..');
const ELECTRON_DIR = path.join(ROOT, 'electron');
const OUT_DIR = 'C:\\Users\\ntung\\.gemini\\antigravity\\brain\\f7771036-dc91-4109-9ed0-8615c5290316';

const MIME = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'application/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.webp': 'image/webp',
  '.png': 'image/png',
  '.svg': 'image/svg+xml',
};

const server = http.createServer((req, res) => {
  const reqPath = (req.url || '/').split('?')[0];
  const rel = reqPath === '/' ? 'mini-clock.html' : reqPath.replace(/^\/+/, '');
  const full = path.join(ELECTRON_DIR, rel);
  if (!full.startsWith(ELECTRON_DIR) || !fs.existsSync(full) || fs.statSync(full).isDirectory()) {
    res.writeHead(404);
    res.end('Not found');
    return;
  }
  const ext = path.extname(full).toLowerCase();
  res.writeHead(200, { 'Content-Type': MIME[ext] || 'application/octet-stream' });
  fs.createReadStream(full).pipe(res);
});

await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
const { port } = server.address();
const baseUrl = `http://127.0.0.1:${port}/mini-clock.html`;

const cases = [
  {
    file: 'v1223-cheer.png',
    waitMs: 2450,
    reaction: {
      id: 'c1',
      kind: 'focus_complete',
      title: 'Hoàn thành Focus',
      subtitle: 'Nghỉ ngơi chút nhé?',
      durationMs: 9000,
    },
  },
  {
    file: 'v1223-patrol.png',
    waitMs: 900,
    reaction: {
      id: 'c2',
      kind: 'focus_patrol',
      title: 'Canh chừng Focus',
      subtitle: 'Mochi đang bật ống nhòm!',
      durationMs: 9000,
    },
  },
  {
    file: 'v1223-music.png',
    waitMs: 1450,
    reaction: {
      id: 'c3',
      kind: 'music_vibe',
      title: 'Quẩy theo nhạc',
      subtitle: '♪ Blue Bird - Ikimonogakari',
      durationMs: 9000,
    },
  },
  {
    file: 'v1223-glare.png',
    waitMs: 900,
    reaction: {
      id: 'c4',
      kind: 'shield_blocked',
      title: 'Chặn sao nhãng',
      subtitle: 'YouTube Shorts · Quay lại học thôi!',
      durationMs: 9000,
    },
  },
  {
    file: 'v1223-curious.png',
    waitMs: 900,
    reaction: {
      id: 'c5',
      kind: 'idle_curious',
      title: 'Đang làm gì vậy ta?',
      subtitle: 'Rảnh tay làm nhẹ 1 hiệp 25p nhé!',
      durationMs: 9000,
    },
  },
  {
    file: 'v1223-wink.png',
    waitMs: 1100,
    reaction: {
      id: 'c6',
      kind: 'break_done',
      title: 'Hết giờ nghỉ',
      subtitle: 'Làm tiếp một hiệp tập trung nhé?',
      durationMs: 9000,
    },
  },
];

const browser = await chromium.launch();
try {
  const page = await browser.newPage({ viewport: { width: 600, height: 150 }, deviceScaleFactor: 2 });
  await page.addInitScript(() => {
    window.__emitMiniState = null;
    window.miniClock = {
      onState: (cb) => {
        window.__emitMiniState = cb;
        return () => {};
      },
      sendAction: () => {},
      reactionAction: () => {},
      setBounds: () => {},
    };
  });
  await page.goto(baseUrl, { waitUntil: 'networkidle' });
  await page.evaluate(() => {
    document.documentElement.style.background = '#f5f7fb';
    document.body.style.background = '#f5f7fb';
  });

  for (const c of cases) {
    await page.evaluate((rx) => {
      if (typeof window.__emitMiniState === 'function') {
        window.__emitMiniState({
          lang: 'vi',
          phase: 'focus',
          status: 'active',
          timeText: '25:00',
          prefs: { reactionStyle: 'lively', reactionsEnabled: true },
          reaction: rx,
        });
      }
    }, c.reaction);
    await page.waitForTimeout(c.waitMs);
    await page.screenshot({ path: path.join(OUT_DIR, c.file) });
    console.log('Captured:', c.file);
  }
} finally {
  await browser.close();
  server.close();
}
