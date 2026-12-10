import { useSyncExternalStore } from 'react';
import { emptyState, push, patch, leave, remove, visible, timedShown, TIMED_MS, LEAVE_MS } from './snackbar-logic.js';

// The snackbar store: one module-level list of cards (rules in snackbar-logic.js), shown by <Snackbar> (web/Snackbar.jsx).
// Any code can call these, in or out of React. Timers live here: a timed card counts down only while it is on screen and not hovered.
let state = emptyState();
let view = visible(state);
const subs = new Set();
const timers = new Map(); // card id -> { bump, handle }
const hovered = new Set();
const emit = () => subs.forEach((f) => f());

function commit(next) {
  state = next;
  view = visible(state);
  sync();
  emit();
}
function sync() {
  const want = new Map(timedShown(state).filter((c) => !hovered.has(c.id)).map((c) => [c.id, c.bump]));
  for (const [id, t] of timers) if (want.get(id) !== t.bump) { clearTimeout(t.handle); timers.delete(id); }
  for (const [id, bump] of want) if (!timers.has(id)) timers.set(id, { bump, handle: setTimeout(() => dismissSnack(id), TIMED_MS) });
}

/** Show a card. input: { key?, status: 'working'|'needs'|'done'|'failed'|'info', title, detail?, progress?: {n, total}, life?, onOpen? }. Returns its id. */
export function snack(input) { const r = push(state, input); commit(r.state); return r.id; }
/** Change a card in place (progress -> result). Ignored once the card is gone. */
export function updateSnack(id, changes) { if (state.cards.some((c) => c.id === id)) commit(patch(state, id, changes)); }
/** Close a card with the short exit animation. */
export function dismissSnack(id) {
  if (!state.cards.some((c) => c.id === id && !c.leaving)) return;
  clearTimeout(timers.get(id)?.handle);
  timers.delete(id);
  hovered.delete(id);
  commit(leave(state, id));
  setTimeout(() => commit(remove(state, id)), LEAVE_MS);
}
export function hoverSnack(id, on) { if (on) hovered.add(id); else hovered.delete(id); sync(); }

/** Quick card for a one-off message: errors stay until closed, the rest fade. */
export function toast(text, kind = 'info') { return snack({ status: kind === 'error' ? 'failed' : kind === 'ok' ? 'done' : 'info', title: String(text) }); }

// The tiny 2 s message for copy actions: not a card, shown by <Snackbar> as a small pill.
let tipState = null;
let tipSeq = 0;
let tipTimer = null;
export function tip(text, ms = 2000) {
  clearTimeout(tipTimer);
  tipState = { id: ++tipSeq, text: String(text) };
  emit();
  tipTimer = setTimeout(() => { tipState = null; emit(); }, ms);
}

const subscribe = (f) => { subs.add(f); return () => subs.delete(f); };
export const useSnacks = () => useSyncExternalStore(subscribe, () => view);
export const useTip = () => useSyncExternalStore(subscribe, () => tipState);

/** For components: `const { toast, tip } = useToast(); toast('Stopped'); toast(err.message, 'error'); tip('Copied');` */
export default function useToast() { return { toast, tip, snack, updateSnack, dismissSnack }; }
