import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  CACHE_KEY,
  alignLyricsWithCaptions,
  buildLyricsSearchCandidates,
  clearLyricsSessionCache,
  correctAutoCaptionsWithOfficialLyrics,
  correctLiveCaptionLine,
  fetchLyricsForTrack,
  filterCaptionLines,
  getActiveChapter,
  getActiveLyricLine,
  getTrackLyricOffset,
  isCompilationTitle,
  isGenericMusicChannel,
  normalizeCyrillicHomoglyphs,
  pacePlainLyrics,
  parseDescriptionChapters,
  parseLrc,
  parseYouTubeTitle,
  repairAutoCaptionsWithWordStream,
  scoreLrcCandidate,
  setTrackLyricOffset,
  stripCaptionNoise,
  viWordSim,
} from '../src/lib/lyrics.ts';
import {
  parseMusicUrl,
  parseSpotify,
  spotifyEmbedUrl,
} from '../src/lib/youtube.ts';
import {
  extrapolatePlaybackTime,
  getPlaybackTelemetrySnapshot,
  resetPlaybackTelemetry,
  syncPlaybackTelemetryState,
  updateDirectVideoTelemetry,
} from '../src/lib/youtube-bridge.ts';

let passed = 0;
async function test(name, fn) {
  await fn();
  passed += 1;
  console.log(`✓ ${name}`);
}

await test('lyrics: parseYouTubeTitle strips MV/Lyrics noise and splits Artist - Track', () => {
  const r1 = parseYouTubeTitle('Ikimonogakari - Blue Bird [Official Music Video] (4K) #anime');
  assert.equal(r1.artist, 'Ikimonogakari');
  assert.equal(r1.track, 'Blue Bird');

  const r2 = parseYouTubeTitle('Sơn Tùng M-TP feat. Snoop Dogg - Hãy Trao Cho Anh (Official MV) | Remix');
  assert.equal(r2.artist, 'Sơn Tùng M-TP');
  assert.equal(r2.track, 'Hãy Trao Cho Anh');

  const r3 = parseYouTubeTitle('Kenshi Yonezu – Lemon 【Lyrics Video】');
  assert.equal(r3.artist, 'Kenshi Yonezu');
  assert.equal(r3.track, 'Lemon');

  const r4 = parseYouTubeTitle('Midnight Rain (Slowed + Reverb)', 'Taylor Swift - Topic');
  assert.equal(r4.artist, 'Taylor Swift');
  assert.equal(r4.track, 'Midnight Rain');
});

await test('lyrics: compound Vietnamese cover title strips emoji/(Cover), ignores generic channel, and builds clean candidates', () => {
  const rawTitle = 'rồi mùa yêu thương dần đang đến ☃️ Sao Mình Chưa Nắm Tay Nhau - Yan Nguyễn (Cover)';
  const channel = 'Sam Music';

  assert.equal(isGenericMusicChannel('Sam Music'), true);
  assert.equal(isGenericMusicChannel('Lofi Girl Radio'), true);
  assert.equal(isGenericMusicChannel('Taylor Swift - Topic'), false);
  assert.equal(isGenericMusicChannel('Yan Nguyễn'), false);

  const parsed = parseYouTubeTitle(rawTitle, channel);
  assert.equal(parsed.track, 'Sao Mình Chưa Nắm Tay Nhau');
  assert.equal(parsed.artist, 'Yan Nguyễn');

  const candidates = buildLyricsSearchCandidates(rawTitle, channel);
  assert.ok(candidates.length >= 3, 'should produce multiple prioritized candidates');
  assert.deepEqual(candidates[0], {
    track: 'Sao Mình Chưa Nắm Tay Nhau',
    artist: 'Yan Nguyễn',
  });
  assert.ok(
    candidates.some((c) => c.q === 'Sao Mình Chưa Nắm Tay Nhau Yan Nguyễn'),
    'should include combined fuzzy query'
  );
  assert.ok(
    candidates.some((c) => c.q === 'Sao Mình Chưa Nắm Tay Nhau'),
    'should include clean track-only fuzzy query'
  );
  assert.ok(
    candidates.some((c) => c.q === 'rồi mùa yêu thương dần đang đến'),
    'should include secondary compound segment as fallback query'
  );
  assert.ok(
    candidates.every(
      (c) =>
        !(c.artist || '').toLowerCase().includes('sam music') &&
        !(c.q || '').toLowerCase().includes('sam music')
    ),
    'must never force generic aggregator channel "Sam Music" as artist or query'
  );
});

