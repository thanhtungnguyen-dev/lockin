const {
  app,
  BrowserWindow,
  Menu,
  Notification,
  Tray,
  desktopCapturer,
  dialog,
  globalShortcut,
  ipcMain,
  nativeImage,
  nativeTheme,
  powerMonitor,
  screen,
  session,
  shell,
} = require('electron');
const { spawn } = require('node:child_process');
const fs = require('node:fs');
const http = require('node:http');
const path = require('node:path');

app.setAppUserModelId(app.isPackaged ? 'com.ntung.ontap' : 'com.ntung.ontap.dev');
app.commandLine.appendSwitch('enable-gpu-rasterization');
app.commandLine.appendSwitch('enable-zero-copy');
app.commandLine.appendSwitch('js-flags', '--max-old-space-size=256 --optimize-for-size');
app.commandLine.appendSwitch('disk-cache-size', String(24 * 1024 * 1024));
app.commandLine.appendSwitch('media-cache-size', String(16 * 1024 * 1024));
app.commandLine.appendSwitch('renderer-process-limit', '3');

const MIME_TYPES = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'application/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.webp': 'image/webp',
  '.avif': 'image/avif',
  '.gif': 'image/gif',
  '.apng': 'image/apng',
  '.mp4': 'video/mp4',
  '.webm': 'video/webm',
  '.woff': 'font/woff',
  '.woff2': 'font/woff2',
  '.json': 'application/json; charset=utf-8',
  '.ico': 'image/x-icon',
  '.wasm': 'application/wasm',
  '.task': 'application/octet-stream',
  '.tflite': 'application/octet-stream',
  '.mp3': 'audio/mpeg',
  '.wav': 'audio/wav',
  '.ogg': 'audio/ogg',
};

const VALID_NAV_VIEWS = new Set(['board', 'learning', 'calendar', 'focus', 'rank', 'settings']);
const ALLOWED_PERMISSIONS = new Set(['notifications', 'media', 'camera']);
const AUTO_BACKUP_DATE_RE = /^\d{4}-\d{2}-\d{2}$/;
const AUTO_BACKUP_FILE_RE = /^ontap-auto-(\d{4}-\d{2}-\d{2})\.json$/;
const MAX_AUTO_BACKUPS = 14;
const MEDIA_ALLOWED_EXTS = new Set([
  '.jpg',
  '.jpeg',
  '.png',
  '.webp',
  '.avif',
  '.gif',
  '.apng',
  '.mp4',
  '.webm',
]);
const MEDIA_FILE_RE = /^bg-[a-z0-9_-]+\.(jpg|jpeg|png|webp|avif|gif|apng|mp4|webm)$/i;
const MAX_MEDIA_BYTES = 60 * 1024 * 1024;
const MEDIA_URL_PREFIX = '/__lockin_media/';
const startMinimized = process.argv.includes('--minimized');
let staticServerPort = null;

function getAutoBackupDir() {
  return path.join(app.getPath('userData'), 'backups');
}

function syncLegacyAutoBackups() {
  try {
    const legacyDir = path.join(app.getPath('appData'), 'spaced-board', 'backups');
    const targetDir = getAutoBackupDir();
    if (path.resolve(legacyDir) === path.resolve(targetDir) || !fs.existsSync(legacyDir)) {
      return;
    }
    fs.mkdirSync(targetDir, { recursive: true });
    for (const name of fs.readdirSync(legacyDir)) {
      if (!AUTO_BACKUP_FILE_RE.test(name)) continue;
      const srcPath = path.join(legacyDir, name);
      const dstPath = path.join(targetDir, name);
      if (fs.existsSync(dstPath)) continue;
      try {
        if (fs.statSync(srcPath).isFile()) {
          fs.copyFileSync(srcPath, dstPath);
        }
      } catch {
        // Ignore single unreadable legacy backup
      }
    }
  } catch {
    // Non-fatal: never block startup
  }
}

function getMediaDir() {
  return path.join(app.getPath('userData'), 'media');
}

const MIN_OS_NOTIFICATION_GAP_MS = 2500;

let mainWindow = null;
let miniClockWindow = null;
let miniClockPos = null;
let miniClockOffsetX = 0;
let miniClockMetrics = { compactW: 120, compactH: 36 };
let ignoreMiniClockMovedUntil = 0;
let miniClockReady = false;
let miniClockDismissed = false;
let miniClockState = {
  active: false,
  timeText: '25:00',
  progress: 0,
  phase: 'focus',
  status: 'active',
  guard: 'off',
  lang: 'vi',
};
let tray = null;
let staticServer = null;
let closeToTray = true;
let isQuitting = false;
let trayNoticeShown = false;
let lastOsNotificationAt = 0;
let lastOsNotificationTag = null;
const activeNotificationsByTag = new Map();
const liveNotifications = new Set();

const iconPath = path.join(__dirname, '..', 'build', 'icon.png');

function resolveMoodIcon(mood) {
  const safeMood = typeof mood === 'string' && /^[a-z0-9-]+$/.test(mood) ? mood : 'neutral';
  const candidates = [
    path.join(__dirname, '..', 'dist', 'app-logos', `${safeMood}.png`),
    path.join(__dirname, '..', 'public', 'app-logos', `${safeMood}.png`),
    iconPath,
  ];
  for (const p of candidates) {
    if (fs.existsSync(p)) {
      const img = nativeImage.createFromPath(p);
      if (!img.isEmpty()) return img;
    }
  }
  return nativeImage.createEmpty();
}

function showNotificationSafe(note) {
  if (!note) return;
  liveNotifications.add(note);
  note.on('close', () => {
    liveNotifications.delete(note);
  });
  if (process.env.LOCKIN_SKIP_SINGLE_INSTANCE === '1') {
    return;
  }
  note.show();
}

const gotTheLock = app.requestSingleInstanceLock();
if (!gotTheLock) {
  app.quit();
} else {
  app.on('second-instance', () => {
    if (mainWindow) {
      if (!mainWindow.isVisible()) mainWindow.show();
      if (mainWindow.isMinimized()) mainWindow.restore();
      mainWindow.focus();
    }
  });
}

function serveMediaRequest(req, res) {
  const reqPath = (req.url || '/').split('?')[0];
  const rawName = decodeURIComponent(reqPath.slice(MEDIA_URL_PREFIX.length));
  const safeName = path.basename(rawName);
  if (!MEDIA_FILE_RE.test(safeName)) {
    res.writeHead(404);
    res.end('Not found');
    return;
  }
  const filePath = path.join(getMediaDir(), safeName);
  if (!fs.existsSync(filePath)) {
    res.writeHead(404);
    res.end('Not found');
    return;
  }
  let stat;
  try {
    stat = fs.statSync(filePath);
    if (!stat.isFile()) {
      res.writeHead(404);
      res.end('Not found');
      return;
    }
  } catch {
    res.writeHead(404);
    res.end('Not found');
    return;
  }

  const ext = path.extname(safeName).toLowerCase();
  const mime = MIME_TYPES[ext] || 'application/octet-stream';
  const total = stat.size;
  const rangeHeader = req.headers.range;

  if (typeof rangeHeader === 'string' && rangeHeader.startsWith('bytes=')) {
    const [startStr, endStr] = rangeHeader.replace(/^bytes=/, '').split('-');
    let start = startStr ? Number.parseInt(startStr, 10) : 0;
    let end = endStr ? Number.parseInt(endStr, 10) : total - 1;
    if (Number.isNaN(start)) start = 0;
    if (Number.isNaN(end) || end >= total) end = total - 1;
    if (start < 0 || start > end || start >= total) {
      res.writeHead(416, { 'Content-Range': `bytes */${total}` });
      res.end();
      return;
    }
    const chunkSize = end - start + 1;
    res.writeHead(206, {
      'Content-Range': `bytes ${start}-${end}/${total}`,
      'Accept-Ranges': 'bytes',
      'Content-Length': chunkSize,
      'Content-Type': mime,
      'Cache-Control': 'public, max-age=31536000, immutable',
    });
    fs.createReadStream(filePath, { start, end }).pipe(res);
    return;
  }

  res.writeHead(200, {
    'Accept-Ranges': 'bytes',
    'Content-Length': total,
    'Content-Type': mime,
    'Cache-Control': 'public, max-age=31536000, immutable',
  });
  fs.createReadStream(filePath).pipe(res);
}

function startStaticServer(distDir) {
  if (staticServer && staticServerPort !== null) {
    return Promise.resolve(staticServerPort);
  }
  const ports = [41739, 41740, 41741, 41742, 41743, 41744, 41745];

  const tryListen = (idx) =>
    new Promise((resolve, reject) => {
      if (idx >= ports.length) {
        reject(new Error('No available port in 41739..41745'));
        return;
      }
      const port = ports[idx];
      const server = http.createServer((req, res) => {
        const reqPath = (req.url || '/').split('?')[0];
        if (reqPath.startsWith(MEDIA_URL_PREFIX)) {
          serveMediaRequest(req, res);
          return;
        }
        if (!distDir || !fs.existsSync(distDir)) {
          res.writeHead(404);
          res.end('Not found');
          return;
        }
        const safeRel = path.normalize(reqPath).replace(/^(\.\.[/\\])+/, '');
        let filePath = path.join(distDir, safeRel === '/' || safeRel === '\\' ? 'index.html' : safeRel);

        if (!fs.existsSync(filePath) || fs.statSync(filePath).isDirectory()) {
          filePath = path.join(distDir, 'index.html');
        }

        const ext = path.extname(filePath).toLowerCase();
        const mime = MIME_TYPES[ext] || 'application/octet-stream';
        fs.readFile(filePath, (err, content) => {
          if (err) {
            res.writeHead(404);
            res.end('Not found');
            return;
          }
          res.writeHead(200, {
            'Content-Type': mime,
            'Content-Length': content.length,
          });
          res.end(content);
        });
      });

      server.once('error', (err) => {
        if (err && err.code === 'EADDRINUSE') {
          resolve(tryListen(idx + 1));
        } else {
          reject(err);
        }
      });

      server.listen(port, '127.0.0.1', () => {
        staticServer = server;
        staticServerPort = port;
        resolve(port);
      });
    });

  return tryListen(0);
}

const MINI_CLOCK_WIDTH = 600;
const MINI_CLOCK_HEIGHT = 260;

function sanitizeThumbnailUrl(v) {
  if (typeof v !== 'string') return '';
  if (/^https:\/\/i\.ytimg\.com\/vi\/[A-Za-z0-9_-]{6,20}\/[a-z0-9_]+\.jpg$/i.test(v)) return v;
  if (/^https:\/\/(?:i\.scdn\.co\/image|mosaic\.scdn\.co\/\d+|image-cdn-[a-z]+\.spotifycdn\.com\/image)\/[A-Za-z0-9_-]+$/i.test(v)) return v;
  return '';
}

function sanitizeMiniClockMusic(raw) {
  const m = raw && typeof raw === 'object' ? raw : {};
  const active = Boolean(m.active);
  const mode = m.lyricMode === 'synced' || m.lyricMode === 'paced' ? m.lyricMode : 'instrumental';
  return {
    active,
    playing: active && Boolean(m.playing),
    title: typeof m.title === 'string' ? m.title.replace(/[\u0000-\u001f]/g, ' ').slice(0, 96) : '',
    artist: typeof m.artist === 'string' ? m.artist.replace(/[\u0000-\u001f]/g, ' ').slice(0, 64) : '',
    thumbnail: sanitizeThumbnailUrl(m.thumbnail),
    lyric: typeof m.lyric === 'string' ? m.lyric.replace(/[\u0000-\u001f]/g, ' ').slice(0, 140) : '',
    nextLyric: typeof m.nextLyric === 'string' ? m.nextLyric.replace(/[\u0000-\u001f]/g, ' ').slice(0, 140) : '',
    lyricMode: mode,
  };
}

function sanitizeMiniClockIsland(raw) {
  const i = raw && typeof raw === 'object' ? raw : {};
  const style =
    i.style === 'liquid_clear' || i.style === 'obsidian' || i.style === 'aurora_edge'
      ? i.style
      : 'dark_glass';
  const size = i.size === 'compact' || i.size === 'wide' ? i.size : 'standard';
  const accent =
    i.accent === 'ice' || i.accent === 'amber' || i.accent === 'cyan' || i.accent === 'lavender'
      ? i.accent
      : 'auto';
  const bgPreset =
    i.bgPreset === 'midnight_glass' ||
    i.bgPreset === 'sakura_mist' ||
    i.bgPreset === 'aurora_borealis' ||
    i.bgPreset === 'sunset_ember'
      ? i.bgPreset
      : 'none';
  const layout =
    i.layout === 'music_stage' || i.layout === 'cinema_bar'
      ? i.layout
      : 'alcove_split';
  const anchor =
    i.anchor === 'below_tabs' || i.anchor === 'bottom_center' || i.anchor === 'bottom_right'
      ? i.anchor
      : 'top_center';
  const ledMode =
    i.ledMode === 'rainbow' ||
    i.ledMode === 'siri' ||
    i.ledMode === 'cyber' ||
    i.ledMode === 'aurora' ||
    i.ledMode === 'sunset' ||
    i.ledMode === 'comet'
      ? i.ledMode
      : 'off';
  const ledSpeed = i.ledSpeed === 'slow' || i.ledSpeed === 'fast' ? i.ledSpeed : 'normal';
  const ledGlow = i.ledGlow === 'subtle' || i.ledGlow === 'vivid' ? i.ledGlow : 'normal';
  return {
    style,
    ledMode,
    ledSpeed,
    ledGlow,
    size,
    accent,
    layout,
    anchor,
    reactionsEnabled: i.reactionsEnabled !== false,
    reactionStyle: i.reactionStyle === 'minimal' || i.reactionStyle === 'milestones' ? i.reactionStyle : 'lively',
    reactionFrequency: i.reactionFrequency === 'frequent' || i.reactionFrequency === 'balanced' ? i.reactionFrequency : 'low',
    reactionCompactSecondary: i.reactionCompactSecondary !== false,
    transparency: clamp01(i.transparency, 0.82),
    bgPreset,
    bgTransparent: i.bgTransparent !== false,
    hideInScreenshots: Boolean(i.hideInScreenshots),
    showCompactLyrics: i.showCompactLyrics !== false,
    showWaveform: i.showWaveform !== false,
    hoverExpand: i.hoverExpand !== false,
    hoverDelay: Boolean(i.hoverDelay),
    alwaysOnMinimize: i.alwaysOnMinimize !== false,
    visibilityMode:
      i.visibilityMode === 'auto_slim' || i.visibilityMode === 'event_only' ? i.visibilityMode : 'always',
    hideOnFullscreen: i.hideOnFullscreen !== false,
    calmMode: Boolean(i.calmMode),
    smartGhost: Boolean(i.smartGhost),
  };
}

const VALID_REACTION_KINDS = new Set([
  'focus_complete',
  'focus_start',
  'focus_patrol',
  'idle_curious',
  'halfway',
  'last_minute',
  'shield_blocked',
  'paused_reminder',
  'break_done',
  'streak_up',
  'music_vibe',
]);

const VALID_REACTION_ACTIONS = new Set([
  'start_break',
  'start_next_focus',
  'resume_focus',
  'open_focus',
]);

function sanitizeReactionBtn(raw) {
  if (!raw || typeof raw !== 'object') return null;
  const action = VALID_REACTION_ACTIONS.has(raw.action) ? raw.action : '';
  const label = typeof raw.label === 'string' ? raw.label.replace(/[\u0000-\u001f]/g, ' ').trim().slice(0, 24) : '';
  if (!action || !label) return null;
  return { label, action };
}

function sanitizeMiniClockReaction(raw) {
  if (!raw || typeof raw !== 'object') return null;
  const kind = VALID_REACTION_KINDS.has(raw.kind) ? raw.kind : '';
  const id = typeof raw.id === 'string' ? raw.id.slice(0, 64) : '';
  const title = typeof raw.title === 'string' ? raw.title.replace(/[\u0000-\u001f]/g, ' ').slice(0, 64) : '';
  if (!kind || !id || !title) return null;
  const subtitle = typeof raw.subtitle === 'string' ? raw.subtitle.replace(/[\u0000-\u001f]/g, ' ').slice(0, 96) : '';
  const dur = Number(raw.durationMs);
  const durationMs = Number.isFinite(dur) ? Math.max(1500, Math.min(9000, Math.round(dur))) : 3800;
  const cta = sanitizeReactionBtn(raw.cta);
  const secondaryCta = sanitizeReactionBtn(raw.secondaryCta);
  return {
    id,
    kind,
    title,
    subtitle,
    durationMs,
    forceShow: Boolean(raw.forceShow),
    ...(cta ? { cta } : {}),
    ...(secondaryCta ? { secondaryCta } : {}),
  };
}

