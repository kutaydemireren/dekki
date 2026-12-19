// Startup refresh: make a pulled checkout current before serving.
// Dependencies are stale when package.json or package-lock.json is newer than node_modules/.package-lock.json.
// The built page is stale when dist/index.html is missing or older than anything under web/, vite.config.js or package.json.
import fs from 'node:fs';
import path from 'node:path';
import { execFileSync } from 'node:child_process';

const mtime = (p) => { try { return fs.statSync(p).mtimeMs; } catch { return null; } };

function newestUnder(dir) {
  let newest = 0;
  let entries = [];
  try { entries = fs.readdirSync(dir, { withFileTypes: true }); } catch { return 0; }
  for (const e of entries) {
    const p = path.join(dir, e.name);
    const t = e.isDirectory() ? newestUnder(p) : (mtime(p) ?? 0);
    if (t > newest) newest = t;
  }
  return newest;
}

export function depsStale(root) {
  const marker = mtime(path.join(root, 'node_modules', '.package-lock.json'));
  if (marker === null) return true;
  return ['package.json', 'package-lock.json'].some((f) => (mtime(path.join(root, f)) ?? 0) > marker);
}

export function distStale(root) {
  const marker = mtime(path.join(root, 'dist', 'index.html'));
  if (marker === null) return true;
  const newest = Math.max(newestUnder(path.join(root, 'web')), mtime(path.join(root, 'vite.config.js')) ?? 0, mtime(path.join(root, 'package.json')) ?? 0);
  return newest > marker;
}

// npm may leave a marker untouched when nothing changed; mark it fresh so the next start does not repeat the step.
function touch(p) { try { const now = new Date(); fs.utimesSync(p, now, now); } catch { /* marker missing */ } }

function npm(root, args) {
  // The node running us may not be first on PATH (Mac app): put its folder first so npm finds the same node.
  const env = { ...process.env, PATH: path.dirname(process.execPath) + path.delimiter + (process.env.PATH ?? '') };
  execFileSync('npm', args, { cwd: root, env, stdio: 'inherit' });
}

// Clean-install (npm ci, which never rewrites the lockfile) and build when stale. A failure keeps an older dist usable (warns); with no dist it throws the real error.
export function refreshCheckout(root, { env = process.env, run = npm, log = console, hasSource } = {}) {
  if (env.DEKKI_AUTO_BUILD === '0') return { skipped: true };
  const source = hasSource ?? fs.existsSync(path.join(root, 'web', 'index.html'));
  if (!source) return { skipped: true };
  const done = [];
  let failure = null;
  if (depsStale(root)) {
    log.log('Dependencies changed: running npm ci…');
    try { run(root, ['ci']); touch(path.join(root, 'node_modules', '.package-lock.json')); done.push('ci'); } catch (e) { failure = e; }
  }
  if (!failure && distStale(root)) {
    log.log('Page changed: running npm run build…');
    try { run(root, ['run', 'build']); touch(path.join(root, 'dist', 'index.html')); done.push('build'); } catch (e) { failure = e; }
  }
  if (failure) {
    if (!fs.existsSync(path.join(root, 'dist', 'index.html'))) throw failure;
    log.warn(`Warning: could not update this checkout (${failure.message}). Starting with the older built page. Run "npm ci && npm run build" to see the error. If package.json and package-lock.json are out of sync, npm ci fails: run "npm install" once and commit or discard the lockfile change.`);
    return { done, failed: true };
  }
  return { done };
}
