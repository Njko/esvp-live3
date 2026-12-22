# ESVP Live & Mood Swing

Two anonymous votes for workshops and retrospectives, in French and English:

- **ESVP Live**: at the start of a workshop, each participant says whether they feel like an Explorer, a Shopper, a Vacationer or a Prisoner.
- **Mood Swing**: during the workshop, each participant rates their mood from 1 to 10, and the facilitator watches it change.

**Try it now: <https://njko.github.io/esvp-live3/>**. There is nothing to install and no account to create.

## Choose your mode

- **Up to 40 people:** use the site above. Devices talk directly to each other.
- **More people, or a network that blocks direct links:** run [your own server](#run-your-own-server).

| | Nothing to install (peer-to-peer) | On your own server |
| --- | --- | --- |
| Best for | A demo or a small workshop | A large group or a convention |
| Participants | 40 at most | No set limit |
| Where votes go | The facilitator's browser | The server's memory, until it restarts |
| Facilitator's page | Must stay open during the whole workshop | Can go to sleep, votes still arrive |
| Network | Direct link between devices, sometimes blocked by a company firewall | Ordinary website |

A session belongs to one mode: a code created on the public site does not work on your server, and the other way round.

Peer-to-peer has been tested with 40 simulated participants, and the server with 500. Tests with real phones on Wi-Fi and mobile data, and with a real group, are still to be done. Try it on your own network before a workshop.

## Run a workshop

1. Open the site and choose ESVP Live or Mood Swing.
2. Name the session and create it. Show the QR code or the six-character code to the participants.
3. Participants vote on their phones, and can change their vote at any time. Each one is told when their vote was counted.
4. Watch the results. You can hide them while people vote.
5. Export the results as CSV, then delete the session.

Good to know:

- Votes are anonymous. No name is asked, and only the facilitator sees the results, as totals. In a small group, a total that changes can still reveal who has just voted.
- Run the session from one browser, on one device. It cannot be moved to another. Avoid private browsing, which erases the session when you close it.
- Votes sent while the connection is down arrive when it comes back, as long as the participant keeps the page open.
- Mood Swing keeps every vote change. Its CSV adds one reading per minute, up to one hour after the last vote.

## Run your own server

[The installation guide](RASPBERRY_PI_DEPLOYMENT.md) covers a Raspberry Pi or any Debian or Ubuntu machine, from the first command to a public HTTPS address.

To try the server mode on your computer, with Node.js 20 or later:

```bash
git clone https://github.com/Njko/esvp-live3.git
cd esvp-live3
npm ci
npm start    # http://localhost:8080
```

Sessions are kept in memory only: restarting the server erases them.

| Setting | Effect |
| --- | --- |
| `HTTP_PORT` | HTTP port, 8080 by default |
| `HTTPS_PORT` | HTTPS port, 8443 by default. Only used when `ssl/private-key.pem` and `ssl/certificate.pem` exist. |

`npm run generate-self-signed-cert` creates a certificate for tests. Browsers show a warning with it. For a public address, follow the guide instead.

The API documentation is served at `/api-docs`. Creating a session returns a `facilitatorKey`: send it in the `X-Facilitator-Key` header to read the results or delete the session.

## Development

```bash
npm test        # automated tests
npm run site    # static site only, in peer-to-peer mode: http://localhost:8000
```

Both modes share the same site (`site/`). The page reads its mode from the `esvp-mode` meta tag: `p2p` in the static files, `serveur` when an instance serves it.

`main` is published to GitHub Pages by `.github/workflows/site.yml` once the tests pass. Working notes for contributors and coding agents are in [AGENTS.md](AGENTS.md) (in French).
