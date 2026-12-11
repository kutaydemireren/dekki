# Using Dekki

A tour of what is on the screen, the keys that make it quicker, and how to add a second Claude account.

## The tour

- **The agent list** groups agents by what matters: needs you, working, done today, older. Each row shows a status glyph, the project and branch, and the question an agent is waiting on. Managers show a bar of their workers. A Status | Project switch regroups the list by project.
- **The Session tab** is the real Claude Code terminal for the selected agent, attached with `claude attach`, so you can answer an agent without leaving the page.
- **The History tab** is the full transcript, read from Claude's session files, with no terminal scrollback limit. Runs of tool calls fold into one line, edits show as diffs, and a closing `result:`, `needs input:` or `failed:` line gets a card of its own. There are Summary, Normal and Verbose views.
- **The command palette** (`Cmd+K`) jumps to any agent or runs an action.
- **The home screen** shows counts and the agents waiting on you.
- **Skill and tool stats** are there per agent and across all sessions.
- **Saved prompts** are markdown files in a folder you can reuse when you start a new agent.
- **Notifications** tell you when an agent needs you or finishes (macOS only).
- Dark and light themes, plus a System setting that follows the OS.

| | |
|---|---|
| ![Home with counts and waiting agents](screenshots/mission-control.png) | ![Light theme, History tab](screenshots/light-history.png) |
| Home: counts and the agents waiting on you | Light theme, History tab |
| ![Command palette](screenshots/palette.png) | |
| Command palette | |

Every agent, project and transcript in the screenshots comes from demo mode and is made up.

## Keyboard shortcuts

`J`, `K`, `/` and `?` do nothing while a text field, a dialog or the terminal has focus. Press `?` in the app for the same list.

| Keys | Action |
|---|---|
| `Cmd+K` (`Ctrl+K` elsewhere) or `/` | Open the command palette: jump to an agent or run an action |
| `J` / `K` | Select the next / previous agent in the list |
| `Cmd+J` (`Ctrl+J` elsewhere) | Select the next agent that needs you |
| `Cmd+N` (`Ctrl+N` elsewhere) | New agent. Works in text fields and, on a Mac, with the terminal focused |
| `Cmd+Option+1` to `Cmd+Option+4` (`Ctrl+Alt+1` to `4` elsewhere) | Switch tab: Session, History, Changes, Skills (without a Changes tab: 1 to 3) |
| `Cmd+1` to `Cmd+9` | Select the 1st to 9th agent: those that need you first, then the pinned ones |
| `Cmd+B` | Show / hide the folder tree |
| `Cmd+Shift+S` | Show / hide skill usage |
| `Cmd+Shift+P` | Show / hide saved prompts |
| `?` | Show the shortcut sheet |
| `Esc` | Close the top-most dialog or the palette |

While the terminal has focus, `Ctrl` combinations stay with the terminal. So on other systems `Ctrl+K`, `Ctrl+N` and `Ctrl+J` do nothing there, though `Ctrl+Alt+1` to `4` still work. On a Mac, `Cmd+K`, `Cmd+N` and `Cmd+J` work anywhere, and `Cmd+C` is plain Copy.

## More than one Claude account

Dekki shows one Claude account at a time. Each extra account has its own Claude config directory, so its login, agents and history stay apart. The deck does not log in for you.

1. Add the account. This creates the directory and records it in Dekki's state file:

   ```
   node scripts/add-account.mjs Second ~/.claude-second
   ```

2. Log in to it once, in a terminal, in a browser signed in to that account:

   ```
   CLAUDE_CONFIG_DIR=~/.claude-second claude auth login
   ```

3. Reload the deck. Once a second account exists, an account menu appears in the sidebar. With one account, nothing about accounts shows there.

4. Open Check setup for that account. A new account starts empty: no skills, no global settings, and no trusted folders. The check reports each of these and ends with Ready, Ready with notes or Not ready, with one next step per row. It only reads the account's config directory and copies nothing into it.

The home screen always has a small account button at the right end of the shortcut hints, and the command palette has an Accounts action. With one account they show these steps. With two or more they switch accounts, and still offer the steps under a collapsed "Add another account" row in case you want a third. Switching reloads the page. Claude asks you to trust each folder once per account, so the first agent you start in a folder with a new account may need that step.

## Under the hood

Dekki drives the `claude` CLI (`claude agents`, `claude attach`, `claude --bg`, `claude rm`) and does not reimplement Claude Code. There is no database: the only state is one small JSON file, `~/.dekki/state.json`, holding pins, archived agents, custom names and settings. The server uses `node-pty` and `ws`, and the page uses React, Vite and xterm.js.
