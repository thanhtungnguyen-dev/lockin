import assert from 'node:assert/strict';
import {
  getActiveLyricLine,
  pacePlainLyrics,
  parseLrc,
  parseYouTubeTitle,
} from '../src/lib/lyrics.ts';
import {
  parseMusicUrl,
  parseSpotify,
  spotifyEmbedUrl,
} from '../src/lib/youtube.ts';

let passed = 0;
function test(name, fn) {
  fn();
  passed += 1;
  console.log(`✓ ${name}`);
}

test('lyrics: parseYouTubeTitle strips MV/Lyrics noise and splits Artist - Track', () => {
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

test('lyrics: parseLrc parses timestamps, multi-tag chorus lines, and skips metadata', () => {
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

test('lyrics: pacePlainLyrics distributes lines across duration and strips section headers', () => {
  const plain = ['[Verse 1]', 'Line one', 'Line two', '[Chorus]', 'Line three'].join('\n');
  const paced = pacePlainLyrics(plain, 100);
  assert.equal(paced.length, 3);
  assert.ok(Math.abs(paced[0].timeSec - 6) < 0.01);
  assert.ok(Math.abs(paced[1].timeSec - 49) < 0.01);
  assert.ok(Math.abs(paced[2].timeSec - 92) < 0.01);
});

test('lyrics: getActiveLyricLine resolves pre-start, active, and final lines cleanly', () => {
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

test('music: parseSpotify, spotifyEmbedUrl, and parseMusicUrl support Spotify + YouTube links', () => {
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