function sanitizeMiniClockPayload(payload) {
  const p = payload && typeof payload === 'object' ? payload : {};
  return {
    pet: Boolean(p.pet),
    active: Boolean(p.active),
    timeText: typeof p.timeText === 'string' && p.timeText.trim() ? p.timeText.slice(0, 16) : '25:00',
    progress: Math.max(0, Math.min(1, Number(p.progress) || 0)),
    phase: p.phase === 'break' ? 'break' : 'focus',
    status: p.status === 'paused' || p.status === 'break-offer' ? p.status : 'active',
    guard: p.guard === 'watching' || p.guard === 'distracted' ? p.guard : 'off',
    lang: p.lang === 'en' ? 'en' : 'vi',
    statusText: typeof p.statusText === 'string' ? p.statusText.replace(/[\u0000-\u001f]/g, ' ').slice(0, 64) : '',
    showAvatar: p.showAvatar !== false,
    initials: typeof p.initials === 'string' ? p.initials.slice(0, 2) : '',
    theme: p.theme === 'light' ? 'light' : 'dark',
    glass: {
      transparency: clamp01(p.glass && p.glass.transparency, 0.78),
      tint: clamp01(p.glass && p.glass.tint, 0.28),
      border: clamp01(p.glass && p.glass.border, 0.94),
      highlights: !(p.glass && p.glass.highlights === false),
    },
    music: sanitizeMiniClockMusic(p.music),
    island: sanitizeMiniClockIsland(p.island),
    distractionAlert:
      typeof p.distractionAlert === 'string'
        ? p.distractionAlert.replace(/[\u0000-\u001f]/g, ' ').slice(0, 80)
        : '',
    distractionDomain:
      typeof p.distractionDomain === 'string'
        ? p.distractionDomain.replace(/[\u0000-\u001f]/g, ' ').slice(0, 80)
        : '',
    distractionLevel: p.distractionLevel === 2 || p.distractionLevel === 3 ? p.distractionLevel : 1,
    distractionCanAllow: Boolean(p.distractionCanAllow),
    distractionAllowValue:
      typeof p.distractionAllowValue === 'string'
        ? p.distractionAllowValue.replace(/[\u0000-\u001f]/g, ' ').slice(0, 96)
        : '',
    distractionAllowKind: p.distractionAllowKind === 'app' ? 'app' : 'site',
    distractionSince:
      Number.isFinite(Number(p.distractionSince)) && Number(p.distractionSince) > 0
        ? Math.floor(Number(p.distractionSince))
        : 0,
    distractionCountdownSec:
      Number.isFinite(Number(p.distractionCountdownSec)) && Number(p.distractionCountdownSec) > 0
        ? Math.min(120, Math.floor(Number(p.distractionCountdownSec)))
        : 0,
    reaction: sanitizeMiniClockReaction(p.reaction),
  };
}

function clamp01(v, fallback) {
  const n = Number(v);
  return Number.isFinite(n) ? Math.max(0, Math.min(1, n)) : fallback;
}

/** Avatar for the mini clock: a data:image URL or null (Mochi). Kept apart so it is not re-sent every tick. */
let miniClockAvatar = null;
function sanitizeMiniClockAvatar(v) {
  if (typeof v !== 'string') return null;
  if (v.length > 400_000 || !/^data:image\/(png|jpe?g|webp|gif);base64,/.test(v)) return null;
  return v;
}
function sendMiniClockAvatar() {
  if (!miniClockWindow || miniClockWindow.isDestroyed() || !miniClockReady) return;
  miniClockWindow.webContents.send('mini-clock-avatar', miniClockAvatar);
}

let miniClockBg = null;
function sendMiniClockBg() {
  if (!miniClockWindow || miniClockWindow.isDestroyed() || !miniClockReady) return;
  miniClockWindow.webContents.send('mini-clock-bg', miniClockBg);
}

const MINI_CLOCK_IDLE_DESTROY_MS = 90_000;
let miniClockIdleDestroyTimer = null;
let lastTriggeredReactionId = '';
let miniClockTempShowTimer = null;

function getAnchorMiniClockBounds(anchor, targetDisplay) {
  let display = targetDisplay;
  if (!display) {
    if (mainWindow && !mainWindow.isDestroyed()) {
      display = screen.getDisplayMatching(mainWindow.getBounds());
    } else {
      display = screen.getPrimaryDisplay();
    }
  }
  const wa = display.workArea;
  const pillH = Math.max(36, Math.round(miniClockMetrics.compactH || 36));
  const pillW = Math.min(STAGE_USABLE_W, Math.max(108, Math.round(miniClockMetrics.compactW || 120)));
  if (anchor === 'below_tabs') {
    return {
      x: Math.round(wa.x + (wa.width - MINI_CLOCK_WIDTH) / 2),
      y: Math.round(wa.y + 30),
      offsetX: 0,
    };
  }
  if (anchor === 'bottom_center') {
    return {
      x: Math.round(wa.x + (wa.width - MINI_CLOCK_WIDTH) / 2),
      y: Math.round(wa.y + wa.height - pillH - STAGE_PAD_TOP - 8),
      offsetX: 0,
    };
  }
  if (anchor === 'bottom_right') {
    const centerRight = wa.x + wa.width - 14 - Math.round(pillW / 2);
    const clamped = clampMiniClockPillCenter(
      centerRight,
      wa.y + wa.height - pillH - STAGE_PAD_TOP - 8,
      display
    );
    return clamped;
  }
  return {
    x: Math.round(wa.x + (wa.width - MINI_CLOCK_WIDTH) / 2),
    y: Math.round(wa.y - 8),
    offsetX: 0,
  };
}

function getTopCenterMiniClockBounds(targetDisplay) {
  const anchor = miniClockState.island?.anchor || 'top_center';
  return getAnchorMiniClockBounds(anchor, targetDisplay);
}

const STAGE_USABLE_W = 572;
const STAGE_PAD_TOP = 20;
const EDGE_GAP = 6;

function clampMiniClockPillCenter(pillCenterX, y, display) {
  const target = display || screen.getPrimaryDisplay();
  const wa = target.workArea;
  const halfW = Math.min(Math.floor(STAGE_USABLE_W / 2), Math.max(48, Math.round(miniClockMetrics.compactW / 2)));
  const minCenter = wa.x + EDGE_GAP + halfW;
  const maxCenter = wa.x + wa.width - EDGE_GAP - halfW;
  const clampedCenter = minCenter <= maxCenter
    ? Math.max(minCenter, Math.min(maxCenter, Math.round(pillCenterX)))
    : Math.round(wa.x + wa.width / 2);

  const minWinX = wa.x;
  const maxWinX = wa.x + wa.width - MINI_CLOCK_WIDTH;
  const desiredWinX = Math.round(clampedCenter - MINI_CLOCK_WIDTH / 2);
  const winX = minWinX <= maxWinX
    ? Math.max(minWinX, Math.min(maxWinX, desiredWinX))
    : Math.round(wa.x + (wa.width - MINI_CLOCK_WIDTH) / 2);

  const maxOffset = Math.max(0, Math.floor(STAGE_USABLE_W / 2) - halfW);
  const rawOffsetX = Math.round(clampedCenter - (winX + MINI_CLOCK_WIDTH / 2));
  const offsetX = Math.max(-maxOffset, Math.min(maxOffset, rawOffsetX));
  const pillH = Math.max(36, Math.round(miniClockMetrics.compactH || 36));
  const minWinY = wa.y - 10;
  const maxWinY = Math.max(minWinY, wa.y + wa.height - pillH - STAGE_PAD_TOP - 4);
  const winY = Math.max(minWinY, Math.min(maxWinY, Math.round(y)));

  return { x: winX, y: winY, offsetX };
}

function clampMiniClockToDisplay(x, y, display) {
  const pillCenterX = Math.round(x) + MINI_CLOCK_WIDTH / 2 + miniClockOffsetX;
  return clampMiniClockPillCenter(pillCenterX, y, display);
}

function applyMiniClockBounds(winX, winY, offsetX = 0) {
  const nextX = Math.round(winX);
  const nextY = Math.round(winY);
  const nextOffsetX = Math.round(offsetX);
  miniClockPos = { x: nextX, y: nextY };
  miniClockOffsetX = nextOffsetX;
  if (!miniClockWindow || miniClockWindow.isDestroyed()) return;
  ignoreMiniClockMovedUntil = Date.now() + 140;
  try {
    miniClockWindow.setPosition(nextX, nextY, false);
  } catch {
    // Ignore if window was destroyed mid-call
  }
  if (miniClockReady) {
    miniClockWindow.webContents.send('mini-clock-offset', miniClockOffsetX);
  }
}

function getDefaultMiniClockBounds() {
  const fallback = getTopCenterMiniClockBounds();
  if (!miniClockPos) return fallback;
  const targetDisplay = screen.getDisplayNearestPoint(miniClockPos);
  return clampMiniClockToDisplay(miniClockPos.x, miniClockPos.y, targetDisplay);
}

function sendMiniClockState(force = false) {
  if (!miniClockWindow || miniClockWindow.isDestroyed() || !miniClockReady) return;
  if (!force && !miniClockWindow.isVisible()) return;
  miniClockWindow.webContents.send('mini-clock-state', miniClockState);
}

let idleTrimTimer = null;
function syncMainWindowThrottling() {
  if (!mainWindow || mainWindow.isDestroyed()) return;
  const isHidden = mainWindow.isMinimized() || !mainWindow.isVisible();
  const isBusy = Boolean(miniClockState.active) || Boolean(miniClockState.music && miniClockState.music.playing);
  const islandVisibleWithReactions = Boolean(
    miniClockWindow &&
      !miniClockWindow.isDestroyed() &&
      miniClockWindow.isVisible() &&
      miniClockState.island?.reactionsEnabled !== false
  );
  try {
    mainWindow.webContents.setBackgroundThrottling(isHidden && !isBusy && !islandVisibleWithReactions);
  } catch {
    // Ignore
  }
  if (isHidden && !isBusy) {
    if (!idleTrimTimer) {
      idleTrimTimer = setTimeout(() => {
        idleTrimTimer = null;
        if (!mainWindow || mainWindow.isDestroyed()) return;
        const stillHidden = mainWindow.isMinimized() || !mainWindow.isVisible();
        const stillBusy = Boolean(miniClockState.active) || Boolean(miniClockState.music && miniClockState.music.playing);
        if (!stillHidden || stillBusy) return;
        try {
          mainWindow.webContents.clearHistory();
          session.defaultSession.flushStorageData();
        } catch {
          // Ignore
        }
      }, 60_000);
    }
  } else if (idleTrimTimer) {
    clearTimeout(idleTrimTimer);
    idleTrimTimer = null;
  }
}

function ensureMiniClockWindow() {
  if (miniClockWindow && !miniClockWindow.isDestroyed()) {
    return miniClockWindow;
  }

  const initial = getDefaultMiniClockBounds();
  const { x, y } = initial;
  miniClockOffsetX = initial.offsetX || 0;
  miniClockReady = false;
  miniClockWindow = new BrowserWindow({
    width: MINI_CLOCK_WIDTH,
    height: MINI_CLOCK_HEIGHT,
    useContentSize: true,
    minWidth: MINI_CLOCK_WIDTH,
    maxWidth: MINI_CLOCK_WIDTH,
    minHeight: MINI_CLOCK_HEIGHT,
    maxHeight: MINI_CLOCK_HEIGHT,
    x,
    y,
    frame: false,
    transparent: true,
    thickFrame: false,
    backgroundColor: '#00000000',
    resizable: false,
    maximizable: false,
    minimizable: false,
    fullscreenable: false,
    skipTaskbar: true,
    alwaysOnTop: true,
    hasShadow: false,
    show: false,
    webPreferences: {
      preload: path.join(__dirname, 'mini-clock-preload.cjs'),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: true,
    },
  });

  try {
    miniClockWindow.setAlwaysOnTop(true, 'screen-saver', 1);
    miniClockWindow.setVisibleOnAllWorkspaces(true, { visibleOnFullScreen: true });
    miniClockWindow.setContentProtection(Boolean(miniClockState.island?.hideInScreenshots));
  } catch {
    // Ignore on platforms/compositors that restrict screen-saver / content protection
  }

  miniClockWindow.on('blur', () => {
    setTimeout(() => {
      if (!miniClockWindow || miniClockWindow.isDestroyed() || !miniClockWindow.isVisible()) return;
      const mainHidden = !mainWindow || mainWindow.isDestroyed() || mainWindow.isMinimized() || !mainWindow.isVisible();
      if (!mainHidden) return;
      try {
        miniClockWindow.setAlwaysOnTop(true, 'screen-saver', 1);
      } catch {
        // Ignore
      }
    }, 120);
  });

  miniClockWindow.on('moved', () => {
    if (!miniClockWindow || miniClockWindow.isDestroyed() || Date.now() < ignoreMiniClockMovedUntil) return;
    const [mx, my] = miniClockWindow.getPosition();
    miniClockPos = { x: mx, y: my };
  });

  miniClockWindow.webContents.on('did-finish-load', () => {
    miniClockReady = true;
    try {
      miniClockWindow.setIgnoreMouseEvents(true, { forward: true });
    } catch {
      // Ignore on unsupported compositors
    }
    miniClockWindow.webContents.send('mini-clock-offset', miniClockOffsetX);
    sendMiniClockAvatar();
    sendMiniClockBg();
    sendMiniClockState(true);
  });

  miniClockWindow.on('closed', () => {
    miniClockWindow = null;
    miniClockReady = false;
  });

  void miniClockWindow.loadFile(path.join(__dirname, 'mini-clock.html'));
  return miniClockWindow;
}

let miniClockHiddenByFullscreen = false;
let fullscreenWatchTimer = null;
let fullscreenCheckBusy = false;

function stopFullscreenWatcher() {
  if (fullscreenWatchTimer) {
    clearInterval(fullscreenWatchTimer);
    fullscreenWatchTimer = null;
  }
  miniClockHiddenByFullscreen = false;
}

function checkForegroundFullscreenWin32() {
  if (process.platform !== 'win32' || fullscreenCheckBusy) return;
  if (!miniClockWindow || miniClockWindow.isDestroyed()) return;
  if (miniClockState.island?.hideOnFullscreen === false) {
    if (miniClockHiddenByFullscreen) {
      miniClockHiddenByFullscreen = false;
      if (!miniClockWindow.isVisible()) miniClockWindow.showInactive();
    }
    return;
  }
  fullscreenCheckBusy = true;
  const psCmd = [
    'Add-Type -TypeDefinition \'using System; using System.Runtime.InteropServices; public class Win32FS { [StructLayout(LayoutKind.Sequential)] public struct RECT { public int L,T,R,B; } [StructLayout(LayoutKind.Sequential)] public struct MON { public int cb; public RECT rcMon; public RECT rcWork; public uint fl; } [DllImport("user32.dll")] public static extern IntPtr GetForegroundWindow(); [DllImport("user32.dll")] public static extern bool GetWindowRect(IntPtr h, out RECT r); [DllImport("user32.dll")] public static extern IntPtr MonitorFromWindow(IntPtr h, uint fl); [DllImport("user32.dll")] public static extern bool GetMonitorInfo(IntPtr m, ref MON i); [DllImport("user32.dll")] public static extern uint GetWindowThreadProcessId(IntPtr h, out uint p); [DllImport("user32.dll", CharSet=CharSet.Unicode)] public static extern int GetClassName(IntPtr h, System.Text.StringBuilder s, int m); [DllImport("user32.dll")] public static extern int GetWindowLong(IntPtr h, int nIndex); [DllImport("shell32.dll")] public static extern int SHQueryUserNotificationState(out int pquns); }\';',
    '$uns = 0; if ([Win32FS]::SHQueryUserNotificationState([ref]$uns) -eq 0 -and ($uns -eq 3 -or $uns -eq 4)) { Write-Output "YES"; exit 0 }',
    '$h = [Win32FS]::GetForegroundWindow(); if ($h -eq [IntPtr]::Zero) { Write-Output "NO"; exit 0 }',
    '$cls = New-Object System.Text.StringBuilder 64; [void][Win32FS]::GetClassName($h, $cls, 64); $cn = $cls.ToString();',
    'if ($cn -eq "Progman" -or $cn -eq "WorkerW" -or $cn -eq "Shell_TrayWnd") { Write-Output "NO"; exit 0 }',
    '$pidOut = 0; [void][Win32FS]::GetWindowThreadProcessId($h, [ref]$pidOut);',
    '$pname = ""; if ($pidOut -gt 0) { $pname = (Get-Process -Id $pidOut -ErrorAction SilentlyContinue).ProcessName }',
    'if ($pname -and $pname.ToLowerInvariant() -eq "lockin") { Write-Output "NO"; exit 0 }',
    '$style = [Win32FS]::GetWindowLong($h, -16);',
    'if (($style -band 0x00C00000) -eq 0x00C00000) { Write-Output "NO"; exit 0 }',
    '$r = New-Object Win32FS+RECT; if (-not [Win32FS]::GetWindowRect($h, [ref]$r)) { Write-Output "NO"; exit 0 }',
    '$mon = [Win32FS]::MonitorFromWindow($h, 2); $mi = New-Object Win32FS+MON; $mi.cb = [System.Runtime.InteropServices.Marshal]::SizeOf([type][Win32FS+MON]);',
    'if (-not [Win32FS]::GetMonitorInfo($mon, [ref]$mi)) { Write-Output "NO"; exit 0 }',
    '$fs = ($r.L -le $mi.rcMon.L + 1) -and ($r.T -le $mi.rcMon.T + 1) -and ($r.R -ge $mi.rcMon.R - 1) -and ($r.B -ge $mi.rcMon.B - 1);',
    'if ($fs) { Write-Output "YES" } else { Write-Output "NO" }',
  ].join(' ');
  const proc = spawn(
    'powershell.exe',
    ['-NoProfile', '-NonInteractive', '-WindowStyle', 'Hidden', '-Command', psCmd],
    { windowsHide: true, stdio: ['ignore', 'pipe', 'ignore'] }
  );
  let out = '';
  const killer = setTimeout(() => {
    try { proc.kill(); } catch {}
    fullscreenCheckBusy = false;
  }, 1800);
  proc.stdout?.on('data', (d) => { out += d.toString('utf8'); });
  proc.on('exit', () => {
    clearTimeout(killer);
    fullscreenCheckBusy = false;
    if (!miniClockWindow || miniClockWindow.isDestroyed()) return;
    if (miniClockState.island?.hideOnFullscreen === false) return;
    const isFs = out.trim() === 'YES';
    if (isFs) {
      if (miniClockWindow.isVisible()) {
        miniClockHiddenByFullscreen = true;
        miniClockWindow.hide();
      }
    } else if (miniClockHiddenByFullscreen) {
      miniClockHiddenByFullscreen = false;
      const mainHidden = !mainWindow || mainWindow.isDestroyed() || mainWindow.isMinimized() || !mainWindow.isVisible();
      if (mainHidden && !miniClockWindow.isVisible()) {
        miniClockWindow.showInactive();
      }
    }
  });
}

