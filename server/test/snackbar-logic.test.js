import test from 'node:test';
import assert from 'node:assert/strict';
import { emptyState, push, patch, leave, remove, visible, timedShown, lifeFor, detailLine, fill, hasClose, failureCard } from '../../web/snackbar-logic.js';

const add = (s, input) => push(s, input);
const many = (s, n, input) => { let st = s; const ids = []; for (let i = 0; i < n; i++) { const r = push(st, { ...input, title: `${input.title} ${i}` }); st = r.state; ids.push(r.id); } return { state: st, ids }; };

test('lifetime by status: running and waiting are sticky, failure is held, the rest times out', () => {
  assert.equal(lifeFor('working'), 'sticky');
  assert.equal(lifeFor('needs'), 'sticky');
  assert.equal(lifeFor('failed'), 'held');
  assert.equal(lifeFor('done'), 'timed');
  assert.equal(lifeFor('info'), 'timed');
});

test('a sticky card has no close button; the others do', () => {
  const s = add(emptyState(), { status: 'working', title: 'Deleting' }).state;
  assert.equal(hasClose(s.cards[0]), false);
  assert.equal(hasClose(add(emptyState(), { status: 'done', title: 'x' }).state.cards[0]), true);
  assert.equal(hasClose(add(emptyState(), { status: 'failed', title: 'x' }).state.cards[0]), true);
});

test('same key updates in place: position and id stay, status moves progress -> success -> timed', () => {
  const r = add(emptyState(), { key: 'del', status: 'working', title: 'Deleting a', progress: { n: 1, total: 3 }, detail: 'removing w1' });
  const other = add(r.state, { status: 'info', title: 'other' });
  const again = add(other.state, { key: 'del', status: 'done', title: 'Deleted a' });
  assert.equal(again.id, r.id);
  assert.equal(again.state.cards.length, 2);
  const c = again.state.cards[0];
  assert.deepEqual([c.status, c.life, c.progress, c.title], ['done', 'timed', null, 'Deleted a']);
  assert.ok(c.bump > 0, 'timer restarts');
});

test('patch: failure becomes held, success becomes timed, an explicit life wins', () => {
  const r = add(emptyState(), { status: 'working', title: 'x' });
  assert.equal(patch(r.state, r.id, { status: 'failed' }).cards[0].life, 'held');
  assert.equal(patch(r.state, r.id, { status: 'done' }).cards[0].life, 'timed');
  assert.equal(patch(r.state, r.id, { status: 'done', life: 'held' }).cards[0].life, 'held');
  assert.equal(patch(r.state, 999, { status: 'done' }).cards[0].status, 'working', 'unknown id changes nothing');
});

test('progress: a new progress value keeps the card sticky; a result drops the bar', () => {
  const r = add(emptyState(), { status: 'working', title: 'x', progress: { n: 1, total: 2 } });
  const p = patch(r.state, r.id, { progress: { n: 2, total: 2 } }).cards[0];
  assert.deepEqual([p.life, p.progress.n], ['sticky', 2]);
  assert.equal(patch(r.state, r.id, { status: 'done' }).cards[0].progress, null);
});

test('identical repeats merge into one card with a count; different text or a destination does not merge', () => {
  let s = add(emptyState(), { status: 'failed', title: 'Could not stop a' }).state;
  s = add(s, { status: 'failed', title: 'Could not stop a' }).state;
  s = add(s, { status: 'failed', title: 'Could not stop a' }).state;
  assert.equal(s.cards.length, 1);
  assert.equal(s.cards[0].count, 3);
  assert.equal(s.cards[0].bump, 2);
  s = add(s, { status: 'failed', title: 'Could not stop b' }).state;
  assert.equal(s.cards.length, 2);
  s = add(s, { status: 'done', title: 'Ready', onOpen() {} }).state;
  s = add(s, { status: 'done', title: 'Ready', onOpen() {} }).state;
  assert.equal(s.cards.length, 4);
});

test('a status change resets the merge count', () => {
  let s = add(emptyState(), { status: 'info', title: 'a' }).state;
  s = add(s, { status: 'info', title: 'a' }).state;
  assert.equal(patch(s, s.cards[0].id, { status: 'failed' }).cards[0].count, 1);
});

test('at most 3 visible, newest first, the rest counted in "more"', () => {
  const { state } = many(emptyState(), 5, { status: 'info', title: 'n' });
  const v = visible(state);
  assert.equal(v.shown.length, 3);
  assert.deepEqual(v.shown.map((c) => c.title), ['n 4', 'n 3', 'n 2']);
  assert.equal(v.more, 2);
});

