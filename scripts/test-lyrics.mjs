import assert from 'node:assert/strict';
import {
  CACHE_KEY,
  buildLyricsSearchCandidates,
  clearLyricsSessionCache,
  fetchLyricsForTrack,
  filterCaptionLines,
  getActiveLyricLine,
  isGenericMusicChannel,
  pacePlainLyrics,
  parseLrc,
  parseYouTubeTitle,
} from '../src/lib/lyrics.ts';
import {
  parseMusicUrl,
  parseSpotify,
  spotifyEmbedUrl,
} from '../src/lib/youtube.ts';
import { extrapolatePlaybackTime } from '../src/lib/youtube-bridge.ts';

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

console.log(`\nAll ${passed} lyrics engine tests passed.`);
