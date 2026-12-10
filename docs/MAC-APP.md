# The Mac app

A small native shell around the same page. It is a window with one web view on `http://127.0.0.1:4317`, and you build it yourself from the checkout.

## Build and open

Finish the steps in [Install](INSTALL.md) first, then, from the checkout:

1. Build it with `mac/build.sh`. The result is `mac/build/Dekki.app`, ad-hoc signed and gitignored.
2. Open it with `open "mac/build/Dekki.app"`.
3. If you like, drag `Dekki.app` to `/Applications`.

The app runs the server from the folder you built it in, wherever the app itself lives. Please do not delete or move that folder. If you do, rebuild the app from the new place.

The first start can take a minute or two while dependencies and the page refresh. The window shows a starting message meanwhile.

## What it does

If a deck is already running on that address, the app attaches to it and leaves it running when you quit. Otherwise it starts `node server/start.js` from the checkout and stops it on quit. On top of the page it adds:

- a Dock badge and a menu-bar item with the number of agents that need you
- native notifications that open the agent when you click them
- start at login (approve it in System Settings if macOS asks)
- closing the window hides it, so the server and notifications keep running

## Refreshing and restarting

Quit with Cmd+Q and open it again. Closing the window only hides it, and an app attached to a deck that is already running refreshes nothing, so quit that deck first. A server the app started exits within a few seconds if the app is force-quit or crashes, so reopening starts a fresh one.

One honest note: the window uses a transparent title bar, and I have not checked that part in a real window yet.