await test('lyrics: filterCaptionLines rejects sound-effect-only captions and keeps real timed lines', () => {
  const noiseOnly = filterCaptionLines([
    { timeSec: 1.0, text: '[Music]' },
    { timeSec: 5.5, text: '[Âm nhạc]' },
    { timeSec: 12.0, text: '[Applause]' },
    { timeSec: 18.0, text: '♪ ♫' },
    { timeSec: 25.0, text: '(music)' },
  ]);
  assert.equal(noiseOnly.length, 0);

  const mixed = filterCaptionLines([
    { timeSec: 1.0, text: '[Âm nhạc]' },
    { timeSec: 12.4, text: '♪ Rồi mùa yêu thương dần đang đến ♪' },
    { timeSec: 17.8, text: 'Sao mình chưa nắm tay nhau' },
    { timeSec: 23.2, text: 'Ngoài trời đông &amp; gió lạnh' },
    { timeSec: 29.0, text: '[Music]' },
  ]);
  assert.equal(mixed.length, 3);
  assert.equal(mixed[0].text, 'Rồi mùa yêu thương dần đang đến');
  assert.equal(mixed[1].text, 'Sao mình chưa nắm tay nhau');
  assert.equal(mixed[2].text, 'Ngoài trời đông & gió lạnh');
});

await test('lyrics: fetchLyricsForTrack uses YouTube captions when real lyrics exist, rejects noise-only captions, and never caches instrumental in localStorage', async () => {
  const origWindow = globalThis.window;
  const origFetch = globalThis.fetch;
  const origStorage = globalThis.localStorage;

  const store = new Map();
  globalThis.localStorage = {
    getItem: (k) => (store.has(k) ? store.get(k) : null),
    setItem: (k, v) => {
      store.set(k, String(v));
    },
    removeItem: (k) => {
      store.delete(k);
    },
  };
  globalThis.fetch = async () => ({
    ok: false,
    json: async () => [],
  });

  try {
    clearLyricsSessionCache();

    // Case 1: Noise-only captions ([Music], [Âm nhạc]) -> instrumental & NOT persisted to localStorage
    globalThis.window = {
      desktop: {
        fetchLyrics: async () => [],
        fetchYoutubeCaptions: async () => ({
          lang: 'vi',
          isAuto: true,
          lines: [
            { timeSec: 2, text: '[Music]' },
            { timeSec: 10, text: '[Âm nhạc]' },
            { timeSec: 20, text: '[Applause]' },
          ],
        }),
      },
    };
    const inst = await fetchLyricsForTrack('abc12345678', 'Midnight Piano Nocturne', 'Calm Studio');
    assert.equal(inst.mode, 'instrumental');
    assert.equal(inst.lines.length, 0);
    assert.equal(inst.source, 'fallback');
    assert.equal(store.get(CACHE_KEY), undefined, 'must NOT persist instrumental miss to localStorage');

    // Case 2: Real timed YouTube captions -> synced lyrics & persisted under v2 cache key
    globalThis.window = {
      desktop: {
        fetchLyrics: async () => [],
        fetchYoutubeCaptions: async () => ({
          lang: 'vi',
          isAuto: false,
          lines: [
            { timeSec: 0.5, text: '[Âm nhạc]' },
            { timeSec: 10.2, text: 'Rồi mùa yêu thương dần đang đến' },
            { timeSec: 15.6, text: 'Sao mình chưa nắm tay nhau' },
            { timeSec: 21.0, text: 'Để mùa đông không còn lạnh giá' },
          ],
        }),
      },
    };
    const synced = await fetchLyricsForTrack('xyz98765432', 'Indie Acoustic Cover - Unknown Singer', 'Sam Music');
    assert.equal(synced.mode, 'synced');
    assert.equal(synced.source, 'youtube-captions');
    assert.equal(synced.lines.length, 3);
    assert.equal(synced.lines[0].text, 'Rồi mùa yêu thương dần đang đến');

    const persisted = JSON.parse(store.get(CACHE_KEY) || '{}');
    assert.equal(persisted.xyz98765432?.mode, 'synced');
    assert.equal(persisted.abc12345678, undefined);
  } finally {
    clearLyricsSessionCache();
    globalThis.window = origWindow;
    globalThis.fetch = origFetch;
    globalThis.localStorage = origStorage;
  }
});

await test('lyrics: parseLrc parses timestamps, multi-tag chorus lines, and skips metadata', () => {
  const sample = [
    '[ar:Ikimonogakari]',
    '[ti:Blue Bird]',
    '[00:12.50]Habataitara modoranai to itte',
    '[00:18.00][01:05.25]Mezashita no wa aoi aoi ano sora',
    '[00:24.100]Kanashimi wa mada oboerarezu',
  ].join('\n');

  const parsed = parseLrc(sample);
  assert.equal(parsed.length, 4);
  assert.equal(parsed[0].timeSec, 12.5);
  assert.equal(parsed[0].text, 'Habataitara modoranai to itte');
  assert.equal(parsed[1].timeSec, 18);
  assert.equal(parsed[2].timeSec, 24.1);
  assert.equal(parsed[3].timeSec, 65.25);
  assert.equal(parsed[3].text, 'Mezashita no wa aoi aoi ano sora');
});

