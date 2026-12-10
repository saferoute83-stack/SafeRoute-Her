# SafeHer Route - Dockerfile
FROM node:20-alpine

WORKDIR /app

# Copy package descriptors
COPY package*.json ./
COPY server/package*.json ./server/

# Install dependencies inside server directory
WORKDIR /app/server
RUN npm install --omit=dev

# Return to root workdir
WORKDIR /app

# Copy app source and static files
COPY server/ ./server/
COPY index.html ./
COPY js/ ./js/
COPY css/ ./css/

# Default environment variables
ENV NODE_ENV=production
ENV PORT=5000

EXPOSE 5000

CMD ["node", "server/src/index.js"]
