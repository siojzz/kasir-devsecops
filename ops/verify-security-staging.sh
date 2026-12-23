#!/usr/bin/env bash
set -euo pipefail

if [[ $# -gt 1 || ($# -eq 1 && "$1" != --smoke-only) ]]; then
    echo "Usage: bash $0 [--smoke-only]" >&2
    exit 2
fi

cd -- "$(dirname -- "$0")/.."

prefix="kasir-stage-$(openssl rand -hex 6)"
scratch="$(mktemp -d)"
evidence="$PWD/staging-evidence"
mkdir -p "$evidence"
mkdir "$scratch/zap"

cleanup() {
    docker rm -f "$prefix-zap" "$prefix-frontend" "$prefix-backend" "$prefix-db" >/dev/null 2>&1 || true
    docker network rm "$prefix" >/dev/null 2>&1 || true
    rm -f "$scratch/staging.pem" "$scratch/staging-key.pem" "$scratch/zap/zap.json"
    rm -f "$scratch/database-url" "$scratch/csrf-secret"
    rmdir "$scratch/zap" "$scratch" 2>/dev/null || true
}
trap cleanup EXIT

export POSTGRES_PASSWORD="$(openssl rand -hex 24)"
runtime_password="$(openssl rand -hex 24)"

docker build --pull -f backend/Dockerfile -t kasir-backend:staging-check .
docker build --pull -f frontend/Dockerfile -t kasir-frontend:staging-check .
docker build --pull -f ops/docker/Dockerfile.postgres-hardened -t kasir-postgres:staging-check .

openssl req -new -newkey rsa:2048 -x509 -days 1 -nodes \
    -subj '/CN=frontend' -addext 'subjectAltName=DNS:frontend' \
    -keyout "$scratch/staging-key.pem" -out "$scratch/staging.pem" >/dev/null 2>&1
# nginx runs as UID 101. The directory is private and the key is disposable.
chmod 0444 "$scratch/staging-key.pem" "$scratch/staging.pem"

docker network create "$prefix" >/dev/null
docker run -d --rm --name "$prefix-db" --network "$prefix" --network-alias db \
    -e POSTGRES_PASSWORD -e POSTGRES_DB=kasir --tmpfs /var/lib/postgresql:rw,uid=70,gid=70 \
    kasir-postgres:staging-check >/dev/null

for attempt in {1..30}; do
    if docker exec "$prefix-db" pg_isready -h 127.0.0.1 -U postgres -d kasir >/dev/null 2>&1; then break; fi
    sleep 2
done
docker exec "$prefix-db" pg_isready -h 127.0.0.1 -U postgres -d kasir

export DATABASE_URL="postgresql://postgres:$POSTGRES_PASSWORD@db:5432/kasir"
docker run --rm --network "$prefix" -e DATABASE_URL \
    kasir-backend:staging-check scripts/migrate.js
docker exec -i "$prefix-db" psql -v ON_ERROR_STOP=1 -U postgres -d kasir \
    < database/scripts/setup-runtime-role.sql >/dev/null
docker exec -i "$prefix-db" psql -v ON_ERROR_STOP=1 -U postgres -d kasir \
    -v "runtime_password=$runtime_password" < database/scripts/set-runtime-password.sql >/dev/null

printf '%s\n' "postgresql://kasir_runtime:$runtime_password@db:5432/kasir" > "$scratch/database-url"
openssl rand -hex 32 > "$scratch/csrf-secret"
chmod 0444 "$scratch/database-url" "$scratch/csrf-secret"
start_backend() {
    docker run -d --rm --name "$prefix-backend" --network "$prefix" --network-alias backend \
    -e DATABASE_URL_FILE=/run/secrets/database-url -e "CSRF_SECRET_FILE=$1" \
    --mount "type=bind,source=$scratch/database-url,target=/run/secrets/database-url,readonly" \
    --mount "type=bind,source=$scratch/csrf-secret,target=/run/secrets/csrf-secret,readonly" \
    --mount "type=bind,source=$scratch/staging.pem,target=/run/secrets/staging-ca.pem,readonly" \
    -e TRUST_PROXY=1 -e NODE_EXTRA_CA_CERTS=/run/secrets/staging-ca.pem \
    --read-only --cap-drop ALL --security-opt no-new-privileges \
    kasir-backend:staging-check >/dev/null
}
start_backend /run/secrets/csrf-secret
docker run -d --rm --name "$prefix-frontend" --network "$prefix" --network-alias frontend \
    --read-only --cap-drop ALL --security-opt no-new-privileges --tmpfs /tmp \
    --mount "type=bind,source=$scratch/staging.pem,target=/etc/nginx/certs/staging.pem,readonly" \
    --mount "type=bind,source=$scratch/staging-key.pem,target=/etc/nginx/certs/staging-key.pem,readonly" \
    kasir-frontend:staging-check >/dev/null

frontend_healthy() {
    docker exec "$prefix-frontend" wget -qO- https://frontend:8443/api/health \
        --no-check-certificate 2>/dev/null | grep -Fq '"status":"ok"'
}
wait_for_frontend() {
    for attempt in {1..30}; do
        if frontend_healthy; then return; fi
        sleep 2
    done
    return 1
}
wait_for_frontend
docker exec -i "$prefix-backend" /nodejs/bin/node < ops/staging-auth-check.cjs

# Exercise a failed configuration rollout and verify recovery on the same staging database.
rollback_started=$SECONDS
docker rm -f "$prefix-backend" >/dev/null
start_backend /run/secrets/missing-csrf-secret
for attempt in {1..10}; do
    if ! docker inspect "$prefix-backend" >/dev/null 2>&1; then break; fi
    sleep 1
done
if docker inspect "$prefix-backend" >/dev/null 2>&1 || frontend_healthy; then
    echo 'Expected the invalid backend configuration to fail startup' >&2
    exit 1
fi
start_backend /run/secrets/csrf-secret
# Resolve the newly created backend on the disposable network.
docker restart "$prefix-frontend" >/dev/null
wait_for_frontend
docker exec -i "$prefix-backend" /nodejs/bin/node < ops/staging-auth-check.cjs
printf 'PASS staging configuration rollback and checkout in %s seconds\n' "$((SECONDS - rollback_started))"

# Export the minimum fields from a real audit row written by the staging application.
audit_event="$(docker exec "$prefix-db" psql -v ON_ERROR_STOP=1 -U postgres -d kasir -Atc \
    "SELECT json_build_object('audit_id', id::text, 'action', action, 'object_type', object_type, 'result', result)
     FROM audit.audit_events
     WHERE action = 'ACCESS_DENIED' AND result = 'DENIED'
     ORDER BY id DESC LIMIT 1")"
test -n "$audit_event"
printf '%s\n' "$audit_event" > "$evidence/audit-event.json"

# Verify that the backup is restorable in a separate database on this disposable instance.
docker exec "$prefix-db" psql -v ON_ERROR_STOP=1 -U postgres -d kasir -c \
    "INSERT INTO audit.audit_events (action, object_type, result) VALUES ('STAGING_RESTORE_CHECK', 'staging', 'SUCCESS')"
docker exec "$prefix-db" pg_dump -U postgres -Fc -d kasir -f /tmp/kasir.dump
docker exec "$prefix-db" createdb -U postgres kasir_restore
docker exec "$prefix-db" pg_restore -U postgres --exit-on-error -d kasir_restore /tmp/kasir.dump
docker exec "$prefix-db" psql -U postgres -d kasir_restore -Atc \
    "SELECT count(*) FROM audit.audit_events WHERE action = 'STAGING_RESTORE_CHECK'" | grep -Fx 1

if [[ ${1:-} == --smoke-only ]]; then
    echo 'PASS database restore; ZAP omitted by --smoke-only'
    exit 0
fi

# Baseline uses passive rules against the disposable staging frontend.
zap_status=0
zap_uid="$(id -u)"
zap_gid="$(id -g)"
timeout 5m docker run --rm --name "$prefix-zap" --network "$prefix" --user "$zap_uid:$zap_gid" \
    --tmpfs "/zap-home:rw,nosuid,nodev,mode=0700,uid=$zap_uid,gid=$zap_gid" \
    -e HOME=/zap-home -e JAVA_TOOL_OPTIONS=-Duser.home=/zap-home \
    -v "$scratch/zap:/zap/wrk:rw" \
    zaproxy/zap-stable@sha256:d0fa70b1d435b883ed66ab97f8b50a5406dc75e9fbaeef80a8884293c8f9437c zap-baseline.py \
    -t https://frontend:8443 -m 1 -J zap.json || zap_status=$?
test "$zap_status" -le 2
test -s "$scratch/zap/zap.json"
cp "$scratch/zap/zap.json" "$evidence/zap.json"
docker exec -i "$prefix-backend" /nodejs/bin/node -e '
    const report = JSON.parse(require("node:fs").readFileSync(0, "utf8"))
    const site = report.site?.find((entry) => entry["@name"] === "https://frontend:8443")
    if (!site || !Array.isArray(site.alerts)) throw new Error("ZAP staging report missing target")
    const high = site.alerts.filter((alert) => Number(alert.riskcode) >= 3).length
    console.log(`ZAP passive gate: ${high} High alerts; ${site.alerts.length} total alert types`)
    process.exitCode = high ? 1 : 0
' < "$evidence/zap.json"
