import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { EventEmitter } from 'node:events';
import { spawn, execFileSync } from 'node:child_process';
import { createKeepAwake, isWorking, keepAwakeEnabled, setKeepAwakePref, MAX_FAILS } from '../keep-awake.js';
import { createTick } from '../notify.js';
import { createAttention } from '../attention.js';
import { createServer, listen } from '../index.js';
import { apiRoutes } from '../routes.js';

process.env.DEKKI_STATE = path.join(fs.mkdtempSync(path.join(os.tmpdir(), 'dekki-awake-')), 'state.json');

const agent = (o = {}) => ({ id: 'aaaaaaaa', state: 'working', status: 'busy', needsInput: false, stalled: false, empty: false, ...o });

/** A keep-awake with a fake caffeinate and pmset. */
function rig({ on = true, platform = 'darwin', batt = "Now drawing from 'AC Power'", ...rest } = {}) {
  const r = { on, batt, spawned: [], clock: 0 };
  r.ka = createKeepAwake({
    enabled: () => r.on, platform, pid: 4242, now: () => r.clock,
    spawnFn: (bin, args) => { const c = Object.assign(new EventEmitter(), { bin, args, killed: false, unref() {}, kill() { this.killed = true; } }); r.spawned.push(c); return c; },
    execFileFn: (bin, args, opts, cb) => cb(null, r.batt),
    ...rest,
  });
  r.report = (...agents) => { r.ka.set('default', agents); r.ka.sync(); };
  return r;
}

test('working means a live agent that is not waiting, stalled or an empty draft', () => {
  assert.equal(isWorking(agent()), true);
  assert.equal(isWorking(agent({ status: 'idle' })), true); // waiting on a background command
  for (const o of [{ state: 'done' }, { state: 'blocked' }, { status: null }, { needsInput: true }, { stalled: true }, { empty: true }]) assert.equal(isWorking(agent(o)), false, JSON.stringify(o));
});

test('off by default; the preference is saved next to the others', () => {
  assert.equal(keepAwakeEnabled(), false);
  assert.equal(keepAwakeEnabled(setKeepAwakePref(true)), true);
  assert.equal(keepAwakeEnabled(), true);
  setKeepAwakePref(false);
  assert.equal(keepAwakeEnabled(), false);
});

test('holds caffeinate tied to the server pid while any account works, one at a time, then releases', () => {
  const r = rig();
  r.report(agent());
  r.report(agent());
  assert.deepEqual(r.spawned.map((c) => [c.bin, c.args]), [['/usr/bin/caffeinate', ['-i', '-w', '4242']]]);
  r.ka.set('second', [agent()]);
  r.report(agent({ state: 'done' }));
  assert.equal(r.spawned[0].killed, false); // the second account still works
  r.ka.drop('second');
  r.ka.sync();
  assert.equal(r.spawned[0].killed, true);
  assert.equal(r.ka.status().holding, false);
});

test('disabled or not macOS: nothing is spawned; turning it off releases at once', () => {
  for (const o of [{ on: false }, { platform: 'linux' }]) {
    const r = rig(o);
    r.report(agent());
    assert.equal(r.spawned.length, 0);
  }
  const r = rig();
  r.report(agent());
  r.on = false;
  r.ka.sync();
  assert.equal(r.spawned[0].killed, true);
});

test('a caffeinate that dies or cannot start is replaced at the next sync, with one warning', () => {
  const logs = [];
  const r = rig({ log: (m) => logs.push(m) });
  r.report(agent());
  r.spawned[0].emit('exit', 1);
  r.ka.sync();
  r.spawned[1].emit('error', new Error('ENOENT'));
  r.ka.sync();
  r.spawned[2].emit('error', new Error('ENOENT'));
  assert.equal(r.spawned.length, 3);
  assert.equal(logs.length, 1);
});

