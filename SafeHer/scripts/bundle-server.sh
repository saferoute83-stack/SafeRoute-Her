#!/bin/sh
# Run from SafeHer with the pinned client and server dependencies installed.
# Keep native bcrypt, Socket.IO's client assets and OSM worker URLs on disk.
set -eu
client/node_modules/.bin/esbuild server/src/index.js --bundle --minify-whitespace --minify-syntax --platform=node --format=esm --target=node22 \
  --external:nodemailer --external:jose --external:bcrypt --external:socket.io '--external:./server/src/osm/*' \
  --banner:js="import { createRequire as makeRequire } from 'node:module';const require=makeRequire(import.meta.url);" \
  --outfile=server/src/release.mjs