test('a sticky card is never pushed out by dismissible ones', () => {
  let s = add(emptyState(), { status: 'working', title: 'Deleting' }).state; // oldest
  s = many(s, 6, { status: 'info', title: 'n' }).state;
  const v = visible(s);
  assert.equal(v.shown.length, 3);
  assert.ok(v.shown.some((c) => c.title === 'Deleting'));
  assert.deepEqual(v.shown.filter((c) => c.life !== 'sticky').map((c) => c.title), ['n 5', 'n 4']);
  assert.equal(v.more, 4);
});

test('more than 3 sticky: the newest 3 show, the rest are counted, none are dropped', () => {
  const { state } = many(emptyState(), 5, { status: 'working', title: 's' });
  assert.equal(visible(state).shown.length, 3);
  assert.equal(visible(state).more, 2);
  assert.equal(state.cards.length, 5);
});

test('the store drops the oldest dismissible cards first when it is full, never a sticky one', () => {
  let s = add(emptyState(), { status: 'working', title: 'keep' }).state;
  s = many(s, 30, { status: 'info', title: 'n' }).state;
  assert.ok(s.cards.length <= 20);
  assert.ok(s.cards.some((c) => c.title === 'keep'));
  assert.ok(s.cards.some((c) => c.title === 'n 29'));
  assert.ok(!s.cards.some((c) => c.title === 'n 0'));
  // timed go before held
  let h = add(emptyState(), { status: 'failed', title: 'held' }).state;
  h = many(h, 25, { status: 'info', title: 'n' }).state;
  assert.ok(h.cards.some((c) => c.title === 'held'));
});

test('dismissing a shown card brings a hidden one up', () => {
  const { state, ids } = many(emptyState(), 4, { status: 'info', title: 'n' });
  assert.equal(visible(state).shown.some((c) => c.id === ids[0]), false);
  const after = remove(leave(state, ids[3]), ids[3]);
  assert.equal(visible(after).shown.some((c) => c.id === ids[0]), true);
  assert.equal(visible(after).more, 0);
});

test('leave marks the card; only shown, timed, live cards get a timer', () => {
  let s = add(emptyState(), { status: 'working', title: 'sticky' }).state;
  s = add(s, { status: 'info', title: 'timed' }).state;
  s = add(s, { status: 'failed', title: 'held' }).state;
  assert.deepEqual(timedShown(s).map((c) => c.title), ['timed']);
  const t = s.cards.find((c) => c.title === 'timed');
  assert.deepEqual(timedShown(leave(s, t.id)), []);
});

test('hidden timed cards get no timer until they come on screen', () => {
  const { state } = many(emptyState(), 5, { status: 'info', title: 'n' });
  assert.deepEqual(timedShown(state).map((c) => c.title), ['n 4', 'n 3', 'n 2']);
});

test('failureCard: first line of the error; a trust failure keeps its own title and its full help text', () => {
  assert.deepEqual(failureCard('Could not start', { error: 'boom\nmore' }), { status: 'failed', title: 'Could not start', detail: 'boom' });
  assert.equal(failureCard('Could not start').detail, '');
  const t = failureCard('Could not start', { trust: true, error: 'Workspace not trusted', trustMessage: 'Run claude once in /x.', trustCommand: 'CLAUDE_CONFIG_DIR=/y claude' });
  assert.deepEqual([t.status, t.title, t.detail], ['failed', 'Workspace not trusted', 'Run claude once in /x. CLAUDE_CONFIG_DIR=/y claude']);
  assert.equal(failureCard('x', { trust: true, error: 'Workspace not trusted: here' }).detail, 'Workspace not trusted: here');
});

test('detail line and bar fill', () => {
  assert.equal(detailLine({ progress: { n: 2, total: 3 }, detail: 'removing worker-x' }), '2 of 3 · removing worker-x');
  assert.equal(detailLine({ progress: null, detail: 'why' }), 'why');
  assert.equal(detailLine({ progress: null, detail: '' }), '');
  assert.equal(fill(null), 0);
  assert.equal(fill({ n: 1, total: 4 }), 0.05);
  assert.equal(fill({ n: 3, total: 4 }), 0.5);
  assert.equal(fill({ n: 9, total: 4 }), 1);
});
