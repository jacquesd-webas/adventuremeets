#!/bin/sh

set -eu

CI_DIR=$(dirname "$0")
. "$CI_DIR/config.sh"
. "$CI_DIR/utils.sh"

APP_NAME=$(get_app_name "${APP_NAME:-}")
SITE_NAME=$(get_app_site "${APP_SITE:-}")

if [ -z "${DEPLOY_USER:-}" ] || [ -z "${WEB_HOST:-}" ]; then
  echo "Error: DEPLOY_USER and WEB_HOST must be set in config.sh" >&2
  exit 1
fi
case "$SITE_NAME" in
  ''|*[!A-Za-z0-9_./-]*)
    echo "Error: APP_SITE contains unsupported characters" >&2
    exit 1
    ;;
esac

ENVIRONMENT=${ENVIRONMENT:-development}
echo "Checking database for '$APP_NAME' in ${ENVIRONMENT}..."

ssh $SSH_ARGS "$DEPLOY_USER@$WEB_HOST" "cd '$SITE_NAME' && sh -s" <<'REMOTE'
set -eu

if [ ! -f .env ]; then
  echo "Error: deployment .env file is missing" >&2
  exit 1
fi
. ./.env

if [ -z "${DB_HOST:-}" ] || [ -z "${DB_PORT:-}" ] ||
   [ -z "${DB_USER:-}" ] || [ -z "${DB_NAME:-}" ] ||
   [ -z "${DB_PASSWORD:-}" ]; then
  echo "Error: DB_HOST, DB_PORT, DB_USER, DB_NAME and DB_PASSWORD must be set" >&2
  exit 1
fi

export PGPASSWORD="$DB_PASSWORD"

# A successful query proves that the configured user can access this database.
if psql -X -w -h "$DB_HOST" -p "$DB_PORT" -U "$DB_USER" \
    -d "$DB_NAME" -v ON_ERROR_STOP=1 -qAtc 'SELECT 1' >/dev/null 2>&1; then
  echo "Database '$DB_NAME' exists and user '$DB_USER' can connect."
  exit 0
fi

# Connect to the maintenance database to distinguish a missing database from
# authentication, network or database-specific permission failures.
if ! db_exists=$(printf "SELECT 1 FROM pg_database WHERE datname = :'db_name';\n" |
    psql -X -w -h "$DB_HOST" -p "$DB_PORT" -U "$DB_USER" \
      -d postgres -v ON_ERROR_STOP=1 -v db_name="$DB_NAME" -qAt); then
  echo "Error: user '$DB_USER' cannot connect to PostgreSQL at $DB_HOST:$DB_PORT" >&2
  exit 1
fi

if [ "$db_exists" = 1 ]; then
  echo "Error: database '$DB_NAME' exists, but user '$DB_USER' cannot connect to it" >&2
  exit 1
fi

echo "Creating database '$DB_NAME' for user '$DB_USER'..."
if ! printf "SELECT format('CREATE DATABASE %%I OWNER %%I', :'db_name', :'db_user') \\gexec\n" |
    psql -X -w -h "$DB_HOST" -p "$DB_PORT" -U "$DB_USER" \
      -d postgres -v ON_ERROR_STOP=1 -v db_name="$DB_NAME" \
      -v db_user="$DB_USER" -q; then
  echo "Error: could not create '$DB_NAME'; user '$DB_USER' needs CREATEDB privilege" >&2
  exit 1
fi

if ! psql -X -w -h "$DB_HOST" -p "$DB_PORT" -U "$DB_USER" \
    -d "$DB_NAME" -v ON_ERROR_STOP=1 -qAtc 'SELECT 1' >/dev/null; then
  echo "Error: database '$DB_NAME' was created, but user '$DB_USER' cannot connect" >&2
  exit 1
fi

for extension in ${DB_EXTENSIONS:-}; do
  echo "Creating extension '$extension' in database '$DB_NAME'..."
  printf "SELECT format('CREATE EXTENSION IF NOT EXISTS %%I', :'extension') \\gexec\n" |
    psql -X -w -h "$DB_HOST" -p "$DB_PORT" -U "$DB_USER" \
      -d "$DB_NAME" -v ON_ERROR_STOP=1 -v extension="$extension" -q
done

echo "Database '$DB_NAME' is ready for user '$DB_USER'."
REMOTE
