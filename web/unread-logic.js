// Pure helpers for "Mark as unread". A manual flag is 'open' when it was set on the agent you are looking at (it must
// survive that), or 'pending' otherwise. Moving the selection away turns 'open' into 'pending'; selecting a pending
// agent in a visible tab clears it (that is "reading it again").

export function setManual(manual, id, flag, selectedId) {
  const next = { ...manual };
  if (!flag) delete next[id];
  else next[id] = id === selectedId ? 'open' : 'pending';
  return next;
}

// Returns the same object when nothing changes.
export function stepManual(manual, prevSelectedId, selectedId, visible) {
  const next = { ...manual };
  if (prevSelectedId !== selectedId && next[prevSelectedId] === 'open') next[prevSelectedId] = 'pending';
  if (visible && selectedId && next[selectedId] === 'pending') delete next[selectedId];
  return JSON.stringify(next) === JSON.stringify(manual) ? manual : next;
}
