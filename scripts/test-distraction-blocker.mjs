import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  ALL_DISTRACTION_CATEGORIES,
  classifyYoutubeTitle,
  DEFAULT_ALLOWED_APPS,
  DEFAULT_ALLOWED_SITES,
  evaluateWindowGuard,
  matchDistractingWindow,
  normalizeAppEntry,
  normalizeSiteEntry,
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

test('v1.2.9: evaluateWindowGuard strict_allowlist blocks non-whitelisted sites & apps, allows study', () => {
  const opts = {
    mode: 'strict_allowlist',
    allowedApps: [...DEFAULT_ALLOWED_APPS, 'Figma'],
    allowedSites: [...DEFAULT_ALLOWED_SITES, 'leetcode.com'],
    allowYoutubeStudy: true,
    customKeywords: [],
  };

  // Non-whitelisted websites -> blocked
  const reddit = evaluateWindowGuard(
    { proc: 'chrome', title: 'r/programming - Reddit', url: 'https://www.reddit.com/r/programming' },
    opts
  );
  assert.equal(reddit.blocked, true);
  assert.equal(reddit.action, 'hard_block');

  const news = evaluateWindowGuard(
    { proc: 'msedge', title: 'Tin tức mới - VnExpress', url: 'https://vnexpress.net/thoi-su' },
    opts
  );
  assert.equal(news.blocked, true);
  assert.equal(news.action, 'hard_block');

  // Whitelisted websites -> allowed
  const gh = evaluateWindowGuard(
    { proc: 'chrome', title: 'spaced-board - GitHub', url: 'https://github.com/user/repo' },
    opts
  );
  assert.equal(gh.blocked, false);

  const lc = evaluateWindowGuard(
    { proc: 'chrome', title: 'Two Sum - LeetCode', url: 'https://leetcode.com/problems/two-sum/' },
    opts
  );
  assert.equal(lc.blocked, false);

  // Browser internal / New Tab -> never insta-blocked
  const newTab = evaluateWindowGuard(
    { proc: 'chrome', title: 'New Tab - Google Chrome', url: 'chrome://newtab/' },
    opts
  );
  assert.equal(newTab.blocked, false);

  // YouTube study vs Shorts when allowYoutubeStudy is true vs false
  const ytLecture = evaluateWindowGuard(
    { proc: 'chrome', title: 'CS50 Lecture - YouTube', url: 'https://www.youtube.com/watch?v=abc' },
    opts
  );
  assert.equal(ytLecture.blocked, false);

  const ytShorts = evaluateWindowGuard(
    { proc: 'chrome', title: 'Short clip - YouTube', url: 'https://www.youtube.com/shorts/xyz' },
    opts
  );
  assert.equal(ytShorts.blocked, true);

  const ytBlocked = evaluateWindowGuard(
    { proc: 'chrome', title: 'CS50 Lecture - YouTube', url: 'https://www.youtube.com/watch?v=abc' },
    { ...opts, allowYoutubeStudy: false }
  );
  assert.equal(ytBlocked.blocked, true);

  // Desktop apps: non-whitelisted blocked, whitelisted + system-safe allowed
  const discord = evaluateWindowGuard(
    { proc: 'Discord', title: 'Discord | #general', url: '' },
    opts
  );
  assert.equal(discord.blocked, true);
  assert.equal(discord.action, 'hard_block');

  const vscode = evaluateWindowGuard(
    { proc: 'Code', title: 'App.tsx - Visual Studio Code', url: '' },
    opts
  );
  assert.equal(vscode.blocked, false);

  const figma = evaluateWindowGuard(
    { proc: 'Figma', title: 'Design System - Figma', url: '' },
    opts
  );
  assert.equal(figma.blocked, false);

  for (const safeProc of ['LockIn', 'explorer', 'Taskmgr', 'SearchHost']) {
    const res = evaluateWindowGuard({ proc: safeProc, title: safeProc, url: '' }, opts);
    assert.equal(res.blocked, false, `${safeProc} must always be system-safe`);
  }
});

test('v1.2.9: evaluateWindowGuard nudge & strict_blocklist modes + normalizers', () => {
  const nudgeOpts = {
    mode: 'nudge',
    allowedApps: DEFAULT_ALLOWED_APPS,
    allowedSites: DEFAULT_ALLOWED_SITES,
    allowYoutubeStudy: true,
    customKeywords: ['netflix'],
  };
  const nudgeDiscord = evaluateWindowGuard({ proc: 'Discord', title: 'Discord', url: '' }, nudgeOpts);
  assert.equal(nudgeDiscord.blocked, true);
  assert.equal(nudgeDiscord.action, 'nudge');

  const strictBl = evaluateWindowGuard(
    { proc: 'chrome', title: 'Watch Movie - Netflix', url: 'https://www.netflix.com/browse' },
    { ...nudgeOpts, mode: 'strict_blocklist' }
  );
  assert.equal(strictBl.blocked, true);
  assert.equal(strictBl.action, 'hard_block');

  assert.equal(normalizeAppEntry('  Discord.exe '), 'discord');
  assert.equal(normalizeSiteEntry(' https://www.GitHub.com/trending?q=1 '), 'github.com/trending');
});

