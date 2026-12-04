// Reconnect for a dead session: after a daemon restart a background session can be settled as failed and be gone from
// `claude agents`, so there is nothing to attach to. `claude --bg --resume <full session id>` with NO prompt and NO other
// flag, run from the session's own cwd, wakes the SAME session with its saved options and costs no tokens. A short id or any
// extra flag makes the CLI start a copy under a new id, so the command is fixed. Only a failed session that `claude agents`
// does not list is resumed (a live one would be copied; a stopped or finished one is woken by attach). A failed resume is
// reported as is: nothing is ever sent to the agent.
import fs from 'node:fs';
import path from 'node:path';
import { run, isAgentId } from './claude.js';
import { readState } from './state.js';
import { activeAccount, configDirOf } from './accounts.js';
import { findTranscript } from './transcript.js';

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;
const inFlight = new Map(); // agent id -> promise: a double click shares one resume

function readJob(id, configDir) {
  try { return JSON.parse(fs.readFileSync(path.join(configDir, 'jobs', id, 'state.json'), 'utf8')); } catch { return null; }
}
const isDir = (p) => { try { return fs.statSync(p).isDirectory(); } catch { return false; } };
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const DEAD = new Set(['failed', 'crashed']); // job states of a session whose process is gone

/** Ids `claude agents --json` lists WITHOUT --all: sessions with a process. A failed session is listed only under --all. */
async function liveIds(runCli = run) {
  const r = await runCli(['agents', '--json']);
  if (!r.ok) throw new Error(`claude agents failed: ${r.stderr.trim() || r.code}`);
  let rows;
  try { rows = JSON.parse(r.stdout); } catch { throw new Error('claude agents returned invalid JSON'); }
  if (!Array.isArray(rows)) throw new Error('claude agents returned unexpected JSON');
  return rows.map((a) => a?.id);
}
const fail = (status, error) => ({ ok: false, status, error });

/** What the resume needs from the job record and the transcript, or an error. Pure apart from `exists`. */
export function resumeTarget(job, { exists = (p) => findTranscript(p.sessionId, p.configDir), configDir } = {}) {
  if (!job) return { error: 'No job record for this session, so there is nothing to resume.' };
  // the full session id; the transcript file name is the same id
  const sessionId = [job.sessionId, job.resumeSessionId].find((s) => typeof s === 'string' && UUID_RE.test(s));
  if (!sessionId) return { error: 'The job record has no full session id.' };
  if (typeof job.cwd !== 'string' || !isDir(job.cwd)) return { error: 'The session\'s folder no longer exists.' };
  if (!exists({ sessionId, configDir })) return { error: 'The session\'s transcript was not found.' };
  return { sessionId, cwd: job.cwd };
}

/**
 * Wake a session that is not in the agent list. Resolves { ok, resumed, status?, error? }.
 * Deps are injectable for tests.
 */
export function resumeAgent(id, deps = {}) {
  if (!isAgentId(id)) return Promise.resolve(fail(400, 'bad agent id'));
  if (!inFlight.has(id)) inFlight.set(id, resume(id, deps).finally(() => inFlight.delete(id)));
  return inFlight.get(id);
}

async function resume(id, { list = liveIds, runCli = run, wait = 15000, pollMs = 500 } = {}) {
  let ids;
  try { ids = await list(); } catch (e) { return fail(502, e.message); } // cannot tell whether it is alive: leave it alone
  if (ids.includes(id)) return { ok: true, resumed: false }; // alive: attach as usual
  const configDir = configDirOf(activeAccount(readState()));
  const job = readJob(id, configDir);
  if (job && !DEAD.has(job.state)) return { ok: true, resumed: false }; // stopped or finished: attach restarts it as usual
  const t = resumeTarget(job, { configDir });
  if (t.error) return fail(404, t.error);
  const r = await runCli(['--bg', '--resume', t.sessionId], { cwd: t.cwd, timeout: 60000 });
  if (!r.ok) return fail(500, `${r.stdout}${r.stderr}`.trim() || `claude --resume failed (${r.code})`);
  for (const stop = Date.now() + wait; ; await sleep(pollMs)) {
    try { if ((await list()).includes(id)) return { ok: true, resumed: true }; } catch { /* retry until the deadline */ }
    if (Date.now() >= stop) return fail(504, 'The session was resumed but did not show up in `claude agents` yet. Try reconnect again.');
  }
}