function syncFullscreenWatcher() {
  if (process.platform !== 'win32') return;
  const shouldWatch = Boolean(
    miniClockWindow &&
      !miniClockWindow.isDestroyed() &&
      miniClockState.island?.hideOnFullscreen !== false
  );
  if (!shouldWatch) {
    stopFullscreenWatcher();
    return;
  }
  if (!fullscreenWatchTimer) {
    fullscreenWatchTimer = setInterval(checkForegroundFullscreenWin32, 2500);
  }
}

function showMiniClock() {
  if (miniClockIdleDestroyTimer) {
    clearTimeout(miniClockIdleDestroyTimer);
    miniClockIdleDestroyTimer = null;
  }
  const win = ensureMiniClockWindow();
  if (!win.isVisible() && !miniClockHiddenByFullscreen) {
    win.showInactive();
  }
  sendMiniClockState(true);
  try {
    win.webContents.setBackgroundThrottling(false);
    win.setContentProtection(Boolean(miniClockState.island?.hideInScreenshots));
  } catch {
    // Ignore
  }
  try {
    win.setAlwaysOnTop(true, 'screen-saver', 1);
  } catch {
    // Ignore
  }
  syncMainWindowThrottling();
  syncFullscreenWatcher();
}

function hideMiniClock() {
  stopFullscreenWatcher();
  if (miniClockTempShowTimer) {
    clearTimeout(miniClockTempShowTimer);
    miniClockTempShowTimer = null;
  }
  if (miniClockIdleDestroyTimer) {
    clearTimeout(miniClockIdleDestroyTimer);
    miniClockIdleDestroyTimer = null;
  }
  if (!miniClockWindow || miniClockWindow.isDestroyed()) return;
  try {
    miniClockWindow.webContents.setBackgroundThrottling(true);
  } catch {
    // Ignore
  }
  if (miniClockWindow.isVisible()) {
    miniClockWindow.hide();
  }
  miniClockIdleDestroyTimer = setTimeout(() => {
    miniClockIdleDestroyTimer = null;
    if (miniClockWindow && !miniClockWindow.isDestroyed() && !miniClockWindow.isVisible() && !miniClockHiddenByFullscreen) {
      try {
        miniClockWindow.destroy();
      } catch {
        // Ignore
      }
      miniClockWindow = null;
      miniClockReady = false;
    }
  }, MINI_CLOCK_IDLE_DESTROY_MS);
}

function moveMiniClockToNextDisplay() {
  const displays = screen.getAllDisplays();
  if (!displays.length) return;
  const win = ensureMiniClockWindow();
  const currentDisplay = screen.getDisplayMatching(win.getBounds());
  const idx = displays.findIndex((d) => d.id === currentDisplay.id);
  const nextDisplay = displays[(idx + 1) % displays.length];
  const pos = getTopCenterMiniClockBounds(nextDisplay);
  applyMiniClockBounds(pos.x, pos.y, 0);
  miniClockDismissed = false;
  showMiniClock();
}

function showAndNavigate(targetView = 'board') {
  if (!mainWindow || mainWindow.isDestroyed()) return;
  const safeView = VALID_NAV_VIEWS.has(targetView) ? targetView : 'board';
  if (mainWindow.isMinimized()) mainWindow.restore();
  mainWindow.show();
  if (process.platform === 'win32') {
    mainWindow.setAlwaysOnTop(true);
    mainWindow.focus();
    mainWindow.setAlwaysOnTop(false);
  } else {
    mainWindow.focus();
  }
  mainWindow.webContents.send('navigate', safeView);
}

function createCrispTrayIcon() {
  if (!fs.existsSync(iconPath)) {
    return nativeImage.createEmpty();
  }
  const source = nativeImage.createFromPath(iconPath);
  if (source.isEmpty()) {
    return source;
  }

  try {
    const multiDpi = nativeImage.createEmpty();
    const img1x = source.resize({ width: 16, height: 16, quality: 'best' });
    const img2x = source.resize({ width: 32, height: 32, quality: 'best' });
    multiDpi.addRepresentation({
      scaleFactor: 1.0,
      width: 16,
      height: 16,
      buffer: img1x.toPNG(),
    });
    multiDpi.addRepresentation({
      scaleFactor: 2.0,
      width: 32,
      height: 32,
      buffer: img2x.toPNG(),
    });
    return multiDpi;
  } catch {
    return source.resize({ width: 16, height: 16, quality: 'best' });
  }
}

function createTray() {
  if (tray) return;
  const img = createCrispTrayIcon();
  tray = new Tray(img);
  tray.setToolTip('LockIn – Tập trung, Lên kế hoạch & Học lặp lại');

  const sendTrayFocusAction = (action) => {
    if (mainWindow && !mainWindow.isDestroyed()) {
      mainWindow.webContents.send('tray-focus-action', action);
    }
  };

  const menu = Menu.buildFromTemplate([
    {
      label: 'Phòng tập trung',
      click: () => showAndNavigate('focus'),
    },
    {
      label: 'Mở LockIn',
      click: () => showAndNavigate('board'),
    },
    { type: 'separator' },
    {
      label: 'Bắt đầu Focus 25p',
      click: () => sendTrayFocusAction('start_25'),
    },
    {
      label: 'Bắt đầu Focus 50p',
      click: () => sendTrayFocusAction('start_50'),
    },
    {
      label: 'Tạm dừng / Tiếp tục',
      click: () => sendTrayFocusAction('toggle_pause'),
    },
    {
      label: 'Bật/Tắt Yên tĩnh',
      click: () => sendTrayFocusAction('toggle_quiet'),
    },
    { type: 'separator' },
    {
      label: 'Hiện đồng hồ nổi',
      click: () => {
        miniClockDismissed = false;
        if (miniClockState.active) {
          showMiniClock();
        } else {
          showAndNavigate('focus');
        }
      },
    },
    {
      label: 'Chuyển đồng hồ nổi sang màn hình kế tiếp',
      click: () => moveMiniClockToNextDisplay(),
    },
    { type: 'separator' },
    {
      label: 'Thoát',
      click: () => {
        isQuitting = true;
        app.quit();
      },
    },
  ]);

  tray.setContextMenu(menu);
  tray.on('click', () => showAndNavigate('focus'));
}

async function createWindow() {
  const defaultAppIcon = resolveMoodIcon('neutral');
  const winOpts = {
    width: 1480,
    height: 920,
    minWidth: 960,
    minHeight: 620,
    title: 'LockIn',
    icon: !defaultAppIcon.isEmpty() ? defaultAppIcon : undefined,
    titleBarStyle: 'hidden',
    titleBarOverlay: {
      color: nativeTheme.shouldUseDarkColors ? '#141118' : '#fbf8f2',
      symbolColor: nativeTheme.shouldUseDarkColors ? '#e7e2d8' : '#3b4252',
      height: 44,
    },
    backgroundColor: nativeTheme.shouldUseDarkColors ? '#141118' : '#fbf8f2',
    show: false,
    webPreferences: {
      preload: path.join(__dirname, 'preload.cjs'),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: true,
      backgroundThrottling: false,
    },
  };

  if (process.platform === 'win32') {
    winOpts.backgroundMaterial = 'mica';
  }

  try {
    mainWindow = new BrowserWindow(winOpts);
  } catch {
    delete winOpts.backgroundMaterial;
    mainWindow = new BrowserWindow(winOpts);
  }
  if (!defaultAppIcon.isEmpty() && mainWindow && !mainWindow.isDestroyed()) {
    mainWindow.setIcon(defaultAppIcon);
  }

  mainWindow.once('ready-to-show', () => {
    if (!startMinimized) {
      mainWindow.show();
    }
    if (process.platform === 'win32' && typeof mainWindow.setThumbarButtons === 'function') {
      try {
        const makeBitmapIcon = (drawFn) => {
          const w = 16;
          const h = 16;
          const buf = Buffer.alloc(w * h * 4, 0);
          for (let y = 0; y < h; y++) {
            for (let x = 0; x < w; x++) {
              const px = drawFn(x, y);
              if (!px) continue;
              const idx = (y * w + x) * 4;
              buf[idx] = px[2]; // B
              buf[idx + 1] = px[1]; // G
              buf[idx + 2] = px[0]; // R
              buf[idx + 3] = px[3]; // A
            }
          }
          return nativeImage.createFromBitmap(buf, { width: w, height: h });
        };
        const playIcon = makeBitmapIcon((x, y) => {
          if (x >= 4 && x <= 13) {
            const half = (13 - x) * 0.55;
            if (Math.abs(y - 7.5) <= half + 0.5) return [255, 138, 61, 255];
          }
          return null;
        });
        const pauseIcon = makeBitmapIcon((x, y) => {
          if (y >= 3 && y <= 12 && ((x >= 4 && x <= 6) || (x >= 9 && x <= 11))) {
            return [241, 245, 249, 255];
          }
          return null;
        });
        mainWindow.setThumbarButtons([
          {
            tooltip: 'LockIn — Focus 25p',
            icon: playIcon,
            click: () => {
              if (mainWindow && !mainWindow.isDestroyed()) {
                mainWindow.webContents.send('tray-focus-action', 'start_25');
              }
            },
          },
          {
            tooltip: 'LockIn — Tạm dừng / Tiếp tục',
            icon: pauseIcon,
            click: () => {
              if (mainWindow && !mainWindow.isDestroyed()) {
                mainWindow.webContents.send('tray-focus-action', 'toggle_pause');
              }
            },
          },
        ]);
      } catch {
        // Ignore on unsupported shells
      }
    }
  });

  // Keep the renderer in sync when fullscreen changes from outside the app (OS shortcut, etc.)
  const sendFullscreen = () => {
    if (!mainWindow || mainWindow.isDestroyed()) return;
    mainWindow.webContents.send('fullscreen-changed', mainWindow.isFullScreen());
  };
  mainWindow.on('enter-full-screen', sendFullscreen);
  mainWindow.on('leave-full-screen', sendFullscreen);

  // backgroundThrottling is off, so the renderer never sees `document.hidden` on minimize;
  // tell it directly so the shared VFX loop can pause.
  const sendWindowVisibility = () => {
    if (!mainWindow || mainWindow.isDestroyed()) return;
    const hidden = mainWindow.isMinimized() || !mainWindow.isVisible();
    mainWindow.webContents.send('window-visibility', hidden);
    syncMainWindowThrottling();
  };
  for (const ev of ['minimize', 'restore', 'hide', 'show']) mainWindow.on(ev, sendWindowVisibility);

  mainWindow.on('minimize', () => {
    if (miniClockTempShowTimer) {
      clearTimeout(miniClockTempShowTimer);
      miniClockTempShowTimer = null;
    }
    const allowIdle = miniClockState.island?.alwaysOnMinimize !== false;
    if (!miniClockDismissed && (allowIdle || miniClockState.active)) {
      showMiniClock();
    }
  });
  mainWindow.on('hide', () => {
    if (miniClockTempShowTimer) {
      clearTimeout(miniClockTempShowTimer);
      miniClockTempShowTimer = null;
    }
    const allowIdle = miniClockState.island?.alwaysOnMinimize !== false;
    if (!miniClockDismissed && (allowIdle || miniClockState.active)) {
      showMiniClock();
    }
  });
  mainWindow.on('restore', () => {
    miniClockDismissed = false;
    hideMiniClock();
  });
  mainWindow.on('show', () => {
    if (mainWindow && !mainWindow.isDestroyed() && !mainWindow.isMinimized() && mainWindow.isVisible()) {
      miniClockDismissed = false;
      if (!miniClockTempShowTimer) {
        hideMiniClock();
      }
    }
  });
  mainWindow.on('focus', () => {
    if (mainWindow && !mainWindow.isDestroyed() && !mainWindow.isMinimized() && mainWindow.isVisible()) {
      miniClockDismissed = false;
      if (!miniClockTempShowTimer) {
        hideMiniClock();
      }
    }
  });

  mainWindow.on('close', (e) => {
    if (!isQuitting && closeToTray) {
      e.preventDefault();
      mainWindow.hide();
      if (!trayNoticeShown && Notification.isSupported()) {
        trayNoticeShown = true;
        const trayNote = new Notification({
          title: 'LockIn đang chạy nền',
          body: 'LockIn vẫn chạy nền ở khay hệ thống để nhắc bạn ôn tập đúng giờ.',
          icon: fs.existsSync(iconPath) ? iconPath : undefined,
          silent: true,
        });
        trayNote.on('click', () => showAndNavigate('board'));
        trayNote.show();
      }
    }
  });

  mainWindow.webContents.setWindowOpenHandler(({ url }) => {
    if (url.startsWith('http://') || url.startsWith('https://')) {
      shell.openExternal(url).catch(() => {});
    }
    return { action: 'deny' };
  });

  const devUrl = process.env.VITE_DEV_SERVER_URL;
  const distDir = path.join(__dirname, '..', 'dist');
  const port = await startStaticServer(distDir);
  if (devUrl) {
    await mainWindow.loadURL(devUrl);
  } else {
    await mainWindow.loadURL(`http://127.0.0.1:${port}/`);
  }
}

const AD_BLOCKED_DOMAINS = [
  'doubleclick.net',
  'googlesyndication.com',
  'googleadservices.com',
  '2mdn.net',
  'google-analytics.com',
  'googletagmanager.com',
  'imasdk.googleapis.com',
  'fundingchoicesmessages.google.com',
  'ads.youtube.com',
];

const AD_SERVICE_HOST_RE = /^adservice\.google\.[a-z.]+$/;

const YOUTUBE_AD_PATH_PREFIXES = [
  '/pagead/',
  '/api/stats/ads',
  '/api/stats/atr',
  '/ptracking',
  '/get_midroll_info',
  '/ad_data_204',
  '/pcs/activeview',
  '/youtubei/v1/log_event',
  '/youtubei/v1/player/ad_break',
  '/csi_204',
  '/error_204',
];

function matchesDomain(host, domain) {
  return host === domain || host.endsWith(`.${domain}`);
}

function isPlaybackSafeHost(host) {
  return (
    host === '127.0.0.1' ||
    host === 'localhost' ||
    matchesDomain(host, 'googlevideo.com') ||
    matchesDomain(host, 'ytimg.com') ||
    matchesDomain(host, 'ggpht.com') ||
    host === 'fonts.googleapis.com' ||
    host === 'fonts.gstatic.com'
  );
}

function shouldBlockAdRequest(rawUrl) {
  let parsed;
  try {
    parsed = new URL(rawUrl);
  } catch {
    return false;
  }

  const host = parsed.hostname.toLowerCase();
  if (isPlaybackSafeHost(host)) return false;

  if (AD_SERVICE_HOST_RE.test(host)) return true;
  for (const domain of AD_BLOCKED_DOMAINS) {
    if (matchesDomain(host, domain)) return true;
  }

  const pathname = parsed.pathname;
  if (host === 'play.google.com' && pathname.startsWith('/log')) {
    return true;
  }

  if (matchesDomain(host, 'youtube.com') || matchesDomain(host, 'youtube-nocookie.com')) {
    if (pathname === '/pagead') return true;
    for (const prefix of YOUTUBE_AD_PATH_PREFIXES) {
      if (pathname.startsWith(prefix)) return true;
    }
  }

  return false;
}

function setupYouTubeAdFilter(targetSession) {
  targetSession.webRequest.onBeforeRequest(
    { urls: ['http://*/*', 'https://*/*'] },
    (details, callback) => {
      if (shouldBlockAdRequest(details.url)) {
        callback({ cancel: true });
        return;
      }
      callback({});
    }
  );
}

/**
 * YouTube refuses many embeds (rights-managed music especially: "This video is unavailable",
 * error 152/153) when the embedding page identifies itself as a local address — and the app is
 * served from http://127.0.0.1:<port>. YouTube's guidance for apps that embed the player is to
 * send a Referer identifying the app as https://<app id>. Only YouTube requests whose Referer is
 * local or missing are rewritten; everything else is left untouched.
 */
const YOUTUBE_EMBED_REFERER = 'https://com.ntung.ontap/';

function isLocalReferer(value) {
  if (!value) return true;
  try {
    const host = new URL(value).hostname;
    return host === '127.0.0.1' || host === 'localhost' || host === '[::1]';
  } catch {
    return true;
  }
}

function setupYouTubeReferer(targetSession) {
  targetSession.webRequest.onBeforeSendHeaders(
    {
      urls: [
        'https://www.youtube.com/*',
        'https://youtube.com/*',
        'https://www.youtube-nocookie.com/*',
        'https://youtube-nocookie.com/*',
      ],
    },
    (details, callback) => {
      const headers = details.requestHeaders;
      const refKey = Object.keys(headers).find((k) => k.toLowerCase() === 'referer');
      if (isLocalReferer(refKey ? headers[refKey] : '')) {
        if (refKey) delete headers[refKey];
        headers.Referer = YOUTUBE_EMBED_REFERER;
      }
      callback({ requestHeaders: headers });
    }
  );
}

