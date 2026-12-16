import test from 'node:test';
import assert from 'node:assert/strict';
import { setManual, stepManual } from '../../web/unread-logic.js';

test('marking the open agent unread keeps it unread while it stays selected', () => {
  let m = setManual({}, 'a', true, 'a');
  assert.deepEqual(m, { a: 'open' });
  assert.equal(stepManual(m, 'a', 'a', true), m); // re-renders, tab visible: unchanged
});

test('leaving an open-marked agent arms it; selecting it again clears it', () => {
  let m = setManual({}, 'a', true, 'a');
  m = stepManual(m, 'a', 'b', true);
  assert.deepEqual(m, { a: 'pending' });
  m = stepManual(m, 'b', 'a', true);
  assert.deepEqual(m, {});
});

test('clearing the selection also arms the flag', () => {
  const m = stepManual({ a: 'open' }, 'a', null, true);
  assert.deepEqual(m, { a: 'pending' });
});

test('marking another agent is pending; it clears when opened in a visible tab only', () => {
  let m = setManual({}, 'b', true, 'a');
  assert.deepEqual(m, { b: 'pending' });
  assert.equal(stepManual(m, 'a', 'a', true), m);
  const hidden = stepManual(m, 'a', 'b', false);
  assert.deepEqual(hidden, { b: 'pending' }); // hidden tab: not read yet
  assert.deepEqual(stepManual(hidden, 'b', 'b', true), {});
});

test('mark as read removes the flag', () => {
  assert.deepEqual(setManual({ a: 'pending', b: 'open' }, 'a', false, 'b'), { b: 'open' });
});
