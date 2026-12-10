// Deleting a manager can take its workers along. Which ones are ticked by default is the safety rule:
// only finished workers with nothing to lose. Pure logic, no fetching.

/**
 * How one worker's `DELETE /api/agents/:id` went, for the cascade. 'gone' (404: someone already removed it) counts
 * as done; only a real failure ('error') stops the cascade before the manager is deleted.
 */
export function workerOutcome(body) {
  if (body?.ok && !body.kept) return 'deleted';
  if (body?.ok) return 'kept';
  if (body?.status === 404) return 'gone';
  return 'error';
}

/**
 * @param workers the manager's workers (agent rows from the list: id, name, state, needsInput)
 * @param checks  remove-check result per worker id ({running, dirty: [files]}), or missing if the check failed
 * @returns per worker {id, name, state, defaultOn, disabled, reason}
 *   defaultOn: finished and clean; unticked (but tickable) while waiting for input, with uncommitted changes, or
 *   unchecked; disabled while running (claude refuses to remove a running agent).
 */
export function planWorkers(workers, checks = {}) {
  return workers.map((w) => {
    const c = checks[w.id];
    const reasons = [];
    const running = w.state === 'working' || c?.running;
    if (running) reasons.push('running: stop it first');
    if (w.needsInput) reasons.push('waiting for your answer');
    if (c?.dirty?.length) reasons.push(`uncommitted changes (${c.dirty.length}) in its worktree: Delete would keep them`);
    if (!c && !running) reasons.push('could not check its worktree');
    return { id: w.id, name: w.name, state: w.state, defaultOn: reasons.length === 0, disabled: Boolean(running), reason: reasons.join('; ') };
  });
}

const firstLine = (t, max = 140) => { const l = String(t || '').split('\n').find((x) => x.trim()) || ''; return l.length > max ? `${l.slice(0, max - 1)}…` : l; };
const plural = (n, w) => `${n} ${w}${n === 1 ? '' : 's'}`;

/** Should the delete card be on screen? status is the card's status (working|done|needs|failed). Closed dialog: always.
 *  Open dialog: only a plain success (the dialog itself shows progress, kept and error details). */
export const cardWanted = (status, dialogOpen) => !dialogOpen || status === 'done';

/**
 * The finished delete as a snackbar card: { status, title, detail, life? }.
 * done: everything removed. needs (held until closed): Claude kept the agent, or some of its workers; nothing was lost.
 * failed: a call failed. result: the manager's own reply ({ok, kept, output} or {error}); workerResults: [{name, status: deleted|kept|error, text}].
 */
export function deleteCard(name, workerResults = [], result = {}) {
  const count = (s) => workerResults.filter((r) => r.status === s).length;
  const deleted = count('deleted');
  const kept = count('kept');
  if (result.error) {
    const bad = workerResults.find((r) => r.status === 'error');
    return { status: 'failed', title: `Could not delete “${name}”`, detail: firstLine(bad ? `${bad.name}: ${bad.text}` : result.error) };
  }
  if (result.kept) return { status: 'needs', life: 'held', title: `Claude kept “${name}”`, detail: firstLine(result.output) };
  if (kept) return { status: 'needs', life: 'held', title: `Deleted “${name}”, kept ${plural(kept, 'worker')}`, detail: `${deleted} deleted · ${kept} kept by Claude` };
  return { status: 'done', title: `Deleted “${name}”`, detail: workerResults.length ? `and ${plural(deleted, 'worker')}` : '' };
}
