import { useSyncExternalStore } from 'react';
import { workerOutcome, deleteCard, cardWanted } from './cascade.js';
import { snack, updateSnack, dismissSnack } from './snackbar.js';

// The delete runs here, not inside <DeleteDialog>, so closing the dialog does not stop it. A run is shown by the dialog
// while the dialog is open; a snackbar card shows it while the dialog is closed (progress, then result), and a plain success
// always gets its "Deleted" card.
// Rules (see cascade.js): workers get the plain delete, never discard; the manager goes last and only if no worker call failed.
const runs = new Map(); // agent id -> { busy, name, n, total, current, workerResults, result }   (replaced on every change)
const meta = new Map(); // agent id -> { dialogOpen, snackId, reopen }
const subs = new Set();
const emit = () => subs.forEach((f) => f());
const subscribe = (f) => { subs.add(f); return () => subs.delete(f); };

export const getRun = (id) => runs.get(id) || null;
export const useRun = (id) => useSyncExternalStore(subscribe, () => runs.get(id) || null);

function set(id, change) { runs.set(id, { ...runs.get(id), ...change }); show(id); emit(); }

// The card follows the run: progress only while the dialog is closed (the dialog shows it), the result always when it is a
// plain success, and a kept or error result only while the dialog is closed (the open dialog already shows the details).
function show(id) {
  const r = runs.get(id);
  const m = meta.get(id);
  if (!r || !m) return;
  const card = r.busy
    ? { status: 'working', title: `Deleting “${r.name}”`, progress: r.total > 1 ? { n: r.n, total: r.total } : null, detail: r.current ? `removing ${r.current}` : '' }
    : { ...deleteCard(r.name, r.workerResults, r.result), progress: null };
  if (!cardWanted(card.status, !!m.dialogOpen)) { if (m.snackId != null) { dismissSnack(m.snackId); m.snackId = null; } return; }
  const onOpen = () => m.reopen?.();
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
  if (runs.get(id)?.busy) return;
  const m = meta.get(id);
  if (m?.snackId != null && !keepCard) dismissSnack(m.snackId);
  runs.delete(id);
  meta.delete(id);
  emit();
}

async function deleteOne(id, discard) {
  const res = await fetch(`/api/agents/${id}${discard ? '?discard=1' : ''}`, { method: 'DELETE' });
  return res.json();
}

/**
 * Delete `agent` ({id, name}) after the `steps` ([{id, name}]: its ticked workers, in order). `discard` = the explicit
 * "discard changes" step, for the agent only. onDeleted(id) is called for each removed agent, onSettled() once at the end,
 * reopen() opens the dialog again (the card's destination).
 */
export async function startDelete({ agent, steps = [], discard = false, onDeleted, onSettled, reopen }) {
  const id = agent.id;
  if (runs.get(id)?.busy) return;
  const m = meta.get(id) || {};
  meta.set(id, { ...m, reopen, snackId: null });
  const total = steps.length + 1;
  set(id, { busy: true, name: agent.name, n: 1, total, current: steps.length ? steps[0].name : '', workerResults: [], result: null });
  const out = [];
  try {
    let failed = false;
    for (let i = 0; i < steps.length; i++) {
      const p = steps[i];
      set(id, { n: i + 1, current: p.name });
      try {
        const body = await deleteOne(p.id, false); // workers never get the discard step
        const outcome = workerOutcome(body);
        if (outcome === 'deleted' || outcome === 'gone') { out.push({ id: p.id, name: p.name, status: 'deleted', text: outcome === 'gone' ? 'already gone' : '' }); onDeleted?.(p.id); }
        else if (outcome === 'kept') out.push({ id: p.id, name: p.name, status: 'kept', text: body.output });
        else { out.push({ id: p.id, name: p.name, status: 'error', text: body.error }); failed = true; }
      } catch (e) {
        out.push({ id: p.id, name: p.name, status: 'error', text: e.message });
        failed = true;
      }
      set(id, { workerResults: [...out] });
    }
    if (failed) {
      set(id, { busy: false, current: '', result: { error: `A worker could not be deleted, so “${agent.name}” was not deleted either (its remaining workers stay under it).` } });
      return;
    }
    set(id, { n: total, current: agent.name });
    const body = await deleteOne(id, discard);
    set(id, { busy: false, current: '', result: body });
    if (body.ok && !body.kept) onDeleted?.(id);
  } catch (e) {
    set(id, { busy: false, current: '', workerResults: [...out], result: { error: e.message } });
  } finally {
    onSettled?.();
  }
}
