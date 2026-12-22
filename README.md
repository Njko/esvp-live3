# ESVP Live & Mood Swing

Two anonymous votes for workshops and retrospectives, in French and English:

- **ESVP Live**: at the start of a workshop, each participant says whether they feel like an Explorer, a Shopper, a Vacationer or a Prisoner.
- **Mood Swing**: during the workshop, each participant rates their mood from 1 to 10, and the facilitator watches it change.

## Two ways to use it

| | Nothing to install (peer-to-peer) | On your own server |
| --- | --- | --- |
| Best for | A demo or a small workshop | A large group or a convention |
| Participants | 40 at most | No set limit |
| Where votes go | The facilitator's browser | The server's memory, until it restarts |
| Facilitator's page | Must stay open during the whole workshop | Can go to sleep, votes still arrive |
| Network | Direct link between devices, sometimes blocked by a company firewall | Ordinary website |

Both modes share the same site (`site/`). The page reads its mode from the `esvp-mode` meta tag: `p2p` in the static files, `serveur` when an instance serves it.

In both modes, only the facilitator sees the results, as totals. Participants are told when their vote was counted. A session can only be run from the browser where it was created.

**Migration status:** ESVP Live works in both modes. Mood Swing currently works in server mode only, with its original screen.

## Run your own server

You need Node.js 20 or later.

```bash
npm install
npm start    # http://localhost:8080
```

Set `HTTP_PORT` and `HTTPS_PORT` to change the ports. HTTPS starts on port 8443 when `ssl/private-key.pem` and `ssl/certificate.pem` exist; `npm run generate-self-signed-cert` creates a self-signed pair.

See [RASPBERRY_PI_DEPLOYMENT.md](RASPBERRY_PI_DEPLOYMENT.md) for a complete Raspberry Pi installation. Sessions are kept in memory only: restarting the server erases them.

The API documentation is served at `/api-docs`. Creating an ESVP Live session returns a `facilitatorKey`: send it in the `X-Facilitator-Key` header to read the results or delete the session.

## Development

```bash
npm test        # automated tests
npm run site    # static site only, in peer-to-peer mode: http://localhost:8000
```

`main` is published to GitHub Pages by `.github/workflows/site.yml` once the tests pass. Working notes for contributors and coding agents are in [AGENTS.md](AGENTS.md) (in French).
