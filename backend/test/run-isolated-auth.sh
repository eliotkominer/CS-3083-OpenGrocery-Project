#!/usr/bin/env bash
set -euo pipefail

cd "$(dirname "$0")/.."
pg_bin=${PG_BIN:-$(pg_config --bindir)}
demo_env=${DEMO_ENV_FILE:-.env.demo}
node --test test/isolation.test.js
scratch=$(mktemp -d /tmp/opengrocery-auth.XXXXXXXX)
trap '"$pg_bin/pg_ctl" -D "$scratch/pgdata" -m fast -w stop >/dev/null 2>&1 || true; rm -rf -- "$scratch"' EXIT

unset PGHOSTADDR PGSERVICE
export PGHOST="$scratch" PGPORT=54008 PGUSER=opengrocery_auth_test PGDATABASE=postgres PGPASSWORD=""
export PGOPTIONS="-c timezone=UTC"
"$pg_bin/initdb" -D "$scratch/pgdata" --auth-local=trust --auth-host=scram-sha-256 \
  --username=opengrocery_auth_test --locale=C --encoding=UTF8 > "$scratch/initdb.log"
"$pg_bin/pg_ctl" -D "$scratch/pgdata" -l "$scratch/postgres.log" \
  -o "-k $scratch -c listen_addresses='' -p 54008" -w start >/dev/null

node --input-type=module <<'NODE'
import { Pool } from "pg";
import { assertIsolatedDatabase } from "./test/isolation.js";
const pool = new Pool();
try {
  await assertIsolatedDatabase(pool);
} finally {
  await pool.end();
}
NODE

"$pg_bin/psql" -X -w -v ON_ERROR_STOP=1 \
  -f ../database/01_create_tables.sql -f ../database/02_insert_data.sql \
  -f ../database/04_part3_schema_changes.sql -f ../database/05_authentication_schema.sql > "$scratch/setup.log"
node --env-file="$demo_env" scripts/provisionDemoAccounts.js
node --test test/auth-schema.test.js
node --test test/store-schema.test.js
"$pg_bin/psql" -X -w -v ON_ERROR_STOP=1 -f ../database/03_queries_and_results.sql > "$scratch/queries.log"
export AUTH_TEST_CERT="$scratch/tls-cert.pem" AUTH_TEST_KEY="$scratch/tls-key.pem"
openssl req -x509 -newkey rsa:2048 -nodes -days 1 -subj /CN=127.0.0.1 \
  -addext subjectAltName=IP:127.0.0.1 -keyout "$AUTH_TEST_KEY" -out "$AUTH_TEST_CERT" >/dev/null 2>&1
node --env-file="$demo_env" --test --test-concurrency=1 test/auth.test.js test/auth-faults.test.js
node --env-file="$demo_env" --test test/stores.test.js
node --test test/store-price-history.test.js
if [[ "${1:-}" == --browser ]]; then
  AUTH_TEST_PROFILE="$scratch/browser-profile" node --env-file="$demo_env" ../frontend/test/auth-browser.mjs
  node --env-file="$demo_env" ../frontend/test/admin-management-browser.mjs
  node --env-file="$demo_env" ../frontend/test/stores-browser.mjs
fi
# The admin suite exercises empty results last by changing the disposable seed copy.
node --env-file="$demo_env" --test test/admin-management.test.js
