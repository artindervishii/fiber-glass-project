# syntax=docker/dockerfile:1.7
# Admin dashboard: the Next.js standalone server (pages plus the BFF that talks to the backend).
#   docker build -t fiberglass-aa-web-admin web-admin
#   docker run -p 3000:3000 -e BACKEND_URL=http://backend:8080 -e APP_ORIGIN=https://admin.example.com fiberglass-aa-web-admin
# Runtime settings (BACKEND_URL, APP_ORIGIN) are read when the server starts; NEXT_PUBLIC_* values are built in.
# Production: run this container only behind the reverse proxy (do not publish port 3000 to the internet). It
# passes the proxy's X-Forwarded-For on to the backend, so set the backend's TRUSTED_PROXIES to the addresses of
# this container and of the reverse proxy; otherwise the backend's per-address limits see only this server.

FROM node:24-alpine AS deps
WORKDIR /app
COPY package.json package-lock.json ./
RUN npm ci --no-audit --no-fund

FROM node:24-alpine AS build
WORKDIR /app
ENV NEXT_TELEMETRY_DISABLED=1
ARG NEXT_PUBLIC_MAP_TILE_URL
ENV NEXT_PUBLIC_MAP_TILE_URL=$NEXT_PUBLIC_MAP_TILE_URL
COPY --from=deps /app/node_modules ./node_modules
COPY . .
RUN npm run build

FROM node:24-alpine AS runtime
WORKDIR /app
ENV NODE_ENV=production \
    NEXT_TELEMETRY_DISABLED=1 \
    PORT=3000 \
    HOSTNAME=0.0.0.0
COPY --from=build --chown=node:node /app/.next/standalone ./
COPY --from=build --chown=node:node /app/.next/static ./.next/static
COPY --from=build --chown=node:node /app/public ./public
USER node
EXPOSE 3000
HEALTHCHECK --interval=30s --timeout=5s --start-period=20s --retries=3 \
  CMD wget -q -O /dev/null http://127.0.0.1:3000/sign-in || exit 1
CMD ["node", "server.js"]
