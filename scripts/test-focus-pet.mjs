import assert from 'node:assert/strict';
import { getFocusPetLine, resolveFocusPetMood } from '../src/lib/focus-pet.ts';
import { appReducer, createEmptyState, mergeSettingsWithDefaults } from '../src/store.ts';

const idle = { active: true, landed: true };
assert.equal(resolveFocusPetMood({ active: false }), null);
assert.equal(resolveFocusPetMood({ active: true }), 'dropping');
assert.equal(resolveFocusPetMood(idle), 'idle');
assert.equal(resolveFocusPetMood({ ...idle, idleLine: 1 }), 'watching');
assert.equal(resolveFocusPetMood({ ...idle, pauseHovered: true }), 'pause-hover');
assert.equal(resolveFocusPetMood({ ...idle, pauseFocused: true }), 'pause-hover');
assert.equal(resolveFocusPetMood({ ...idle, pauseHovered: false, pauseFocused: true }), 'pause-hover');
assert.equal(resolveFocusPetMood({ ...idle, pauseFocused: false }), 'idle');
assert.equal(resolveFocusPetMood({ ...idle, pauseFocused: true, alert: true }), 'alert');
assert.equal(resolveFocusPetMood({ ...idle, alert: true, onBreak: true }), 'sleepy');
assert.equal(resolveFocusPetMood({ ...idle, leaving: true }), 'poof');
assert.equal(resolveFocusPetMood({ ...idle, leaving: true, celebrating: true }), 'celebrating');

for (const language of ['vi', 'en']) {
  for (const mood of ['idle', 'watching', 'pause-hover']) {
    const lines = [0, 1, 2].map((index) => getFocusPetLine(mood, language, index));
    assert.equal(new Set(lines).size, 3);
    assert.ok(lines.every((line) => typeof line === 'string' && line.length));
    assert.equal(getFocusPetLine(mood, language, 3), lines[0]);
  }
  assert.ok(getFocusPetLine('alert', language));
  assert.ok(getFocusPetLine('celebrating', language));
  assert.equal(getFocusPetLine('sleepy', language), undefined);
}
assert.notEqual(getFocusPetLine('pause-hover', 'vi'), getFocusPetLine('pause-hover', 'en'));

const initial = createEmptyState();
assert.equal(initial.settings.focusPetEnabled, true);
assert.equal(mergeSettingsWithDefaults(initial.settings, {}).focusPetEnabled, true);
assert.equal(mergeSettingsWithDefaults(initial.settings, { focusPetEnabled: null }).focusPetEnabled, true);
const disabled = appReducer(initial, { type: 'UPDATE_SETTINGS', partial: { focusPetEnabled: false } });
assert.equal(disabled.settings.focusPetEnabled, false);
assert.equal(mergeSettingsWithDefaults(initial.settings, JSON.parse(JSON.stringify(disabled.settings))).focusPetEnabled, false);
console.log('Focus pet moods, bilingual dialogue, default, and settings persistence passed');
