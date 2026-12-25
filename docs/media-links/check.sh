#!/bin/bash
set -eu
dir=$(mktemp -d /tmp/ga-test-XXXXXX)
initdb -D "$dir/db" -A trust -U postgres >/dev/null
pg_ctl -D "$dir/db" -l "$dir/log" -o "-h '' -k $dir" start
trap 'pg_ctl -D "$dir/db" stop' EXIT
DATABASE_URL="postgresql://postgres@localhost/postgres?host=$dir" tsx docs/media-links/check.ts
