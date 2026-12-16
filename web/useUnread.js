import { useEffect, useRef, useState } from 'react';
import { setManual, stepManual } from './unread-logic.js';

// "Unread" = an agent has new activity (it finished, failed or needs input) since you last had it open.
// Last-seen timestamps live in this browser's localStorage. First run marks everything as seen.
const KEY = 'dekki.seen';
const MANUAL_KEY = 'dekki.unread'; // ids flagged "Mark as unread" by hand: {id: 'open' | 'pending'}, see unread-logic.js

const load = () => { try { return JSON.parse(localStorage.getItem(KEY)); } catch { return null; } };
const save = (o) => { try { localStorage.setItem(KEY, JSON.stringify(o)); } catch { /* private mode etc. */ } };
const loadManual = () => { try { return JSON.parse(localStorage.getItem(MANUAL_KEY)) || {}; } catch { return {}; } };
const saveManual = (o) => { try { localStorage.setItem(MANUAL_KEY, JSON.stringify(o)); } catch { /* private mode etc. */ } };

export default function useUnread(agents, selectedId) {
  const [seen, setSeen] = useState(load); // null until first run
  const [manual, setManualState] = useState(loadManual);
  const prevSelected = useRef(selectedId);
  const [visible, setVisible] = useState(document.visibilityState === 'visible');

  useEffect(() => {
    const on = () => setVisible(document.visibilityState === 'visible');
    document.addEventListener('visibilitychange', on);
    return () => document.removeEventListener('visibilitychange', on);
  }, []);

  useEffect(() => {
    if (!agents.length) return;
    setSeen((prev) => {
      const next = prev ? { ...prev } : Object.fromEntries(agents.map((a) => [a.id, a.lastActivityAt ?? 0]));
      const open = agents.find((a) => a.id === selectedId);
      if (open && visible) next[open.id] = open.lastActivityAt ?? 0; // looking at it: it is read
      if (prev && JSON.stringify(prev) === JSON.stringify(next)) return prev;
      save(next);
      return next;
    });
  }, [agents, selectedId, visible]);

  useEffect(() => {
    const prev = prevSelected.current;
    prevSelected.current = selectedId;
    if (!agents.length) return; // list not loaded yet: do not prune
    setManualState((m) => {
      const next = stepManual(m, prev, selectedId, visible);
      if (next !== m) saveManual(next);
      return next;
    });
  }, [agents, selectedId, visible]);

  const markUnread = (id, flag = true) => {
    setManualState((m) => {
      const next = setManual(m, id, flag, selectedId);
      saveManual(next);
      return next;
    });
    if (!flag) { // "Mark as read" also clears activity-based unread
      const a = agents.find((x) => x.id === id);
      setSeen((prev) => {
        const next = { ...(prev || {}), [id]: a?.lastActivityAt ?? 0 };
        save(next);
        return next;
      });
    }
  };

  const unread = new Set(Object.keys(manual));
  if (seen) {
    for (const a of agents) {
      if (a.state === 'working') continue; // nothing to read yet
      if (!(a.id in seen) || (a.lastActivityAt ?? 0) > seen[a.id]) unread.add(a.id);
    }
  }
  return { unread, markUnread, manual };
}