await test('lyrics: pacePlainLyrics distributes lines across duration and strips section headers', () => {
  const plain = ['[Verse 1]', 'Line one', 'Line two', '[Chorus]', 'Line three'].join('\n');
  const paced = pacePlainLyrics(plain, 100);
  assert.equal(paced.length, 3);
  assert.ok(Math.abs(paced[0].timeSec - 6) < 0.01);
  assert.ok(Math.abs(paced[1].timeSec - 49) < 0.01);
  assert.ok(Math.abs(paced[2].timeSec - 92) < 0.01);
});

await test('lyrics: getActiveLyricLine resolves pre-start, active, and final lines cleanly', () => {
  const lines = [
    { timeSec: 10, text: 'First verse' },
    { timeSec: 20, text: 'Second verse' },
    { timeSec: 30, text: 'Third verse' },
  ];

  const pre = getActiveLyricLine(lines, 4);
  assert.equal(pre.index, -1);
  assert.equal(pre.current, '');
  assert.equal(pre.next, 'First verse');

  const mid = getActiveLyricLine(lines, 20.1);
  assert.equal(mid.index, 1);
  assert.equal(mid.current, 'Second verse');
  assert.equal(mid.next, 'Third verse');

  const end = getActiveLyricLine(lines, 45);
  assert.equal(end.index, 2);
  assert.equal(end.current, 'Third verse');
  assert.equal(end.next, '');
});

await test('playback: extrapolatePlaybackTime advances smoothly while playing and freezes when paused', () => {
  const t0 = 1_000_000;
  assert.equal(extrapolatePlaybackTime(12.5, t0, t0 + 3500, true, 240), 16);
  assert.equal(extrapolatePlaybackTime(12.5, t0, t0 + 3500, false, 240), 12.5);
  // Wraps cleanly when looping past duration
  assert.equal(extrapolatePlaybackTime(238, t0, t0 + 5000, true, 240), 3);
});

await test('music: parseSpotify, spotifyEmbedUrl, and parseMusicUrl support Spotify + YouTube links', () => {
  const sp1 = parseSpotify('https://open.spotify.com/track/4cOdK2wGLETKBW3PvgPWqT?si=abc123');
  assert.equal(sp1?.type, 'track');
  assert.equal(sp1?.id, '4cOdK2wGLETKBW3PvgPWqT');
  assert.equal(
    spotifyEmbedUrl(sp1),
    'https://open.spotify.com/embed/track/4cOdK2wGLETKBW3PvgPWqT?utm_source=generator&theme=0'
  );

  const sp2 = parseSpotify('https://open.spotify.com/intl-vi/playlist/37i9dQZF1DXcBWIGoYBM5M');
  assert.equal(sp2?.type, 'playlist');
  assert.equal(sp2?.id, '37i9dQZF1DXcBWIGoYBM5M');

  const sp3 = parseSpotify('spotify:album:1DFixLWuPkv3KT3TnV35m3');
  assert.equal(sp3?.type, 'album');

  const unifiedSp = parseMusicUrl('https://open.spotify.com/track/4cOdK2wGLETKBW3PvgPWqT');
  assert.equal(unifiedSp?.provider, 'spotify');

  const unifiedYt = parseMusicUrl('https://youtu.be/dQw4w9WgXcQ');
  assert.equal(unifiedYt?.provider, 'youtube');
  assert.equal(unifiedYt?.videoId, 'dQw4w9WgXcQ');
});

await test('lyrics: bilingual completeness scoring prefers full 40-line VN LRC over 10-line draft and rewards VN diacritics', () => {
  const makeLines = (n, start, step, withDiacritics = true) =>
    Array.from({ length: n }, (_, i) => {
      const t = start + i * step;
      const m = String(Math.floor(t / 60)).padStart(2, '0');
      const s = (t % 60).toFixed(2).padStart(5, '0');
      const text = withDiacritics
        ? `Rồi mùa yêu thương dần đang đến đoạn ${i + 1}`
        : `Roi mua yeu thuong dan dang den doan ${i + 1}`;
      return `[${m}:${s}]${text}`;
    }).join('\n');

  const draft = {
    trackName: 'Sao Mình Chưa Nắm Tay Nhau',
    artistName: 'Yan Nguyễn',
    duration: 240,
    syncedLyrics: makeLines(8, 12, 5, true),
  };
  const asciiStripped = {
    trackName: 'Sao Mình Chưa Nắm Tay Nhau',
    artistName: 'Yan Nguyễn',
    duration: 240,
    syncedLyrics: makeLines(36, 12, 5.8, false),
  };
  const completeVi = {
    trackName: 'Sao Mình Chưa Nắm Tay Nhau',
    artistName: 'Yan Nguyễn',
    duration: 240,
    syncedLyrics: makeLines(40, 12, 5.3, true),
  };

  const opts = {
    durationSec: 240,
    queryHint: 'Sao Mình Chưa Nắm Tay Nhau Yan Nguyễn',
    rawTitle: 'Sao Mình Chưa Nắm Tay Nhau - Yan Nguyễn',
  };
  const sDraft = scoreLrcCandidate(draft, opts);
  const sAscii = scoreLrcCandidate(asciiStripped, opts);
  const sComplete = scoreLrcCandidate(completeVi, opts);

  assert.ok(sComplete.score > sDraft.score + 50, '40-line full LRC must beat 8-line draft');
  assert.ok(sComplete.score > sAscii.score + 20, 'accented Vietnamese lyrics must beat ASCII-stripped text');
});

