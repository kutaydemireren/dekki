// Pure parts of the snackbar system (see snackbar.js for the store and timers, Snackbar.jsx for the cards). No DOM, no timers.
//
// A card has a lifetime:
//   'sticky' = work in progress or needs the user: no close button, never times out, resolves itself.
//   'timed'  = dismissible, times out after TIMED_MS (hover pauses it).
//   'held'   = dismissible, stays until the user closes it (failures, "Claude kept it").
// State is immutable: { cards: [...], seq }. Every function returns a new state.

export const MAX_VISIBLE = 3;
export const TIMED_MS = 6000;
export const LEAVE_MS = 160;
const MAX_STORED = 20;

export const emptyState = () => ({ cards: [], seq: 0 });

/** The lifetime a status gets when the caller does not say: running or waiting = sticky, failure = held, the rest = timed. */
export function lifeFor(status) {
  if (status === 'working' || status === 'needs') return 'sticky';
  if (status === 'failed') return 'held';
  return 'timed';
}

export const isSticky = (c) => c.life === 'sticky';
export const hasClose = (c) => c.life !== 'sticky';

const same = (a, b) => a.status === b.status && a.title === b.title && (a.detail || '') === (b.detail || '') && a.life === b.life && !a.progress && !a.onOpen;

/** Add a card, or fold it into an existing one. input: { key?, status, title, detail?, progress?: {n, total}, life?, onOpen? }.
 *  - same `key` as a live card: updated in place (see patch), keeps its position.
 *  - identical to a live card (no progress, no destination): merged, count + 1, timer restarts (bump).
 *  Returns { state, id }. */
export function push(state, input) {
  const status = input.status || 'info';
  const life = input.life || lifeFor(status);
  if (input.key != null) {
    const hit = state.cards.find((c) => c.key === input.key && !c.leaving);
    if (hit) return { state: patch(state, hit.id, { ...input, status, life }), id: hit.id };
  }
  const probe = { status, title: String(input.title), detail: input.detail, life, progress: input.progress, onOpen: input.onOpen };
  const twin = input.key == null && !input.progress && !input.onOpen && state.cards.find((c) => c.key == null && !c.leaving && same(c, probe));
  if (twin) {
    return { state: { ...state, cards: state.cards.map((c) => (c.id === twin.id ? { ...c, count: c.count + 1, bump: c.bump + 1 } : c)) }, id: twin.id };
  }
  const id = state.seq + 1;
  const card = { id, key: input.key ?? null, status, title: probe.title, detail: input.detail || '', progress: input.progress || null, life, onOpen: input.onOpen || null, count: 1, bump: 0, leaving: false };
  return { state: { cards: trim([...state.cards, card]), seq: id }, id };
}

/** Change a card in place (progress -> result). A new `status` without an explicit `life` takes that status's lifetime, so a
 *  success becomes timed and a failure held. Restarts the timer (bump) and drops a merge count. */
export function patch(state, id, changes) {
  return {
    ...state,
    cards: state.cards.map((c) => {
      if (c.id !== id) return c;
      const next = { ...c, ...clean(changes), leaving: false };
      if (changes.status && changes.status !== c.status && changes.life == null) next.life = lifeFor(changes.status);
      if (changes.progress === undefined && changes.status && changes.status !== 'working') next.progress = null;
      if (changes.status && changes.status !== c.status) next.count = 1;
      next.bump = c.bump + 1;
      return next;
    }),
  };
}
const clean = (o) => Object.fromEntries(Object.entries(o).filter(([k, v]) => v !== undefined && ['status', 'title', 'detail', 'progress', 'life', 'onOpen'].includes(k)));

/** Start the exit animation; `remove` follows after LEAVE_MS. */
export const leave = (state, id) => ({ ...state, cards: state.cards.map((c) => (c.id === id ? { ...c, leaving: true } : c)) });
export const remove = (state, id) => ({ ...state, cards: state.cards.filter((c) => c.id !== id) });

/** Keep at most MAX_STORED cards: the oldest timed ones go first, then the oldest held ones. Sticky cards are never dropped. */
function trim(cards) {
  let out = cards;
  for (const life of ['timed', 'held']) {
    while (out.length > MAX_STORED && out.some((c) => c.life === life)) {
      const oldest = out.find((c) => c.life === life);
      out = out.filter((c) => c !== oldest);
    }
  }
  return out;
}

/** What is on screen: { shown (newest first), more (hidden count) }. Sticky cards claim slots first (newest first), the free slots go
 *  to the newest dismissible ones, so a dismissible card never pushes a sticky one out. */
export function visible(state, max = MAX_VISIBLE) {
  const byNew = [...state.cards].sort((a, b) => b.id - a.id);
  const sticky = byNew.filter(isSticky).slice(0, max);
  const rest = byNew.filter((c) => !isSticky(c)).slice(0, max - sticky.length);
  const shown = [...sticky, ...rest].sort((a, b) => b.id - a.id);
  return { shown, more: state.cards.length - shown.length };
}

/** Cards whose timer should run: shown, timed, not leaving. */
export const timedShown = (state, max = MAX_VISIBLE) => visible(state, max).shown.filter((c) => c.life === 'timed' && !c.leaving);

/** "2 of 3 · removing worker-x" (the line under a progress card's title); plain detail for the rest. */
export function detailLine(c) {
  const bits = [];
  if (c.progress) bits.push(`${c.progress.n} of ${c.progress.total}`);
  if (c.detail) bits.push(c.detail);
  return bits.join(' · ');
}

/** Progress bar fill, 0 to 1: items finished so far, never fully empty once started. */
export function fill(progress) {
  if (!progress || !progress.total) return 0;
  return Math.max(0.05, Math.min(1, (progress.n - 1) / progress.total));
}

/** A failed server reply ({ error, trust?, trustMessage?, trustCommand? }) as a card. A "Workspace not trusted" failure keeps its
 *  own title and its full text (message and command), since the user has to act on it. */
export function failureCard(title, body = {}) {
  if (body.trust) return { status: 'failed', title: 'Workspace not trusted', detail: [body.trustMessage || body.error, body.trustCommand].filter(Boolean).join(' ') };
  return { status: 'failed', title, detail: String(body.error || '').split('\n').find((l) => l.trim()) || '' };
}
