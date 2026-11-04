#!/usr/bin/env bash
# Copy the client to /srv/whitecastle-frontend, stamping the git hash into asset URLs so Cloudflare's
# edge cache (4h for js/css) can't serve a stale client after a deploy.
set -euo pipefail
cd "$(dirname "$0")"
DEST=/srv/whitecastle-frontend
V=$(git rev-parse --short HEAD)$(git diff --quiet || echo -dirty)
mkdir -p "$DEST"
cp style.css art.js config.js app.js "$DEST/"
sed "s/?v=dev/?v=$V/g" index.html > "$DEST/index.html"
echo "deployed $V to $DEST"
