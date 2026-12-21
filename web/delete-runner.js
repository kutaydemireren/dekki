import { useSyncExternalStore } from 'react';
import { deleteCard, cardWanted } from './cascade.js';
import { snack, updateSnack, dismissSnack } from './snackbar.js';

// The delete cascade runs on the server (server/delete-jobs.js), pinned to the account it started in, so it survives closing
// the dialog, a page reload and an account switch. This module only starts jobs and mirrors them: it polls GET /api/delete-jobs
// (every account's running and recently finished jobs). A run is shown by the dialog while the dialog is open; a snackbar card
// shows it while the dialog is closed (progress, then result), and a plain success always gets its "Deleted" card. A job of
// another account than the active one says so on its card.
// Rules (see cascade.js, applied by the server): workers get the plain delete, never discard; the manager goes last and only if no worker call failed.
const runs = new Map(); // agent id -> { jobId, account, busy, name, n, total, current, workerResults, result }   (replaced on every change)
const meta = new Map(); // agent id -> { dialogOpen, snackId, reopen }
const dismissed = new Set(); // job ids closed on this page: never shown again
const seen = new Map(); // job id -> { deleted: Set(agent ids already reported), settled } so listeners fire once per event
let active = null; // the active account id, from the last poll
let listener = {};
const subs = new Set();
const emit = () => subs.forEach((f) => f());
const subscribe = (f) => { subs.add(f); return () => subs.delete(f); };

export const getRun = (id) => runs.get(id) || null;
export const useRun = (id) => useSyncExternalStore(subscribe, () => runs.get(id) || null);

// The card follows the run: progress only while the dialog is closed (the dialog shows it), the result always when it is a
// plain success, and a kept or error result only while the dialog is closed (the open dialog already shows the details).
function show(id) {
  const r = runs.get(id);
  const m = meta.get(id);
  if (!r) return;
  if (!m) { meta.set(id, {}); return show(id); }
  const other = r.account && active && r.account.id !== active ? ` (${r.account.label})` : '';
  const card = r.busy
    ? { status: 'working', title: `Deleting “${r.name}”${other}`, progress: r.total > 1 ? { n: r.n, total: r.total } : null, detail: r.current ? `removing ${r.current}` : '' }
    : { ...deleteCard(r.name, r.workerResults, r.result), progress: null };
  if (!r.busy) card.title += other;
  if (!cardWanted(card.status, !!m.dialogOpen)) { if (m.snackId != null) { dismissSnack(m.snackId); m.snackId = null; } return; }
  const onOpen = other ? undefined : () => m.reopen?.(); // the dialog works on the active account only
  if (m.snackId == null) m.snackId = snack({ key: `delete:${id}`, ...card, onOpen });
  else updateSnack(m.snackId, { ...card, onOpen });
}

/** The dialog for this agent is on screen (true) or gone (false). Closing it while the run is going puts the card up;
 *  closing it after the run ended forgets the run (the dialog showed the result). */
export function dialogOpened(id) {
  const m = meta.get(id) || {};
  meta.set(id, { ...m, dialogOpen: true });
  show(id);
}
export function dialogClosed(id) {
  const m = meta.get(id);
  if (!m) return;
  m.dialogOpen = false;
  const r = runs.get(id);
  if (r?.busy) show(id);
  else forget(id, { keepCard: true });
}
/** Drop a finished run (a fresh Delete of the same agent starts clean). A run that is still going stays. */
export function forget(id, { keepCard = false } = {}) {
  const r = runs.get(id);
  if (r?.busy) return;
  const m = meta.get(id);
  if (m?.snackId != null && !keepCard) dismissSnack(m.snackId);
  if (r?.jobId) { dismissed.add(r.jobId); fetch(`/api/delete-jobs/${r.jobId}`, { method: 'DELETE' }).catch(() => {}); }
  runs.delete(id);
  meta.delete(id);
  emit();
}

const runOf = (j) => ({ jobId: j.id, account: j.account, busy: j.busy, name: j.agent.name, n: j.n, total: j.total, current: j.current, workerResults: j.workerResults, result: j.result });

/** Fold the server's job list into the runs, fire the listener once per newly deleted agent and per finished job.
 *  The first poll only sets the baseline (after a reload nothing is "newly" deleted). Exported for tests. */
export function applyJobs(list, activeId, first = false) {
  active = activeId;
  const mine = list.filter((j) => !dismissed.has(j.id));
  const latest = new Map();
  for (const j of mine) latest.set(j.agent.id, j); // newest last
  for (const [id, r] of runs) if (!latest.has(id) && !r.pending) { runs.delete(id); const m = meta.get(id); if (m?.snackId != null) dismissSnack(m.snackId); meta.delete(id); }
  for (const [id, j] of latest) {
    runs.set(id, runOf(j));
    let s = seen.get(j.id);
    if (!s) { s = { deleted: new Set(), settled: false }; seen.set(j.id, s); }
    const fire = !first;
    for (const w of j.workerResults) if (w.status === 'deleted' && !s.deleted.has(w.id)) { s.deleted.add(w.id); if (fire) listener.onDeleted?.(w.id); }
    if (!j.busy && !s.settled) {
      s.settled = true;
      if (j.result?.ok && !j.result.kept && !s.deleted.has(id)) { s.deleted.add(id); if (fire) listener.onDeleted?.(id); }
      if (fire) listener.onSettled?.();
    }
    show(id);
  }
  emit();
}

async function poll(first) {
  try {
    const b = await (await fetch('/api/delete-jobs')).json();
    if (Array.isArray(b.jobs)) applyJobs(b.jobs, b.active, first);
  } catch { /* deck unreachable: the main list poll already says so */ }
}

/** Start mirroring the server's jobs (App calls it once). listener: { onDeleted(agentId), onSettled() }, called for jobs
 *  that progress while this page is open. Returns the stop function. */
export function watchDeletes(l = {}) {
  listener = l;
  poll(true);
  const t = setInterval(() => poll(false), 1500);
  return () => { clearInterval(t); listener = {}; };
}

/**
 * Delete `agent` ({id, name}) after the `steps` ([{id, name}]: its ticked workers, in order). `discard` = the explicit
 * "discard changes" step, for the agent only. The server runs it; the poll above brings progress and result back.
 */
export async function startDelete({ agent, steps = [], discard = false, reopen }) {
  const id = agent.id;
  if (runs.get(id)?.busy) return;
  const m = meta.get(id) || {};
  meta.set(id, { ...m, reopen, snackId: null });
  runs.set(id, { busy: true, pending: true, name: agent.name, n: 1, total: steps.length + 1, current: steps.length ? steps[0].name : agent.name, workerResults: [], result: null });
  show(id);
  emit();
  try {
    const res = await fetch('/api/delete-jobs', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ id, name: agent.name, steps, discard }) });
    const b = await res.json();
    if (!res.ok || !b.job) throw new Error(b.error || `HTTP ${res.status}`);
    runs.set(id, runOf(b.job));
    show(id);
    emit();
    poll(false);
  } catch (e) {
    runs.set(id, { busy: false, name: agent.name, n: 1, total: 1, current: '', workerResults: [], result: { error: e.message } });
    show(id);
    emit();
    listener.onSettled?.();
  }
}
