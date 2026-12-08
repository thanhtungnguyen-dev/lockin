import assert from 'node:assert/strict';
import {
  matchDistractingWindow,
  parseDistractionKeywords,
} from '../src/lib/distraction-blocker.ts';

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

console.log(`\nAll ${passed} distraction-blocker tests passed.`);
