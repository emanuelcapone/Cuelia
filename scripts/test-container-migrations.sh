#!/usr/bin/env bash
set -Eeuo pipefail

# Disposable CI databases/volumes only. Test the production image, without devDependencies.
export CUELIA_IMAGE=cuelia:ci
export POSTGRES_PASSWORD=ci-only-password
export BETTER_AUTH_SECRET=ci-only-auth-secret-at-least-32-characters
export APP_PORT=3000
export CUELIA_DEPLOYMENT=ci-migrations
compose=(docker compose -p cuelia-ci -f compose.yaml)
fixture=$(mktemp -d)
blocked=(docker compose -p cuelia-ci-blocked -f compose.yaml -f "$fixture/blocked.yaml")
cleanup() {
  result=$?
  if [ "$result" -ne 0 ]; then
    "${compose[@]}" logs --no-color --tail=80 || true
    "${blocked[@]}" logs --no-color --tail=80 || true
  fi
  "${blocked[@]}" down -v --remove-orphans >/dev/null 2>&1 || true
  "${compose[@]}" down -v --remove-orphans >/dev/null 2>&1 || true
  rm -rf "$fixture"
  exit "$result"
}
trap cleanup EXIT
printf 'services:\n  migrate:\n    environment:\n      CUELIA_MIGRATIONS_DIR: /app/missing-migrations\n' > "$fixture/blocked.yaml"
sql() {
  "${compose[@]}" exec -T db psql -U cuelia -d "${2:-cuelia}" -v ON_ERROR_STOP=1 -Atc "$1"
}
assert_sql() {
  actual=$(sql "$1" "${3:-cuelia}")
  if [ "$actual" != "$2" ]; then
    echo "Unexpected database result: expected '$2', got '$actual'" >&2
    exit 1
  fi
}
expected=$(node -p "JSON.parse(require('fs').readFileSync('apps/server/drizzle/meta/_journal.json')).entries.length")
test "$expected" -gt 1
"${compose[@]}" config --quiet
CUELIA_TAG=v0.0.0 docker compose -f deploy/compose.komodo.yaml config --quiet

echo 'Apply the actual release migrations to a fresh PostgreSQL database'
"${compose[@]}" up -d --wait db
"${compose[@]}" run --rm migrate
assert_sql 'SELECT count(*) FROM drizzle.__drizzle_migrations' "$expected"
sql "INSERT INTO workspace (id, name) VALUES ('ci-preserved', 'CI data retained')"
"${compose[@]}" run --rm migrate
assert_sql 'SELECT count(*) FROM drizzle.__drizzle_migrations' "$expected"
assert_sql "SELECT name FROM workspace WHERE id = 'ci-preserved'" 'CI data retained'

echo 'Upgrade an earlier migration prefix and preserve its data'
cp -R apps/server/drizzle "$fixture/baseline"
node --input-type=module - "$fixture/baseline/meta/_journal.json" <<'JS'
import { readFileSync, writeFileSync } from 'node:fs';
const file = process.argv[2];
const journal = JSON.parse(readFileSync(file, 'utf8'));
journal.entries.pop();
writeFileSync(file, JSON.stringify(journal));
JS
chmod -R a+rX "$fixture"
sql 'CREATE DATABASE cuelia_upgrade'
upgrade_url="postgres://cuelia:$POSTGRES_PASSWORD@db:5432/cuelia_upgrade"
"${compose[@]}" run --rm --no-deps -e DATABASE_URL="$upgrade_url" \
  -e CUELIA_MIGRATIONS_DIR=/tmp/baseline -v "$fixture/baseline:/tmp/baseline:ro" migrate
