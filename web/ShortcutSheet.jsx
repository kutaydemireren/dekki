import React from 'react';
import Dialog from './Dialog.jsx';
import { MOD, SHIFT, IS_MAC } from './shortcuts.js';

// What the keyboard layer (useShortcuts.js) really does. Letter keys are off while an input, a dialog or the terminal has focus.
const ALT = IS_MAC ? `${MOD}⌥` : 'Ctrl+Alt+';
const ROWS = [
  [[`${MOD}K`, '/'], 'Command palette: jump to an agent or run an action'],
  [['J', 'K'], 'Select the next / previous agent in the list'],
  [[`${MOD}J`], 'Select the next agent that needs you (also in the terminal)'],
  [[`${MOD}N`], 'New agent (also in the terminal and in text fields)'],
  [[`${ALT}1`, `${ALT}4`], 'Switch tab: Session, History, Changes, Skills (without a Changes tab: 1 to 3)'],
  [[`${MOD}1`, `${MOD}9`], 'Select the 1st to 9th agent: those that need you first, then the pinned ones'],
  [[`${MOD}B`], 'Show / hide the folder tree'],
  [[`${MOD}${SHIFT}S`], 'Show / hide skill usage'],
  [[`${MOD}${SHIFT}P`], 'Show / hide saved prompts'],
  [['?'], 'This sheet'],
  [['Esc'], 'Close the top-most dialog or palette'],
];

export default function ShortcutSheet({ onClose }) {
  return (
    <Dialog title="Keyboard shortcuts" onClose={onClose} className="sheet" actions={<button className="primary" onClick={onClose}>Close</button>}>
      <div className="hint">J, K, / and ? work only when no text field, dialog or the terminal has focus.</div>
      <dl className="keys">
        {ROWS.map(([keys, text]) => (
          <div key={text}><dt>{keys.map((k, i) => <React.Fragment key={k}>{i > 0 && ' '}<kbd>{k}</kbd></React.Fragment>)}</dt><dd>{text}</dd></div>
        ))}
      </dl>
    </Dialog>
  );
}