test('v1.2.9: native Win32 ShowWindow enforcement & DistractionShield UI wired', () => {
  const mainCjs = fs.readFileSync(path.join(root, 'electron', 'main.cjs'), 'utf8');
  assert.ok(mainCjs.includes("ipcMain.handle('enforce-distraction-block'"));
  assert.ok(mainCjs.includes("ipcMain.handle('list-running-apps'"));
  assert.ok(mainCjs.includes('ShowWindow($h, 6)'));
  assert.ok(fs.existsSync(path.join(root, 'src', 'components', 'settings', 'DistractionShieldSettings.tsx')));
  assert.ok(fs.existsSync(path.join(root, 'src', 'components', 'FocusShieldOverlay.tsx')));
});

test('v1.2.22: YouTube Shorts blocked in all modes (bare URL, #shorts title) & UIA Ctrl+L + App.tsx nudge reaction wired', () => {
  for (const mode of ['nudge', 'strict_blocklist', 'strict_allowlist']) {
    const res = evaluateWindowGuard(
      { proc: 'chrome', title: 'That elephant - YouTube - Google Chrome', url: 'youtube.com/shorts/KpKgzTyT6ds' },
      {
        mode,
        allowedApps: DEFAULT_ALLOWED_APPS,
        allowedSites: DEFAULT_ALLOWED_SITES,
        allowYoutubeStudy: true,
        customKeywords: [],
        lang: 'vi',
      }
    );
    assert.equal(res.blocked, true, `mode=${mode} must block bare YouTube Shorts URL even when allowYoutubeStudy is true`);
    assert.equal(res.label, 'YouTube Shorts');
  }

  const hashTitle = evaluateWindowGuard(
    { proc: 'chrome', title: 'Funny dog #shorts - YouTube - Google Chrome', url: '' },
    { mode: 'nudge', allowedApps: DEFAULT_ALLOWED_APPS, allowedSites: DEFAULT_ALLOWED_SITES, allowYoutubeStudy: true }
  );
  assert.equal(hashTitle.blocked, true);
  assert.equal(hashTitle.label, 'YouTube Shorts');

  const mainCjs = fs.readFileSync(path.join(root, 'electron', 'main.cjs'), 'utf8');
  assert.ok(mainCjs.includes('AccessKeyProperty'));
  assert.ok(mainCjs.includes('"Ctrl+L"'));
  assert.ok(mainCjs.includes('ControlType.TabItem'));
  assert.ok(mainCjs.includes('_cachedAddr') && mainCjs.includes('Start-Sleep -Milliseconds 600'));

  const appTsx = fs.readFileSync(path.join(root, 'src', 'App.tsx'), 'utf8');
  assert.ok(appTsx.includes("triggerIslandReaction(\n          'shield_blocked'") || appTsx.includes("triggerIslandReaction('shield_blocked'"));
  assert.ok(appTsx.includes('{ durationMs: 4200, forceShow: true }'));
});

test('v1.2.28: 6 distraction categories, Smart YouTube filter, explicit blockedSites & closeTab/inspector IPCs', () => {
  assert.equal(ALL_DISTRACTION_CATEGORIES.length, 6);
  assert.equal(classifyYoutubeTitle('CS50 2025 - Lecture 1 - C'), 'allow');
  assert.equal(classifyYoutubeTitle('SƠN TÙNG M-TP | OFFICIAL MUSIC VIDEO'), 'block');

  // Smart YouTube filter catches MV even when allowYoutubeStudy is true, while allowing lectures
  const ytMv = evaluateWindowGuard(
    { proc: 'chrome', title: 'Hit Song - Official Music Video - YouTube', url: 'https://www.youtube.com/watch?v=123' },
    { mode: 'nudge', allowYoutubeStudy: true, smartYoutubeFilter: true }
  );
  assert.equal(ytMv.blocked, true);

  const ytStudy = evaluateWindowGuard(
    { proc: 'chrome', title: 'Giải đề toán đại số - Bài giảng - YouTube', url: 'https://www.youtube.com/watch?v=456' },
    { mode: 'nudge', allowYoutubeStudy: true, smartYoutubeFilter: true }
  );
  assert.equal(ytStudy.blocked, false);

  // Category toggling: disabling shopping allows shopee.vn
  const shopBlocked = evaluateWindowGuard(
    { proc: 'chrome', title: 'Shopee', url: 'https://shopee.vn/' },
    { mode: 'nudge', enabledCategories: ['short_video', 'shopping'] }
  );
  assert.equal(shopBlocked.blocked, true);
  const shopDisabled = evaluateWindowGuard(
    { proc: 'chrome', title: 'Shopee', url: 'https://shopee.vn/' },
    { mode: 'nudge', enabledCategories: ['short_video'] }
  );
  assert.equal(shopDisabled.blocked, false);

  // Explicit blockedSites works cleanly
  const customBlocked = evaluateWindowGuard(
    { proc: 'chrome', title: 'Bilibili Anime', url: 'https://www.bilibili.com/anime' },
    { mode: 'nudge', blockedSites: ['bilibili.com'], enabledCategories: [] }
  );
  assert.equal(customBlocked.blocked, true);

  const mainCjs = fs.readFileSync(path.join(root, 'electron', 'main.cjs'), 'utf8');
  assert.ok(mainCjs.includes('set-window-guard-inspector'), 'expected live inspector IPC');
  assert.ok(mainCjs.includes('CLOSED_TAB'), 'expected optional Ctrl+W closeTab Win32 enforcement');
});

console.log(`\nAll ${passed} distraction-blocker tests passed.`);
