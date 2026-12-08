import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  matchDistractingWindow,
  parseDistractionKeywords,
} from '../src/lib/distraction-blocker.ts';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const root = path.resolve(__dirname, '..');

let passed = 0;
function test(name, fn) {
  fn();
  passed += 1;
  console.log(`✓ ${name}`);
}

test('distraction-blocker: detects TikTok/Facebook/Steam and respects LockIn/VSCode allowlist', () => {
  const m1 = matchDistractingWindow('chrome', 'TikTok - Make Your Day - Google Chrome');
  assert.equal(m1.matched, true);
  assert.equal(m1.label, 'TikTok');

  const m2 = matchDistractingWindow('LockIn', 'LockIn - Focus');
  assert.equal(m2.matched, false);

  const m3 = matchDistractingWindow('Code', 'App.tsx - spaced-board - Visual Studio Code');
  assert.equal(m3.matched, false);

  const m4 = matchDistractingWindow('chrome', 'Facebook - Google Chrome');
  assert.equal(m4.matched, true);
  assert.equal(m4.label, 'Facebook');

  const m5 = matchDistractingWindow('chrome', 'facebook/react - GitHub - Google Chrome');
  assert.equal(m5.matched, false, 'GitHub repo URLs stay allowlisted');
});

test('distraction-blocker: custom keywords parse cleanly and match case-insensitively', () => {
  const kws = parseDistractionKeywords('Shopee, Lazada ;  bilibiLi , x ');
  assert.deepEqual(kws, ['shopee', 'lazada', 'bilibili']);
  const m = matchDistractingWindow('msedge', 'Flash Sale Shopee - Edge', kws);
  assert.equal(m.matched, true);
  assert.equal(m.label, 'shopee');
});

test('distraction-blocker: distinguishes YouTube Shorts vs regular YouTube watch', () => {
  const shorts = matchDistractingWindow('chrome', 'Funny clip - YouTube', [], 'https://www.youtube.com/shorts/abc123');
  assert.equal(shorts.matched, true);
  assert.equal(shorts.label, 'YouTube Shorts');

  const lecture = matchDistractingWindow('chrome', 'MIT Calculus Lecture - YouTube', [], 'https://www.youtube.com/watch?v=xyz');
  assert.equal(lecture.matched, false);

  const customYt = matchDistractingWindow(
    'chrome',
    'Music video - YouTube',
    parseDistractionKeywords('youtube'),
    'https://www.youtube.com/watch?v=xyz'
  );
  assert.equal(customYt.matched, true);
  assert.equal(customYt.label, 'youtube');
});

test('distraction-blocker: detects X (Twitter), Reels, Threads, and Vietnamese sites via URL & title', () => {
  assert.equal(matchDistractingWindow('chrome', 'Trang chủ / X - Google Chrome').label, 'X (Twitter)');
  assert.equal(matchDistractingWindow('msedge', 'Posts', [], 'https://x.com/home').label, 'X (Twitter)');
  assert.equal(matchDistractingWindow('chrome', 'Video', [], 'https://www.facebook.com/reel/12345').label, 'Facebook Reels');
  assert.equal(matchDistractingWindow('brave', 'Video', [], 'https://www.instagram.com/reels/abc/').label, 'Instagram Reels');
  assert.equal(matchDistractingWindow('coccoc', 'Feed', [], 'https://www.threads.net/@user').label, 'Threads');
  assert.equal(matchDistractingWindow('chrome', 'Sale', [], 'https://shopee.vn/flash_sale').label, 'Shopee');
  assert.equal(matchDistractingWindow('chrome', 'f17', [], 'https://voz.vn/f/chuyen-tro-linh-tinh.17/').label, 'Voz');
  assert.equal(matchDistractingWindow('chrome', 'News', [], 'https://kenh14.vn/tin-nong.chn').label, 'Kênh14');
});

test('distraction-blocker: distracting URL overrides study words in title; study URLs stay safe', () => {
  const onTiktokWithCodeTitle = matchDistractingWindow(
    'chrome',
    'VS Code tips & tricks - TikTok',
    [],
    'https://www.tiktok.com/@dev/video/123'
  );
  assert.equal(onTiktokWithCodeTitle.matched, true);
  assert.equal(onTiktokWithCodeTitle.label, 'TikTok');

  const onGithubRepo = matchDistractingWindow(
    'chrome',
    'tiktok/repo - GitHub',
    [],
    'https://github.com/facebook/react'
  );
  assert.equal(onGithubRepo.matched, false);
});

test('distraction-blocker: Vietnamese UTF-8 NFC custom keywords match reliably', () => {
  const kws = parseDistractionKeywords('truyện tranh, bóng đá');
  const m = matchDistractingWindow('chrome', 'Đọc Truyện Tranh Online - Google Chrome', kws);
  assert.equal(m.matched, true);
  assert.equal(m.label, 'truyện tranh');
});

test('electron main.cjs & mini-clock.html: UTF-8 UIA browser URL reader & live elapsed timer wired', () => {
  const mainCjs = fs.readFileSync(path.join(root, 'electron', 'main.cjs'), 'utf8');
  assert.ok(mainCjs.includes('[Console]::OutputEncoding = [System.Text.Encoding]::UTF8'));
  assert.ok(mainCjs.includes('UIAutomationClient'));
  assert.ok(mainCjs.includes('GetBrowserUrl'));
  assert.ok(mainCjs.includes('distractionSince'));

  const miniClockHtml = fs.readFileSync(path.join(root, 'electron', 'mini-clock.html'), 'utf8');
  assert.ok(miniClockHtml.includes('st.distractionSince'));
  assert.ok(miniClockHtml.includes('Đã lướt'));
});

console.log(`\nAll ${passed} distraction-blocker tests passed.`);
