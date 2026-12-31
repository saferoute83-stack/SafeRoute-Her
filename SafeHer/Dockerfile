# SafeHer Route — production image.
# Single service: the Node/Express server serves the built React app AND the API.
# Build both entry points before assembling the runtime image.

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
COPY scripts/pack-web.mjs /app/scripts/pack-web.mjs
RUN node /app/scripts/pack-web.mjs

# Install the exact production dependency tree on the runtime platform.
FROM node:22-alpine AS production-deps
WORKDIR /app/server
COPY server/package*.json ./
RUN npm ci --omit=dev

# Reduce the file reads and module initialization needed after an idle wake.
# Reuse Vite's locked build tool. No build tools enter the runtime image.
FROM client AS server-build
WORKDIR /app
COPY --from=production-deps /app/server/ ./server/
COPY server/src/ ./server/src/
COPY scripts/bundle-server.sh ./scripts/
RUN sh scripts/bundle-server.sh

FROM production-deps AS runtime
WORKDIR /app
COPY server/ ./server/
COPY --from=server-build /app/server/src/release.mjs ./server/src/release.mjs
RUN node server/src/osm/prepare.js
ENV PREPARED_MAPS=1
COPY --from=client /app/client/dist ./client/dist
COPY --from=client /app/client/web-pack.json ./client/web-pack.json
ENV PRECOMPRESSED_WEB=1

ENV NODE_ENV=production
ENV PORT=5000
EXPOSE 5000

# PORT is provided by the host (Render sets it); the server reads process.env.PORT.
CMD ["node", "server/src/release.mjs"]
