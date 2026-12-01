#!/bin/sh
set -eu

if [ -z "${DATABASE_URL:-}" ]; then
  echo "DATABASE_URL is required" >&2
  exit 1
fi

if [ "${SKIP_DB_MIGRATE:-}" = "1" ]; then
  echo "Skipping database migrations (SKIP_DB_MIGRATE=1)"
else
  echo "Applying database migrations..."
  npx prisma db migrate --db "$DATABASE_URL" --yes
fi

echo "Starting Next.js on ${HOSTNAME:-0.0.0.0}:${PORT:-3000}..."
exec node server.js
