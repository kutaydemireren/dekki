import test from 'node:test';
import assert from 'node:assert/strict';
import { segClass, orderWorkers } from '../../web/wbar.js';

const w = (id, state, needsInput) => ({ id, state, needsInput });

test('orderWorkers puts working first, then blocked, then the rest in original order', () => {
  const list = [w(1, 'done'), w(2, 'stopped'), w(3, 'working'), w(4, 'idle', true), w(5, 'failed'), w(6, 'working'), w(7, 'idle', true), w(8, 'done')];
  assert.deepEqual(orderWorkers(list).map((x) => x.id), [3, 6, 4, 7, 1, 2, 5, 8]);
  assert.deepEqual(list.map((x) => x.id), [1, 2, 3, 4, 5, 6, 7, 8], 'input is not mutated');
});

test('segClass maps states', () => {
  assert.equal(segClass(w(1, 'working')), 'working');
  assert.equal(segClass(w(1, 'idle', true)), 'blocked');
  assert.equal(segClass(w(1, 'idle')), 'done');
});
