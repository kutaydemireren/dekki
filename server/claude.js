// Thin wrappers over the `claude` CLI. Always execFile (no shell strings); ids validated first.
import { execFile } from 'node:child_process';
import { claudeEnv } from './accounts.js';

const ID_RE = /^[0-9a-f]{8}$/;
export const isAgentId = (id) => typeof id === 'string' && ID_RE.test(id);

/** At the timeout a listing (`claude agents`, read-only) is killed with SIGKILL: the CLI can swallow SIGTERM, and a hung
 *  listing would then never settle and stop whoever waits for it (the notify poller) for good. Calls that change things
 *  keep SIGTERM: a slow `claude rm` may still be deleting a worktree. */
export function run(args, { cwd, timeout = 20000, account } = {}) { // account: default = the active one
  const killSignal = args[0] === 'agents' ? 'SIGKILL' : 'SIGTERM';
  return new Promise((resolve) => {
    execFile('claude', args, { cwd, timeout, killSignal, env: claudeEnv(account), maxBuffer: 64 * 1024 * 1024 }, (err, stdout, stderr) => {
      resolve({ ok: !err, code: err ? (err.code ?? 1) : 0, stdout: String(stdout), stderr: String(stderr) });
    });
  });
}
