import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { resumeAgent, resumeTarget } from '../resume.js';

const SID = '0f3c1a52-7d4e-4b8a-9c21-5e6f7a8b9c0d';
const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'resume-'));
const home = path.join(dir, 'home');
const cwd = path.join(dir, 'proj');
fs.mkdirSync(cwd, { recursive: true });

// a throwaway account home: jobs/<id>/state.json plus projects/<p>/<session>.jsonl
fs.mkdirSync(path.join(home, 'jobs', 'aaaaaaaa'), { recursive: true });
fs.writeFileSync(path.join(home, 'jobs', 'aaaaaaaa', 'state.json'), JSON.stringify({ state: 'failed', sessionId: SID, cwd }));
fs.mkdirSync(path.join(home, 'projects', 'p'), { recursive: true });
fs.writeFileSync(path.join(home, 'projects', 'p', `${SID}.jsonl`), '{}\n');
process.env.DEKKI_STATE = path.join(dir, 'state.json');
fs.writeFileSync(process.env.DEKKI_STATE, JSON.stringify({ accounts: [{ id: 'alt', label: 'Alt', configDir: home }], activeAccount: 'alt' }));

const fast = { wait: 200, pollMs: 5 };

test('resumeTarget: needs a full session id, an existing folder and a transcript', () => {
  const ok = () => true;
  assert.deepEqual(resumeTarget({ sessionId: SID, cwd }, { exists: ok }), { sessionId: SID, cwd });
  assert.deepEqual(resumeTarget({ sessionId: 'abc12345', resumeSessionId: SID, cwd }, { exists: ok }), { sessionId: SID, cwd });
  assert.match(resumeTarget(null, { exists: ok }).error, /No job record/);
  assert.match(resumeTarget({ sessionId: 'abc12345', cwd }, { exists: ok }).error, /full session id/);
  assert.match(resumeTarget({ sessionId: SID, cwd: path.join(dir, 'gone') }, { exists: ok }).error, /folder/);
  assert.match(resumeTarget({ sessionId: SID, cwd }, { exists: () => false }).error, /transcript/);
});

test('a live session is never resumed', async () => {
  const calls = [];
  const r = await resumeAgent('aaaaaaaa', { ...fast, list: async () => ['aaaaaaaa'], runCli: async (...a) => { calls.push(a); return { ok: true }; } });
  assert.deepEqual(r, { ok: true, resumed: false });
  assert.equal(calls.length, 0);
});

test('a stopped or finished session is left to attach, not resumed', async () => {
  const dir2 = path.join(home, 'jobs', 'cccccccc');
  fs.mkdirSync(dir2, { recursive: true });
  for (const state of ['done', 'blocked', 'running']) {
    fs.writeFileSync(path.join(dir2, 'state.json'), JSON.stringify({ state, sessionId: SID, cwd }));
    const r = await resumeAgent('cccccccc', { ...fast, list: async () => [], runCli: async () => { throw new Error('must not run'); } });
    assert.deepEqual(r, { ok: true, resumed: false });
  }
});

test('a dead session: promptless resume with the full id and no other flag, from its own cwd, then waits for it to appear', async () => {
  const calls = [];
  let polls = 0;
  const r = await resumeAgent('aaaaaaaa', {
    ...fast,
    list: async () => (calls.length && ++polls > 2 ? ['aaaaaaaa'] : []),
    runCli: async (args, opts) => { calls.push([args, opts]); return { ok: true, stdout: '', stderr: '' }; },
  });
  assert.deepEqual(r, { ok: true, resumed: true });
  assert.equal(calls.length, 1);
  assert.deepEqual(calls[0][0], ['--bg', '--resume', SID]);
  assert.equal(calls[0][1].cwd, cwd);
});

test('a failed resume surfaces the real error and tries nothing else', async () => {
  const calls = [];
  const r = await resumeAgent('aaaaaaaa', { ...fast, list: async () => [], runCli: async (a) => { calls.push(a); return { ok: false, code: 1, stdout: '', stderr: 'Not logged in · run claude auth login\n' }; } });
  assert.equal(r.ok, false);
  assert.equal(r.status, 500);
  assert.equal(r.error, 'Not logged in · run claude auth login');
  assert.equal(calls.length, 1);
});

test('resumed but never listed: times out with a plain message', async () => {
  const r = await resumeAgent('aaaaaaaa', { ...fast, list: async () => [], runCli: async () => ({ ok: true, stdout: '', stderr: '' }) });
  assert.equal(r.status, 504);
  assert.match(r.error, /did not show up/);
});

test('claude agents failing, an unknown id and a bad id never resume', async () => {
  const runCli = async () => { throw new Error('must not run'); };
  assert.equal((await resumeAgent('aaaaaaaa', { list: async () => { throw new Error('daemon down'); }, runCli })).status, 502);
  assert.equal((await resumeAgent('bbbbbbbb', { list: async () => [], runCli })).status, 404);
  assert.equal((await resumeAgent('../x', { list: async () => [], runCli })).status, 400);
});

test('two clicks at once share one resume', async () => {
  let runs = 0;
  const deps = { ...fast, list: async () => (runs ? ['aaaaaaaa'] : []), runCli: async () => { runs++; await new Promise((r) => setTimeout(r, 20)); return { ok: true }; } };
  const [a, b] = await Promise.all([resumeAgent('aaaaaaaa', deps), resumeAgent('aaaaaaaa', deps)]);
  assert.equal(runs, 1);
  assert.deepEqual(a, b);
});
