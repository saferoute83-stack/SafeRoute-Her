#!/bin/sh
# Run from SafeHer with the pinned client and server dependencies installed.
# Bundle the Socket.IO implementation. The tracker still uses its installed
# client files. Only the two Socket.IO asset paths reference CommonJS __dirname.
set -eu
client/node_modules/.bin/esbuild server/src/index.js --bundle --minify --platform=node --format=esm --target=node22 \
  --external:nodemailer --external:jose --external:bcrypt --define:__dirname=socketIoDist '--external:./server/src/osm/*' \
  --banner:js="import { createRequire as makeRequire } from 'node:module';const require=makeRequire(import.meta.url);const socketIoDist=require('node:path').dirname(require.resolve('socket.io'));" \
  --outfile=server/src/release.mjs
