#!/bin/sh
set -eu

# Apply database migrations before the bot starts. The migration runner is
# idempotent and safe to run on every container boot.
node dist/scripts/migrate.js up

# exec keeps Node.js as PID 1 so SIGTERM reaches the graceful shutdown handler.
exec node dist/index.js
