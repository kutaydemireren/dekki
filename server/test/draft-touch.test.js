import test from 'node:test';
import assert from 'node:assert/strict';
import { isPromptEdit, pruneTouched, sentDrafts } from '../../web/draft-touch.js';

test('typing, pasting and inserted text count as an edit', () => {
  for (const d of ['a', 'hello', 'ü', '日本', ' ', '\x1b[200~pasted text\x1b[201~', '\x1b\r', 'line\nline', '\x1bb', '\x1b[Ahi', '/']) {
    assert.equal(isPromptEdit(d), true, JSON.stringify(d));
  }
});

test('terminal replies, focus, mouse and navigation do not', () => {
  for (const d of ['', '\x1b[I', '\x1b[O', '\x1b[12;40R', '\x1b[?1;2c', '\x1b[>0;276;0c', '\x1b[A', '\x1b[1;5C', '\x1bOA',
    '\x1b[<0;10;5M', '\x1b[<0;10;5m', '\x1b[M !!', '\x1b]10;rgb:ffff/ffff/ffff\x07', '\x1b]11;rgb:0/0/0\x1b\\', '\x1bP>|xterm\x1b\\',
    '\x1b[200~\x1b[201~', '\r', '\t', '\x7f', '\x03', '\x15']) {
    assert.equal(isPromptEdit(d), false, JSON.stringify(d));
  }
  assert.equal(isPromptEdit(null), false);
  assert.equal(isPromptEdit(undefined), false);
});

test('unknown escape traffic counts as an edit (fail-safe)', () => {
  assert.equal(isPromptEdit('\x1b'), true);
  assert.equal(isPromptEdit('\x1bX'), true);
});

test('pruneTouched keeps only ids that are still drafts', () => {
  assert.deepEqual(pruneTouched(new Set(['a', 'b']), new Set(['b', 'c'])), ['b']);
  assert.deepEqual(pruneTouched(new Set(), new Set(['b'])), []);
});

test('sentDrafts lists drafts whose chat is no longer empty', () => {
  const agents = [{ id: 'a', empty: false }, { id: 'b', empty: true }, { id: 'c', empty: false }, { id: 'd' }];
  assert.deepEqual(sentDrafts(new Set(['a', 'b', 'd']), agents), ['a']);
  assert.deepEqual(sentDrafts(new Set(['a']), null), []);
});
