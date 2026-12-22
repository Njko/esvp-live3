# Install your own server

This guide installs ESVP Live & Mood Swing on a Raspberry Pi. It also works on any Debian or Ubuntu machine.

You only need it for the server mode, meant for large groups. For a demo or a small workshop, use <https://njko.github.io/esvp-live3/>: there is nothing to install.

You need:

- a machine with a 64-bit system and a terminal, for example Raspberry Pi OS 64-bit;
- for participants outside your network, a domain name and access to your router's settings.

Run every command as your usual user, not as root.

## 1. Install the application

```bash
sudo apt update
sudo apt install -y git curl
curl -fsSL https://deb.nodesource.com/setup_24.x | sudo -E bash -
sudo apt install -y nodejs

cd ~
git clone https://github.com/Njko/esvp-live3.git
cd esvp-live3
npm ci --omit=dev
```

Node.js 20 is the oldest version that works. Version 24 receives security fixes until April 2028.

## 2. Start it with the machine

This creates a service that starts at boot and restarts after a crash:

```bash
sudo tee /etc/systemd/system/esvp-live.service > /dev/null <<EOF
[Unit]
Description=ESVP Live & Mood Swing
After=network.target

[Service]
User=$USER
WorkingDirectory=$HOME/esvp-live3
ExecStart=$(command -v node) server.js
Environment=NODE_ENV=production
Environment=HTTP_PORT=8080
Restart=always

[Install]
WantedBy=multi-user.target
EOF

sudo systemctl daemon-reload
sudo systemctl enable --now esvp-live
```

## 3. Try it on your network

Find the address of the machine:

```bash
hostname -I
```

On another device of the same network, open `http://<that address>:8080`. In the table on the home page, "You are here" is in the "On your own server" column.

Create a session and join it with a phone. **Always open the site at an address the participants can reach**, because the QR code and the link use the address in your browser. With `localhost`, phones cannot join.

If everyone is on this network, you can stop here. Two small features need HTTPS: the "Copy link" button (the link is shown instead, for you to copy) and keeping the facilitator's screen on.

## 4. Open it to the Internet

Do not expose port 8080. Put [Caddy](https://caddyserver.com/) in front of the application: it gets the HTTPS certificate and renews it by itself.

1. Point your domain name, for example `esvp.example.org`, to your public IP address. If that address changes, use a dynamic DNS service.
2. On your router, forward TCP ports 80 and 443 to the machine. Do not forward 8080.
3. Install Caddy:

   ```bash
   sudo apt install -y caddy
   ```

4. Replace the whole content of `/etc/caddy/Caddyfile` with these lines, using your own domain name:

   ```
   esvp.example.org {
       reverse_proxy localhost:8080
   }
   ```

5. Apply the change:

   ```bash
   sudo systemctl reload caddy
   ```

Open `https://esvp.example.org` on a phone using mobile data, and create the session from that same address.

## Update

Updating restarts the server, and **a restart erases every session**. Do it when no workshop is running, after exporting the results you want to keep.

```bash
cd ~/esvp-live3
git pull
npm ci --omit=dev
sudo systemctl restart esvp-live
```

Do this from time to time, along with `sudo apt update && sudo apt upgrade`, to receive security fixes.

## When something goes wrong

| Problem | What to check |
| --- | --- |
| The site does not open on your network | `systemctl status esvp-live`, then `journalctl -u esvp-live -n 50` |
| It opens on your network but not from outside | The domain name points to your public address, and ports 80 and 443 are forwarded. Some providers do not allow incoming connections. |
| Caddy has no certificate | `journalctl -u caddy -n 50`. Port 80 must be reachable from outside. |
| Phones cannot join | The facilitator must not use `localhost`. See step 3. |
| "This session is not on this device" | The facilitator changed browser or device, or erased the browser's data. A session cannot be moved. |
| The session has disappeared | The server restarted. Sessions are only kept in memory. |
| Port 8080 is already used | Change `HTTP_PORT` in the service file and the port in the Caddyfile, then run `sudo systemctl daemon-reload`, restart `esvp-live` and reload `caddy`. |

## Remove it

```bash
sudo systemctl disable --now esvp-live
sudo rm /etc/systemd/system/esvp-live.service
rm -rf ~/esvp-live3
```
