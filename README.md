# Dekki

If you already run several Claude Code agents at once, Dekki gives that a structure: one manager agent that you talk to, isolated workers that do the work, and one place that shows which of them need you. If you have never delegated to agents, it is a way to start that way.

![Dekki showing a manager agent with its workers, dark theme](docs/screenshots/hero-dark.png)

I built it around one way of working: I tell a manager what I want, and I step in only where a decision is mine. This is the short version. The longer one, with the setup behind it, is in [docs/APPROACH.md](docs/APPROACH.md).

## The approach

- **Goals, not folders.** You say what you want. The manager works out which projects are involved and states its plan before it starts.
- **One manager, isolated workers.** The manager delegates and does not edit code. Each worker runs in its own project folder, in its own git worktree and branch.
- **Evidence sized to the change.** A small script reads the diff and sets how much checking it needs: nothing for docs, a build and lint for a removal, scoped tests for new logic, the full suite for anything sensitive.
- **Every change leaves a trace.** Short docs outside the repo say what is true now, why, and what happened, so the next agent can pick up where the last one stopped.
- **A person decides what is irreversible.** Pushes to protected branches, merges, releases and deletes stay with you. Workers report back with `result:`, `needs input:` or `failed:`, and the manager asks you.

## What you get

- **A setup wizard** that writes a manager playbook, delegate scripts, deny rules for risky git commands, the change-size tiers and the docs layout into your working folder. It never overwrites a file you already have.
- **A local app** that watches your Claude Code agents. It groups them by what matters (needs you, working, done, older), shows each manager's workers as a bar, and lets you read any agent's full history or answer it in its live terminal.

