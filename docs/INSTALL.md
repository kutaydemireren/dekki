# Install

Dekki runs from a checkout of this repo, so there is nothing to download but the source. A release is a tagged snapshot of `main` (tests and build passed), published on the [Releases page](https://github.com/kutaydemireren/dekki/releases/latest) as source only.

## What you need

- Node 22.12 or newer. `node -v` tells you.
- The `claude` CLI on your `PATH`, and signed in. `claude --version` and `claude auth status` check both.
- A project folder you have trusted: run `claude` in it once, accept the trust prompt, then `/exit`. `claude --bg` refuses untrusted folders, and Dekki shows that error as it is.
- On a Mac, for the Mac app only: the Xcode command line tools. `xcode-select -p` prints a path when they are installed, and `xcode-select --install` installs them.
- Optional: if the manager template finds a writing-checker skill called unslop in your Claude config directory, it uses it. Nothing breaks without it.

Some things work on macOS only: the Mac app, notifications, the Choose folder button, Finder icons in the folder tree, and Show in Finder for saved prompts. I have only run Dekki on macOS. The server, the page and the terminal are plain Node and a browser, so they may work elsewhere, but I have not tried.

## Get the code

To follow `main`, clone and stay on it. To pin a release instead, check out its tag. The newest one is marked Latest on the Releases page, or in `gh release list`.

```
git clone https://github.com/kutaydemireren/dekki.git
cd dekki
git checkout v0.1.0    # use the latest tag; git tag --sort=-v:refname lists them newest first
```

Without git, download the source archive (zip or tar.gz) from a release, unpack it, and open a terminal in the folder that holds `package.json`. Run everything below from that folder.

Then install the dependencies:

```
npm install
```

## Run it in a browser

```
npm start
```

The first start can take a minute: it installs dependencies if they changed and builds the page if `dist/` is missing or older than `web/`. It is ready when the terminal shows the address. Open http://127.0.0.1:4317.

Press `Ctrl+C` in the terminal to stop it, and keep that terminal open while you use the deck. To use another port, set `PORT`. To skip the install and build step, set `DEKKI_AUTO_BUILD=0`.

The Mac app runs the same server, and you can use both: they share the address, and the app attaches to a deck that is already running. Its steps are in [the Mac app](MAC-APP.md).

## The first time you open it

The home screen offers a **Set up** button, which starts the wizard ([The setup wizard](SETUP.md)). Before an agent can start in a project folder, trust that folder once, as described above.

## Try it without agents

Demo mode serves a fixed set of made-up agents, fake transcripts and a static terminal. It never calls `claude` and never reads or writes `~/.dekki` or `~/.claude`.

```
DEKKI_DEMO=1 PORT=4350 npm start
```

Start, stop, delete and upload are switched off. Add `DEKKI_DEMO_ACCOUNTS=2` to show two made-up accounts and the account switcher.

## Settings

All optional, all environment variables.

| Variable | Effect |
|---|---|
| `PORT` | Port to listen on (default 4317) |
| `DEKKI_STATE` | Path of the state file (default `~/.dekki/state.json`) |
| `DEKKI_PROMPTS` | Folder for saved prompts (default `~/.dekki/prompts`, created when you save the first prompt; point it at any folder, for example a notes vault) |
| `DEKKI_NOTIFY=0` | No macOS notification banners |
| `DEKKI_DEMO=1` | Demo mode |
| `DEKKI_AUTO_BUILD=0` | Do not run `npm install` or `npm run build` at start when the checkout is stale |

## Updating

From your checkout, fetch the tags and check out the new one:

```
git fetch --tags
git checkout v0.1.0    # the new tag
```

Then restart the browser deck (`Ctrl+C`, `npm start`) and reload the tab. For the Mac app, quit it with Cmd+Q and open it again; rebuild it with `mac/build.sh` only if `mac/` changed. If you installed from a source archive, download the new archive and repeat the install in the new folder, rebuilding the Mac app there too.

## If something goes wrong

- **Port 4317 is in use** (`EADDRINUSE`). Another deck or another program holds it. Quit that one, or start on another port: `PORT=4318 npm start`.
- **`claude` is not signed in.** `claude auth status` shows it. Sign in with `claude auth login` and try again.
- **"Workspace not trusted".** Run `claude` in that folder once, accept the trust prompt, and try again. Dekki never bypasses this.
- **Node is too old.** `package.json` asks for 22.12 or newer. Check `node -v` and upgrade.
- **`posix_spawnp failed` in the Session tab.** The helper that node-pty uses is not executable. In the checkout, run `chmod +x node_modules/node-pty/prebuilds/*/spawn-helper`. The install normally does this.
