// Where the game server lives. Production uses the tunnelled hostname; anything else (localhost,
// LAN, Tailscale) talks to the backend's dev port on the same host.
window.WC_CONFIG = {
  wsUrl: /(^|\.)mystic77\.xyz$/.test(location.hostname)
    ? 'wss://whitecastle-ws.mystic77.xyz/ws'
    : `ws://${location.hostname}:4480/ws`,
};