app.whenReady().then(async () => {
  const reclampMiniClockOnDisplayChange = () => {
    if (miniClockPos) {
      const targetDisplay = screen.getDisplayNearestPoint(miniClockPos);
      const clamped = clampMiniClockToDisplay(miniClockPos.x, miniClockPos.y, targetDisplay);
      miniClockPos = { x: clamped.x, y: clamped.y };
      miniClockOffsetX = clamped.offsetX;
    }
    if (miniClockWindow && !miniClockWindow.isDestroyed()) {
      if (miniClockPos) {
        applyMiniClockBounds(miniClockPos.x, miniClockPos.y, miniClockOffsetX);
      } else {
        const nextBounds = getDefaultMiniClockBounds();
        applyMiniClockBounds(nextBounds.x, nextBounds.y, nextBounds.offsetX || 0);
      }
    }
  };
  screen.on('display-removed', reclampMiniClockOnDisplayChange);
  screen.on('display-metrics-changed', reclampMiniClockOnDisplayChange);
  setupYouTubeAdFilter(session.defaultSession);
  setupYouTubeReferer(session.defaultSession);

  // Allow camera (media) for local Focus Guard ML and native notifications cleanly
  // display-capture (system-audio loopback for music VFX) is granted only to LockIn's own
  // top-level page — never to the embedded YouTube player or any other origin.
  const isAppOrigin = (url) => {
    if (typeof url !== 'string' || !url) return false;
    try {
      const origin = new URL(url).origin;
      if (staticServerPort !== null && origin === `http://127.0.0.1:${staticServerPort}`) return true;
      const devUrl = process.env.VITE_DEV_SERVER_URL;
      return Boolean(devUrl) && origin === new URL(devUrl).origin;
    } catch {
      return false;
    }
  };
  const allowPermission = (webContents, permission, origin, isMainFrame) => {
    if (ALLOWED_PERMISSIONS.has(permission)) return true;
    if (permission !== 'display-capture') return false;
    return Boolean(
      isMainFrame &&
        webContents &&
        mainWindow &&
        !mainWindow.isDestroyed() &&
        webContents === mainWindow.webContents &&
        isAppOrigin(origin || webContents.getURL()),
    );
  };

  session.defaultSession.setPermissionCheckHandler((webContents, permission, requestingOrigin, details) => {
    return allowPermission(webContents, permission, requestingOrigin, details?.isMainFrame !== false);
  });

  session.defaultSession.setPermissionRequestHandler((webContents, permission, callback, details) => {
    callback(allowPermission(webContents, permission, details?.requestingUrl, details?.isMainFrame !== false));
  });

  // Enable Windows WASAPI system audio loopback for real-time YouTube audio-reactive VFX.
  session.defaultSession.setDisplayMediaRequestHandler(async (request, callback) => {
    const frameUrl = request?.frame?.url ?? request?.securityOrigin ?? '';
    const fromMainFrame = !request?.frame || request.frame === request.frame.top;
    if (!fromMainFrame || !isAppOrigin(frameUrl)) {
      callback({});
      return;
    }
    try {
      const sources = await desktopCapturer.getSources({ types: ['screen'] });
      if (sources.length > 0) {
        callback({ video: sources[0], audio: 'loopback' });
        return;
      }
    } catch {
      // Fallback cleanly when desktop capture is unavailable
    }
    callback({});
  });

  ipcMain.on('app-logo-icon', (event, dataUrl, tooltip) => {
    if (event.sender !== mainWindow?.webContents) return;
    if (typeof dataUrl !== 'string' || !dataUrl.startsWith('data:image/png;base64,') || dataUrl.length > 350000) return;
    try {
      const img = nativeImage.createFromDataURL(dataUrl);
      if (img.isEmpty()) return;
      if (mainWindow && !mainWindow.isDestroyed()) {
        mainWindow.setIcon(img);
      }
      if (tray && !tray.isDestroyed()) {
        tray.setImage(img.resize({ width: 24, height: 24 }));
        if (typeof tooltip === 'string' && tooltip.trim()) {
          tray.setToolTip(tooltip.trim().slice(0, 120));
        }
      }
    } catch {
      // ignore invalid dynamic icon payload
    }
  });

  ipcMain.on('streak-brand',(event,stage,streak)=>{
    if(event.sender!==mainWindow?.webContents || !['neutral','watch','worried','red','saved'].includes(stage)) return;
    if (process.platform === 'win32' && mainWindow && !mainWindow.isDestroyed()) {
      const count = Math.min(10, Math.max(0, Math.floor(Number(streak) || 0)));
      const badge = stage === 'red' ? 'red' : String(count);
      const overlay = stage === 'neutral' && !count ? null : nativeImage.createFromPath(path.join(__dirname, 'branding', 'badge-' + badge + '.png'));
      mainWindow.setOverlayIcon(overlay, stage === 'red' ? '!' : String(streak));
    }
  });
  ipcMain.on('streak-reminder',(event,stage,lang,payload)=>{
    if(event.sender!==mainWindow?.webContents || !Notification.isSupported()) return;
    const vi=lang!=='en';
    const action=vi?'Vào Focus 5 phút giữ Streak':'Start a 5-minute Focus';
    const title=(typeof payload?.title==='string' && payload.title.trim()) ? payload.title.trim() : (vi?'Mochi đang đợi bạn':'Mochi is waiting');
    const body=(typeof payload?.body==='string' && payload.body.trim()) ? payload.body.trim() : (stage==='red'?(vi?'Sắp sang ngày mới! Cùng cứu ngọn lửa nào.':'Midnight is close. Save your flame!'):action);
    const noteIcon = resolveMoodIcon(payload?.mood);
    const note = new Notification({
      title,
      body,
      ...(noteIcon.isEmpty() ? {} : { icon: noteIcon }),
      ...(process.platform === 'darwin' ? { actions: [{ type: 'button', text: action }] } : {}),
    });
    let handled = false;
    const start = () => {
      if (handled) return;
      handled = true;
      showAndNavigate('focus');
      mainWindow?.webContents.send('global-action', 'streak-focus');
    };
    note.on('click', start);
    note.on('action', start);
    showNotificationSafe(note);
  });
  ipcMain.handle('notify', (_event, payload) => {
    if (!Notification.isSupported()) return;

    const targetView = payload?.targetView === 'focus' ? 'focus' : 'board';
    const isWindowActive = Boolean(
      mainWindow &&
        mainWindow.isVisible() &&
        !mainWindow.isMinimized() &&
        mainWindow.isFocused()
    );

    // Suppress redundant OS toast when the app window is already visible & focused
    // and caller marked this alert as background-only (in-app UI already displayed it).
    if (Boolean(payload?.onlyWhenBackground) && isWindowActive) {
      return;
    }

    const tag = typeof payload?.tag === 'string' && payload.tag.trim() ? payload.tag.trim() : null;
    const isTestNotification = Boolean(tag && tag.startsWith('test-'));
    const isSameTagReplacement = Boolean(
      tag && (activeNotificationsByTag.has(tag) || tag === lastOsNotificationTag)
    );
    const nowMs = Date.now();

    // Global anti-burst spacing: prevent distinct non-test OS toasts from stacking within 2.5s.
    if (
      !isTestNotification &&
      !isSameTagReplacement &&
      lastOsNotificationAt > 0 &&
      nowMs - lastOsNotificationAt < MIN_OS_NOTIFICATION_GAP_MS
    ) {
      return;
    }

    // Suppress Windows system beep only when the window is visible & focused and
    // the renderer explicitly requested silent (because it already played custom Web Audio).
    // When minimized or hidden in tray, let Windows play its native notification chime.
    const shouldSilence = isWindowActive && Boolean(payload?.silent);

    if (tag && activeNotificationsByTag.has(tag)) {
      try {
        activeNotificationsByTag.get(tag).close();
      } catch {
        // Ignore if already dismissed
      }
      activeNotificationsByTag.delete(tag);
    }

    const noteIcon = resolveMoodIcon(payload?.mood);
    const note = new Notification({
      title: payload?.title || 'LockIn',
      body: payload?.body || '',
      ...(noteIcon.isEmpty() ? {} : { icon: noteIcon }),
      silent: shouldSilence,
    });
    if (tag) {
      activeNotificationsByTag.set(tag, note);
      note.on('close', () => {
        if (activeNotificationsByTag.get(tag) === note) {
          activeNotificationsByTag.delete(tag);
        }
      });
    }
    note.on('click', () => {
      if (tag && activeNotificationsByTag.get(tag) === note) {
        activeNotificationsByTag.delete(tag);
      }
      showAndNavigate(targetView);
    });
    lastOsNotificationAt = nowMs;
    lastOsNotificationTag = tag;
    showNotificationSafe(note);
  });

  ipcMain.handle('set-launch-at-startup', (_event, payload) => {
    const enabled =
      typeof payload === 'boolean' ? payload : Boolean(payload && payload.enabled);
    const minimized =
      typeof payload === 'object' && payload !== null ? Boolean(payload.minimized) : false;
    if (process.windowsStore) {
      return {
        ok: true,
        openAtLogin: false,
        minimized: false,
        isPackaged: app.isPackaged,
        storeManaged: true,
      };
    }
    try {
      app.setLoginItemSettings({
        openAtLogin: enabled,
        args: enabled && minimized ? ['--minimized'] : [],
      });
      return {
        ok: true,
        openAtLogin: enabled,
        minimized: Boolean(enabled && minimized),
        isPackaged: app.isPackaged,
      };
    } catch (err) {
      return {
        ok: false,
        openAtLogin: false,
        minimized: false,
        isPackaged: app.isPackaged,
        error: String(err),
      };
    }
  });

  ipcMain.handle('get-startup-status', () => {
    if (process.windowsStore) {
      return {
        openAtLogin: false,
        minimized: false,
        isPackaged: app.isPackaged,
        storeManaged: true,
      };
    }
    try {
      const base = app.getLoginItemSettings();
      const withMin = app.getLoginItemSettings({ args: ['--minimized'] });
      const openAtLogin = Boolean(base.openAtLogin || withMin.openAtLogin);
      const minimized = Boolean(withMin.openAtLogin);
      return {
        openAtLogin,
        minimized,
        isPackaged: app.isPackaged,
      };
    } catch {
      return {
        openAtLogin: false,
        minimized: false,
        isPackaged: app.isPackaged,
      };
    }
  });

  ipcMain.handle('set-titlebar-theme', (_event, payload) => {
    if (!mainWindow || mainWindow.isDestroyed()) return false;
    const dark = payload === 'dark' || Boolean(payload && typeof payload === 'object' && payload.dark);
    const transparent = Boolean(payload && typeof payload === 'object' && payload.transparent);
    try {
      if (typeof mainWindow.setTitleBarOverlay === 'function') {
        mainWindow.setTitleBarOverlay({
          color: transparent ? '#00000000' : dark ? '#100b07' : '#fbf8f2',
          symbolColor: dark ? '#f3efe9' : '#3b4252',
          height: 44,
        });
      }
      mainWindow.setBackgroundColor(dark ? '#17120d' : '#fbf8f2');
      return true;
    } catch {
      return false;
    }
  });

  ipcMain.handle('media-save', (_event, payload) => {
    try {
      if (!payload || typeof payload !== 'object') {
        return { ok: false, error: 'invalid_payload' };
      }
      const rawExt = typeof payload.ext === 'string' ? payload.ext.toLowerCase().trim() : '';
      const ext = rawExt.startsWith('.') ? rawExt : `.${rawExt}`;
      if (!MEDIA_ALLOWED_EXTS.has(ext)) {
        return { ok: false, error: 'unsupported_extension' };
      }
      const rawBytes = payload.bytes;
      const buf = Buffer.isBuffer(rawBytes)
        ? rawBytes
        : rawBytes instanceof Uint8Array
          ? Buffer.from(rawBytes)
          : rawBytes instanceof ArrayBuffer
            ? Buffer.from(rawBytes)
            : null;
      if (!buf || buf.length === 0) {
        return { ok: false, error: 'empty_file' };
      }
      if (buf.length > MAX_MEDIA_BYTES) {
        return { ok: false, error: 'file_too_large' };
      }
      const dir = getMediaDir();
      fs.mkdirSync(dir, { recursive: true });
      const rand = Math.random().toString(36).slice(2, 8);
      const assetKey = `bg-${Date.now()}-${rand}${ext}`;
      const finalPath = path.join(dir, assetKey);
      const tmpPath = path.join(dir, `${assetKey}.tmp-${process.pid}`);
      fs.writeFileSync(tmpPath, buf);
      fs.renameSync(tmpPath, finalPath);
      return { ok: true, assetKey };
    } catch (err) {
      return { ok: false, error: String(err) };
    }
  });

  ipcMain.handle('media-delete', (_event, assetKey) => {
    try {
      if (typeof assetKey !== 'string') return { ok: false };
      const safeName = path.basename(assetKey);
      if (!MEDIA_FILE_RE.test(safeName)) return { ok: false };
      const fullPath = path.join(getMediaDir(), safeName);
      if (fs.existsSync(fullPath)) {
        fs.unlinkSync(fullPath);
      }
      return { ok: true };
    } catch {
      return { ok: false };
    }
  });

  ipcMain.handle('media-list', () => {
    try {
      const dir = getMediaDir();
      if (!fs.existsSync(dir)) return [];
      const out = [];
      for (const name of fs.readdirSync(dir)) {
        if (!MEDIA_FILE_RE.test(name)) continue;
        try {
          const stat = fs.statSync(path.join(dir, name));
          if (!stat.isFile()) continue;
          out.push({ fileName: name, sizeBytes: stat.size });
        } catch {
          // Skip unreadable entry
        }
      }
      return out;
    } catch {
      return [];
    }
  });

  ipcMain.handle('media-base-url', () => {
    if (staticServerPort === null) return '';
    return `http://127.0.0.1:${staticServerPort}${MEDIA_URL_PREFIX}`;
  });

  // Immersive Focus: fullscreen the window while focusing. It stays a normal window, so
  // Alt+Tab / the taskbar still switch to other apps; leaving restores the previous size.
  ipcMain.handle('set-focus-fullscreen', (_event, enabled) => {
    if (!mainWindow || mainWindow.isDestroyed()) return false;
    const want = Boolean(enabled);
    if (mainWindow.isFullScreen() !== want) mainWindow.setFullScreen(want);
    return want;
  });

  // Strict focus warning: pull the window in front of whatever the user is doing and
  // flash the taskbar button until they come back to it.
  ipcMain.handle('focus-window', () => {
    if (!mainWindow || mainWindow.isDestroyed()) return false;
    if (!mainWindow.isVisible()) mainWindow.show();
    if (mainWindow.isMinimized()) mainWindow.restore();
    // Windows blocks plain focus() from background apps; a brief always-on-top raise works around it.
    try {
      mainWindow.setAlwaysOnTop(true);
      mainWindow.focus();
      mainWindow.moveTop();
    } finally {
      mainWindow.setAlwaysOnTop(false);
    }
    if (!mainWindow.isFocused()) {
      mainWindow.flashFrame(true);
      mainWindow.once('focus', () => {
        if (mainWindow && !mainWindow.isDestroyed()) mainWindow.flashFrame(false);
      });
    }
    return true;
  });

  ipcMain.handle('set-close-to-tray', (_event, enabled) => {
    closeToTray = Boolean(enabled);
  });

  ipcMain.handle('fetch-lyrics', async (_event, query) => {
    try {
      const qObj =
        typeof query === 'string'
          ? { q: query }
          : query && typeof query === 'object'
            ? query
            : {};
      const search = new URLSearchParams();
      const hasTrack = typeof qObj.track === 'string' && qObj.track.trim().length > 0;
      const hasArtist = typeof qObj.artist === 'string' && qObj.artist.trim().length > 0;
      const hasQ = typeof qObj.q === 'string' && qObj.q.trim().length > 0;
      if (hasQ && !hasTrack && !hasArtist) {
        search.set('q', qObj.q.trim().slice(0, 160));
      } else {
        if (hasTrack) {
          search.set('track_name', qObj.track.trim().slice(0, 120));
        }
        if (hasArtist) {
          search.set('artist_name', qObj.artist.trim().slice(0, 120));
        }
        if (!search.has('track_name') && hasQ) {
          search.set('q', qObj.q.trim().slice(0, 160));
        }
      }
      if (!search.toString()) return [];
      const resp = await fetch(`https://lrclib.net/api/search?${search.toString()}`, {
        headers: {
          'User-Agent': `LockIn/${app.getVersion()} (https://github.com/thanhtungnguyen-dev/lockin)`,
        },
        signal: AbortSignal.timeout(6000),
      });
      if (!resp.ok) return [];
      const data = await resp.json();
      return Array.isArray(data) ? data : [];
    } catch {
      return [];
    }
  });

  const YT_CAPTION_UA =
    'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36';
  const YT_ANDROID_UA = 'com.google.android.youtube/20.10.38 (Linux; U; Android 13; en_US) gzip';
  const YT_CAPTION_LANG_PREF_VI = ['vi', 'en', 'ja', 'ko'];
  const YT_CAPTION_LANG_PREF_EN = ['en', 'vi', 'ja', 'ko'];
  const YT_CAPTION_NOISE_RE =
    /^(?:[\[(【]\s*(?:music|âm\s*nhạc|nhạc(?:\s*(?:nền|dạo|không\s*lời|sôi\s*động|nhẹ(?:\s*nhàng)?|êm\s*dịu|trữ\s*tình|kịch\s*tính|buồn|vui|chơi|phát))*|tiếng\s*nhạc|applause|vỗ\s*tay|tiếng\s*vỗ\s*tay|laughter|cười|tiếng\s*cười|cheering|hò\s*reo|tiếng\s*hò\s*reo|instrumental|singing|ca\s*hát|tiếng\s*ca\s*hát|tiếng\s*hát|đang\s*hát|ngân\s*nga|humming|vocalizing|whistling|tiếng\s*thở\s*dài|thở\s*dài|tiếng\s*khóc|tiếng\s*la\s*hét|foreign|nước\s*ngoài|tiếng\s*nước\s*ngoài|không\s*nghe\s*rõ|inaudible|silence|im\s*lặng|intro|outro|beat|sfx|sound(?:\s*effects?)?|tiếng\s*động|♪+|♫+)\s*[\])】]|[♪♫♩♬\s._~-]+)$/iu;
  const YT_INLINE_NOISE_TAG_RE =
    /[\[(【]\s*(?:âm\s*nhạc|tiếng\s*nhạc|nhạc(?:\s*(?:nền|dạo|không\s*lời|sôi\s*động|nhẹ(?:\s*nhàng)?|êm\s*dịu|trữ\s*tình|kịch\s*tính|buồn|vui|chơi|phát))*|tiếng\s*vỗ\s*tay|vỗ\s*tay|tiếng\s*cười|cười|hò\s*reo|tiếng\s*hò\s*reo|im\s*lặng|ca\s*hát|tiếng\s*ca\s*hát|tiếng\s*hát|đang\s*hát|hát|ngân\s*nga|tiếng\s*thở\s*dài|thở\s*dài|tiếng\s*khóc|tiếng\s*la\s*hét|nước\s*ngoài|tiếng\s*nước\s*ngoài|không\s*nghe\s*rõ|tiếng\s*đàn|tiếng\s*sáo|tiếng\s*động|music(?:\s*playing)?|upbeat\s*music|soft\s*music|background\s*music|applause|laughter|instrumental|cheering|silence|foreign|singing|humming|vocalizing|whistling|sigh(?:ing)?|groaning|screaming|coughing|crying|sfx|sound(?:\s*effects?)?|inaudible)\s*[\])】]/giu;

  function stripCaptionNoise(rawText) {
    if (typeof rawText !== 'string') return '';
    const cleaned = rawText
      .normalize('NFC')
      .replace(/(?:^|\s)(?:>>+|»+)\s*/g, ' ')
      .replace(YT_INLINE_NOISE_TAG_RE, ' ')
      .replace(/[♪♫♬♩]+/g, ' ')
      .replace(/\s+/g, ' ')
      .trim();
    if (!cleaned || YT_CAPTION_NOISE_RE.test(cleaned)) return '';
    if (!/[\p{L}\p{N}]/u.test(cleaned)) return '';
    return cleaned;
  }

  function findYouTubeChildFrame() {
    if (!mainWindow || mainWindow.isDestroyed()) return null;
    try {
      const frames = mainWindow.webContents.mainFrame.framesInSubtree;
      return (
        frames.find(
          (f) => f && f.url && /^https:\/\/(?:www\.|music\.)?youtube(?:-nocookie)?\.com\//i.test(f.url)
        ) || null
      );
    } catch {
      return null;
    }
  }

  async function fetchInnertubePlayer(videoId, langHint = 'vi') {
    try {
      const hl = langHint === 'en' ? 'en' : 'vi';
      const resp = await fetch('https://www.youtube.com/youtubei/v1/player?prettyPrint=false', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'User-Agent': YT_ANDROID_UA,
          'X-YouTube-Client-Name': '3',
          'X-YouTube-Client-Version': '20.10.38',
        },
        body: JSON.stringify({
          context: {
            client: {
              clientName: 'ANDROID',
              clientVersion: '20.10.38',
              androidSdkVersion: 33,
              hl,
              gl: 'VN',
            },
          },
          videoId,
        }),
        signal: AbortSignal.timeout(5000),
      });
      if (!resp.ok) return null;
      const data = await resp.json();
      return data && typeof data === 'object' ? data : null;
    } catch {
      return null;
    }
  }

  function parseChaptersFromDescription(description, totalDurationSec = 0) {
    if (!description || typeof description !== 'string') return [];
    const tsRe = /(?:\[\s*|\(\s*)?(?:(\d{1,2}):)?(\d{1,2}):(\d{2})(?:\s*\]|\s*\))?/;
    const raw = [];
    for (const rawLine of description.split(/\r?\n/)) {
      const line = rawLine.trim();
      if (!line) continue;
      const m = line.match(tsRe);
      if (!m) continue;
      const hrs = m[1] ? Number(m[1]) : 0;
      const mins = Number(m[2]);
      const secs = Number(m[3]);
      if (!Number.isFinite(hrs) || !Number.isFinite(mins) || !Number.isFinite(secs) || secs >= 60) continue;
      const startSec = hrs * 3600 + mins * 60 + secs;
      let title = line
        .replace(tsRe, ' ')
        .replace(/^\s*(?:\d{1,2}\s*[.)、]|[-–—|•·[\]()【】])+\s*/u, '')
        .replace(/\s*(?:[-–—|•·[\]()【】])+\s*$/u, '')
        .replace(/\s+/g, ' ')
        .trim();
      if (!title || title.length < 2) continue;
      raw.push({ startSec, title });
    }
    if (raw.length < 2) return [];
    raw.sort((a, b) => a.startSec - b.startSec);
    const deduped = [];
    for (const item of raw) {
      const prev = deduped[deduped.length - 1];
      if (prev && Math.abs(prev.startSec - item.startSec) < 3) continue;
      deduped.push(item);
    }
    if (deduped.length < 2) return [];
    return deduped.map((ch, idx) => {
      const next = deduped[idx + 1];
      const fallbackEnd = totalDurationSec > ch.startSec + 10 ? totalDurationSec : ch.startSec + 240;
      return {
        startSec: ch.startSec,
        endSec: next ? next.startSec : fallbackEnd,
        title: ch.title.slice(0, 140),
      };
    });
  }

  function extractJsonArrayAfter(source, marker) {
    const idx = source.indexOf(marker);
    if (idx === -1) return null;
    const start = source.indexOf('[', idx + marker.length);
    if (start === -1) return null;
    let depth = 0;
    let inStr = false;
    let escaped = false;
    for (let i = start; i < source.length && i - start < 200_000; i++) {
      const ch = source[i];
      if (inStr) {
        if (escaped) {
          escaped = false;
        } else if (ch === '\\') {
          escaped = true;
        } else if (ch === '"') {
          inStr = false;
        }
        continue;
      }
      if (ch === '"') {
        inStr = true;
      } else if (ch === '[') {
        depth += 1;
      } else if (ch === ']') {
        depth -= 1;
        if (depth === 0) {
          try {
            return JSON.parse(source.slice(start, i + 1));
          } catch {
            return null;
          }
        }
      }
    }
    return null;
  }

  ipcMain.handle('poll-youtube-playback', async () => {
    const ytFrame = findYouTubeChildFrame();
    if (!ytFrame) return null;
    try {
      const res = await ytFrame.executeJavaScript(`(() => {
        const v = document.querySelector('video');
        if (!v) return null;
        const player = document.getElementById('movie_player');
        const adEl = document.querySelector('.html5-video-player.ad-showing');
        const vd = typeof player?.getVideoData === 'function' ? player.getVideoData() : null;
        const capSegs = Array.from(document.querySelectorAll('.ytp-caption-segment'));
        const liveCaption = capSegs
          .map((s) => (s.textContent || '').trim())
          .filter(Boolean)
          .join(' ')
          .replace(/\\s+/g, ' ')
          .trim()
          .slice(0, 180);
        return {
          currentTime: Number.isFinite(v.currentTime) ? v.currentTime : 0,
          duration: Number.isFinite(v.duration) ? v.duration : 0,
          paused: Boolean(v.paused),
          readyState: Number.isFinite(v.readyState) ? v.readyState : 2,
          playbackRate: Number.isFinite(v.playbackRate) ? v.playbackRate : 1,
          adShowing: Boolean(adEl),
          videoId: typeof vd?.video_id === 'string' ? vd.video_id : '',
          title: typeof vd?.title === 'string' ? vd.title : '',
          author: typeof vd?.author === 'string' ? vd.author : '',
          liveCaption,
        };
      })()`);
      if (res && typeof res === 'object') {
        if (typeof res.liveCaption === 'string') {
          res.liveCaption = stripCaptionNoise(res.liveCaption);
        }
        return res;
      }
      return null;
    } catch {
      return null;
    }
  });

  ipcMain.handle('fetch-youtube-chapters', async (_event, videoId) => {
    if (typeof videoId !== 'string' || !/^[A-Za-z0-9_-]{11}$/.test(videoId)) return null;
    try {
      const player = await fetchInnertubePlayer(videoId, 'vi');
      const vd = player?.videoDetails;
      const dur = Number(vd?.lengthSeconds) || 0;
      if (typeof vd?.shortDescription === 'string') {
        const parsed = parseChaptersFromDescription(vd.shortDescription, dur);
        if (parsed.length >= 2) {
          return {
            chapters: parsed,
            durationSec: dur > 0 ? dur : undefined,
            title: typeof vd.title === 'string' ? vd.title : undefined,
            author: typeof vd.author === 'string' ? vd.author : undefined,
          };
        }
      }
      const watchResp = await fetch(`https://www.youtube.com/watch?v=${videoId}`, {
        headers: { 'User-Agent': YT_CAPTION_UA, 'Accept-Language': 'vi,en-US;q=0.9,en;q=0.8' },
        signal: AbortSignal.timeout(5500),
      });
      if (!watchResp.ok) return null;
      const html = await watchResp.text();
      const descMatch = html.match(/"shortDescription":"((?:\\.|[^"\\])*)"/);
      if (descMatch) {
        try {
          const decodedDesc = JSON.parse(`"${descMatch[1]}"`);
          const parsed = parseChaptersFromDescription(decodedDesc, dur);
          if (parsed.length >= 2) {
            return { chapters: parsed, durationSec: dur > 0 ? dur : undefined };
          }
        } catch {
          // Ignore malformed JSON string
        }
      }
      return null;
    } catch {
      return null;
    }
  });

  ipcMain.handle('fetch-netease-lyrics', async (_event, query) => {
    try {
      const q = typeof query === 'string' ? query.trim().slice(0, 140) : '';
      if (!q) return [];
      const searchResp = await fetch('https://music.163.com/api/search/get', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/x-www-form-urlencoded',
          'User-Agent': YT_CAPTION_UA,
          Referer: 'https://music.163.com/',
          Cookie: 'appver=1.5.0.75771',
        },
        body: `s=${encodeURIComponent(q)}&type=1&limit=5&offset=0`,
        signal: AbortSignal.timeout(4500),
      });
      if (!searchResp.ok) return [];
      const searchJson = await searchResp.json();
      const songs = Array.isArray(searchJson?.result?.songs) ? searchJson.result.songs.slice(0, 3) : [];
      if (songs.length === 0) return [];

      const results = await Promise.all(
        songs.map(async (song) => {
          if (!song || !song.id) return null;
          try {
            const lrcResp = await fetch(
              `https://music.163.com/api/song/lyric?id=${song.id}&lv=1&tv=-1`,
              {
                headers: {
                  'User-Agent': YT_CAPTION_UA,
                  Referer: 'https://music.163.com/',
                  Cookie: 'appver=1.5.0.75771',
                },
                signal: AbortSignal.timeout(3500),
              }
            );
            if (!lrcResp.ok) return null;
            const lrcJson = await lrcResp.json();
            const synced = typeof lrcJson?.lrc?.lyric === 'string' ? lrcJson.lrc.lyric : '';
            if (!synced.trim()) return null;
            const artists = Array.isArray(song.artists)
              ? song.artists.map((a) => a?.name).filter(Boolean).join(', ')
              : '';
            return {
              trackName: typeof song.name === 'string' ? song.name : '',
              artistName: artists,
              duration: typeof song.duration === 'number' ? Math.round(song.duration / 1000) : undefined,
              syncedLyrics: synced,
            };
          } catch {
            return null;
          }
        })
      );
      return results.filter(Boolean);
    } catch {
      return [];
    }
  });

  ipcMain.handle('fetch-kugou-lyrics', async (_event, queryObj) => {
    try {
      const q =
        typeof queryObj === 'string'
          ? queryObj.trim().slice(0, 140)
          : queryObj && typeof queryObj.q === 'string'
            ? queryObj.q.trim().slice(0, 140)
            : '';
      if (!q) return [];
      const durMs =
        queryObj && typeof queryObj === 'object' && Number.isFinite(Number(queryObj.durationSec))
          ? Math.max(0, Math.round(Number(queryObj.durationSec) * 1000))
          : 0;
      const searchUrl = `https://lyrics.kugou.com/search?ver=1&man=yes&client=pc&keyword=${encodeURIComponent(q)}${durMs > 0 ? `&duration=${durMs}` : ''}`;
      const searchResp = await fetch(searchUrl, {
        headers: { 'User-Agent': YT_CAPTION_UA },
        signal: AbortSignal.timeout(4000),
      });
      if (!searchResp.ok) return [];
      const searchJson = await searchResp.json();
      const candidates = Array.isArray(searchJson?.candidates) ? searchJson.candidates.slice(0, 2) : [];
      if (candidates.length === 0) return [];

      const rows = await Promise.all(
        candidates.map(async (c) => {
          if (!c || !c.id || !c.accesskey) return null;
          try {
            const dlResp = await fetch(
              `https://lyrics.kugou.com/download?ver=1&client=pc&id=${encodeURIComponent(String(c.id))}&accesskey=${encodeURIComponent(String(c.accesskey))}&fmt=lrc&charset=utf8`,
              {
                headers: { 'User-Agent': YT_CAPTION_UA },
                signal: AbortSignal.timeout(3500),
              }
            );
            if (!dlResp.ok) return null;
            const dlJson = await dlResp.json();
            const lrc =
              typeof dlJson?.content === 'string'
                ? Buffer.from(dlJson.content, 'base64').toString('utf8')
                : '';
            if (!lrc.trim()) return null;
            return {
              trackName: typeof c.song === 'string' ? c.song : '',
              artistName: typeof c.singer === 'string' ? c.singer : '',
              duration: typeof c.duration === 'number' ? Math.round(c.duration / 1000) : undefined,
              syncedLyrics: lrc,
            };
          } catch {
            return null;
          }
        })
      );
      return rows.filter(Boolean);
    } catch {
      return [];
    }
  });

  function decodeXmlEntities(input) {
    return input
      .replace(/&amp;/g, '&')
      .replace(/&lt;/g, '<')
      .replace(/&gt;/g, '>')
      .replace(/&quot;/g, '"')
      .replace(/&#39;|&apos;/g, "'")
      .replace(/&#(\d+);/g, (_m, dec) => {
        const code = Number(dec);
        return Number.isFinite(code) ? String.fromCharCode(code) : '';
      })
      .replace(/&#x([0-9a-f]+);/gi, (_m, hex) => {
        const code = Number.parseInt(hex, 16);
        return Number.isFinite(code) ? String.fromCharCode(code) : '';
      });
  }

  function parseYouTubeTimedTextXml(xmlText, isAsr) {
    const rawEvents = [];
    const pRe = /<p\b([^>]*)>([\s\S]*?)<\/p>/gi;
    let m;
    while ((m = pRe.exec(xmlText)) !== null) {
      const attrs = m[1] || '';
      if (/\ba="1"/.test(attrs)) continue;
      const tMatch = attrs.match(/\bt="(\d+(?:\.\d+)?)"/);
      if (!tMatch) continue;
      const pStartMs = Number(tMatch[1]);
      const dMatch = attrs.match(/\bd="(\d+(?:\.\d+)?)"/);
      const pDurSec = dMatch ? Math.max(0.2, Number(dMatch[1]) / 1000) : 1.5;
      const inner = m[2] || '';

      // Split long or paused ASR lines using exact word-level <s t="offsetMs"> timestamps
      const sRe = /<s\b([^>]*)>([\s\S]*?)<\/s>/gi;
      const spans = [];
      let sm;
      while ((sm = sRe.exec(inner)) !== null) {
        const offMatch = (sm[1] || '').match(/\bt="(\d+(?:\.\d+)?)"/);
        const offMs = offMatch ? Number(offMatch[1]) : 0;
        const word = decodeXmlEntities((sm[2] || '').replace(/<[^>]+>/g, ''))
          .replace(/\r?\n+/g, ' ')
          .trim();
        if (word) spans.push({ offsetMs: offMs, word });
      }

      if (isAsr && spans.length >= 2) {
        let chunkWords = [];
        let chunkStartMs = pStartMs + spans[0].offsetMs;
        let prevWordOffsetMs = spans[0].offsetMs;
        for (const sp of spans) {
          const curLen = chunkWords.join(' ').length;
          const wordGapMs = sp.offsetMs - prevWordOffsetMs;
          if (chunkWords.length > 0 && (curLen + 1 + sp.word.length > 56 || wordGapMs > 1800)) {
            const cleanedChunk = stripCaptionNoise(chunkWords.join(' '));
            if (cleanedChunk) {
              rawEvents.push({
                timeSec: Math.max(0, Number((chunkStartMs / 1000).toFixed(3))),
                durSec: Math.max(0.4, (sp.offsetMs - (chunkStartMs - pStartMs)) / 1000),
                text: cleanedChunk,
              });
            }
            chunkWords = [];
            chunkStartMs = pStartMs + sp.offsetMs;
          }
          chunkWords.push(sp.word);
          prevWordOffsetMs = sp.offsetMs;
        }
        if (chunkWords.length > 0) {
          const cleanedChunk = stripCaptionNoise(chunkWords.join(' '));
          if (cleanedChunk) {
            rawEvents.push({
              timeSec: Math.max(0, Number((chunkStartMs / 1000).toFixed(3))),
              durSec: Math.max(0.4, pDurSec - (chunkStartMs - pStartMs) / 1000),
              text: cleanedChunk,
            });
          }
        }
        continue;
      }

      const timeSec = Math.max(0, Number((pStartMs / 1000).toFixed(3)));
      const text = stripCaptionNoise(decodeXmlEntities(inner.replace(/<[^>]+>/g, ' ')));
      if (text) rawEvents.push({ timeSec, durSec: pDurSec, text });
    }
    if (rawEvents.length === 0) {
      const tRe = /<text\b([^>]*)>([\s\S]*?)<\/text>/gi;
      while ((m = tRe.exec(xmlText)) !== null) {
        const attrs = m[1] || '';
        const sMatch = attrs.match(/\bstart="(\d+(?:\.\d+)?)"/);
        if (!sMatch) continue;
        const dMatch = attrs.match(/\bdur="(\d+(?:\.\d+)?)"/);
        const timeSec = Math.max(0, Number(Number(sMatch[1]).toFixed(3)));
        const durSec = dMatch ? Math.max(0.2, Number(dMatch[1])) : 1.5;
        const text = stripCaptionNoise(decodeXmlEntities((m[2] || '').replace(/<[^>]+>/g, ' ')));
        if (text) rawEvents.push({ timeSec, durSec, text });
      }
    }
    const lines = [];
    for (const ev of rawEvents) {
      const cleanText = stripCaptionNoise(ev.text).slice(0, 160);
      if (!cleanText) continue;
      const prev = lines[lines.length - 1];
      if (prev && prev.text === cleanText && ev.timeSec - prev.timeSec < 0.8) {
        continue;
      }
      lines.push({ timeSec: ev.timeSec, text: cleanText });
    }
    return lines;
  }

  function parseJson3Captions(trimmedBody, isAsr) {
    let capJson;
    try {
      capJson = JSON.parse(trimmedBody);
    } catch {
      return [];
    }
    const events = Array.isArray(capJson?.events) ? capJson.events : [];
    const lines = [];
    for (const ev of events) {
      if (!ev || typeof ev.tStartMs !== 'number' || !Array.isArray(ev.segs)) continue;
      const rawText = stripCaptionNoise(
        ev.segs.map((s) => (s && typeof s.utf8 === 'string' ? s.utf8 : '')).join('')
      );
      if (!rawText) continue;

      if (isAsr && ev.segs.length >= 2 && rawText.length > 56) {
        let chunk = [];
        let chunkStartMs = ev.tStartMs + (typeof ev.segs[0]?.tOffsetMs === 'number' ? ev.segs[0].tOffsetMs : 0);
        for (const seg of ev.segs) {
          const w = seg && typeof seg.utf8 === 'string' ? seg.utf8.replace(/\r?\n+/g, ' ').trim() : '';
          if (!w) continue;
          const offMs = typeof seg.tOffsetMs === 'number' ? seg.tOffsetMs : 0;
          if (chunk.length > 0 && chunk.join(' ').length + 1 + w.length > 56) {
            const txt = stripCaptionNoise(chunk.join(' ')).slice(0, 160);
            if (txt) {
              lines.push({ timeSec: Math.max(0, Number((chunkStartMs / 1000).toFixed(3))), text: txt });
            }
            chunk = [];
            chunkStartMs = ev.tStartMs + offMs;
          }
          chunk.push(w);
        }
        if (chunk.length > 0) {
          const txt = stripCaptionNoise(chunk.join(' ')).slice(0, 160);
          if (txt) {
            lines.push({ timeSec: Math.max(0, Number((chunkStartMs / 1000).toFixed(3))), text: txt });
          }
        }
        continue;
      }

      const timeSec = Math.max(0, Number((ev.tStartMs / 1000).toFixed(3)));
      const cleanText = rawText.slice(0, 160);
      const prev = lines[lines.length - 1];
      if (prev && prev.text === cleanText && timeSec - prev.timeSec < 0.8) {
        continue;
      }
      lines.push({ timeSec, text: cleanText });
    }
    return lines;
  }

  async function tryDownloadCaptionTracks(tracks, langPref, acceptLang, viaFrame = null) {
    if (!Array.isArray(tracks) || tracks.length === 0) return null;
    const candidates = tracks
      .map((track, idx) => ({ track, idx }))
      .filter(
        ({ track }) =>
          track &&
          typeof track.baseUrl === 'string' &&
          /^https:\/\/(?:www\.)?youtube\.com\/api\/timedtext/i.test(track.baseUrl)
      );
    if (candidates.length === 0) return null;

    const scoreCandidate = ({ track, idx }) => {
      const isManual = track.kind !== 'asr';
      const lc = typeof track.languageCode === 'string' ? track.languageCode.toLowerCase() : '';
      let langRank = langPref.length;
      for (let i = 0; i < langPref.length; i++) {
        if (lc === langPref[i] || lc.startsWith(`${langPref[i]}-`)) {
          langRank = i;
          break;
        }
      }
      return langRank * 40 + (isManual ? 0 : 15) + idx * 0.001;
    };
    candidates.sort((a, b) => scoreCandidate(a) - scoreCandidate(b));

    for (const cand of candidates.slice(0, 3)) {
      const chosen = cand.track;
      const isAsr = chosen.kind === 'asr';
      const urlsToTry = [
        chosen.baseUrl.includes('fmt=')
          ? chosen.baseUrl.replace(/([?&])fmt=[^&]*/i, '$1fmt=json3')
          : `${chosen.baseUrl}${chosen.baseUrl.includes('?') ? '&' : '?'}fmt=json3`,
        chosen.baseUrl,
      ];

      for (const captionUrl of urlsToTry) {
        let trimmedBody = '';
        if (viaFrame && !viaFrame.detached) {
          try {
            const body = await viaFrame.executeJavaScript(
              `fetch(${JSON.stringify(captionUrl)}).then(r => r.ok ? r.text() : '').catch(() => '')`
            );
            trimmedBody = typeof body === 'string' ? body.trim() : '';
          } catch {
            trimmedBody = '';
          }
        } else {
          try {
            const capResp = await fetch(captionUrl, {
              headers: {
                'User-Agent': YT_CAPTION_UA,
                'Accept-Language': acceptLang,
              },
              signal: AbortSignal.timeout(4500),
            });
            if (capResp.ok) {
              const rawBody = await capResp.text();
              trimmedBody = rawBody ? rawBody.trim() : '';
            }
          } catch {
            trimmedBody = '';
          }
        }
        if (!trimmedBody) continue;
        const lines = trimmedBody.startsWith('<')
          ? parseYouTubeTimedTextXml(trimmedBody, isAsr)
          : trimmedBody.startsWith('{')
            ? parseJson3Captions(trimmedBody, isAsr)
            : [];
        if (lines.length >= 3) {
          return {
            lang: typeof chosen.languageCode === 'string' ? chosen.languageCode : 'und',
            isAuto: isAsr,
            lines,
          };
        }
      }
    }
    return null;
  }

  ipcMain.handle('fetch-youtube-captions', async (_event, videoIdOrOpts) => {
    try {
      const rawId =
        typeof videoIdOrOpts === 'string'
          ? videoIdOrOpts
          : videoIdOrOpts && typeof videoIdOrOpts === 'object'
            ? videoIdOrOpts.videoId
            : '';
      const langHint =
        videoIdOrOpts && typeof videoIdOrOpts === 'object' && videoIdOrOpts.langHint === 'en'
          ? 'en'
          : 'vi';
      if (typeof rawId !== 'string' || !/^[A-Za-z0-9_-]{11}$/.test(rawId)) return null;

      const langPref = langHint === 'en' ? YT_CAPTION_LANG_PREF_EN : YT_CAPTION_LANG_PREF_VI;
      const acceptLang = langHint === 'en' ? 'en-US,en;q=0.9,vi;q=0.8' : 'vi,en-US;q=0.9,en;q=0.8';

      // Tier 1: YouTube Innertube ANDROID client (returns clean XML timedtext without PoToken cookies)
      const player = await fetchInnertubePlayer(rawId, langHint);
      const itTracks = player?.captions?.playerCaptionsTracklistRenderer?.captionTracks;
      const tier1 = await tryDownloadCaptionTracks(itTracks, langPref, acceptLang, null);
      if (tier1) return tier1;

      // Tier 2: Read captionTracks & fetch inside active YouTube player iframe (inherits live PoToken session)
      const ytFrame = findYouTubeChildFrame();
      if (ytFrame && !ytFrame.detached) {
        try {
          const frameTracks = await ytFrame.executeJavaScript(`(() => {
            try {
              const p = document.getElementById('movie_player');
              const vd = p?.getVideoData?.();
              if (vd?.video_id && vd.video_id !== ${JSON.stringify(rawId)}) return null;
              const pr = p?.getPlayerResponse?.() || window.ytInitialPlayerResponse;
              const list = pr?.captions?.playerCaptionsTracklistRenderer?.captionTracks;
              if (Array.isArray(list) && list.length > 0) return list;
              const opt = p?.getOption?.('captions', 'tracklist');
              return Array.isArray(opt) && opt.length > 0 ? opt : null;
            } catch { return null; }
          })()`);
          const tier2 = await tryDownloadCaptionTracks(frameTracks, langPref, acceptLang, ytFrame);
          if (tier2) return tier2;
        } catch {
          // Ignore frame script failures
        }
      }

      // Tier 3: Watch HTML scrape fallback
      const watchResp = await fetch(`https://www.youtube.com/watch?v=${rawId}`, {
        headers: {
          'User-Agent': YT_CAPTION_UA,
          'Accept-Language': acceptLang,
        },
        signal: AbortSignal.timeout(5500),
      });
      if (watchResp.ok) {
        const html = await watchResp.text();
        const htmlTracks = extractJsonArrayAfter(html, '"captionTracks":');
        const tier3 = await tryDownloadCaptionTracks(htmlTracks, langPref, acceptLang, null);
        if (tier3) return tier3;
      }
      return null;
    } catch {
      return null;
    }
  });

  ipcMain.on('update-mini-clock', (_event, payload) => {
    const wasActive = miniClockState.active;
    const prevAnchor = miniClockState.island?.anchor || 'top_center';
    if (payload && typeof payload === 'object' && 'avatar' in payload) {
      miniClockAvatar = sanitizeMiniClockAvatar(payload.avatar);
      sendMiniClockAvatar();
    }
    if (payload && typeof payload === 'object' && payload.island && 'bgImage' in payload.island) {
      miniClockBg = sanitizeMiniClockAvatar(payload.island.bgImage);
      sendMiniClockBg();
    }
    miniClockState = sanitizeMiniClockPayload(payload);
    const nextAnchor = miniClockState.island?.anchor || 'top_center';
    if (prevAnchor !== nextAnchor) {
      const targetDisplay =
        miniClockWindow && !miniClockWindow.isDestroyed()
          ? screen.getDisplayMatching(miniClockWindow.getBounds())
          : undefined;
      const b = getAnchorMiniClockBounds(nextAnchor, targetDisplay);
      applyMiniClockBounds(b.x, b.y, b.offsetX || 0);
    }
    if (miniClockWindow && !miniClockWindow.isDestroyed()) {
      try {
        miniClockWindow.setContentProtection(Boolean(miniClockState.island?.hideInScreenshots));
      } catch {
        // Ignore
      }
    }
    if (!wasActive && miniClockState.active) {
      miniClockDismissed = false;
    }
    const rx = miniClockState.reaction;
    const isNewReaction = Boolean(rx && rx.id && rx.id !== lastTriggeredReactionId);
    if (isNewReaction) {
      lastTriggeredReactionId = rx.id;
    }
    const mainHidden = Boolean(
      mainWindow && !mainWindow.isDestroyed() && (mainWindow.isMinimized() || !mainWindow.isVisible())
    );
    const hasActiveReaction = Boolean(rx && rx.id);
    if (isNewReaction && rx && rx.forceShow) {
      miniClockDismissed = false;
    }
    const isCelebrationKind = Boolean(
      rx && (rx.forceShow || rx.kind === 'focus_complete' || rx.kind === 'streak_up' || rx.kind === 'break_done')
    );

    if (isNewReaction && isCelebrationKind && !miniClockDismissed && miniClockState.island?.reactionsEnabled !== false) {
      if (miniClockTempShowTimer) {
        clearTimeout(miniClockTempShowTimer);
        miniClockTempShowTimer = null;
      }
      showMiniClock();
      sendMiniClockState(true);
      if (!mainHidden) {
        const holdMs = (Number(rx.durationMs) || 5200) + 950;
        const triggeredId = rx.id;
        miniClockTempShowTimer = setTimeout(() => {
          miniClockTempShowTimer = null;
          const stillOpen = mainWindow && !mainWindow.isDestroyed() && !mainWindow.isMinimized() && mainWindow.isVisible();
          if (stillOpen && lastTriggeredReactionId === triggeredId) {
            hideMiniClock();
          }
        }, holdMs);
      }
    } else {
      sendMiniClockState();
    }

    syncMainWindowThrottling();
    const allowIdle = miniClockState.island?.alwaysOnMinimize !== false;
    if (
      !miniClockDismissed &&
      (allowIdle || miniClockState.active || miniClockState.status === 'break-offer' || hasActiveReaction) &&
      mainHidden
    ) {
      showMiniClock();
    } else if (!allowIdle && !miniClockState.active && miniClockState.status !== 'break-offer' && !hasActiveReaction && !miniClockTempShowTimer) {
      hideMiniClock();
    }
  });

  ipcMain.handle('enter-mini-clock', () => {
    if (!mainWindow || mainWindow.isDestroyed()) return false;
    miniClockDismissed = false;
    if (mainWindow.isFullScreen()) {
      mainWindow.setFullScreen(false);
    }
    showMiniClock();
    mainWindow.minimize();
    return true;
  });

  ipcMain.on('mini-clock-dismiss', () => {
    miniClockDismissed = true;
    hideMiniClock();
  });

  ipcMain.on('mini-clock-toggle-pause', () => {
    if (mainWindow && !mainWindow.isDestroyed()) {
      mainWindow.webContents.send('mini-clock-action', 'toggle-pause');
    }
  });

  ipcMain.on('mini-clock-reaction-action', (_event, rawAction) => {
    if (typeof rawAction !== 'string' || !VALID_REACTION_ACTIONS.has(rawAction)) return;
    if (rawAction === 'open_focus') {
      hideMiniClock();
      showAndNavigate('focus');
    }
    if (mainWindow && !mainWindow.isDestroyed()) {
      mainWindow.webContents.send('mini-clock-action', {
        action: 'reaction-action',
        reactionAction: rawAction,
      });
    }
  });

  ipcMain.on('mini-clock-distraction-action', (_event, rawPayload) => {
    if (!rawPayload || typeof rawPayload !== 'object') return;
    const kind = rawPayload.kind === 'allow' ? 'allow' : rawPayload.kind === 'snooze' ? 'snooze' : '';
    if (!kind) return;
    const target =
      typeof rawPayload.target === 'string'
        ? rawPayload.target.replace(/[\u0000-\u001f]/g, ' ').trim().slice(0, 96)
        : '';
    const targetKind = rawPayload.targetKind === 'app' ? 'app' : 'site';
    if (mainWindow && !mainWindow.isDestroyed()) {
      mainWindow.webContents.send('mini-clock-action', {
        action: 'distraction-action',
        kind,
        target,
        targetKind,
      });
    }
  });

  ipcMain.on('mini-clock-restore', () => {
    hideMiniClock();
    showAndNavigate('focus');
    // Return to the immersive (fullscreen) Focus room for the running session.
    if (mainWindow && !mainWindow.isDestroyed()) {
      mainWindow.webContents.send('mini-clock-action', 'restore-fullscreen');
    }
  });

  ipcMain.on('mini-clock-music-action', async (_event, action) => {
    if (
      (action === 'music-toggle' || action === 'music-next' || action === 'music-prev') &&
      mainWindow &&
      !mainWindow.isDestroyed()
    ) {
      // Direct Chromium child-frame <video> control for YouTube so Play/Pause never drops
      // when YouTube's postMessage handshake lags or tab is switched to Ambient.
      try {
        const frames = mainWindow.webContents?.mainFrame?.framesInSubtree ?? [];
        const ytFrame = frames.find((f) => {
          try {
            return /(?:youtube\.com|youtube-nocookie\.com)\/embed\//i.test(f.url || '');
          } catch {
            return false;
          }
        });
        if (ytFrame && !ytFrame.detached) {
          if (action === 'music-toggle') {
            const res = await ytFrame.executeJavaScript(
              `(() => {
                const v = document.querySelector('video');
                if (!v) return null;
                if (v.paused) {
                  const p = v.play();
                  if (p && p.catch) p.catch(() => {});
                  return { ok: true, playing: true };
                }
                v.pause();
                return { ok: true, playing: false };
              })()`,
              true
            );
            if (res && res.ok) {
              mainWindow.webContents.send('mini-clock-action', {
                action: 'music-sync-playing',
                playing: Boolean(res.playing),
              });
              return;
            }
          } else {
            const frameUrl = ytFrame.url || '';
            const hasPlaylist = /[?&]list=/.test(frameUrl);
            if (hasPlaylist) {
              const sel = action === 'music-next' ? '.ytp-next-button' : '.ytp-prev-button';
              const clicked = await ytFrame.executeJavaScript(
                `(() => {
                  const btn = document.querySelector(${JSON.stringify(sel)});
                  if (!btn || btn.offsetParent === null) return false;
                  if (btn.disabled || btn.getAttribute('aria-disabled') === 'true') return false;
                  btn.click();
                  return true;
                })()`,
                true
              );
              if (clicked) return;
            }
          }
        } else if (action === 'music-toggle') {
          const spFrame = frames.find((f) => {
            try {
              return /open\.spotify\.com\/embed\//i.test(f.url || '');
            } catch {
              return false;
            }
          });
          if (spFrame && !spFrame.detached) {
            const toggled = await spFrame.executeJavaScript(
              `(() => {
                const btn = document.querySelector('[data-testid="play-pause-button"], button[aria-label*="Play" i], button[aria-label*="Pause" i]');
                if (!btn) return false;
                btn.click();
                return true;
              })()`,
              true
            );
            if (toggled) return;
          }
        }
      } catch {
        // Fall back to renderer postMessage bridge
      }
      mainWindow.webContents.send('mini-clock-action', action);
    }
  });

  ipcMain.handle('seek-youtube-to', async (_event, targetSec) => {
    const sec = Number(targetSec);
    if (!Number.isFinite(sec) || sec < 0) return false;
    const ytFrame = findYouTubeChildFrame();
    if (!ytFrame || ytFrame.detached) return false;
    try {
      return Boolean(
        await ytFrame.executeJavaScript(
          `(() => {
            const v = document.querySelector('video');
            if (!v) return false;
            v.currentTime = ${sec};
            if (v.paused) {
              const p = v.play();
              if (p && p.catch) p.catch(() => {});
            }
            return true;
          })()`,
          true
        )
      );
    } catch {
      return false;
    }
  });

  ipcMain.on('mini-clock-set-interactive', (_event, interactive) => {
    if (!miniClockWindow || miniClockWindow.isDestroyed()) return;
    try {
      miniClockWindow.setIgnoreMouseEvents(!interactive, { forward: true });
    } catch {
      // Ignore
    }
  });

  ipcMain.on('mini-clock-snap-center', () => {
    const anchor = miniClockState.island?.anchor || 'top_center';
    if (!miniClockWindow || miniClockWindow.isDestroyed()) {
      miniClockPos = null;
      miniClockOffsetX = 0;
      return;
    }
    const bounds = miniClockWindow.getBounds();
    const targetDisplay = screen.getDisplayMatching(bounds);
    const pos = getAnchorMiniClockBounds(anchor, targetDisplay);
    applyMiniClockBounds(pos.x, pos.y, pos.offsetX || 0);
  });

  ipcMain.on('mini-clock-metrics', (_event, rawMetrics) => {
    if (!rawMetrics || typeof rawMetrics !== 'object') return;
    const nextW = Math.max(90, Math.min(540, Math.round(Number(rawMetrics.compactW) || 120)));
    const nextH = Math.max(30, Math.min(100, Math.round(Number(rawMetrics.compactH) || 36)));
    miniClockMetrics = { compactW: nextW, compactH: nextH };
    if (miniClockOffsetX !== 0 && miniClockWindow && !miniClockWindow.isDestroyed() && miniClockPos) {
      const targetDisplay = screen.getDisplayMatching(miniClockWindow.getBounds());
      const clamped = clampMiniClockToDisplay(miniClockPos.x, miniClockPos.y, targetDisplay);
      if (clamped.x !== miniClockPos.x || clamped.y !== miniClockPos.y || clamped.offsetX !== miniClockOffsetX) {
        applyMiniClockBounds(clamped.x, clamped.y, clamped.offsetX);
      }
    }
  });

  ipcMain.on('mini-clock-set-expanded', () => {
    // Fixed transparent 600x216 stage keeps MacBook v5 Liquid Spring morphs buttery smooth without OS resize jitter
  });

  ipcMain.on('mini-clock-focus-window', () => {
    if (!miniClockWindow || miniClockWindow.isDestroyed()) return;
    try {
      miniClockWindow.setIgnoreMouseEvents(false);
      if (!miniClockWindow.isVisible()) {
        miniClockWindow.show();
      }
      miniClockWindow.focus();
      miniClockWindow.setAlwaysOnTop(true, 'screen-saver', 1);
    } catch {
      // Ignore
    }
  });

  ipcMain.on('mini-clock-quick-note', (_event, rawPayload) => {
    const rawText = typeof rawPayload === 'string' ? rawPayload : rawPayload?.text;
    const target = rawPayload && typeof rawPayload === 'object' && rawPayload.target === 'memory' ? 'memory' : 'plan';
    const clean =
      typeof rawText === 'string' ? rawText.replace(/[\u0000-\u001f]/g, ' ').trim().slice(0, 120) : '';
    if (!clean) return;
    if (mainWindow && !mainWindow.isDestroyed()) {
      mainWindow.webContents.send('mini-clock-quick-note-text', { text: clean, target });
    }
  });

  // Lightweight persistent Windows foreground window watcher (runs during active Focus or Settings Live Inspector)
  let windowGuardProc = null;
  let windowGuardWanted = false;
  let windowGuardFocusWanted = false;
  let windowGuardInspectorWanted = false;
  let windowGuardRestartTimer = null;
  let windowGuardRestarts = 0;
  let lastWindowKey = '';
  function stopWindowGuard() {
    windowGuardWanted = false;
    windowGuardFocusWanted = false;
    windowGuardInspectorWanted = false;
    windowGuardRestarts = 0;
    if (windowGuardRestartTimer) {
      clearTimeout(windowGuardRestartTimer);
      windowGuardRestartTimer = null;
    }
    if (windowGuardProc) {
      try {
        windowGuardProc.kill();
      } catch {
        // Ignore
      }
      windowGuardProc = null;
    }
    lastWindowKey = '';
  }

  function syncWindowGuardState() {
    const nextWanted = windowGuardFocusWanted || windowGuardInspectorWanted;
    if (nextWanted) {
      windowGuardWanted = true;
      startWindowGuard();
    } else {
      stopWindowGuard();
    }
  }

  function startWindowGuard() {
    if (process.platform !== 'win32') return;
    windowGuardWanted = true;
    if (windowGuardRestartTimer) {
      clearTimeout(windowGuardRestartTimer);
      windowGuardRestartTimer = null;
    }
    if (windowGuardProc) return;
    const psScript = [
      '[Console]::OutputEncoding = [System.Text.Encoding]::UTF8;',
      "Add-Type -ReferencedAssemblies UIAutomationClient, UIAutomationTypes -TypeDefinition @'",
      'using System;',
      'using System.Collections.Generic;',
      'using System.Runtime.InteropServices;',
      'using System.Text;',
      'using System.Windows.Automation;',
      'public class Win32FG {',
      '  [DllImport("user32.dll")] public static extern IntPtr GetForegroundWindow();',
      '  [DllImport("user32.dll", CharSet=CharSet.Unicode)] public static extern int GetWindowText(IntPtr h, StringBuilder s, int m);',
      '  [DllImport("user32.dll")] public static extern uint GetWindowThreadProcessId(IntPtr h, out uint p);',
      '  private static IntPtr _cachedHwnd = IntPtr.Zero;',
      '  private static AutomationElement _cachedAddr = null;',
      '  private static bool LooksLikeAddressBar(AutomationElement el, string val) {',
      '    try {',
      '      var aid = (el.Current.AutomationId ?? "").ToLowerInvariant();',
      '      var name = (el.Current.Name ?? "").ToLowerInvariant();',
      '      var ak = (el.Current.AccessKey ?? "").ToLowerInvariant();',
      '      if (ak.Contains("ctrl+l") || ak.Contains("alt+d")) return true;',
      '      if (aid.Contains("urlbar") || aid.Contains("address") || aid.Contains("omnibox")) return true;',
      '      if (ak.Contains("l") && (name.Contains("address") || name.Contains("url") || name.Contains("search") || name.Contains("địa chỉ") || name.Contains("tìm"))) return true;',
      '      if (name.Contains("address and search") || name.Contains("địa chỉ và tìm kiếm") || name.Contains("address bar") || name.Contains("thanh địa chỉ")) return true;',
      '    } catch {}',
      '    if (val.StartsWith("http://", StringComparison.OrdinalIgnoreCase) || val.StartsWith("https://", StringComparison.OrdinalIgnoreCase) || val.StartsWith("localhost", StringComparison.OrdinalIgnoreCase)) return true;',
      '    return val.Length >= 4 && val.Length <= 512 && val.Contains(".") && !val.Contains(" ");',
      '  }',
      '  private static string ReadEditUrl(AutomationElement el) {',
      '    if (el == null) return "";',
      '    try {',
      '      object patObj = null;',
      '      if (el.TryGetCurrentPattern(ValuePattern.Pattern, out patObj)) {',
      '        var vp = patObj as ValuePattern;',
      '        if (vp != null) {',
      '          var val = (vp.Current.Value ?? "").Trim();',
      '          if (val.Length > 0 && LooksLikeAddressBar(el, val)) return val;',
      '        }',
      '      }',
      '    } catch {}',
      '    return "";',
      '  }',
      '  private static string ScanSubtree(AutomationElement startNode, IntPtr hwnd, int maxNodes, int maxDepth) {',
      '    var walker = TreeWalker.ControlViewWalker;',
      '    var q = new Queue<KeyValuePair<AutomationElement, int>>();',
      '    q.Enqueue(new KeyValuePair<AutomationElement, int>(startNode, 0));',
      '    int visited = 0;',
      '    while (q.Count > 0 && visited < maxNodes) {',
      '      var item = q.Dequeue();',
      '      var el = item.Key;',
      '      int depth = item.Value;',
      '      visited++;',
      '      ControlType ct = null;',
      '      try { ct = el.Current.ControlType; } catch { continue; }',
      '      if (ct == ControlType.Document || ct == ControlType.Tab || ct == ControlType.TabItem || ct == ControlType.List || ct == ControlType.ListItem || ct == ControlType.DataGrid || ct == ControlType.Table || ct == ControlType.Tree || ct == ControlType.MenuBar || ct == ControlType.StatusBar || ct == ControlType.ScrollBar || ct == ControlType.Image || ct == ControlType.Hyperlink || ct == ControlType.Text) continue;',
      '      if (ct == ControlType.Edit || ct == ControlType.ComboBox) {',
      '        var u = ReadEditUrl(el);',
      '        if (u.Length > 0) {',
      '          _cachedHwnd = hwnd; _cachedAddr = el;',
      '          return u;',
      '        }',
      '      }',
      '      if (depth >= maxDepth) continue;',
      '      AutomationElement child = null;',
      '      try { child = walker.GetFirstChild(el); } catch { child = null; }',
      '      while (child != null && visited + q.Count < maxNodes + 120) {',
      '        q.Enqueue(new KeyValuePair<AutomationElement, int>(child, depth + 1));',
      '        try { child = walker.GetNextSibling(child); } catch { break; }',
      '      }',
      '    }',
      '    return "";',
      '  }',
      '  public static string GetBrowserUrl(IntPtr hwnd) {',
      '    try {',
      '      if (hwnd == _cachedHwnd && _cachedAddr != null) {',
      '        var cached = ReadEditUrl(_cachedAddr);',
      '        if (cached.Length > 0) return cached;',
      '        _cachedAddr = null;',
      '      }',
      '      var root = AutomationElement.FromHandle(hwnd);',
      '      if (root == null) return "";',
      '      try {',
      '        var ctrlLCond = new AndCondition(',
      '          new PropertyCondition(AutomationElement.ControlTypeProperty, ControlType.Edit),',
      '          new PropertyCondition(AutomationElement.AccessKeyProperty, "Ctrl+L")',
      '        );',
      '        var omni = root.FindFirst(TreeScope.Descendants, ctrlLCond);',
      '        if (omni != null) {',
      '          var u = ReadEditUrl(omni);',
      '          if (u.Length > 0) { _cachedHwnd = hwnd; _cachedAddr = omni; return u; }',
      '        }',
      '      } catch {}',
      '      try {',
      '        var aidCond = new OrCondition(',
      '          new PropertyCondition(AutomationElement.AutomationIdProperty, "addressEditBox"),',
      '          new PropertyCondition(AutomationElement.AutomationIdProperty, "urlbar-input"),',
      '          new PropertyCondition(AutomationElement.AutomationIdProperty, "OmniboxViewViews")',
      '        );',
      '        var addr = root.FindFirst(TreeScope.Descendants, aidCond);',
      '        if (addr != null) {',
      '          var u = ReadEditUrl(addr);',
      '          if (u.Length > 0) { _cachedHwnd = hwnd; _cachedAddr = addr; return u; }',
      '        }',
      '      } catch {}',
      '      try {',
      '        var tbCond = new PropertyCondition(AutomationElement.ControlTypeProperty, ControlType.ToolBar);',
      '        var toolbars = root.FindAll(TreeScope.Descendants, tbCond);',
      '        if (toolbars != null) {',
      '          int limit = Math.Min(toolbars.Count, 6);',
      '          for (int i = 0; i < limit; i++) {',
      '            var u = ScanSubtree(toolbars[i], hwnd, 90, 8);',
      '            if (u.Length > 0) return u;',
      '          }',
      '        }',
      '      } catch {}',
      '      return ScanSubtree(root, hwnd, 350, 14);',
      '    } catch {}',
      '    return "";',
      '  }',
      '}',
      "'@;",
      '$browsers = @("chrome","msedge","brave","firefox","opera","vivaldi","browser","coccoc","arc","waterfox","zen");',
      'while ($true) {',
      '  try {',
      '    $h = [Win32FG]::GetForegroundWindow();',
      '    if ($h -ne [IntPtr]::Zero) {',
      '      $sb = New-Object System.Text.StringBuilder 512;',
      '      [void][Win32FG]::GetWindowText($h, $sb, 512);',
      '      $title = $sb.ToString();',
      '      $pidOut = 0;',
      '      [void][Win32FG]::GetWindowThreadProcessId($h, [ref]$pidOut);',
      '      $pname = "";',
      '      if ($pidOut -gt 0) { $pname = (Get-Process -Id $pidOut -ErrorAction SilentlyContinue).ProcessName }',
      '      $url = "";',
      '      $pl = if ($pname) { $pname.ToLowerInvariant() } else { "" };',
      '      if ($browsers -contains $pl) {',
      '        $url = [Win32FG]::GetBrowserUrl($h);',
      '      }',
      '      $cProc = ($pname -replace "[\\r\\n\\t]+", " ");',
      '      $cTitle = ($title -replace "[\\r\\n\\t]+", " ");',
      '      $cUrl = ($url -replace "[\\r\\n\\t]+", " ");',
      '      $hwndNum = $h.ToInt64();',
      '      [Console]::Out.WriteLine(($cProc + "`t" + $cTitle + "`t" + $cUrl + "`t" + $hwndNum));',
      '    }',
      '  } catch {}',
      '  Start-Sleep -Milliseconds 600;',
      '}',
    ].join('\n');
    try {
      windowGuardProc = spawn(
        'powershell.exe',
        ['-NoProfile', '-NonInteractive', '-WindowStyle', 'Hidden', '-Command', psScript],
        { windowsHide: true, stdio: ['ignore', 'pipe', 'ignore'] }
      );
      let buf = '';
      windowGuardProc.stdout?.on('data', (chunk) => {
        buf += chunk.toString('utf8');
        const lines = buf.split(/\r?\n/);
        buf = lines.pop() || '';
        for (const line of lines) {
          if (!line.includes('\t')) continue;
          const [rawProc = '', rawTitle = '', rawUrl = '', rawHwnd = '0'] = line.split('\t');
          const proc = rawProc.trim();
          const title = rawTitle.trim();
          const url = rawUrl.trim();
          const hwndNum = Number(rawHwnd.trim());
          const hwnd = Number.isFinite(hwndNum) && hwndNum > 0 ? hwndNum : 0;
          const key = `${proc}\t${title}\t${url}\t${hwnd}`;
          if (key === lastWindowKey) continue;
          lastWindowKey = key;
          if (mainWindow && !mainWindow.isDestroyed()) {
            mainWindow.webContents.send('active-window-changed', { proc, title, url, hwnd });
          }
        }
      });
      windowGuardProc.on('exit', () => {
        windowGuardProc = null;
        if (windowGuardWanted && windowGuardRestarts < 5) {
          windowGuardRestarts += 1;
          windowGuardRestartTimer = setTimeout(() => {
            windowGuardRestartTimer = null;
            if (windowGuardWanted) startWindowGuard();
          }, 3000);
        }
      });
    } catch {
      windowGuardProc = null;
    }
  }

  ipcMain.on('set-window-guard', (_event, enabled) => {
    windowGuardFocusWanted = Boolean(enabled);
    syncWindowGuardState();
  });

  ipcMain.on('set-window-guard-inspector', (_event, enabled) => {
    windowGuardInspectorWanted = Boolean(enabled);
    syncWindowGuardState();
  });

  const PROTECTED_SHELL_PROCS = new Set([
    'lockin',
    'explorer',
    'taskmgr',
    'dwm',
    'shellexperiencehost',
    'startmenuexperiencehost',
    'searchhost',
    'searchapp',
    'lockapp',
  ]);

  ipcMain.handle('enforce-distraction-block', async (_event, rawPayload) => {
    if (process.platform !== 'win32') return { ok: false, minimized: false, closedTab: false };
    const p = rawPayload && typeof rawPayload === 'object' ? rawPayload : {};
    const hwndNum = Math.floor(Number(p.hwnd));
    if (!Number.isFinite(hwndNum) || hwndNum <= 0) {
      return { ok: false, minimized: false, closedTab: false };
    }
    const wantCloseTab = Boolean(p.closeTab && p.isBrowser);
    const psCmd = [
      'Add-Type -TypeDefinition \'using System; using System.Runtime.InteropServices; public class Win32Min { [DllImport("user32.dll")] public static extern bool ShowWindow(IntPtr h, int c); [DllImport("user32.dll")] public static extern bool SetForegroundWindow(IntPtr h); [DllImport("user32.dll")] public static extern void keybd_event(byte bVk, byte bScan, uint dwFlags, UIntPtr dwExtraInfo); [DllImport("user32.dll")] public static extern uint GetWindowThreadProcessId(IntPtr h, out uint p); }\';',
      `$h = [IntPtr]${hwndNum};`,
      '$pidOut = 0; [void][Win32Min]::GetWindowThreadProcessId($h, [ref]$pidOut);',
      '$pname = ""; if ($pidOut -gt 0) { $pname = (Get-Process -Id $pidOut -ErrorAction SilentlyContinue).ProcessName }',
      '$pl = if ($pname) { $pname.ToLowerInvariant() } else { "" };',
      `$safe = @(${Array.from(PROTECTED_SHELL_PROCS).map((s) => `'${s}'`).join(',')});`,
      'if ($safe -contains $pl) { Write-Output "SAFE"; exit 0 }',
      ...(wantCloseTab
        ? [
            '[void][Win32Min]::SetForegroundWindow($h);',
            'Start-Sleep -Milliseconds 40;',
            '[Win32Min]::keybd_event(0x11, 0, 0, [UIntPtr]::Zero);',
            '[Win32Min]::keybd_event(0x57, 0, 0, [UIntPtr]::Zero);',
            '[Win32Min]::keybd_event(0x57, 0, 2, [UIntPtr]::Zero);',
            '[Win32Min]::keybd_event(0x11, 0, 2, [UIntPtr]::Zero);',
            'Write-Output "CLOSED_TAB";',
          ]
        : ['[void][Win32Min]::ShowWindow($h, 6); Write-Output "MINIMIZED";']),
    ].join(' ');
    const result = await new Promise((resolve) => {
      try {
        const proc = spawn(
          'powershell.exe',
          ['-NoProfile', '-NonInteractive', '-WindowStyle', 'Hidden', '-Command', psCmd],
          { windowsHide: true, stdio: ['ignore', 'pipe', 'ignore'] }
        );
        let out = '';
        const timer = setTimeout(() => {
          try { proc.kill(); } catch {}
          resolve({ minimized: false, closedTab: false });
        }, 2500);
        proc.stdout?.on('data', (d) => { out += d.toString('utf8'); });
        proc.on('exit', () => {
          clearTimeout(timer);
          resolve({
            minimized: out.includes('MINIMIZED'),
            closedTab: out.includes('CLOSED_TAB'),
          });
        });
      } catch {
        resolve({ minimized: false, closedTab: false });
      }
    });
    if ((result.minimized || result.closedTab) && p.bringLockInToFront && mainWindow && !mainWindow.isDestroyed()) {
      try {
        if (mainWindow.isMinimized()) mainWindow.restore();
        mainWindow.show();
        mainWindow.setAlwaysOnTop(true);
        mainWindow.focus();
        mainWindow.setAlwaysOnTop(false);
      } catch {
        // Ignore
      }
    }
    return {
      ok: Boolean(result.minimized || result.closedTab),
      minimized: Boolean(result.minimized),
      closedTab: Boolean(result.closedTab),
    };
  });

  ipcMain.handle('list-running-apps', async () => {
    if (process.platform !== 'win32') return [];
    const psCmd = [
      '[Console]::OutputEncoding = [System.Text.Encoding]::UTF8;',
      'Get-Process | Where-Object { $_.MainWindowHandle -ne 0 -and $_.MainWindowTitle } |',
      'Select-Object ProcessName, MainWindowTitle |',
      'ForEach-Object { ($_.ProcessName -replace "[\\r\\n\\t]+"," ") + "`t" + ($_.MainWindowTitle -replace "[\\r\\n\\t]+"," ") }',
    ].join(' ');
    return await new Promise((resolve) => {
      try {
        const proc = spawn(
          'powershell.exe',
          ['-NoProfile', '-NonInteractive', '-WindowStyle', 'Hidden', '-Command', psCmd],
          { windowsHide: true, stdio: ['ignore', 'pipe', 'ignore'] }
        );
        let out = '';
        const timer = setTimeout(() => {
          try { proc.kill(); } catch {}
          resolve([]);
        }, 4000);
        proc.stdout?.on('data', (d) => { out += d.toString('utf8'); });
        proc.on('exit', () => {
          clearTimeout(timer);
          const seen = new Set();
          const list = [];
          for (const line of out.split(/\r?\n/)) {
            if (!line.includes('\t')) continue;
            const [rawProc = '', rawTitle = ''] = line.split('\t');
            const pName = rawProc.trim();
            const title = rawTitle.trim();
            const key = pName.toLowerCase();
            if (!key || PROTECTED_SHELL_PROCS.has(key) || seen.has(key)) continue;
            seen.add(key);
            list.push({ proc: pName, title: title.slice(0, 80) });
          }
          resolve(list);
        });
      } catch {
        resolve([]);
      }
    });
  });

  app.on('before-quit', () => {
    stopWindowGuard();
    if (miniClockIdleDestroyTimer) {
      clearTimeout(miniClockIdleDestroyTimer);
      miniClockIdleDestroyTimer = null;
    }
  });

  // 1-Click Cloud Folder Sync (OneDrive / Google Drive / Local folder)
  function getSyncConfigPath() {
    return path.join(app.getPath('userData'), 'sync-config.json');
  }
  function readSyncConfig() {
    try {
      if (!fs.existsSync(getSyncConfigPath())) return { folderPath: '' };
      const raw = JSON.parse(fs.readFileSync(getSyncConfigPath(), 'utf8'));
      return { folderPath: typeof raw?.folderPath === 'string' ? raw.folderPath : '' };
    } catch {
      return { folderPath: '' };
    }
  }
  ipcMain.handle('sync-get-config', () => readSyncConfig());
  ipcMain.handle('sync-pick-folder', async () => {
    if (!mainWindow || mainWindow.isDestroyed()) return { ok: false, folderPath: '' };
    const res = await dialog.showOpenDialog(mainWindow, {
      title: 'Chọn thư mục đồng bộ (OneDrive / Google Drive / Local)',
      properties: ['openDirectory', 'createDirectory'],
    });
    if (res.canceled || !res.filePaths[0]) return { ok: false, folderPath: readSyncConfig().folderPath };
    const folderPath = res.filePaths[0];
    try {
      fs.writeFileSync(getSyncConfigPath(), JSON.stringify({ folderPath }, null, 2), 'utf8');
      return { ok: true, folderPath };
    } catch {
      return { ok: false, folderPath: '' };
    }
  });
  ipcMain.handle('sync-push-file', (_event, payload) => {
    try {
      const jsonString =
        typeof payload === 'string'
          ? payload
          : payload && typeof payload.jsonString === 'string'
            ? payload.jsonString
            : '';
      const lastSyncAt =
        payload && typeof payload === 'object' && Number.isFinite(Number(payload.lastSyncAt))
          ? Number(payload.lastSyncAt)
          : 0;
      const force = Boolean(payload && typeof payload === 'object' && payload.force);
      const { folderPath } = readSyncConfig();
      if (!folderPath || !fs.existsSync(folderPath) || !jsonString) {
        return { ok: false, error: 'no_folder' };
      }
      const target = path.join(folderPath, 'lockin-sync.json');
      if (!force && lastSyncAt > 0 && fs.existsSync(target)) {
        const existingStat = fs.statSync(target);
        if (existingStat.mtimeMs > lastSyncAt + 1500) {
          return {
            ok: false,
            error: 'remote_newer',
            remoteUpdatedAt: existingStat.mtime.toISOString(),
            remoteMtimeMs: existingStat.mtimeMs,
          };
        }
      }
      const tmp = path.join(folderPath, `lockin-sync.json.tmp-${process.pid}`);
      fs.writeFileSync(tmp, jsonString, 'utf8');
      fs.renameSync(tmp, target);
      const writtenStat = fs.statSync(target);
      return {
        ok: true,
        path: target,
        updatedAt: writtenStat.mtime.toISOString(),
        mtimeMs: writtenStat.mtimeMs,
      };
    } catch {
      return { ok: false, error: 'write_failed' };
    }
  });
  ipcMain.handle('sync-pull-file', () => {
    try {
      const { folderPath } = readSyncConfig();
      if (!folderPath) return { ok: false, error: 'no_folder' };
      const target = path.join(folderPath, 'lockin-sync.json');
      if (!fs.existsSync(target)) return { ok: false, error: 'not_found' };
      const content = fs.readFileSync(target, 'utf8');
      const stat = fs.statSync(target);
      return { ok: true, content, updatedAt: stat.mtime.toISOString(), mtimeMs: stat.mtimeMs };
    } catch {
      return { ok: false, error: 'read_failed' };
    }
  });

  // GitHub Releases Update Checker (disabled on Microsoft Store builds per Policy 10.2.4)
  ipcMain.handle('check-app-update', async () => {
    try {
      const currentVersion = app.getVersion();
      if (process.windowsStore) {
        return { ok: true, currentVersion, storeManaged: true };
      }
      const resp = await fetch('https://api.github.com/repos/thanhtungnguyen-dev/lockin/releases/latest', {
        headers: {
          'User-Agent': `LockIn/${currentVersion}`,
          Accept: 'application/vnd.github+json',
        },
        signal: AbortSignal.timeout(6000),
      });
      if (!resp.ok) return { ok: false, currentVersion };
      const data = await resp.json();
      const tag = typeof data?.tag_name === 'string' ? data.tag_name.replace(/^v/i, '').trim() : '';
      const releaseUrl = typeof data?.html_url === 'string' ? data.html_url : 'https://github.com/thanhtungnguyen-dev/lockin/releases';
      const releaseNotes = typeof data?.body === 'string' ? data.body.slice(0, 600) : '';
      return { ok: true, currentVersion, latestVersion: tag, releaseUrl, releaseNotes };
    } catch {
      return { ok: false, currentVersion: app.getVersion() };
    }
  });

  ipcMain.handle('open-external-url', (_event, url) => {
    if (typeof url === 'string' && /^https:\/\/github\.com\/thanhtungnguyen-dev\/lockin(?:\/|$)/i.test(url)) {
      void shell.openExternal(url);
      return true;
    }
    return false;
  });

  // Manual dragging of the mini clock (an OS drag region would swallow its clicks).
  let miniDragOrigin = null;
  ipcMain.on('mini-clock-drag-start', () => {
    if (!miniClockWindow || miniClockWindow.isDestroyed()) return;
    const [winX, winY] = miniClockWindow.getPosition();
    const cursor = screen.getCursorScreenPoint();
    miniDragOrigin = {
      pillCenterX: winX + MINI_CLOCK_WIDTH / 2 + miniClockOffsetX,
      winY,
      cursorX: cursor.x,
      cursorY: cursor.y,
    };
  });
  ipcMain.on('mini-clock-drag-move', (_event, dx, dy, recenter) => {
    if (!miniDragOrigin || !miniClockWindow || miniClockWindow.isDestroyed()) return;
    const cursor = screen.getCursorScreenPoint();
    if (recenter) {
      miniDragOrigin.pillCenterX = cursor.x;
      miniDragOrigin.cursorX = cursor.x;
    }
    const deltaX = Number.isFinite(cursor.x - miniDragOrigin.cursorX)
      ? cursor.x - miniDragOrigin.cursorX
      : (Number(dx) || 0);
    const deltaY = Number.isFinite(cursor.y - miniDragOrigin.cursorY)
      ? cursor.y - miniDragOrigin.cursorY
      : (Number(dy) || 0);
    const desiredCenterX = Math.round(miniDragOrigin.pillCenterX + deltaX);
    const desiredY = Math.round(miniDragOrigin.winY + deltaY);
    const targetDisplay = screen.getDisplayNearestPoint(cursor);
    const clamped = clampMiniClockPillCenter(desiredCenterX, desiredY, targetDisplay);
    applyMiniClockBounds(clamped.x, clamped.y, clamped.offsetX);
  });

  ipcMain.handle('auto-backup-save', (_event, dateKey, jsonString) => {
    try {
      if (
        typeof dateKey !== 'string' ||
        !AUTO_BACKUP_DATE_RE.test(dateKey) ||
        typeof jsonString !== 'string' ||
        jsonString.length === 0 ||
        jsonString.length > 20 * 1024 * 1024
      ) {
        return { ok: false, count: 0 };
      }
      const dir = getAutoBackupDir();
      fs.mkdirSync(dir, { recursive: true });
      const finalPath = path.join(dir, `ontap-auto-${dateKey}.json`);
      const tmpPath = path.join(dir, `ontap-auto-${dateKey}.json.tmp-${process.pid}-${Date.now()}`);
      fs.writeFileSync(tmpPath, jsonString, 'utf8');
      fs.renameSync(tmpPath, finalPath);

      const backups = fs
        .readdirSync(dir)
        .filter((name) => AUTO_BACKUP_FILE_RE.test(name))
        .sort((a, b) => b.localeCompare(a));

      for (const stale of backups.slice(MAX_AUTO_BACKUPS)) {
        try {
          fs.unlinkSync(path.join(dir, stale));
        } catch {
          // Ignore prune failure on locked file
        }
      }

      return { ok: true, count: Math.min(backups.length, MAX_AUTO_BACKUPS) };
    } catch {
      return { ok: false, count: 0 };
    }
  });

  ipcMain.handle('auto-backup-list', () => {
    try {
      const dir = getAutoBackupDir();
      if (!fs.existsSync(dir)) return [];
      const entries = [];
      for (const name of fs.readdirSync(dir)) {
        const match = AUTO_BACKUP_FILE_RE.exec(name);
        if (!match) continue;
        try {
          const stat = fs.statSync(path.join(dir, name));
          if (!stat.isFile()) continue;
          entries.push({
            fileName: name,
            dateKey: match[1],
            sizeBytes: stat.size,
            updatedAt: stat.mtime.toISOString(),
          });
        } catch {
          // Skip unreadable entry
        }
      }
      entries.sort((a, b) => b.dateKey.localeCompare(a.dateKey));
      return entries;
    } catch {
      return [];
    }
  });

  ipcMain.handle('auto-backup-read', (_event, fileName) => {
    try {
      if (typeof fileName !== 'string') return null;
      const safeName = path.basename(fileName);
      if (!AUTO_BACKUP_FILE_RE.test(safeName)) return null;
      const fullPath = path.join(getAutoBackupDir(), safeName);
      if (!fs.existsSync(fullPath)) return null;
      return fs.readFileSync(fullPath, 'utf8');
    } catch {
      return null;
    }
  });

  const DEFAULT_GLOBAL_SHORTCUTS = {
    enabled: true,
    toggleFocus: 'CommandOrControl+Alt+P',
    toggleIsland: 'CommandOrControl+Alt+I',
    quickNote: 'CommandOrControl+Alt+N',
  };
  let registeredCustomAccelerators = [];

  function isValidAccelerator(acc) {
    return typeof acc === 'string' && acc.trim().length >= 3 && acc.trim().length <= 48 && /^[A-Za-z0-9+_-]+$/.test(acc.trim());
  }

  function registerGlobalShortcuts(rawCfg) {
    for (const acc of registeredCustomAccelerators) {
      try {
        globalShortcut.unregister(acc);
      } catch {
        // Ignore
      }
    }
    registeredCustomAccelerators = [];

    const cfg = rawCfg && typeof rawCfg === 'object' ? rawCfg : DEFAULT_GLOBAL_SHORTCUTS;
    if (cfg.enabled === false) {
      return { toggleFocus: false, toggleIsland: false, quickNote: false };
    }

    const status = { toggleFocus: false, toggleIsland: false, quickNote: false };
    const registerOne = (acc, handler) => {
      if (!isValidAccelerator(acc)) return false;
      const clean = acc.trim();
      try {
        const ok = globalShortcut.register(clean, handler);
        if (ok) registeredCustomAccelerators.push(clean);
        return Boolean(ok);
      } catch {
        return false;
      }
    };

    status.toggleFocus = registerOne(cfg.toggleFocus || DEFAULT_GLOBAL_SHORTCUTS.toggleFocus, () => {
      if (mainWindow && !mainWindow.isDestroyed()) {
        mainWindow.webContents.send('mini-clock-action', 'toggle-pause');
      }
    });

    status.toggleIsland = registerOne(cfg.toggleIsland || DEFAULT_GLOBAL_SHORTCUTS.toggleIsland, () => {
      if (miniClockWindow && !miniClockWindow.isDestroyed() && miniClockWindow.isVisible()) {
        miniClockDismissed = true;
        hideMiniClock();
      } else {
        miniClockDismissed = false;
        showMiniClock();
      }
    });

    status.quickNote = registerOne(cfg.quickNote || DEFAULT_GLOBAL_SHORTCUTS.quickNote, () => {
      miniClockDismissed = false;
      showMiniClock();
      if (miniClockWindow && !miniClockWindow.isDestroyed()) {
        try {
          miniClockWindow.setIgnoreMouseEvents(false);
          miniClockWindow.focus();
          miniClockWindow.setAlwaysOnTop(true, 'screen-saver', 1);
          miniClockWindow.webContents.send('mini-clock-open-quick-note');
        } catch {
          // Ignore
        }
      }
    });

    return status;
  }

  ipcMain.handle('update-global-shortcuts', (_event, cfg) => registerGlobalShortcuts(cfg));

  try {
    registerGlobalShortcuts(DEFAULT_GLOBAL_SHORTCUTS);
  } catch {
    // Ignore global shortcut conflicts with other apps
  }

  for (const powerEvent of ['suspend', 'resume', 'lock-screen', 'unlock-screen']) {
    powerMonitor.on(powerEvent, () => {
      if (mainWindow && !mainWindow.isDestroyed()) {
        mainWindow.webContents.send('system-power-event', powerEvent);
      }
    });
  }

  const VALID_PROGRESS_MODES = new Set(['none', 'normal', 'indeterminate', 'error', 'paused']);
  ipcMain.on('set-taskbar-progress', (event, progress, mode) => {
    if (event.sender !== mainWindow?.webContents) return;
    if (!mainWindow || mainWindow.isDestroyed()) return;
    const rawProgress = Number(progress);
    const safeProgress = Number.isFinite(rawProgress)
      ? rawProgress < 0
        ? -1
        : Math.min(1, rawProgress)
      : -1;
    const safeMode = VALID_PROGRESS_MODES.has(mode) ? mode : undefined;
    try {
      if (process.platform === 'win32' && safeMode) {
        mainWindow.setProgressBar(safeProgress, { mode: safeMode });
      } else {
        mainWindow.setProgressBar(safeProgress);
      }
    } catch {
      // Ignore if window is closing or platform rejects mode
    }
  });

  syncLegacyAutoBackups();
  createTray();
  await createWindow();

  nativeTheme.on('updated', () => {
    if (!mainWindow || mainWindow.isDestroyed()) return;
    if (typeof mainWindow.setTitleBarOverlay === 'function') {
      try {
        mainWindow.setTitleBarOverlay({
          color: nativeTheme.shouldUseDarkColors ? '#141118' : '#fbf8f2',
          symbolColor: nativeTheme.shouldUseDarkColors ? '#e7e2d8' : '#3b4252',
          height: 44,
        });
      } catch {
        // Ignore on unsupported platforms
      }
    }
  });
});

app.on('will-quit', () => {
  try {
    globalShortcut.unregisterAll();
  } catch {
    // Ignore
  }
});

app.on('before-quit', () => {
  isQuitting = true;
  for (const note of liveNotifications) {
    try {
      note.close();
    } catch {
      // Ignore
    }
  }
  liveNotifications.clear();
  if (miniClockWindow && !miniClockWindow.isDestroyed()) {
    try {
      miniClockWindow.destroy();
    } catch {
      // Ignore
    }
    miniClockWindow = null;
  }
  if (staticServer) {
    try {
      staticServer.closeAllConnections?.();
      staticServer.close();
    } catch {
      // Ignore
    }
  }
});

app.on('window-all-closed', () => {
  if (process.platform !== 'darwin' && !closeToTray) {
    app.quit();
  }
});
