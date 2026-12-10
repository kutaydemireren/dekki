# Security

## Reporting a vulnerability

Please report it privately through GitHub security advisories: open the repository's **Security** tab and choose **Report a vulnerability**. Please do not open a public issue. This is a personal project, so I cannot promise a response time, but I will answer as soon as I can.

## What Dekki protects, and what it does not

Dekki is a single-user tool for your own machine, and it has no authentication, on purpose. Its safety comes from staying local:

- It listens on `127.0.0.1` only. Please never bind it to another interface or put it behind a proxy or tunnel: anyone who can reach the port can read your agents' transcripts and type into your agents.
- Every HTTP request and WebSocket upgrade must carry a `Host` of `127.0.0.1:<port>` or `localhost:<port>`. A request with an `Origin` header must come from those same two origins, and state-changing requests and WebSocket upgrades without an `Origin` are refused. An `/api` GET without an `Origin` is accepted only when the browser says `Sec-Fetch-Site: same-origin`, which a web page cannot forge. Together these keep other websites in your browser, DNS-rebinding pages included, away from the API. So a plain `curl http://127.0.0.1:4317/api/agents` gets `403`; add `-H 'Origin: http://127.0.0.1:4317'` to try it by hand.
- Other programs start through `execFile` with argument arrays, never a shell string built from input. Values that reach a command line (ports, 8-hex agent ids, account ids) are validated first.
- Paths from the browser are validated. The saved-prompts folder refuses anything that resolves outside it, uploads are written with mode 0600, and deleting a saved prompt moves it to a `.trash` folder.
- The deck never stops, removes or restarts an agent on its own. Those are buttons you press.

## What I would like to hear about

Bypasses of the Host and Origin checks, path traversal out of the prompts folder, uploads or file access outside the intended folders, command injection through any input, and any way for a web page to make the deck act without you.

Out of scope: an attacker who already runs code as your user or can reach `127.0.0.1` from your machine, the missing authentication itself, running the deck on a non-loopback address, and problems in Claude Code, the `claude` CLI or your browser.

## Dependencies

The page is built with Vite 8 and `@vitejs/plugin-react` 6, which need Node 22.12 or newer. Dependabot opens update pull requests weekly.
