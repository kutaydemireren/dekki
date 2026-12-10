// Worker bar helpers (manager row). Pure, so tests can import them.
export const segClass = (w) => (w.state === 'working' ? 'working' : w.needsInput ? 'blocked' : w.state === 'failed' ? 'failed' : w.state === 'stopped' ? 'stopped' : 'done');

const RANK = { working: 0, blocked: 1 };
// Working first, then blocked, then the rest in their current order (Array.sort is stable).
export const orderWorkers = (workers) => [...workers].sort((a, b) => (RANK[segClass(a)] ?? 2) - (RANK[segClass(b)] ?? 2));

// Above this many workers the segments get a little narrower (CSS class `dense`).
export const DENSE_FROM = 12;