await test('lyrics: English hit scoring prioritizes exact duration & rejects mismatched Remix/Speed Up', () => {
  const mkEn = (n) =>
    Array.from({ length: n }, (_, i) => `[00:${String(10 + i * 4).padStart(2, '0')}.00]Cruel summer nights fading out ${i}`).join('\n');

  const studio = {
    trackName: 'Cruel Summer',
    artistName: 'Taylor Swift',
    duration: 178,
    syncedLyrics: mkEn(34),
  };
  const spedUpRemix = {
    trackName: 'Cruel Summer (Speed Up Remix)',
    artistName: 'Taylor Swift',
    duration: 142,
    syncedLyrics: mkEn(34),
  };

  const opts = {
    durationSec: 179,
    queryHint: 'Cruel Summer Taylor Swift',
    rawTitle: 'Taylor Swift - Cruel Summer (Official Audio)',
  };
  assert.ok(scoreLrcCandidate(studio, opts).score > scoreLrcCandidate(spedUpRemix, opts).score + 40);
});

await test('lyrics: alignLyricsWithCaptions recovers MV +4.2s intro offset & 1.12x tempo drift + gap-fill surgery', () => {
  // Base LRC has 8 lines across 120s AND a 38s hole between t=40 and t=78
  const baseLrc = [
    { timeSec: 10, text: 'Fever dream high in the quiet of the night' },
    { timeSec: 20, text: 'You know that I caught it' },
    { timeSec: 30, text: 'Bad bad boy shiny toy with a price' },
    { timeSec: 40, text: 'You know that I bought it' },
    { timeSec: 78, text: 'It is cool that is what I tell them' },
    { timeSec: 90, text: 'No rules in breakable heaven' },
    { timeSec: 102, text: 'But ooh whoa oh it is a cruel summer' },
    { timeSec: 115, text: 'With you my love forever' },
  ];

  // Video captions have +4.2s intro delay + 1.12x tempo + 2 missing lines inside the gap
  const offset = 4.2;
  const rate = 1.12;
  const captions = [
    ...baseLrc.map((l) => ({
      timeSec: Number((l.timeSec * rate + offset).toFixed(2)),
      text: l.text,
    })),
    { timeSec: Number((54 * rate + offset).toFixed(2)), text: 'Missing bridge line one in the chorus' },
    { timeSec: Number((64 * rate + offset).toFixed(2)), text: 'Missing bridge line two never sung before' },
  ].sort((a, b) => a.timeSec - b.timeSec);

  const report = alignLyricsWithCaptions(baseLrc, captions, 150);
  assert.equal(report.aligned, true);
  assert.ok(Math.abs(report.offsetSec - offset) < 0.25, `expected offset ~${offset}, got ${report.offsetSec}`);
  assert.ok(Math.abs(report.rate - rate) < 0.03, `expected rate ~${rate}, got ${report.rate}`);
  assert.equal(report.gapFilledCount, 2, 'must splice the 2 missing lines into the >28s gap');
  assert.equal(report.lines.length, 10);
});

await test('lyrics: parseLrc strips enhanced <mm:ss.xx> word tags and honors [offset:ms]', () => {
  const sample = [
    '[offset:500]',
    '[00:10.00]<00:10.00>Rồi <00:10.40>mùa <00:10.80>yêu thương',
    '[00:15.50]Sao mình chưa nắm tay nhau',
  ].join('\n');
  const parsed = parseLrc(sample);
  assert.equal(parsed.length, 2);
  assert.equal(parsed[0].text, 'Rồi mùa yêu thương');
  assert.equal(parsed[0].timeSec, 9.5);
  assert.equal(parsed[1].timeSec, 15);
});

await test('lyrics: getActiveLyricLine uses exact 0.0s video sync (zero rush) and clears long >16s instrumental gaps', () => {
  const lines = [
    { timeSec: 10, text: 'Verse one' },
    { timeSec: 32, text: 'Verse two after solo' },
  ];
  // At 9.95s, must NOT rush ahead to 10s line!
  const before = getActiveLyricLine(lines, 9.95);
  assert.equal(before.index, -1);
  assert.equal(before.current, '');
  assert.equal(before.next, 'Verse one');

  // Exact match at 10.0s
  const exact = getActiveLyricLine(lines, 10.0);
  assert.equal(exact.current, 'Verse one');

  // Inside 22s instrumental solo at t=20s (>7.5s past verse 1, >2.5s before verse 2)
  const solo = getActiveLyricLine(lines, 20.0);
  assert.equal(solo.current, '');
  assert.equal(solo.next, 'Verse two after solo');

  // User sync offset nudge (+0.5s advances to next line at 31.5s)
  const nudged = getActiveLyricLine(lines, 31.5, 0.5);
  assert.equal(nudged.current, 'Verse two after solo');
});

