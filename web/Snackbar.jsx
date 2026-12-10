import React from 'react';
import { useSnacks, useTip, dismissSnack, hoverSnack } from './snackbar.js';
import { detailLine, fill, hasClose } from './snackbar-logic.js';
import StatusGlyph from './StatusGlyph.jsx';

const GLYPH = { working: 'working', needs: 'needs', done: 'done', failed: 'failed' };

function Card({ c }) {
  const line = detailLine(c);
  const body = (
    <>
      {GLYPH[c.status] && <StatusGlyph state={GLYPH[c.status]} />}
      <span className="snack-text">
        <span className="snack-title">{c.title}{c.count > 1 && <span className="snack-count"> ×{c.count}</span>}</span>
        {line && <span className="snack-detail">{line}</span>}
        {c.progress && <span className="snack-bar" aria-hidden="true"><i style={{ width: `${fill(c.progress) * 100}%` }} /></span>}
      </span>
      {c.onOpen && <span className="snack-go" aria-hidden="true">›</span>}
    </>
  );
  const open = () => { c.onOpen(); if (hasClose(c)) dismissSnack(c.id); };
  return (
    <div
      className={`snack ${c.status}${c.leaving ? ' leaving' : ''}${c.onOpen ? ' go' : ''}`}
      role={c.status === 'failed' ? 'alert' : undefined}
      onMouseEnter={() => hoverSnack(c.id, true)}
      onMouseLeave={() => hoverSnack(c.id, false)}
      onFocus={() => hoverSnack(c.id, true)}
      onBlur={() => hoverSnack(c.id, false)}
    >
      {c.onOpen ? <button type="button" className="snack-main" onClick={open}>{body}</button> : <div className="snack-main">{body}</div>}
      {hasClose(c) && <button type="button" className="snack-x" aria-label="Dismiss" onClick={() => dismissSnack(c.id)}>×</button>}
    </div>
  );
}

// Top right, under the header, over the session. The polite live region stays mounted so screen readers pick new cards up;
// a failure card is its own role="alert" (assertive). Esc is not handled here: it keeps closing dialogs.
export default function Snackbar() {
  const { shown, more } = useSnacks();
  const tip = useTip();
  return (
    <>
      <div className="snack-host" role="status" aria-live="polite">
        {shown.map((c) => <Card key={c.id} c={c} />)}
        {more > 0 && <div className="snack-more">+{more} more</div>}
      </div>
      <div className="toast-host" role="status" aria-live="polite">
        {tip && <div key={tip.id} className="toast">{tip.text}</div>}
      </div>
    </>
  );
}
