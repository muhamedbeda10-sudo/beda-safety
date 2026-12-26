#!/usr/bin/env bash
# Starts an empty database server for the tests on this machine, on port 55432.
# With Docker when it answers, and with the Postgres that is installed otherwise.
set -euo pipefail
PORT=${TEST_DB_PORT:-55432}

if docker info >/dev/null 2>&1; then
  docker rm -f safety-test-db >/dev/null 2>&1 || true
  docker run -d --name safety-test-db -p "127.0.0.1:$PORT:5432" -e POSTGRES_PASSWORD=postgres postgres:17 >/dev/null
  until docker exec safety-test-db pg_isready -h 127.0.0.1 -U postgres >/dev/null 2>&1; do sleep 0.5; done
else
  BIN=$(ls -d /usr/lib/postgresql/*/bin 2>/dev/null | sort -V | tail -1 || true)
  [ -n "$BIN" ] || { echo "Neither Docker nor Postgres is here." >&2; exit 1; }
  DATA=$(mktemp -d)
  # Postgres refuses to run as root
  AS=(bash -c)
  if [ "$(id -u)" = 0 ]; then chown postgres "$DATA"; AS=(su postgres -s /bin/bash -c); fi
  "${AS[@]}" "'$BIN/initdb' -D '$DATA' -U postgres --auth=trust -E UTF8 --locale=C.UTF-8 >/dev/null"
  "${AS[@]}" "'$BIN/pg_ctl' -D '$DATA' -o '-p $PORT -k /tmp -c listen_addresses=127.0.0.1' -l '$DATA/log' -w start >/dev/null"
fi
echo "The test database is ready on port $PORT."
