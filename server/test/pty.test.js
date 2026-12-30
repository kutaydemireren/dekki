// A resize can arrive after the pty's process has exited; the deck must ignore it.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import http from 'node:http';
import os from 'node:os';
import path from 'node:path';
import { WebSocket } from 'ws';
import { handleAttachUpgrade } from '../pty.js';

test('attach: a resize after the pty exited is ignored', async () => {
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'dekki-pty-'));
  fs.writeFileSync(path.join(tmp, 'claude'), '#!/bin/sh\nexit 0\n', { mode: 0o755 });
  const oldPath = process.env.PATH;
  const oldState = process.env.DEKKI_STATE;
  process.env.PATH = `${tmp}${path.delimiter}${oldPath}`;
  process.env.DEKKI_STATE = path.join(tmp, 'state.json');
  const server = http.createServer();
  server.on('upgrade', handleAttachUpgrade);
  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
  try {
    const ws = new WebSocket(`ws://127.0.0.1:${server.address().port}/ws/attach?id=aaaaaaa1`);
    let exited = false;
    ws.on('message', (raw) => {
      if (JSON.parse(raw).type !== 'exit') return;
      exited = true;
      ws.send(JSON.stringify({ type: 'resize', cols: 80, rows: 24 }));
    });
    // The server reads the resize before it sees the close reply, so a throw surfaces before this.
    await new Promise((resolve, reject) => ws.on('close', resolve).on('error', reject));
    assert.ok(exited);
  } finally {
    server.close();
    process.env.PATH = oldPath;
    if (oldState === undefined) delete process.env.DEKKI_STATE;
    else process.env.DEKKI_STATE = oldState;
    fs.rmSync(tmp, { recursive: true, force: true });
  }
});
