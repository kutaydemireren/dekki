// Keep the Mac awake while agents work (off by default, prefs.keepAwake). The notify poller reports every account's
// agents; while one is working this holds `caffeinate -i -w <our pid>`. -w releases the assertion when this process
// ends, however it ends (quit, kill -9, crash).
import { spawn, execFile } from 'node:child_process';
import { readState, writeState } from './state.js';

/** Running a turn or a background command: not waiting for the user, not stalled, and its process is alive. */
export const isWorking = (a) => a.state === 'working' && a.status != null && !a.needsInput && !a.stalled && !a.empty;

export const keepAwakeEnabled = (state = readState()) => state.prefs?.keepAwake === true;

export function setKeepAwakePref(on) {
  const s = readState();
  s.prefs = { ...s.prefs, keepAwake: Boolean(on) };
  writeState(s);
  return s;
}

export const MAX_FAILS = 20; // polls (about a minute) before an account that cannot be listed stops counting
const BATTERY_MS = 30_000;

export function createKeepAwake({ enabled = keepAwakeEnabled, spawnFn = spawn, execFileFn = execFile, platform = process.platform, pid = process.pid, now = Date.now, log = console.warn } = {}) {
  const accounts = new Map(); // account id -> { working, fails }
  let child = null;
  let warned = false;
  let onBattery = false;
  let checkedAt = null;

  const release = () => { child?.kill(); child = null; };

  function hold() {
    const c = spawnFn('/usr/bin/caffeinate', ['-i', '-w', String(pid)], { stdio: 'ignore' });
    const gone = () => { if (child === c) child = null; }; // the next sync starts a new one
    c.on('exit', gone);
    c.on('error', (e) => { gone(); if (!warned) { warned = true; log(`Dekki: cannot keep the Mac awake (${e.message})`); } });
    c.unref();
    child = c;
  }

  function checkBattery() {
    if (checkedAt !== null && now() - checkedAt < BATTERY_MS) return;
    checkedAt = now();
    execFileFn('/usr/bin/pmset', ['-g', 'batt'], { timeout: 5000 }, (err, out) => { onBattery = !err && String(out).includes("'Battery Power'"); });
  }

  return {
    set(accountId, agents) { accounts.set(accountId, { working: agents.some(isWorking), fails: 0 }); },
    /** The list could not be read: keep the last answer for a while, then let go. */
    fail(accountId) {
      const a = accounts.get(accountId);
      if (a && ++a.fails >= MAX_FAILS) accounts.delete(accountId);
    },
    drop(accountId) { accounts.delete(accountId); },
    /** Hold or release to match the preference and the last reports. Call after either changes. */
    sync() {
      if (platform !== 'darwin') return;
      const on = enabled();
      if (on) checkBattery(); else { onBattery = false; checkedAt = null; }
      const want = on && [...accounts.values()].some((a) => a.working);
      if (want && !child) hold();
      else if (!want && child) release();
    },
    status: () => ({ holding: Boolean(child), onBattery }),
  };
}

export const keepAwake = createKeepAwake();