await test('playback & offset: extrapolatePlaybackTime honors playbackRate, sync freezes without telemetry, and per-track offset persists', () => {
  const t0 = 2_000_000;
  assert.equal(extrapolatePlaybackTime(10, t0, t0 + 4000, true, 240, 1.25), 15);
  assert.equal(extrapolatePlaybackTime(10, t0, t0 + 4000, true, 240, 0.75), 13);

  resetPlaybackTelemetry('vid_test_01', false, t0);
  syncPlaybackTelemetryState(true, 'vid_test_01', t0 + 2000);
  const snap = getPlaybackTelemetrySnapshot();
  assert.equal(snap.hasTelemetry, false);
  assert.equal(snap.playing, false);
  assert.equal(snap.currentTime, 0);

  const origStorage = globalThis.localStorage;
  const store = new Map();
  globalThis.localStorage = {
    getItem: (k) => (store.has(k) ? store.get(k) : null),
    setItem: (k, v) => { store.set(k, String(v)); },
    removeItem: (k) => { store.delete(k); },
  };
  try {
    assert.equal(setTrackLyricOffset('vid_test_01', -1.54), -1.5);
    assert.equal(getTrackLyricOffset('vid_test_01'), -1.5);
    assert.equal(setTrackLyricOffset('vid_test_01', -0.25), -0.25);
    assert.equal(getTrackLyricOffset('vid_test_01'), -0.25);
    assert.equal(setTrackLyricOffset('vid_test_01', 0), 0);
    assert.equal(getTrackLyricOffset('vid_test_01'), 0);
  } finally {
    globalThis.localStorage = origStorage;
  }
});