Dekki runs on your machine and drives the `claude` CLI; it does not reimplement Claude Code. It is a single-user tool: it listens on `127.0.0.1` only and has no authentication (see [Safety and notes](#safety-and-notes)).

## Install

Dekki is installed from source: a release is a tagged snapshot of this repo, not a downloadable app. Use it as a Mac app or in a browser; both run the same server from your checkout. These steps take you from the latest release to a running deck.

### 1. Common steps

1. **Check the requirements.**

   ```
   node -v            # v22.12 or newer
   claude --version   # the Claude Code CLI is on your PATH
   claude auth status # you are signed in
   ```

   Only the Mac app also needs the Xcode command line tools: `xcode-select -p` prints a path when they are installed, and `xcode-select --install` installs them. Details under [Requirements](#requirements).

2. **Get the code at the latest release.** Pick one way.

   - With git. Find the newest tag on the [Releases page](https://github.com/kutaydemireren/dekki/releases/latest), or with `gh release list` (the one marked Latest). Then:

     ```
     git clone https://github.com/kutaydemireren/dekki.git
     cd dekki
     git checkout v0.1.0    # use the latest tag; git tag --sort=-v:refname lists them newest first
     ```

   - Or without git: download the source archive (zip or tar.gz) from the release, unpack it, and open a terminal inside the unpacked folder (the one that holds `package.json`).

   Run every command below from that folder.

3. **Install dependencies.**

   ```
   npm install
   ```

### 2. Run it

Pick one. You can use both: they share the same server address, so the Mac app attaches to a running browser deck (see [The Mac app](#the-mac-app)).

**a) Mac app.** It is built from source on your Mac and runs the server from the folder you built it in, so do not delete or move that folder; if you do, rebuild the app from the new place.

1. Build it: `mac/build.sh`. The result is `mac/build/Dekki.app` (ad-hoc signed, gitignored).
2. Open it: `open "mac/build/Dekki.app"`.
3. Optional: drag `Dekki.app` to `/Applications`. It still runs this folder's server, so the folder must stay.

The first start can take a minute or two while dependencies and the page refresh; the window shows a starting message.

**b) Browser.**

1. Start it: `npm start`. The first start can take a minute: it installs dependencies when they changed and builds the page when `dist/` is missing or older than `web/`. It is ready when the terminal shows the address. Set `PORT` to use another port. Set `DEKKI_AUTO_BUILD=0` to skip the install and build step.
2. Open http://127.0.0.1:4317.
3. To stop the deck, press `Ctrl+C` in the terminal. Keep the terminal open while you use it.

### 3. First open

Either way, the home screen offers a **Set up** button: it starts the wizard described in [Set up your manager](#set-up-your-manager). Before an agent can start in a project folder, trust that folder once: run `claude` in it, accept the trust prompt, then `/exit`. `claude --bg` refuses untrusted folders and Dekki shows that error as it is.

### Try it without any agents

Demo mode serves a fixed set of made-up agents, fake transcripts and a static terminal. It never calls `claude` and never reads or writes `~/.dekki` or `~/.claude`.

```
DEKKI_DEMO=1 PORT=4350 npm start
```

Start, stop, delete and upload are switched off in demo mode. Add `DEKKI_DEMO_ACCOUNTS=2` to show two made-up accounts and the account switcher.

## The Mac app

A small native shell around the same page. The steps to build and open it are in [Install](#install).

The app is a window with one web view on `http://127.0.0.1:4317`. If a deck is already running there it attaches to it and leaves it running when you quit. Otherwise it starts `node server/start.js` from the checkout and stops it on quit. It adds:

- a Dock badge and a menu-bar item with the number of agents that need you
- native notifications that open the agent when you click them
- start at login (approve it in System Settings if macOS asks)
- closing the window hides it, so the server and notifications keep running

To refresh or restart, quit the app (Cmd+Q) and open it again: closing the window only hides it, and when the app attaches to a deck that is already running, nothing is refreshed, so quit that deck first. A server the app started exits within a few seconds if the app is force-quit or crashes, so reopening starts a fresh one.

The window uses a transparent title bar. That part has not been checked in a real window yet.

## Set up your manager

The first time you open Dekki, the home screen offers a **Set up** button (it is also in the command palette). A four-step wizard asks for your working folder (the folder that holds your projects), a docs folder (no default, you choose), a few preferences (reply style, autonomy, git habits, language) and what must stay safe. It writes a manager playbook and delegate scripts into the working folder. It never overwrites a file and never edits an existing `CLAUDE.md` unless you tick the box for it. It ends with a health check and tells you which folders to trust once. What each file is for: [docs/APPROACH.md](docs/APPROACH.md).

![The first screen of the setup wizard, dark theme](docs/screenshots/setup-wizard.png)

## What the app does

- **Agent list** grouped by what matters: needs you, working, done today, older. Each row has a status glyph, project and branch, and the question an agent is waiting on. Manager agents show a bar of their workers. A Status | Project switch regroups the list by project.
- **Session tab**: the real Claude Code terminal for the selected agent (it attaches with `claude attach`), so you can answer an agent without leaving the page.
- **History tab**: the full transcript read from Claude's session files, with no terminal scrollback limit. Consecutive tool calls fold into one line, edits show as diffs, and a closing `result:`, `needs input:` or `failed:` line gets its own card. Summary, Normal and Verbose views.
- **Command palette** (`Cmd+K`) to jump to any agent or run an action, plus keyboard navigation.
- **Mission-control home** with counts and the agents waiting on you.
- **Skill and tool stats** per agent and across all sessions.
- **Saved prompts**: markdown files in a folder, usable when you start a new agent.
- **Several Claude accounts**, each with its own config directory and working folder.
- **Notifications** when an agent needs you or finishes (macOS only, see below).
- Dark and light themes, with a System setting that follows the OS.

How it is built:

- It drives the `claude` CLI (`claude agents`, `claude attach`, `claude --bg`, `claude rm`). It does not reimplement Claude Code.
- It binds to `127.0.0.1` only and checks the Host and Origin headers on every request and WebSocket, so other websites in your browser cannot reach it.
- No database. The only state is one small JSON file (`~/.dekki/state.json`) holding pins, archived agents, custom names and settings.
- Few dependencies: `node-pty` and `ws` on the server; React, Vite and xterm.js for the page.

## Make it yours

The playbook is a solid baseline, not a finished system. Everyone works differently, so change it: re-run the wizard, edit the playbook text, or adjust the tiers and the docs rules ([how](docs/APPROACH.md#how-to-adapt-it)). You can also ask the manager to propose improvements to its own rules. It suggests, you approve.

Dekki works with Claude Code only. The way of working is not tied to it and you can borrow it for another tool, but the app and the setup are not portable.

## Multiple Claude accounts

Dekki shows one Claude account at a time. Each extra account has its own Claude config directory, so its login, agents and history stay separate. The deck does not log in for you.

1. Add the account (this creates the directory and records it in Dekki's state file):

   ```
   node scripts/add-account.mjs Second ~/.claude-second
   ```

2. Log in to it once, in a terminal, in a browser signed in to that account:

   ```
   CLAUDE_CONFIG_DIR=~/.claude-second claude auth login
   ```

3. Reload the deck. Once a second account exists, an account menu appears in the sidebar. With one account, nothing about accounts shows in the sidebar.

The home screen always has a small account button at the right end of the shortcut hints, and the command palette has an Accounts action. With one account they show these steps; with two or more they switch accounts and still offer the steps under a collapsed "Add another account" row, in case you want a third. Switching reloads the page. Claude asks you to trust each folder once per account, so the first agent you start in a folder with a new account may need that step.

## Requirements

- Node 22.12 or newer.
- The `claude` CLI on your `PATH`, signed in, with at least one workspace you have trusted by running `claude` in it once. `claude --bg` refuses untrusted workspaces and Dekki shows that error as it is.
- Optional: the manager template uses a writing-checker skill called unslop when it is installed in your Claude config directory; nothing breaks without it.
- macOS for the Mac app and for these features: notifications, the Choose folder button, Finder icons in the folder tree, and Show in Finder for saved prompts. I have only run Dekki on macOS. The server, the page and the terminal are plain Node and a browser and may work elsewhere, but that is untested.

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

While the terminal has focus, `Ctrl` combinations stay with the terminal, so `Ctrl+K`, `Ctrl+N` and `Ctrl+J` do nothing there on other systems (`Ctrl+Alt+1` to `4` still work). `Cmd+K`, `Cmd+N` and `Cmd+J` work anywhere on a Mac. `Cmd+C` is plain Copy.

## Screenshots

| | |
|---|---|
| ![Light theme](docs/screenshots/light-history.png) | ![Command palette](docs/screenshots/palette.png) |
| Light theme, History tab | Command palette |
| ![Home with counts and waiting agents](docs/screenshots/mission-control.png) | |
| Home: counts and the agents waiting on you | |

All agents, projects and transcripts in the screenshots come from demo mode and are made up.

## Updating

To move to a newer release, from your checkout:

```
git fetch --tags
git checkout v0.1.0    # the new tag
```

Then restart the browser deck (`Ctrl+C`, `npm start`) and reload the tab. For the Mac app, quit it (Cmd+Q) and open it again; rebuild it with `mac/build.sh` only if `mac/` changed. If you installed from a source archive, download the new archive instead and repeat the install in the new folder (rebuild the Mac app there too).

## If something goes wrong

- **Port 4317 is in use** (`EADDRINUSE`): another deck, or another program, holds it. Quit that one, or start on another port: `PORT=4318 npm start`.
- **`claude` is not signed in:** `claude auth status` shows it. Sign in with `claude auth login`, then retry.
- **"Workspace not trusted":** run `claude` in that folder once, accept the trust prompt, then try again. Dekki never bypasses this.
- **Node is too old:** `package.json` requires Node 22.12 or newer. Check `node -v` and upgrade.
- **`posix_spawnp failed` in the Session tab:** node-pty's helper is not executable. Run `chmod +x node_modules/node-pty/prebuilds/*/spawn-helper` in the checkout (the install normally does this).

## Releases

A release is a tested snapshot of `main` (tests and build passed), published on the GitHub Releases page as source only. To use one, follow [Install](#install) and [Updating](#updating).

The owner cuts a release by hand. The workflow releases the commit the run started on, which is the branch or tag you pick in "Use workflow from" (`main` for a normal release). The tag is `v` plus the `version` in `package.json` at that commit, so there is nothing to type when you run it. The run prints the branch or tag and the commit, and warns if it did not start from `main`. It stops before creating anything if that version is not plain `x.y.z`, if `package-lock.json` holds a different version, or if the tag already exists.

### Cutting a release

1. Branch from `main` and run `npm version X.Y.Z --no-git-tag-version`. This changes `package.json` and `package-lock.json` and makes no commit or tag. Check that the diff is only the version lines: npm may also strip `libc` lines from the lockfile, and if it does, restore them.
2. Open a pull request named "Bump version to X.Y.Z" and merge it.
3. Go to Actions > Release > Run workflow, pick `main` in "Use workflow from", and tick `dry_run` first. The run prints the tag it would create, the commit and a preview of the notes. Run it again with `dry_run` unticked to create the tag and the release. From a terminal: `gh workflow run release.yml --ref main -f dry_run=true`, then the same without `-f dry_run=true`.

A first release needs no bump when `package.json` already holds the version you want. To release an older commit, create a branch or tag at that commit and pick it in "Use workflow from".

## Safety and notes

- **No authentication.** Anyone who can reach the port can read your transcripts and type into your agents. That is why it only listens on `127.0.0.1`. Do not put it behind a proxy or bind it to another interface.
- Dekki does not stop, delete or restart an agent on its own. Stop and Delete are buttons you press. Delete always asks first, and Stop asks when the agent looks busy. Agents that were not started from the deck go in an Other agents group and are not mixed into your list.
- Delete calls `claude rm`, which removes a clean worktree and keeps the branch. If the worktree has uncommitted changes, you get a warning, and discarding them needs an explicit checkbox. The deck never removes a worktree by any other route.
- Demo mode and the tests use throwaway state. They never touch real agents.
- Transcript parsing lives in one module (`server/transcript.js`). Claude's session file format is not documented and can change, so unknown record types are ignored.

## Development

```
npm run dev      # rebuild the page on change and restart the server
npm test         # node --test
```

Two test files use fixed ports (4398 and 4399) and fail with `EADDRINUSE` if something else holds them.

Environment variables:

| Variable | Effect |
|---|---|
| `PORT` | Port to listen on (default 4317) |
| `DEKKI_STATE` | Path of the state file (default `~/.dekki/state.json`) |
| `DEKKI_PROMPTS` | Folder for saved prompts (default `~/.dekki/prompts`, created when you save the first prompt; point it at any folder, for example a notes vault) |
| `DEKKI_NOTIFY=0` | No macOS notification banners |
| `DEKKI_DEMO=1` | Demo mode |
| `DEKKI_AUTO_BUILD=0` | Do not run `npm install` or `npm run build` at start when the checkout is stale |

See [CONTRIBUTING.md](CONTRIBUTING.md) for setup, tests and the safety rules for tests, and [scripts/README.md](scripts/README.md) for the helper scripts.

## Status and notes

- Dekki is not affiliated with or endorsed by Anthropic. "Claude" and "Claude Code" are trademarks of Anthropic.
- It relies on the `claude` CLI and on the session-file (JSONL) format Claude Code writes, which is undocumented and can change. Unknown record types are ignored, but a new Claude Code version can still break parts of the History tab.
- Tested on macOS only.
- There is no authentication, by design: it is a single-user tool that listens on `127.0.0.1` only. See [SECURITY.md](SECURITY.md) for the threat model and how to report a vulnerability.

## Licence

MIT. See [LICENSE](LICENSE).
