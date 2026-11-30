// Pure helpers: did the user type into a draft session's prompt box? Dekki cannot read Claude's input box, but the
// terminal sees every byte that goes to it. A draft that was touched is kept when you leave it.

const ESC = '\x1b';
// Things xterm or the terminal protocol send on their own or for navigation, none of which edit the prompt:
// bracketed-paste markers (handled separately), X10 mouse (ESC [ M + 3 raw bytes), CSI (arrows, focus in/out,
// cursor-position and device-attribute replies, SGR mouse), SS3 (arrows in application mode), OSC and DCS replies.
const PASTE_MARK = /\x1b\[20[01]~/g;
const X10_MOUSE = /\x1b\[M[\s\S]{3}/g;
const CSI = /\x1b\[[0-?]*[ -/]*[@-~]/g;
const SS3 = /\x1bO[A-Za-z]/g;
const OSC_DCS = /\x1b[\]P][\s\S]*?(?:\x07|\x1b\\)/g;

/**
 * True when `data` (one onData chunk or a string sent to the terminal) can change the prompt text: any printable
 * character (including a paste or non-Latin text), a newline, or an Alt/ESC-prefixed key. False for escape-sequence
 * traffic and bare control keys (Enter, Tab, Backspace, Ctrl+letter). When in doubt: true, because the cost of a
 * wrong "touched" is only a kept empty session.
 */
export function isPromptEdit(data) {
  if (typeof data !== 'string' || !data) return false;
  const rest = data
    .replace(PASTE_MARK, '')
    .replace(OSC_DCS, '')
    .replace(X10_MOUSE, '')
    .replace(CSI, '')
    .replace(SS3, '');
  for (const ch of rest) {
    const c = ch.codePointAt(0);
    if (c === 0x0a || c === 0x1b) return true; // newline insert, Alt+key, or an escape we do not recognise
    if (c >= 0x20 && c !== 0x7f) return true; // printable
  }
  return false;
}

/** Touched ids that are still drafts (a touched flag never outlives its draft). */
export function pruneTouched(touched, drafts) {
  return [...touched].filter((id) => drafts.has(id));
}

/** Drafts to forget: the agent is listed and its chat is no longer empty (a prompt was sent). */
export function sentDrafts(drafts, agents) {
  return (agents || []).filter((a) => drafts.has(a.id) && a.empty === false).map((a) => a.id);
}
