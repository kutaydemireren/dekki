import React, { useEffect, useState } from 'react';
import Dialog from './Dialog.jsx';
import { planWorkers } from './cascade.js';
import { useRun, startDelete, dialogOpened, dialogClosed } from './delete-runner.js';

const progressLabel = (r) => (r.total > 1 ? `Deleting ${r.n} of ${r.total}…` : 'Deleting…');

// Confirm + `claude rm <id>`. The plain Delete never loses work: if claude keeps the worktree (uncommitted
// changes, unpushed commits) its message is shown. "Discard changes and delete" is a separate, explicitly
// confirmed step that throws that work away, like ctrl+x twice in claude's agent view.
// A manager can take its workers along ("Also delete its workers", on by default): only finished, clean
// workers are ticked (see cascade.js), they get the plain delete (never discard), and the manager goes last,
// and only if no worker call failed, so the remaining workers stay nested under it.
export default function DeleteDialog({ agent, workers = [], onClose, onDeleted, onSettled, onReopen }) {
  const [check, setCheck] = useState(null);
  const [checkError, setCheckError] = useState(null);
  const [understood, setUnderstood] = useState(false);
  const [plan, setPlan] = useState(null); // per worker, once its remove-check is in
  const [picked, setPicked] = useState(() => new Set());
  const [alsoWorkers, setAlsoWorkers] = useState(true);
  const hasWorkers = workers.length > 0;
  // The delete itself runs in delete-runner.js, so it keeps going when this dialog is closed (a snackbar card then shows it).
  const run = useRun(agent.id);
  const busy = !!run?.busy;
  const workerResults = run?.workerResults || [];
  const result = run?.result || (checkError ? { error: checkError } : null);
  const gone = !!run?.result?.ok && !run.result.kept; // reopened from the card after it was deleted: nothing left to check

  useEffect(() => { dialogOpened(agent.id); return () => dialogClosed(agent.id); }, [agent.id]);

  useEffect(() => {
    if (gone) return;
    fetch(`/api/agents/${agent.id}/remove-check`)
      .then((r) => r.json())
      .then(setCheck)
      .catch((e) => setCheckError(e.message));
  }, [agent.id]); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    if (!hasWorkers || gone) return;
    Promise.all(workers.map((w) => fetch(`/api/agents/${w.id}/remove-check`).then((r) => (r.ok ? r.json() : undefined)).catch(() => undefined)))
      .then((list) => {
        const p = planWorkers(workers, Object.fromEntries(workers.map((w, i) => [w.id, list[i]])));
        setPlan(p);
        setPicked(new Set(p.filter((x) => x.defaultOn).map((x) => x.id)));
      });
  }, [agent.id]); // eslint-disable-line react-hooks/exhaustive-deps

  const togglePick = (id) => setPicked((s) => { const n = new Set(s); if (n.has(id)) n.delete(id); else n.add(id); return n; });

  function remove(discard) {
    const steps = hasWorkers && alsoWorkers && plan ? plan.filter((x) => picked.has(x.id) && !x.disabled).map((x) => ({ id: x.id, name: x.name })) : [];
    startDelete({ agent, steps, discard, onDeleted, onSettled, reopen: onReopen });
  }

  const deleted = result?.ok && !result.kept;
  const hasWorktree = !!check?.worktreePath;
  // the discard step is offered when there is work at risk (uncommitted files now, or claude kept the worktree)
  const showDiscard = !deleted && hasWorktree && !check?.running && (check?.dirty?.length > 0 || result?.kept);
  const selectedCount = plan ? plan.filter((p) => picked.has(p.id) && !p.disabled).length : 0;

  return (
    <Dialog title={`Delete “${agent.name}”?`} onClose={onClose} actions={(
      <>
        <button onClick={onClose}>{deleted ? 'Close' : result ? 'Close' : 'Cancel'}</button>
        {!deleted && !result?.kept && (
          <button className="primary danger" onClick={() => remove(false)} disabled={busy || !check || check.running || (hasWorkers && !plan)}>
            {busy ? progressLabel(run) : 'Delete'}
          </button>
        )}
      </>
    )}>
        {!result && (
          <>
            <div>Runs <code>claude rm {agent.id}</code>: the session is removed from the agent list. Its transcript stays on disk until Claude Code expires it.</div>
            {check?.running && <div className="err">This agent is running. Stop it first.</div>}
            {check?.dirty?.length > 0 && (
              <div className="err">
                <b>Its worktree has uncommitted changes ({check.dirty.length}):</b>
                {check.dirty.slice(0, 8).join('\n')}
                {check.dirty.length > 8 ? '\n…' : ''}
                {'\n'}Plain Delete keeps the worktree and these changes.
              </div>
            )}
            {hasWorktree && !check.dirty.length && <div>Worktree: {check.worktreePath} (removed only if clean and saved; otherwise Claude keeps it and says why).</div>}
            {hasWorkers && (
              <div className="workers-box">
                <label className="inline">
                  <input type="checkbox" checked={alsoWorkers} onChange={(e) => setAlsoWorkers(e.target.checked)} />
                  <b>Also delete its workers</b>{plan ? ` (${selectedCount} of ${plan.length} selected)` : ' (checking…)'}
                </label>
                {alsoWorkers && plan && <div className="workers-list">{plan.map((p) => (
                  <label key={p.id} className={`inline worker-row${p.disabled ? ' disabled' : ''}`}>
                    <input type="checkbox" disabled={p.disabled} checked={picked.has(p.id) && !p.disabled} onChange={() => togglePick(p.id)} />
                    <span className="worker-name">{p.name}</span>
                    <span className="worker-state">{p.state}</span>
                    {p.reason && <span className="worker-reason">{p.reason}</span>}
                  </label>
                ))}</div>}
                {alsoWorkers && plan && <div className="worker-note">Workers that are running, waiting for you, or have uncommitted changes are not ticked. Their work is never discarded from here; if Claude finds unpushed commits it keeps that worker and says so.</div>}
                {!alsoWorkers && <div className="worker-note">The workers stay in the list, no longer under a manager.</div>}
              </div>
            )}
          </>
        )}
        {workerResults.length > 0 && (
          <div className="worker-results">
            {workerResults.map((r) => (
              <div key={r.id} className={r.status === 'deleted' ? 'ok' : 'err'}>
                {r.name}: {r.status === 'deleted' ? `deleted${r.text ? ` (${r.text})` : ''}` : r.status === 'kept' ? `kept by Claude. ${r.text || ''}` : `error: ${r.text}`}
              </div>
            ))}
          </div>
        )}
        {result && (
          <div className={deleted ? 'ok' : 'err'}>
            {result.error || result.output}
            {result.kept && '\n\nNothing was deleted. The worktree and its work are untouched.'}
          </div>
        )}

        {showDiscard && (
          <div className="err" style={{ border: '1px solid var(--rd)' }}>
            <b>Discard changes and delete</b>
            Permanently throws away the uncommitted changes (and any unpushed commits and branch) in this agent’s worktree, then deletes the session. This cannot be undone.{hasWorkers && alsoWorkers ? ' Applies to this agent only; its workers get the plain delete.' : ''}
            <label className="inline" style={{ marginTop: 8, color: 'inherit' }}>
              <input type="checkbox" checked={understood} onChange={(e) => setUnderstood(e.target.checked)} />
              I understand this work will be lost
            </label>
            <div style={{ marginTop: 8 }}>
              <button className="primary danger" disabled={!understood || busy} onClick={() => remove(true)}>
                {busy ? progressLabel(run) : 'Discard changes and delete'}
              </button>
            </div>
          </div>
        )}
    </Dialog>
  );
}
