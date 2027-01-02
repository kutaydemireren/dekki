import test from 'node:test';
import assert from 'node:assert/strict';
import { startDeleteJob, listJobs, dismissJob } from '../delete-jobs.js';
import { applyJobs, getRun, watchDeletes } from '../../web/delete-runner.js';

const acct = (id) => ({ id, label: id.toUpperCase(), configDir: `/tmp/${id}` });
const agent = { id: 'aaaaaaaa', name: 'mgr' };
const steps = (...ids) => ids.map((id) => ({ id, name: `w-${id}` }));

function fake(replies, calls = []) {
  return async (id, opts) => { calls.push({ id, ...opts }); const r = replies[id]; if (r instanceof Error) throw r; return r || { ok: true, status: 200, kept: false, output: '' }; };
}

test('job: workers first with the plain delete, manager last, every call pinned to the job account', async () => {
  const calls = [];
  const a = acct('other');
  const r = startDeleteJob({ account: a, agent, steps: steps('b1', 'b2'), discard: true, remove: fake({}, calls) });
  assert.equal(r.ok, true);
  assert.equal(r.job.busy, true);
  assert.equal(r.job.account.id, 'other');
  assert.equal('configDir' in r.job.account, false);
  await r.done;
  assert.deepEqual(calls.map((c) => [c.id, c.discard]), [['b1', false], ['b2', false], ['aaaaaaaa', true]]); // discard only for the manager
  assert.ok(calls.every((c) => c.account === a));
  const j = listJobs().find((x) => x.id === r.job.id);
  assert.equal(j.busy, false);
  assert.deepEqual(j.workerResults.map((w) => w.status), ['deleted', 'deleted']);
  assert.equal(j.result.ok, true);
  assert.equal(dismissJob(j.id), true);
  assert.equal(listJobs().some((x) => x.id === j.id), false);
});

test('job: a failed worker keeps the manager; 404 counts as gone; kept stays kept', async () => {
  const calls = [];
  const r = startDeleteJob({
    account: acct('default'), agent: { id: 'bbbbbbbb', name: 'm2' }, steps: steps('c1', 'c2', 'c3'),
    remove: fake({ c1: { ok: false, status: 404, error: 'gone' }, c2: { ok: true, status: 200, kept: true, output: 'kept x' }, c3: { ok: false, status: 500, error: 'boom' } }, calls),
  });
  await r.done;
  assert.deepEqual(calls.map((c) => c.id), ['c1', 'c2', 'c3']); // the manager was not called
  const j = listJobs().find((x) => x.id === r.job.id);
  assert.deepEqual(j.workerResults.map((w) => [w.status, w.text]), [['deleted', 'already gone'], ['kept', 'kept x'], ['error', 'boom']]);
  assert.match(j.result.error, /was not deleted either/);
  assert.equal(dismissJob(j.id), true);
});

test('job: a throwing remove is an error result; a running job is not dismissable; same agent twice joins the running job', async () => {
  let release;
  const gate = new Promise((res) => { release = res; });
  const slow = async () => { await gate; return { ok: true, status: 200, kept: false, output: '' }; };
  const a = startDeleteJob({ account: acct('default'), agent: { id: 'cccccccc', name: 'm3' }, remove: slow });
  const again = startDeleteJob({ account: acct('default'), agent: { id: 'cccccccc', name: 'm3' }, remove: slow });
  assert.equal(again.already, true);
  assert.equal(again.job.id, a.job.id);
  assert.equal(dismissJob(a.job.id), false);
  release();
  await a.done;
  assert.equal(dismissJob(a.job.id), true);

  const t = startDeleteJob({ account: acct('default'), agent: { id: 'dddddddd', name: 'm4' }, steps: steps('e1'), remove: fake({ e1: new Error('spawn failed') }) });
  await t.done;
  const j = listJobs().find((x) => x.id === t.job.id);
  assert.equal(j.workerResults[0].status, 'error');
  assert.equal(j.result.error.includes('was not deleted'), true);
  dismissJob(j.id);
});

test('job: the same agent id in two accounts runs as two jobs; bad input is refused', async () => {
  const calls = [];
  const a = startDeleteJob({ account: acct('one'), agent: { id: 'eeeeeeee', name: 'x' }, remove: fake({}, calls) });
  const b = startDeleteJob({ account: acct('two'), agent: { id: 'eeeeeeee', name: 'x' }, remove: fake({}, calls) });
  assert.notEqual(a.job.id, b.job.id);
  await Promise.all([a.done, b.done]);
  assert.deepEqual(calls.map((c) => c.account.id).sort(), ['one', 'two']);
  dismissJob(a.job.id); dismissJob(b.job.id);
  assert.equal(startDeleteJob({ account: acct('one'), agent: { id: 1 } }).ok, false);
  assert.equal(startDeleteJob({ account: acct('one'), agent, steps: [{ id: 'x' }] }).ok, false);
});

const job = (over = {}) => ({ id: 'j1', account: { id: 'default', label: 'Default' }, agent: { id: 'ffffffff', name: 'm5' }, busy: true, n: 1, total: 2, current: 'w', workerResults: [], result: null, ...over });

test('client mirror: jobs from the server become runs; events fire once and not on the first poll', () => {
  const seen = [];
  globalThis.fetch = async () => ({ json: async () => ({ jobs: [], active: 'default' }) });
  const stop = watchDeletes({ onDeleted: (id) => seen.push(`del:${id}`), onSettled: () => seen.push('settled') });
  applyJobs([job({ id: 'old', agent: { id: '11111111', name: 'old' }, busy: false, workerResults: [{ id: 'w0', status: 'deleted' }], result: { ok: true } })], 'default', true);
  assert.equal(getRun('11111111').busy, false); // a finished job from before the reload is back
  applyJobs([job()], 'default');
  assert.equal(getRun('ffffffff').busy, true);
  assert.equal(getRun('ffffffff').account.label, 'Default');
  applyJobs([job({ busy: false, workerResults: [{ id: 'w1', status: 'deleted' }], result: { ok: true, kept: false } })], 'default');
  assert.equal(getRun('ffffffff').busy, false);
  assert.deepEqual(seen, ['del:w1', 'del:ffffffff', 'settled']); // once each; the finished 'old' job (baseline) fired nothing
  applyJobs([job({ busy: false, workerResults: [{ id: 'w1', status: 'deleted' }], result: { ok: true, kept: false } })], 'default');
  assert.equal(seen.length, 3); // polling the same state again fires nothing
  applyJobs([], 'default'); // the server dropped it
  assert.equal(getRun('ffffffff'), null);
  stop();
});
