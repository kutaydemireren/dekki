# Dekki

See which of your Claude Code agents is waiting for you, and let the others get on with it.

![Dekki showing a manager agent with its workers, dark theme](docs/screenshots/hero-dark.png)

I built Dekki around one way of working: I tell a manager agent what I want, it hands the pieces to workers that each get their own folder and branch, and I step in only when a decision is mine. Dekki is the window onto that. It is a small app on your own machine that lists every background agent, puts the ones waiting for you first, and lets you read what any of them did or answer it on the spot.

If you already run several agents at once, it gives that some structure. If you have never delegated to agents, it is a gentle way to begin.

## A quick look

Everything sits in one list, grouped by what matters: needs you, working, done today, older. A manager shows its workers as a small bar, so you can see how far the team has got. Open any agent to read its whole history, with long runs of tool calls folded away and edits shown as diffs, or to type into its live terminal without leaving the page.

A setup wizard writes the manager playbook, the delegate scripts and the docs layout into your working folder. It never overwrites a file you already have.

How much checking a change gets depends on what it is. A small script reads the diff: docs need nothing, a removal needs a build, new logic gets tests, and anything sensitive gets the full suite.

And what you cannot take back stays with you. Pushes to protected branches, merges, releases and deletes are yours; workers report back and the manager asks.

| | |
|---|---|
| ![Light theme, History tab](docs/screenshots/light-history.png) | ![Command palette](docs/screenshots/palette.png) |

## Try it

Dekki runs from a source checkout. You need Node 22.12 or newer, and the `claude` CLI on your `PATH` and signed in.

```
git clone https://github.com/kutaydemireren/dekki.git
cd dekki
npm install
npm start
```

Then open http://127.0.0.1:4317. The first start can take a minute while it builds the page. That runs the latest `main`; the [install guide](docs/INSTALL.md) shows how to pin a release and what to do if something misbehaves.

Just curious? Demo mode shows made-up agents, never calls `claude` and leaves `~/.dekki` and `~/.claude` alone:

```
DEKKI_DEMO=1 PORT=4350 npm start
```

On a Mac there is also a native app with a Dock badge and notifications. See [the Mac app](docs/MAC-APP.md).

## Good to know

Dekki is a single-user tool. It listens on `127.0.0.1` only and has no authentication, on purpose: anyone who could reach the port could read your transcripts and type into your agents, so please do not expose it. It never stops or deletes an agent unless you press the button.

I have only run it on macOS. It is not affiliated with or endorsed by Anthropic, and it leans on Claude Code's session files, which are undocumented, so a new Claude Code release can break parts of the History tab. More in [Safety and limits](docs/SAFETY.md).

## Make it yours

The playbook is a baseline, not a finished system. Everyone works differently, so change it: run the wizard again, edit the text, or adjust the tiers and the docs rules ([how](docs/APPROACH.md#how-to-adapt-it)). You can also ask the manager to suggest improvements to its own rules. It proposes, you approve.

The way of working is not tied to Claude Code and you can borrow it for another tool. The app and the setup are.

## Go further

- [How I work with agents](docs/APPROACH.md): the ideas behind the setup, in my own words.
- [Install guide](docs/INSTALL.md): requirements, releases, settings, updating, troubleshooting.
- [Using Dekki](docs/USING.md): the tabs, keyboard shortcuts and extra Claude accounts.
- [The setup wizard](docs/SETUP.md) and [the Mac app](docs/MAC-APP.md).
- [Safety and limits](docs/SAFETY.md), [SECURITY.md](SECURITY.md), [CONTRIBUTING.md](CONTRIBUTING.md).

MIT licence, see [LICENSE](LICENSE).
