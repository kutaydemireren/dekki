// run(): a `claude` child that never ends must not keep its caller waiting. The real CLI swallows SIGTERM, so the stub does too.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { setTimeout as sleep } from 'node:timers/promises';
import { run } from '../claude.js';
import { createTick } from '../notify.js';

const STUB = `#!${process.execPath}
const fs = require('fs'), path = require('path');
const mode = path.join(__dirname, 'mode');
const now = fs.existsSync(mode) ? fs.readFileSync(mode, 'utf8') : '';
process.on('SIGTERM', () => {});
if (now === 'hang') {
  fs.unlinkSync(mode); // only this call hangs
  fs.writeFileSync(path.join(__dirname, 'pid'), String(process.pid));
  setInterval(() => {}, 1e6);
} else if (now === 'slow') {
  setTimeout(() => fs.writeFileSync(path.join(__dirname, 'finished'), ''), 3000);
} else {
  process.stdout.write(fs.readFileSync(path.join(__dirname, 'agents.json'), 'utf8'));
}
`;

const alive = (pid) => { try { process.kill(pid, 0); return true; } catch { return false; } };
const within = (ms, p) => Promise.race([p, sleep(ms, 'still waiting', { ref: false })]);

/** A temp folder with the stub `claude` first on PATH; a stub still alive at the end is killed. */
async function withStub(fn) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'dekki-claude-'));
  fs.writeFileSync(path.join(dir, 'claude'), STUB, { mode: 0o755 });
  fs.writeFileSync(path.join(dir, 'agents.json'), '[]');
  const old = { PATH: process.env.PATH, DEKKI_STATE: process.env.DEKKI_STATE };
  process.env.PATH = `${dir}${path.delimiter}${old.PATH}`;
  process.env.DEKKI_STATE = path.join(dir, 'state.json');
  const pid = () => Number(fs.readFileSync(path.join(dir, 'pid'), 'utf8'));
  try {
    await fn({ write: (name, text) => fs.writeFileSync(path.join(dir, name), text), exists: (name) => fs.existsSync(path.join(dir, name)), pid });
  } finally {
    try { process.kill(pid(), 'SIGKILL'); } catch {}
    process.env.PATH = old.PATH;
    if (old.DEKKI_STATE === undefined) delete process.env.DEKKI_STATE; else process.env.DEKKI_STATE = old.DEKKI_STATE;
    fs.rmSync(dir, { recursive: true, force: true });
  }
}

test('run: a hung listing that ignores SIGTERM settles at the timeout and leaves no process behind', () => withStub(async ({ write, pid }) => {
  write('mode', 'hang');
  const r = await within(8000, run(['agents', '--json', '--all'], { timeout: 2000 }));
  assert.notEqual(r, 'still waiting');
  assert.equal(r.ok, false);
  assert.equal(alive(pid()), false);
}));

test('run: a call that changes something is not killed hard, so a slow `claude rm` can still finish', () => withStub(async ({ write, exists }) => {
  write('mode', 'slow');
  await within(10000, run(['rm', 'aaaaaaaa'], { timeout: 2000 }));
  assert.ok(exists('finished'));
}));

test('poller: notifies again after a listing that hung', () => withStub(async ({ write }) => {
  const agent = (state) => JSON.stringify([{ id: 'aaaaaaaa', name: 'm', state, mine: true, startedAtRoot: true }]);
  const sent = [];
  const tick = createTick({
    notifier: (e) => sent.push(e.kind),
    accounts: () => [{ id: 'default', label: 'Default' }],
    list: async () => {
      const r = await run(['agents', '--json', '--all'], { timeout: 2000 });
      if (!r.ok) throw new Error('listing failed');
      return JSON.parse(r.stdout);
    },
    isViewing: () => false,
    enabled: () => true,
  });
  write('agents.json', agent('working'));
  await tick();
  write('mode', 'hang');
  assert.notEqual(await within(8000, tick()), 'still waiting');
  write('agents.json', agent('done'));
  await tick();
  assert.deepEqual(sent, ['finished']);
}));
