import assert from 'node:assert/strict';
import { sanitizeAvatarDataUrl, sanitizeProfileName } from '../src/lib/avatar.ts';
import { createDefaultSettings, mergeSettingsWithDefaults } from '../src/store.ts';

// 1. Profile name sanitization
assert.equal(sanitizeProfileName('  Tung   Nguyen  '), 'Tung Nguyen');
assert.equal(sanitizeProfileName('a'.repeat(60)).length, 40);
assert.equal(sanitizeProfileName(null), '');

// 2. Avatar data URL validation
const validPng = 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk+A8AAQUBAScY42YAAAAASUVORK5CYII=';
assert.equal(sanitizeAvatarDataUrl(validPng), validPng);
assert.equal(sanitizeAvatarDataUrl('https://evil.example/a.png'), null);
assert.equal(sanitizeAvatarDataUrl('data:image/svg+xml;base64,PHN2Zz4='), null);
assert.equal(sanitizeAvatarDataUrl(`data:image/png;base64,${'A'.repeat(230_000)}`), null);
assert.equal(sanitizeAvatarDataUrl(''), null);

// 3. Store defaults & merge round-trip
const base = createDefaultSettings('en');
assert.equal(base.profileName, '');
assert.equal(base.profileAvatar, null);

const merged = mergeSettingsWithDefaults(base, {
  profileName: '  Alex   Study ',
  profileAvatar: validPng,
});
assert.equal(merged.profileName, 'Alex Study');
assert.equal(merged.profileAvatar, validPng);

const cleared = mergeSettingsWithDefaults(merged, { profileAvatar: null });
assert.equal(cleared.profileAvatar, null);

console.log('TEST_AVATAR_OK');