assert_sql 'SELECT count(*) FROM drizzle.__drizzle_migrations' "$((expected - 1))" cuelia_upgrade
sql "INSERT INTO workspace (id, name) VALUES ('ci-upgrade', 'Earlier release data')" cuelia_upgrade
"${compose[@]}" run --rm --no-deps -e DATABASE_URL="$upgrade_url" migrate
"${compose[@]}" run --rm --no-deps -e DATABASE_URL="$upgrade_url" migrate
assert_sql 'SELECT count(*) FROM drizzle.__drizzle_migrations' "$expected" cuelia_upgrade
assert_sql "SELECT name FROM workspace WHERE id = 'ci-upgrade'" 'Earlier release data' cuelia_upgrade

echo 'Concurrent runners serialize on the PostgreSQL advisory lock'
sql 'CREATE DATABASE cuelia_concurrent'
concurrent_url="postgres://cuelia:$POSTGRES_PASSWORD@db:5432/cuelia_concurrent"
"${compose[@]}" run --rm --no-deps -e DATABASE_URL="$concurrent_url" migrate &
first=$!
"${compose[@]}" run --rm --no-deps -e DATABASE_URL="$concurrent_url" migrate &
second=$!
wait "$first"
wait "$second"
assert_sql 'SELECT count(*) FROM drizzle.__drizzle_migrations' "$expected" cuelia_concurrent

echo 'A SQL error must fail the runner without recording or partially applying that migration'
cp -R apps/server/drizzle "$fixture/invalid"
node --input-type=module - "$fixture/invalid" <<'JS'
import { readFileSync, writeFileSync } from 'node:fs';
const root = process.argv[2];
const journal = JSON.parse(readFileSync(`${root}/meta/_journal.json`, 'utf8'));
const last = journal.entries.at(-1);
journal.entries.push({ ...last, idx: last.idx + 1, when: last.when + 1, tag: '9999_ci_failure' });
writeFileSync(`${root}/meta/_journal.json`, JSON.stringify(journal));
writeFileSync(`${root}/9999_ci_failure.sql`, 'CREATE TABLE ci_should_rollback (id integer);\n--> statement-breakpoint\nSELECT ci_nonexistent_function();');
JS
chmod -R a+rX "$fixture"
if "${compose[@]}" run --rm --no-deps -e CUELIA_MIGRATIONS_DIR=/tmp/invalid \
  -v "$fixture/invalid:/tmp/invalid:ro" migrate; then
  echo 'Broken SQL unexpectedly succeeded' >&2; exit 1
fi
assert_sql 'SELECT count(*) FROM drizzle.__drizzle_migrations' "$expected"
assert_sql "SELECT to_regclass('public.ci_should_rollback') IS NULL" t

echo 'A missing migration bundle must block application startup'
if "${blocked[@]}" up -d --no-build app; then
  echo 'Application unexpectedly started after a failed migration' >&2; exit 1
fi
if "${blocked[@]}" ps --status running --services | grep -qx app; then
  echo 'Application is running despite a failed migration' >&2; exit 1
fi

echo 'Start the app only after migrations and verify PostgreSQL readiness'
"${compose[@]}" up -d --no-build app
for attempt in $(seq 1 30); do
  if curl --fail --silent http://127.0.0.1:3000/health/ready > "$fixture/ready.json"; then break; fi
  sleep 1
done
node --input-type=module - "$fixture/ready.json" <<'JS'
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
assert.deepEqual(JSON.parse(readFileSync(process.argv[2], 'utf8')), { status: 'ok', database: 'ready' });
JS
curl --fail http://127.0.0.1:3000/display/stage | grep 'id="root"'
test "$(curl -s -o /dev/null -w '%{http_code}' http://127.0.0.1:3000/api/v1/missing)" = 404
"${compose[@]}" stop db
test "$(curl --max-time 20 -s -o /dev/null -w '%{http_code}' http://127.0.0.1:3000/health/ready)" = 503
test "$(curl --max-time 5 -s -o /dev/null -w '%{http_code}' http://127.0.0.1:3000/health/live)" = 200
echo 'Container migration, upgrade, repeatability, failure and readiness checks passed'
