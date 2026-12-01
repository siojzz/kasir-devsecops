
# Stage 1: Install production dependencies
FROM node:22.23.4-trixie-slim AS dependencies

WORKDIR /app/backend

COPY backend/package*.json ./

RUN npm ci --omit=dev


# Stage 2: Minimal production runtime
FROM gcr.io/distroless/nodejs22-debian13:nonroot AS runtime

ENV NODE_ENV=production

WORKDIR /app/backend

COPY --from=dependencies --chown=nonroot:nonroot /app/backend/node_modules ./node_modules

COPY --chown=nonroot:nonroot backend/src ./src
COPY --chown=nonroot:nonroot backend/scripts ./scripts

COPY --chown=nonroot:nonroot database/migrations /app/database/migrations

USER nonroot

EXPOSE 3000

HEALTHCHECK --interval=30s --timeout=5s --start-period=15s --retries=3 CMD ["/nodejs/bin/node", "-e", "fetch('http://127.0.0.1:3000/api/health').then(r => process.exit(r.ok ? 0 : 1)).catch(() => process.exit(1))"]

CMD ["src/server.js"]
