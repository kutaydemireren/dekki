import test from 'node:test';
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { parentAlive, watchParent } from '../parent-watch.js';

test('parentAlive: this process yes, an exited child no', async () => {
  assert.equal(parentAlive(process.pid), true);
  const c = spawn(process.execPath, ['-e', '0']);
  await new Promise((r) => c.on('exit', r));
  assert.equal(parentAlive(c.pid), false);
});

test('watchParent ignores a missing or invalid pid', () => {
  assert.equal(watchParent({}), null);
  assert.equal(watchParent({ DEKKI_PARENT_PID: 'x' }), null);
  assert.equal(watchParent({ DEKKI_PARENT_PID: '1' }), null);
});

test('watchParent calls onGone once the parent is dead', async () => {
  const c = spawn(process.execPath, ['-e', 'setTimeout(()=>{},60000)']);
  let gone = 0;
  let timer;
  const done = new Promise((r) => { timer = watchParent({ DEKKI_PARENT_PID: String(c.pid) }, { every: 20, onGone: () => { gone++; r(); } }); });
  timer.ref();   // watchParent unrefs (the server's listener keeps production alive); here nothing else would keep the loop running
  await new Promise((r) => setTimeout(r, 80));
  assert.equal(gone, 0);
  c.kill('SIGKILL');
  await done;
  assert.equal(gone, 1);
});
