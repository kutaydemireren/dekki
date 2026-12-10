# Safety and limits

Dekki sits next to agents that are doing real work, so I have tried to make it careful. Here is what it does, what it does not, and where it is rough.

## Local only, and no authentication

Dekki has no authentication. Anyone who can reach its port can read your transcripts and type into your agents. That is why it listens on `127.0.0.1` only, and why you should not put it behind a proxy or bind it to another interface. It also checks the `Host` and `Origin` headers on every request and WebSocket, so other websites open in your browser cannot reach it. [SECURITY.md](../SECURITY.md) has the full threat model and how to report a problem.

## Your agents stay yours

- Dekki never stops, deletes or restarts an agent on its own. Stop and Delete are buttons you press. Delete always asks first, and Stop asks when the agent looks busy.
- Delete calls `claude rm`, which removes a clean worktree and keeps the branch. If the worktree has uncommitted changes you get a warning, and discarding them needs an explicit checkbox. The deck removes a worktree by no other route.
- Agents that were not started from the deck go in an Other agents group, apart from your own list.
- Demo mode and the tests use throwaway state. They never touch real agents.

## Rough edges

- Claude Code's session file format (JSONL) is not documented and can change. All parsing lives in one module, `server/transcript.js`, and unknown record types are ignored. Even so, a new Claude Code version can break parts of the History tab.
- I have only run Dekki on macOS.
- Dekki relies on the `claude` CLI and works with Claude Code only.
- It is not affiliated with or endorsed by Anthropic. "Claude" and "Claude Code" are trademarks of Anthropic.