await test('Plan A+: compilation chapters, 12s gap-fill, negative-shift guard, direct telemetry & maxExtrapolateSec', () => {
  assert.equal(CACHE_KEY, 'lockin_lyrics_cache_v9');

  const desc = [
    '00:00 Nơi Này Có Anh - Sơn Tùng M-TP',
    '1. [04:20] Chúng Ta Của Hiện Tại - Sơn Tùng M-TP',
    '09:15 Lạc Trôi - Sơn Tùng M-TP',
  ].join('\n');
  const chapters = parseDescriptionChapters(desc, 800);
  assert.equal(chapters.length, 3);
  assert.equal(chapters[0].startSec, 0);
  assert.equal(chapters[0].endSec, 260);
  assert.equal(chapters[1].title, 'Chúng Ta Của Hiện Tại - Sơn Tùng M-TP');
  assert.equal(getActiveChapter(chapters, 265)?.startSec, 260);
  assert.equal(isCompilationTitle('Tuyển tập nhạc Lofi chill học bài 1 giờ', 3600), true);
  assert.equal(isCompilationTitle('Sơn Tùng M-TP - Hãy Trao Cho Anh', 245), false);

  // Guard against spurious negative shift when residual is too noisy
  const noisyLrc = [
    { timeSec: 20, text: 'First chorus line' },
    { timeSec: 40, text: 'Second chorus line' },
    { timeSec: 60, text: 'Third chorus line' },
  ];
  const badCap = [
    { timeSec: 12, text: 'First chorus line' },
    { timeSec: 36, text: 'Second chorus line' },
    { timeSec: 51, text: 'Third chorus line' },
  ];
  const rejected = alignLyricsWithCaptions(noisyLrc, badCap);
  assert.equal(rejected.aligned, false, 'Spurious noisy negative shift should be rejected');

  // 12s+ gap-fill surgery recovers missing rap/verse
  const gappedLrc = [
    { timeSec: 10, text: 'Opening verse one here' },
    { timeSec: 15, text: 'Opening verse two here' },
    { timeSec: 32, text: 'Chorus returns right here' },
    { timeSec: 37, text: 'Chorus second line here' },
  ];
  const fullCap = [
    { timeSec: 10, text: 'Opening verse one here' },
    { timeSec: 15, text: 'Opening verse two here' },
    { timeSec: 20, text: 'Missing bridge line one' },
    { timeSec: 25, text: 'Missing bridge line two' },
    { timeSec: 32, text: 'Chorus returns right here' },
    { timeSec: 37, text: 'Chorus second line here' },
  ];
  const filled = alignLyricsWithCaptions(gappedLrc, fullCap);
  assert.equal(filled.aligned, true);
  assert.equal(filled.gapFilledCount, 2);

  // Capped extrapolation & ad-pause ground truth
  const t0 = 5_000_000;
  assert.equal(extrapolatePlaybackTime(30, t0, t0 + 10_000, true, 240, 1, 2.5), 32.5);
  updateDirectVideoTelemetry({
    videoId: 'vid_direct1',
    currentTime: 42.5,
    duration: 210,
    paused: false,
    readyState: 4,
    playbackRate: 1,
    adShowing: true,
  }, t0);
  const adSnap = getPlaybackTelemetrySnapshot();
  assert.equal(adSnap.playing, false, 'Playback freezes during YouTube ads');
  assert.equal(adSnap.currentTime, 42.5);

  // Cross-language MV intro alignment (Vietnamese LRC 261s + English YT captions 278s)
  const viLrc = [
    { timeSec: 13.0, text: 'Em là ai từ đâu bước đến nơi đây' },
    { timeSec: 20.0, text: 'Dịu dàng chân phương ánh mắt ấy' },
    { timeSec: 28.0, text: 'Làm cho con tim anh xuyến xao' },
  ];
  const enCap = [
    { timeSec: 29.88, text: 'Who are you baby gently came here' },
    { timeSec: 36.88, text: 'Gentle footsteps and those eyes' },
    { timeSec: 44.88, text: 'Making my heart flutter so much' },
  ];
  const crossAligned = alignLyricsWithCaptions(viLrc, enCap, 278, 261);
  assert.equal(crossAligned.aligned, true);
  assert.ok(Math.abs(crossAligned.offsetSec - 16.88) < 0.1, `expected ~16.88, got ${crossAligned.offsetSec}`);
  assert.ok(Math.abs(crossAligned.lines[0].timeSec - 29.88) < 0.1);

  const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
  const mainCjs = fs.readFileSync(path.join(root, 'electron', 'main.cjs'), 'utf8');
  assert.ok(mainCjs.includes('parseYouTubeTimedTextXml'), 'expected XML timedtext parser in main.cjs');
  assert.ok(mainCjs.includes('https://music.163.com/api/search/get') && mainCjs.includes('appver=1.5.0.75771'), 'expected NetEase POST endpoint + Cookie');
  const focusRoom = fs.readFileSync(path.join(root, 'src', 'components', 'FocusRoom.tsx'), 'utf8');
  const musicHook = fs.readFileSync(path.join(root, 'src', 'hooks', 'useFocusMusicLyrics.ts'), 'utf8');
  assert.ok(focusRoom.includes('useFocusMusicLyrics('), 'expected FocusRoom to delegate music/lyrics to useFocusMusicLyrics hook');
  assert.ok(musicHook.includes('activeVideoId') && musicHook.includes('musicTimeSecRef'), 'expected playlist activeVideoId & non-churning timer ref in useFocusMusicLyrics');
  assert.ok(musicHook.includes('liveDomCaption'), 'expected Live CC Mirror wiring in useFocusMusicLyrics');
  assert.ok(mainCjs.includes('.ytp-caption-segment') && !mainCjs.includes('shouldMergeAsr'), 'expected Live CC read & zero backward ASR merge');

  // Clean negative shift for trimmed straight-into-music playlists
  const trimmedLrc = [
    { timeSec: 12, text: 'First verse straight into music' },
    { timeSec: 18, text: 'Second verse straight into music' },
    { timeSec: 24, text: 'Third verse straight into music' },
  ];
  const trimmedCap = [
    { timeSec: 8, text: 'First verse straight into music' },
    { timeSec: 14, text: 'Second verse straight into music' },
    { timeSec: 20, text: 'Third verse straight into music' },
  ];
  const negAligned = alignLyricsWithCaptions(trimmedLrc, trimmedCap);
  assert.equal(negAligned.aligned, true);
  assert.equal(negAligned.offsetSec, -4);
});

await test('Priority #1: fetchLyricsForTrack returns YouTube Auto-Captions over LRCLIB automatically', async () => {
  const origWindow = globalThis.window;
  const origStorage = globalThis.localStorage;
  const store = new Map();
  globalThis.localStorage = {
    getItem: (k) => (store.has(k) ? store.get(k) : null),
    setItem: (k, v) => { store.set(k, String(v)); },
    removeItem: (k) => { store.delete(k); },
  };
  try {
    clearLyricsSessionCache();
    globalThis.window = {
      desktop: {
        fetchLyrics: async () => [
          {
            trackName: 'Tuyển tập Lofi',
            artistName: 'Chill',
            duration: 210,
            syncedLyrics: '[00:05.00] Wrong LRC line one\n[00:10.00] Wrong LRC line two\n[00:15.00] Wrong LRC line three',
          },
        ],
        fetchYoutubeCaptions: async () => ({
          lang: 'vi',
          isAuto: true,
          lines: [
            { timeSec: 3.2, text: 'Phụ đề tự động câu một' },
            { timeSec: 7.4, text: 'Phụ đề tự động câu hai' },
            { timeSec: 12.1, text: 'Phụ đề tự động câu ba' },
          ],
        }),
      },
    };
    const res = await fetchLyricsForTrack('ytauto12345', 'Tuyển tập nhạc Chill 1 giờ', 'Chill Channel', 3600);
    assert.equal(res.source, 'youtube-captions');
    assert.equal(res.lines[0].text, 'Phụ đề tự động câu một');
  } finally {
    globalThis.window = origWindow;
    globalThis.localStorage = origStorage;
  }
});

