import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { ALL_SHOP_3D_FILES, getShop3dAssetUrl } from '../src/lib/shop-assets.ts';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const root = path.resolve(__dirname, '..');
const shopDir = path.join(root, 'public', 'shop-3d');

// 1. All 17 Blender 3D WebP assets exist, have valid RIFF/WEBP headers, and total < 1.2 MB
assert.equal(ALL_SHOP_3D_FILES.length, 17, 'Expected 17 3D shop assets');
let totalBytes = 0;
for (const file of ALL_SHOP_3D_FILES) {
  const fullPath = path.join(shopDir, file);
  assert.ok(fs.existsSync(fullPath), `Missing 3D asset: ${file}`);
  const buf = fs.readFileSync(fullPath);
  totalBytes += buf.length;
  assert.ok(buf.length > 500, `Asset suspiciously small: ${file}`);
  assert.equal(buf.subarray(0, 4).toString('ascii'), 'RIFF', `Not RIFF: ${file}`);
  assert.equal(buf.subarray(8, 12).toString('ascii'), 'WEBP', `Not WEBP: ${file}`);
}
assert.ok(
  totalBytes < 1.2 * 1024 * 1024,
  `Total shop-3d size ${totalBytes} bytes exceeds 1.2 MB budget`
);

// 2. getShop3dAssetUrl resolves all 17 IDs cleanly
for (const id of ['ears', 'solar', 'cyber', 'grad', 'sakura']) {
  const url = getShop3dAssetUrl('frame', id);
  assert.ok(url && url.endsWith(`shop-3d/frame-${id}.webp`), `Bad frame URL for ${id}: ${url}`);
}
assert.ok(getShop3dAssetUrl('chest')?.endsWith('shop-3d/mochi-chest.webp'));
for (const id of ['freeze', 'boost']) {
  const url = getShop3dAssetUrl('supply', id);
  assert.ok(url && url.endsWith(`shop-3d/supply-${id}.webp`), `Bad supply URL for ${id}: ${url}`);
}
for (const id of ['crown', 'phones', 'shades', 'glasses', 'flower', 'partyhat', 'scarf', 'hoodie', 'cape']) {
  const url = getShop3dAssetUrl('pet', id);
  assert.ok(url && url.endsWith(`shop-3d/pet-${id}.webp`), `Bad pet URL for ${id}: ${url}`);
}

// 3. Dynamic Island YouTube play/pause direct child-frame control & hidden iframe visibility
const mainCjs = fs.readFileSync(path.join(root, 'electron', 'main.cjs'), 'utf8');
assert.ok(mainCjs.includes('framesInSubtree'), 'main.cjs should traverse framesInSubtree for YouTube control');
assert.ok(mainCjs.includes('music-sync-playing'), 'main.cjs should emit music-sync-playing after toggle');

const ytBridge = fs.readFileSync(path.join(root, 'src', 'lib', 'youtube-bridge.ts'), 'utf8');
assert.ok(ytBridge.includes("channel: 'widget'"), 'youtube-bridge sendYouTubeCommand must include channel: widget');

const stylesCss = fs.readFileSync(path.join(root, 'src', 'styles.css'), 'utf8');
const hiddenTabMatch = stylesCss.match(/\.focus-yt-panel\.is-hidden-tab\s*\{[^}]*\}/);
assert.ok(hiddenTabMatch, 'Missing .focus-yt-panel.is-hidden-tab rule in src/styles.css');
assert.ok(!/display\s*:\s*none/i.test(hiddenTabMatch[0]), '.focus-yt-panel.is-hidden-tab must NOT use display: none');

// 4. 3D Rank Slam anticipation hang + board recoil present
const rankUpTsx = fs.readFileSync(path.join(root, 'src', 'components', 'FriendsRankUp.tsx'), 'utf8');
assert.ok(rankUpTsx.includes("'hang'"), 'FriendsRankUp.tsx missing hang anticipation phase');
assert.ok(rankUpTsx.includes('rotateX') && rankUpTsx.includes('rotateY'), 'FriendsRankUp.tsx missing 3D rotateX/rotateY board recoil');

console.log(`test-dot2-assets-and-music.mjs passed (${ALL_SHOP_3D_FILES.length} assets, ${(totalBytes / 1024).toFixed(1)} KB total)`);
