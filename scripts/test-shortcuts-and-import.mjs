import assert from 'node:assert/strict';
import {
  DEFAULT_GLOBAL_SHORTCUTS,
  findDuplicateShortcut,
  formatAcceleratorKeycaps,
  keyboardEventToAccelerator,
} from '../src/lib/shortcuts.ts';
import { parseBulkCards } from '../src/lib/card-import.ts';

let passed = 0;
function test(name, fn) {
  fn();
  passed++;
}

test('keyboardEventToAccelerator converts Ctrl+Alt+P and Shift+F10', () => {
  assert.equal(
    keyboardEventToAccelerator({
      key: 'p',
      code: 'KeyP',
      ctrlKey: true,
      altKey: true,
      shiftKey: false,
      metaKey: false,
    }),
    'CommandOrControl+Alt+P'
  );
  assert.equal(
    keyboardEventToAccelerator({
      key: 'F10',
      code: 'F10',
      ctrlKey: true,
      altKey: false,
      shiftKey: true,
      metaKey: false,
    }),
    'CommandOrControl+Shift+F10'
  );
  assert.equal(
    keyboardEventToAccelerator({
      key: ' ',
      code: 'Space',
      ctrlKey: false,
      altKey: true,
      shiftKey: false,
      metaKey: false,
    }),
    'Alt+Space'
  );
});

test('keyboardEventToAccelerator rejects bare keys and modifier-only presses', () => {
  assert.equal(
    keyboardEventToAccelerator({
      key: 'a',
      code: 'KeyA',
      ctrlKey: false,
      altKey: false,
      shiftKey: false,
      metaKey: false,
    }),
    null
  );
  assert.equal(
    keyboardEventToAccelerator({
      key: 'Control',
      code: 'ControlLeft',
      ctrlKey: true,
      altKey: false,
      shiftKey: false,
      metaKey: false,
    }),
    null
  );
});

test('formatAcceleratorKeycaps and findDuplicateShortcut work cleanly', () => {
  assert.deepEqual(formatAcceleratorKeycaps('CommandOrControl+Alt+P'), ['Ctrl', 'Alt', 'P']);
  assert.deepEqual(formatAcceleratorKeycaps('CommandOrControl+Shift+Return'), ['Ctrl', 'Shift', 'Enter']);
  assert.equal(
    findDuplicateShortcut(DEFAULT_GLOBAL_SHORTCUTS, 'toggleFocus', 'CommandOrControl+Alt+I'),
    'toggleIsland'
  );
  assert.equal(
    findDuplicateShortcut(DEFAULT_GLOBAL_SHORTCUTS, 'toggleFocus', 'CommandOrControl+Alt+K'),
    null
  );
});

test('parseBulkCards handles Quizlet TSV with Vietnamese diacritics', () => {
  const res = parseBulkCards(
    'Spaced repetition\tÔn tập giãn cách\nActive recall\tTự nhớ lại kiến thức\n',
    { defaultTag: 'Study' }
  );
  assert.equal(res.format, 'tsv');
  assert.equal(res.cards.length, 2);
  assert.deepEqual(res.cards[0], {
    title: 'Spaced repetition',
    note: 'Ôn tập giãn cách',
    tag: 'Study',
  });
});

test('parseBulkCards handles RFC-4180 quoted CSV and skips header row', () => {
  const csv = 'Term,Definition,Tag\n"Pomodoro, 25/5","25 minutes focus, 5 minutes break",Focus\n"Feynman","Explain simply",Study\n';
  const res = parseBulkCards(csv);
  assert.equal(res.format, 'csv');
  assert.equal(res.cards.length, 2);
  assert.equal(res.cards[0].title, 'Pomodoro, 25/5');
  assert.equal(res.cards[0].note, '25 minutes focus, 5 minutes break');
  assert.equal(res.cards[0].tag, 'Focus');
});

test('parseBulkCards handles Markdown tables, bullets, and duplicate skipping', () => {
  const md = [
    '# Biology',
    '| Term | Definition |',
    '| --- | --- |',
    '| **Mitosis** | Cell division producing 2 identical cells |',
    '- **Meiosis**: Cell division producing gametes',
    '- Mitosis - Duplicate should skip',
  ].join('\n');
  const res = parseBulkCards(md, {
    existingTitles: new Set(['already-here']),
  });
  assert.equal(res.format, 'markdown');
  assert.equal(res.cards.length, 2);
  assert.equal(res.skippedDuplicates, 1);
  assert.equal(res.cards[0].title, 'Mitosis');
  assert.equal(res.cards[1].title, 'Meiosis');
});

console.log(`shortcuts & import tests: ${passed}/${passed} PASS`);
