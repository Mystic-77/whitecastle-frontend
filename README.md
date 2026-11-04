# whitecastle-frontend

Static client for an unofficial, non-commercial online version of **The White Castle** (+ *Matcha*), for playing with friends. Live at https://whitecastle.mystic77.xyz. Game server: `whitecastle-backend` repo.

## Credits

*The White Castle* and its *Matcha* expansion were designed by **Sheila Santos** and **Israel Cendrero** (Shei S. & Isra C.), illustrated by **Joan Guardiel**, and published by **Devir**. All rules and concepts belong to them; please buy the game. This project uses only original, procedurally drawn placeholder artwork and is not affiliated with or endorsed by the designers or publisher. The credits are also shown in the page footer.

## Stack

Plain HTML/CSS/JS, no build step. The client renders whatever state the server sends over a WebSocket; all rules live in the backend.

- `index.html`, `style.css` - page + theme
- `art.js` - original SVG art (icons, dice, meeples, banner), generated in code
- `config.js` - WebSocket URL (`wss://whitecastle-ws.mystic77.xyz/ws` on mystic77.xyz, otherwise `ws://<host>:4480/ws`)
- `app.js` - lobby (incl. Matcha toggle), board, player panels, prompts, game log, chat

## Layout

Responsive: on phones (<760px) one pane at a time with a bottom tab bar (Board / Players / Log / Chat, with unread badges); on tablets (760-1199px) the board plus a side column that the tabs switch between players/log/chat; on desktop (>=1200px) board, players and log+chat are all visible. Every icon has a hover tooltip naming it. Dice on a space are drawn stacked (oldest at the bottom, ringed in the owner's colour) with the value the next die is compared against.

## Local dev

Run the backend (`PORT=4480 npm start` in `whitecastle-backend`), then serve this folder with any static server, e.g. `python3 -m http.server 8099`.

## Deploy (RPi5)

```bash
sudo mkdir -p /srv/whitecastle-frontend && sudo cp -r index.html style.css art.js config.js app.js /srv/whitecastle-frontend/
```

Append to `/etc/caddy/Caddyfile` then `sudo systemctl reload caddy`:

```
:8083 {
	root * /srv/whitecastle-frontend
	file_server
	encode gzip
}
```

Tunnel ingress: `whitecastle.mystic77.xyz` -> `http://localhost:8083`, then `cloudflared tunnel route dns staticvoid whitecastle.mystic77.xyz`.