test('an account that cannot be listed keeps its last answer only for a while', () => {
  const r = rig();
  r.report(agent());
  for (let i = 1; i < MAX_FAILS; i++) r.ka.fail('default');
  r.ka.sync();
  assert.equal(r.spawned[0].killed, false);
  r.ka.fail('default');
  r.ka.sync();
  assert.equal(r.spawned[0].killed, true);
});

test('battery: reported only while enabled, rechecked after 30 s', () => {
  const r = rig({ batt: "Now drawing from 'Battery Power'" });
  r.report();
  assert.equal(r.ka.status().onBattery, true);
  r.batt = "Now drawing from 'AC Power'";
  r.ka.sync();
  assert.equal(r.ka.status().onBattery, true);
  r.clock = 30_000;
  r.ka.sync();
  assert.equal(r.ka.status().onBattery, false);
  r.batt = "Now drawing from 'Battery Power'";
  r.on = false;
  r.ka.sync();
  assert.equal(r.ka.status().onBattery, false);
});

test('the notify poll feeds it: every account, a failing list, a removed account', async () => {
  const r = rig();
  let accounts = [{ id: 'default' }, { id: 'second' }];
  let fail = false;
  const tick = createTick({
    notifier: () => {}, enabled: () => false, accounts: () => accounts, check: () => null, attention: createAttention(), archived: () => [], keepAwake: r.ka,
    list: async (a) => { if (fail) throw new Error('boom'); return a.id === 'second' ? [agent()] : []; },
  });
  await tick();
  assert.equal(r.ka.status().holding, true);
  fail = true;
  await tick();
  assert.equal(r.ka.status().holding, true); // one hiccup does not let go
  fail = false;
  accounts = [{ id: 'default' }];
  await tick();
  assert.equal(r.ka.status().holding, false);
});

test('API: POST /api/prefs/keep-awake saves the boolean, rejects anything else; config and agents report it', async () => {
  const port = 4396;
  const server = await listen(createServer({ port, routes: [apiRoutes()] }), port);
  try {
    const base = `http://127.0.0.1:${port}`;
    const post = (body) => fetch(`${base}/api/prefs/keep-awake`, { method: 'POST', headers: { Origin: base, 'Content-Type': 'application/json' }, body: JSON.stringify(body) });
    const config = async () => (await fetch(`${base}/api/config`, { headers: { Origin: base } })).json();
    assert.equal((await config()).keepAwake, false);
    assert.equal((await post({ enabled: 'yes' })).status, 400);
    assert.deepEqual(await (await post({ enabled: true })).json(), { ok: true, keepAwake: true });
    assert.equal((await config()).keepAwake, true);
    await post({ enabled: false });
    assert.equal((await config()).keepAwake, false);
  } finally {
    server.close();
  }
});

const pgrep = (pattern) => { try { return execFileSync('/usr/bin/pgrep', ['-f', pattern], { encoding: 'utf8' }).trim(); } catch { return ''; } };
const until = async (ok) => { for (let i = 0; i < 100; i++) { if (ok()) return true; await new Promise((r) => setTimeout(r, 50)); } return false; };

test('a killed server leaves no assertion behind (real caffeinate)', { skip: process.platform !== 'darwin' }, async () => {
  const script = `import { createKeepAwake } from ${JSON.stringify(new URL('../keep-awake.js', import.meta.url).href)};
    const k = createKeepAwake({ enabled: () => true });
    k.set('default', [${JSON.stringify(agent())}]);
    k.sync();
    setInterval(() => {}, 1000);`;
  const server = spawn(process.execPath, ['--input-type=module', '-e', script], { stdio: 'ignore' });
  const held = `caffeinate -i -w ${server.pid}`;
  try {
    assert.equal(await until(() => pgrep(held) !== ''), true, 'caffeinate started');
    server.kill('SIGKILL');
    assert.equal(await until(() => pgrep(held) === ''), true, 'caffeinate exited with its server');
  } finally {
    server.kill('SIGKILL');
  }
});
