// The Mac app starts the server with DEKKI_PARENT_PID. If the app is force-quit or crashes, nothing stops the server,
// and a reopen would attach to it without refreshing. So the server watches the app and exits when it is gone.
export function parentAlive(pid) {
  try { process.kill(pid, 0); return true; } catch (e) { return e.code === 'EPERM'; }
}

export function watchParent(env = process.env, { onGone = () => process.kill(process.pid, 'SIGTERM'), every = 2000 } = {}) {
  const pid = Number(env.DEKKI_PARENT_PID);
  if (!Number.isInteger(pid) || pid <= 1) return null;
  const t = setInterval(() => { if (!parentAlive(pid)) { clearInterval(t); onGone(); } }, every);
  t.unref();
  return t;
}