await test('v1.2.5: stripCaptionNoise removes inline [âm nhạc]/[Vỗ tay]/(Music) and filterCaptionLines splits long lines', () => {
  assert.equal(stripCaptionNoise('xin trao hết tất cả [âm nhạc] những nhớ thương'), 'xin trao hết tất cả những nhớ thương');
  assert.equal(stripCaptionNoise('[Music] Hello world [Applause] ♪'), 'Hello world');
  assert.equal(stripCaptionNoise('[âm nhạc]'), '');

  const splitRes = filterCaptionLines([
    { timeSec: 1.0, text: '[âm nhạc] ' },
    { timeSec: 5.0, text: 'Người theo hương hoa mây mù giăng lối, làn sương khói phôi phai đưa bước ai xa rồi' },
    { timeSec: 11.0, text: 'Câu tiếp theo' },
  ]);
  assert.equal(splitRes.length, 3, 'long 83-char caption should split into 2 compact lines + next line');
  assert.ok(splitRes[0].text.length <= 52 && splitRes[1].text.length <= 52);
  assert.ok(splitRes[1].timeSec > splitRes[0].timeSec && splitRes[1].timeSec < splitRes[2].timeSec);
});

await test('v1.2.5: 2-layer ASR spelling repair fixes Vietnamese/English typos while preserving exact timestamps', () => {
  const asr = [
    { timeSec: 12.4, text: 'lạc chôi giữa đời' },
    { timeSec: 16.8, text: 'sương khói phôi fai đưa bước ai xa gồi' },
    { timeSec: 21.0, text: 'câu ngẫu nhiên không có trong lời' },
  ];
  const official = [
    'Lạc trôi giữa đời',
    'Sương khói phôi phai đưa bước ai xa rồi',
  ];
  const repaired = correctAutoCaptionsWithOfficialLyrics(asr, official);
  assert.equal(repaired.correctedCount, 2);
  assert.equal(repaired.lines[0].text, 'Lạc trôi giữa đời');
  assert.equal(repaired.lines[0].timeSec, 12.4);
  assert.equal(repaired.lines[1].text, 'Sương khói phôi phai đưa bước ai xa rồi');
  assert.equal(repaired.lines[1].timeSec, 16.8);
  assert.equal(repaired.lines[2].text, 'câu ngẫu nhiên không có trong lời');

  const liveFixed = correctLiveCaptionLine('[âm nhạc] lạc chôi giữa đời ♪', repaired.lines, 0);
  assert.equal(liveFixed, 'Lạc trôi giữa đời');
});

await test('v1.2.6: Word-Stream repairs pnO5o1udKuE cross-line ASR typos (bốt->buốt, xương->sương, đốn->đón) & rejects wrong songs', () => {
  assert.equal(normalizeCyrillicHomoglyphs('Rồi mùa уêu thương Ϲòn hoài'), 'Rồi mùa yêu thương Còn hoài');
  assert.ok(viWordSim('bốt', 'buốt') >= 0.85, 'bốt vs buốt must match phonetically');
  assert.ok(viWordSim('đôi', 'tôi') >= 0.65, 'đôi vs tôi must match phonetically');
  assert.ok(viWordSim('đốn', 'đón') >= 0.95, 'đốn vs đón must match phonetically');

  const ch1Asr = [
    { timeSec: 2.04, text: 'Giọt xương âm thâm răng mây xét đôi phi' },
    { timeSec: 5.96, text: 'gây và trên con đường em đi tuyết rơi' },
    { timeSec: 11.68, text: 'tựa thân anh này em ơi lan hơi' },
    { timeSec: 14.6, text: 'ấm nhất trên đời rét thế nào cũng không' },
    { timeSec: 18.08, text: 'làm bốt tim em' },
    { timeSec: 24.04, text: 'đúng không con lại còn tim' },
    { timeSec: 26.92, text: 'tình yêu đang héo hô' },
    { timeSec: 43.2, text: 'múa yêu thương dần đang đến' },
  ];
  const officialLrc = [
    '[00:02.00] Giọt sương âm thầm giăng mây, rét đôi vai gầy',
    '[00:06.00] Và trên con đường em đi tuyết rơi',
    '[00:11.00] Tựa thân anh này em ơi, làn hơi ấm nhất trên đời',
    '[00:15.00] Rét thế nào, cũng không làm buốt tim em',
    '[00:21.00] Vậy sao chưa cầm tay nhau, để đông không còn',
    '[00:25.00] Lạnh con tim tình yêu đang héo hon',
    '[00:43.00] Rồi mùa уêu thương dần đang đến',
  ].join('\n');

  const res = repairAutoCaptionsWithWordStream(ch1Asr, officialLrc);
  assert.equal(res.accepted, true);
  assert.equal(res.lines[0].timeSec, 2.04);
  assert.equal(res.lines[0].text, 'Giọt sương âm thầm giăng mây rét đôi vai');
  assert.equal(res.lines[4].timeSec, 18.08);
  assert.equal(res.lines[4].text, 'làm buốt tim em');
  assert.equal(res.lines[6].text, 'tình yêu đang héo hon');
  assert.equal(res.lines[7].text, 'mùa yêu thương dần đang đến');

  const wrongSong = repairAutoCaptionsWithWordStream(
    ch1Asr,
    'Chuyện mưa rơi ngoài hiên vắng bóng em xa khuất chân trời kỷ niệm xưa'
  );
  assert.equal(wrongSong.accepted, false);
  assert.equal(wrongSong.matchedCount, 0);
  assert.equal(wrongSong.lines[4].text, 'làm bốt tim em');
});

