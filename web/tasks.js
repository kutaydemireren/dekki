import { snack, updateSnack, dismissSnack } from './snackbar.js';

// A request that has to survive its dialog being closed (start an agent, improve a prompt, resume a session). The caller keeps
// the dialog's own behaviour while it is open; if it is closed (unmounted) before the request ends, a snackbar card takes over:
// sticky "working" card, then the result in place. `dialogGone(key)` is that signal, called from the dialog's unmount cleanup.
const tasks = new Map(); // key -> { dialog: boolean, snackId, working }

function showWorking(key) {
  const t = tasks.get(key);
  if (t && t.snackId == null) t.snackId = snack({ key: `task:${key}`, status: 'working', title: t.working.title, detail: t.working.detail || '' });
}

/** The dialog that started `key` is gone. A request still running gets its card now. */
export function dialogGone(key) {
  const t = key && tasks.get(key);
  if (!t) return;
  t.dialog = false;
  showWorking(key);
}

/**
 * run() resolves to the server body ({ ok: true, ... } or { ok: false, error, ... }); a throw counts as { ok: false, error }.
 * success(body) / failure(body) return a card ({ status?, title, detail?, onOpen? }); success may return null for "no card"
 * (the caller navigates itself). dialog: true when a dialog is open for it (default), false when nothing is (the card shows at once).
 * Resolves { ok, body, detached }: detached = the dialog went away first, so the card already told the user and the caller must
 * not act on the result (no navigation, no state).
 */
export async function startTask({ key, working, run, success, failure, dialog = true }) {
  const t = { dialog, hadDialog: dialog, snackId: null, working };
  tasks.set(key, t);
  if (!dialog) showWorking(key);
  let body;
  try { body = await run(); } catch (e) { body = { ok: false, error: e.message }; }
  const ok = !!body?.ok;
  tasks.delete(key);
  if (t.dialog) return { ok, body, detached: false }; // the dialog is still open and shows the result itself
  const card = ok ? success?.(body) : failure?.(body);
  if (t.snackId != null) {
    if (card) updateSnack(t.snackId, { status: ok ? 'done' : 'failed', progress: null, onOpen: null, ...card });
    else dismissSnack(t.snackId);
  } else if (card) snack({ key: `task:${key}`, status: ok ? 'done' : 'failed', ...card });
  return { ok, body, detached: t.hadDialog };
}
