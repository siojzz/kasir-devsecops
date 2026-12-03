
# Stage 1: Install production dependencies
FROM node:22-alpine3.24 AS dependencies

WORKDIR /app/backend

COPY backend/package*.json ./

RUN npm ci --omit=dev


# Stage 2: Match the musl ABI used to install native Node dependencies.
FROM alpine:3.24 AS runtime

RUN apk upgrade --no-cache \
    && apk add --no-cache ca-certificates libatomic libstdc++ \
        'busybox>=1.37.0-r32' 'busybox-binsh>=1.37.0-r32' 'ssl_client>=1.37.0-r32'

COPY --from=dependencies /usr/local/bin/node /nodejs/bin/node

ENV NODE_ENV=production

WORKDIR /app/backend

COPY --from=dependencies /app/backend/node_modules ./node_modules

COPY backend/src ./src
COPY backend/scripts ./scripts

COPY database/migrations /app/database/migrations

USER 65532:65532

RUN ["/nodejs/bin/node", "-e", "require('bcrypt').hashSync('build-smoke-test', 4)"]

EXPOSE 3000

HEALTHCHECK --interval=30s --timeout=5s --start-period=15s --retries=3 CMD ["/nodejs/bin/node", "-e", "fetch('http://127.0.0.1:3000/api/health').then(r => process.exit(r.ok ? 0 : 1)).catch(() => process.exit(1))"]

ENTRYPOINT ["/nodejs/bin/node"]
CMD ["src/server.js"]
