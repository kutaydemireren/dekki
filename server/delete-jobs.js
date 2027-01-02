// Delete jobs: the cascade "delete a manager and its ticked workers" runs here, on the server, so it keeps going when the
// page reloads (e.g. on an account switch). A job is pinned to the account it started in: every call passes that account
// explicitly and never looks at the active one. In-memory only: a server restart forgets the jobs (the deletes already
// done stay done). Rules (web/cascade.js): workers get the plain delete, never discard; the manager goes last and only
// if no worker call failed.
import { removeAgent } from './remove.js';
import { workerOutcome } from '../web/cascade.js';

export const FINISHED_TTL_MS = 10 * 60 * 1000; // a finished job stays listed this long (card after a reload), then it is dropped
const MAX_STEPS = 200;

const jobs = new Map(); // job id -> job
let seq = 0;

const pub = (j) => ({
  id: j.id,
  account: j.account,
  agent: j.agent,
  busy: j.busy,
  n: j.n,
  total: j.total,
  current: j.current,
  workerResults: j.workerResults,
  result: j.result,
  startedAt: j.startedAt,
  endedAt: j.endedAt,
});

function prune(now = Date.now()) {
  for (const [id, j] of jobs) if (!j.busy && now - j.endedAt > FINISHED_TTL_MS) jobs.delete(id);
}

const validStep = (s) => s && typeof s.id === 'string' && typeof s.name === 'string';

/** Jobs of every account, newest last: running ones and recently finished ones. */
export function listJobs() {
  prune();
  return [...jobs.values()].map(pub);
}

/** Forget a finished job (its card or dialog was closed). A running job is never dropped. */
export function dismissJob(id) {
  const j = jobs.get(id);
  if (!j || j.busy) return false;
  jobs.delete(id);
  return true;
}

/**
 * Start a cascade for `agent` ({id, name}) in `account` ({id, label, configDir?}). `steps` = [{id, name}] workers in order.
 * `remove` is injectable for tests (default removeAgent). Returns { ok, job } at once; `job.done` (not in the public
 * shape) resolves when the run ended.
 */
export function startDeleteJob({ account, agent, steps = [], discard = false, remove = removeAgent }) {
  if (!account || !validStep(agent) || !Array.isArray(steps) || steps.length > MAX_STEPS || !steps.every(validStep)) {
    return { ok: false, status: 400, error: 'Bad delete job.' };
  }
  const running = [...jobs.values()].find((j) => j.busy && j.account.id === account.id && j.agent.id === agent.id);
  if (running) return { ok: true, job: pub(running), done: running.done, already: true };
  const j = {
    id: `j${++seq}`,
    account: { id: account.id, label: account.label },
    agent: { id: agent.id, name: agent.name },
    busy: true, n: 1, total: steps.length + 1, current: steps.length ? steps[0].name : agent.name,
    workerResults: [], result: null, startedAt: Date.now(), endedAt: null,
  };
  jobs.set(j.id, j);
  j.done = run(j, account, steps, discard, remove);
  return { ok: true, job: pub(j), done: j.done };
}

async function run(j, account, steps, discard, remove) {
  const out = [];
  try {
    let failed = false;
    for (let i = 0; i < steps.length; i++) {
      const p = steps[i];
      j.n = i + 1;
      j.current = p.name;
      try {
        const body = await remove(p.id, { discard: false, account }); // workers never get the discard step
        const outcome = workerOutcome(body);
        if (outcome === 'deleted' || outcome === 'gone') out.push({ id: p.id, name: p.name, status: 'deleted', text: outcome === 'gone' ? 'already gone' : '' });
        else if (outcome === 'kept') out.push({ id: p.id, name: p.name, status: 'kept', text: body.output });
        else { out.push({ id: p.id, name: p.name, status: 'error', text: body.error }); failed = true; }
      } catch (e) {
        out.push({ id: p.id, name: p.name, status: 'error', text: e.message });
        failed = true;
      }
      j.workerResults = [...out];
    }
    if (failed) {
      j.result = { error: `A worker could not be deleted, so “${j.agent.name}” was not deleted either (its remaining workers stay under it).` };
      return;
    }
    j.n = j.total;
    j.current = j.agent.name;
    j.result = await remove(j.agent.id, { discard, account });
  } catch (e) {
    j.workerResults = [...out];
    j.result = { error: e.message };
  } finally {
    j.busy = false;
    j.current = '';
    j.endedAt = Date.now();
  }
}

