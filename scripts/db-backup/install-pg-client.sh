#!/usr/bin/env bash
# Instala pg_dump, pg_restore y psql 19.
# Un cliente más nuevo puede dumpear un servidor más viejo. Al revés, no.
# Neon puede estar en Postgres 14 a 19; el 19 cubre todos.
set -euo pipefail

need=19
client_bin="/usr/lib/postgresql/${need}/bin"

# /usr/bin/pg_dump es un wrapper. En los runners de GitHub puede quedar
# apuntando a un cliente más viejo aunque el 19 ya esté instalado.
if [ -x "${client_bin}/pg_dump" ]; then
  echo "pg_dump ya está: $("${client_bin}/pg_dump" --version)"
  if [ -n "${GITHUB_PATH:-}" ]; then
    echo "$client_bin" >> "$GITHUB_PATH"
  fi
  exit 0
fi

if [ "$(id -u)" -eq 0 ]; then
  SUDO=""
else
  SUDO="sudo"
fi

export DEBIAN_FRONTEND=noninteractive
$SUDO apt-get update
$SUDO apt-get install -y curl ca-certificates
$SUDO install -d /usr/share/postgresql-common/pgdg
$SUDO curl -fsSL -o /usr/share/postgresql-common/pgdg/apt.postgresql.org.asc https://www.postgresql.org/media/keys/ACCC4CF8.asc
# shellcheck disable=SC1091
. /etc/os-release
echo "deb [signed-by=/usr/share/postgresql-common/pgdg/apt.postgresql.org.asc] https://apt.postgresql.org/pub/repos/apt ${VERSION_CODENAME}-pgdg main" | $SUDO tee /etc/apt/sources.list.d/pgdg.list >/dev/null
$SUDO apt-get update
$SUDO apt-get install -y "postgresql-client-${need}"

if [ ! -x "${client_bin}/pg_dump" ]; then
  echo "No quedó ${client_bin}/pg_dump."
  exit 1
fi

if [ -n "${GITHUB_PATH:-}" ]; then
  echo "$client_bin" >> "$GITHUB_PATH"
fi

echo "Instalado: $("${client_bin}/pg_dump" --version)"