await test('v1.2.7: zero dual-writer ping-pong in App.tsx & ANDROID caption tier never shadowed by 0-byte iframe tracks', () => {
  assert.equal(stripCaptionNoise('>> âm thầm [âm nhạc]'), 'âm thầm');
  const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
  const appTsx = fs.readFileSync(path.join(root, 'src', 'App.tsx'), 'utf8');
  assert.ok(!appTsx.includes('getCachedLyrics('), 'App.tsx must not run a competing getCachedLyrics interval');
  const hook = fs.readFileSync(path.join(root, 'src', 'hooks', 'useFocusMusicLyrics.ts'), 'utf8');
  assert.ok(hook.includes('activeSearchLines.length > 0'), 'liveDomCaption must be suppressed whenever timed lines exist');
  const mainCjs = fs.readFileSync(path.join(root, 'electron', 'main.cjs'), 'utf8');
  assert.ok(mainCjs.includes('tryDownloadCaptionTracks'), 'fetch-youtube-captions must use tryDownloadCaptionTracks per tier');
  const idxAndroid = mainCjs.indexOf('const tier1 = await tryDownloadCaptionTracks(itTracks');
  const idxIframe = mainCjs.indexOf('const tier2 = await tryDownloadCaptionTracks(frameTracks');
  assert.ok(idxAndroid > 0 && idxIframe > idxAndroid, 'ANDROID client must run before iframe PoToken fallback');
});

await test('v1.2.8: stripCaptionNoise removes [ca hát] & Vietnamese ASR sound-effect tags while keeping real lyrics', () => {
  assert.equal(stripCaptionNoise('[ca hát]'), '');
  assert.equal(stripCaptionNoise('[tiếng ca hát]'), '');
  assert.equal(stripCaptionNoise('(nhạc nền sôi động)'), '');
  assert.equal(stripCaptionNoise('[ca hát] Em đi trong chiều mưa'), 'Em đi trong chiều mưa');
  assert.equal(stripCaptionNoise('(tiếng ca hát) Tuyết rơi [nhạc nền]'), 'Tuyết rơi');
  assert.equal(stripCaptionNoise('Em hát giữa đêm mưa'), 'Em hát giữa đêm mưa');
  assert.equal(stripCaptionNoise('Đừng khóc nữa em ơi'), 'Đừng khóc nữa em ơi');
});

await test('v1.2.8: Word-Stream repair completes 6 mismatched candidates (<600ms) with UI yielding & in-flight dedup', () => {
  const asr = Array.from({ length: 80 }, (_, i) => ({
    timeSec: i * 3,
    text: 'giot suong am tham giang may ret doi vai gay',
  }));
  const off = Array.from({ length: 350 }, (_, i) => `tuyet roi trang xoa pho dem mua dong lanh gia ${i}`).join(' ');
  const t0 = performance.now();
  for (let k = 0; k < 6; k++) {
    const res = repairAutoCaptionsWithWordStream(asr, off);
    assert.equal(res.accepted, false);
  }
  const elapsedMs = performance.now() - t0;
  assert.ok(elapsedMs < 600, `expected < 600ms for 6 wrong candidates, got ${elapsedMs.toFixed(1)}ms`);

  const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
  const lyricsSrc = fs.readFileSync(path.join(root, 'src', 'lib', 'lyrics.ts'), 'utf8');
  assert.ok(lyricsSrc.includes('yieldToUiThread'), 'expected yieldToUiThread in lyrics.ts');
  assert.ok(lyricsSrc.includes('inFlightLyricsMap'), 'expected inFlightLyricsMap deduplication in lyrics.ts');
});

console.log(`\nAll ${passed} lyrics engine tests passed.`);
