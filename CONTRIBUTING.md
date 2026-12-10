# Contributing

Thank you for looking. Dekki is a small personal tool and I want to keep it simple. Bug reports and focused pull requests are welcome; for anything large, please open an issue first so we can talk it through before you spend your time.

## Getting set up

You need Node 22.12 or newer, and the `claude` CLI signed in if you want real agents.

```
npm ci
npm run build
npm start        # http://127.0.0.1:4317, PORT overrides
```

After a change under `web/`, run `npm run build` and reload the tab. After a change under `server/`, restart the deck too. `npm run dev` does both for you.

Demo mode needs no agents and never touches `~/.claude` or `~/.dekki`:

```
DEKKI_DEMO=1 PORT=4350 npm start
```

## Tests

`npm test` runs `node --test server/test/*.test.js`. Two files use fixed ports and fail with `EADDRINUSE` if something else holds them: `root.test.js` on 4398 and `security.test.js` on 4399. Rerun them alone if they clash.

Some tests fail if a shipped file (the template, the wizard files, `docs/APPROACH.md`) contains private wording. The generic check is built in (`server/test/banlist.js`). Your own terms, such as an employer or a username, go in a local file that is never committed: one word or regular expression per line, case-insensitive, `#` for comments. It lives at `~/.dekki/test-banlist.txt` unless `DEKKI_TEST_BANLIST` points elsewhere. Without it the tests still pass and run only the built-in checks.

Browser checks live in `scripts/` ([scripts/README.md](scripts/README.md)). Run `npm run build` first, and set `DECK_TEST_BROWSER` if your browser is not at the default macOS Edge path.

## Please keep real agents safe

People run the deck next to agents doing real work. Tests and scripts must never harm them.

- Never stop, remove, respawn or type into an existing agent. If a test needs a live one, start a throwaway named `dekki-throwaway-*` and remove it with `claude rm`.
- Use a throwaway deck: your own `PORT`, a temp `DEKKI_STATE` file and a temp `DEKKI_PROMPTS` folder. Never point tests at your real state, prompts or `~/.claude`.
- Never print secrets, and never commit anything from `~/.claude` or `~/.dekki`.
- Never push to main, master or develop, and never force-push.

## How the code is kept

- The smallest thing that works: few dependencies, no database, no auth.
- All transcript (JSONL) parsing lives in `server/transcript.js`. The format is undocumented, so ignore unknown record types and tolerate unknown tools and malformed lines.
- Drive Claude Code through the `claude` CLI, with `execFile` and argument arrays. Code that calls `claude` or reads `jobs/` and `projects/` goes through `server/accounts.js`.
- Bind to `127.0.0.1` only and keep the Host and Origin checks.

`CLAUDE.md` holds the same rules for coding agents.

## Releases

I cut releases myself, so a pull request should not change the version unless it is the release bump. The steps are in [docs/RELEASING.md](docs/RELEASING.md).
