
# Build React menggunakan Vite
FROM node:22-alpine AS build

WORKDIR /app

COPY frontend/package*.json ./

RUN npm ci

COPY frontend/ ./

RUN npm run build

# NGINX dengan user non-root
FROM nginx/nginx-unprivileged:alpine

# Update package sistem Alpine
USER root
RUN apk upgrade --no-cache --available --update-cache

COPY --from=build /app/dist /usr/share/nginx/html

COPY nginx/default.conf /etc/nginx/conf.d/default.conf

# Jalankan NGINX menggunakan user non-root
USER 101:101

EXPOSE 8080 8443

# Pemeriksaan kesehatan NGINX melalui endpoint internal
HEALTHCHECK --interval=30s --timeout=5s --start-period=15s --retries=3 \
    CMD wget -q -O /dev/null http://127.0.0.1:8081/health || exit 1
