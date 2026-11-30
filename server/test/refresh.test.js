import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { depsStale, distStale, refreshCheckout } from '../refresh.js';

function checkout() {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'dekki-refresh-'));
  const w = (rel, ago) => {
    const p = path.join(root, rel);
    fs.mkdirSync(path.dirname(p), { recursive: true });
    fs.writeFileSync(p, 'x');
    const t = new Date(Date.now() - ago * 1000);
    fs.utimesSync(p, t, t);
  };
  return { root, w };
}
const quiet = { log() {}, warn() {} };

test('depsStale: missing node_modules, newer lockfile, fresh', () => {
  const { root, w } = checkout();
  w('package.json', 100); w('package-lock.json', 100);
  assert.equal(depsStale(root), true);
  w('node_modules/.package-lock.json', 50);
  assert.equal(depsStale(root), false);
  w('package-lock.json', 10);
  assert.equal(depsStale(root), true);
});

test('distStale: missing dist, newer web file, newer config, fresh', () => {
  const { root, w } = checkout();
  w('web/index.html', 100); w('web/src/a.js', 100); w('vite.config.js', 100); w('package.json', 100);
  assert.equal(distStale(root), true);
  w('dist/index.html', 50);
  assert.equal(distStale(root), false);
  w('web/src/a.js', 10);
  assert.equal(distStale(root), true);
  w('web/src/a.js', 100); w('dist/index.html', 50);
  w('vite.config.js', 10);
  assert.equal(distStale(root), true);
});

test('refreshCheckout runs install then build when both are stale, and marks them fresh', () => {
  const { root, w } = checkout();
  w('web/index.html', 100); w('package.json', 100); w('package-lock.json', 100);
  const calls = [];
  const run = (_r, args) => { calls.push(args.join(' ')); if (args[0] === 'run') w('dist/index.html', 0); else w('node_modules/.package-lock.json', 200); };
  refreshCheckout(root, { env: {}, run, log: quiet });
  assert.deepEqual(calls, ['install', 'run build']);
  assert.equal(depsStale(root), false);
  assert.equal(distStale(root), false);
  calls.length = 0;
  refreshCheckout(root, { env: {}, run, log: quiet });
  assert.deepEqual(calls, []);
});

test('refreshCheckout only rebuilds the page when only web/ changed', () => {
  const { root, w } = checkout();
  w('package.json', 100); w('package-lock.json', 100); w('node_modules/.package-lock.json', 50);
  w('web/index.html', 10); w('dist/index.html', 50);
  const calls = [];
  refreshCheckout(root, { env: {}, run: (_r, a) => calls.push(a.join(' ')), log: quiet });
  assert.deepEqual(calls, ['run build']);
});

test('failure with an older dist warns and continues; without dist it throws', () => {
  const { root, w } = checkout();
  w('web/index.html', 10); w('dist/index.html', 50);
  w('package.json', 100); w('package-lock.json', 100); w('node_modules/.package-lock.json', 50);
  const warns = [];
  const run = () => { throw new Error('boom'); };
  const r = refreshCheckout(root, { env: {}, run, log: { log() {}, warn: (m) => warns.push(m) } });
  assert.equal(r.failed, true);
  assert.match(warns[0], /boom/);
  fs.rmSync(path.join(root, 'dist'), { recursive: true });
  assert.throws(() => refreshCheckout(root, { env: {}, run, log: quiet }), /boom/);
});

test('failed install skips the build', () => {
  const { root, w } = checkout();
  w('web/index.html', 10); w('dist/index.html', 50); w('package.json', 100); w('package-lock.json', 10);
  w('node_modules/.package-lock.json', 50);
  const calls = [];
  refreshCheckout(root, { env: {}, run: (_r, a) => { calls.push(a[0]); throw new Error('x'); }, log: quiet });
  assert.deepEqual(calls, ['install']);
});

test('DEKKI_AUTO_BUILD=0 and a checkout without web/ do nothing', () => {
  const { root } = checkout();
  const run = () => assert.fail('must not run');
  assert.equal(refreshCheckout(root, { env: { DEKKI_AUTO_BUILD: '0' }, run, log: quiet, hasSource: true }).skipped, true);
  assert.equal(refreshCheckout(root, { env: {}, run, log: quiet }).skipped, true);
});
