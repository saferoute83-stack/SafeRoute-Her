# SafeHer Route — production image.
# Single service: the Node/Express server serves the built React app AND the API.
# Stage 1 builds the React client; stage 2 runs the server with that build.

# ---- Stage 1: build the React client (client/dist) --------------------------
FROM node:22-alpine AS client
WORKDIR /app/client
# Install client deps (incl. dev deps: Vite + TypeScript are needed to build).
COPY client/package*.json ./
RUN npm ci
COPY client/ ./
# Same-origin web build (no VITE_API_BASE/VITE_SOCKET_URL needed — the server
# serves this bundle, so relative "/api" and same-origin sockets are correct).
RUN npm run build

# ---- Stage 2: runtime (server + built client) -------------------------------
# Node 22+ is required: @supabase/supabase-js needs a global WebSocket at client
# creation, which Node 20 lacks (startup falls back to in-memory otherwise).
FROM node:22-alpine
WORKDIR /app

# Server production dependencies only.
COPY server/package*.json ./server/
WORKDIR /app/server
RUN npm ci --omit=dev
# Compile public runtime dependencies once in the image. No server start,
# database access, deployment credentials or user data at build time.
ENV NODE_COMPILE_CACHE=/app/node-compile-cache
RUN node --input-type=module -e "import {readFileSync} from 'node:fs'; \
    const deps=Object.keys(JSON.parse(readFileSync('package.json')).dependencies); \
    await Promise.all(deps.map(name => import(name)))"

# App source + the built client. The server resolves ../../client/dist relative
# to server/src, i.e. /app/client/dist, and serves it with an SPA fallback.
WORKDIR /app
COPY server/ ./server/
RUN node server/src/osm/prepare.js
ENV PREPARED_MAPS=1
COPY --from=client /app/client/dist ./client/dist

ENV NODE_ENV=production
ENV PORT=5000
EXPOSE 5000

# PORT is provided by the host (Render sets it); the server reads process.env.PORT.
CMD ["node", "server/src/index.js"]
