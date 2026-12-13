#!/usr/bin/env bash
# Instala pg_dump, pg_restore y psql 19.
# Un cliente más nuevo puede dumpear un servidor más viejo. Al revés, no.
# Neon puede estar en Postgres 14 a 19; el 19 cubre todos.
set -euo pipefail

need=19

if command -v pg_dump >/dev/null 2>&1; then
  major="$(pg_dump --version | grep -oE '[0-9]+' | head -n 1)"
  if [ "${major:-0}" -ge "$need" ]; then
    echo "pg_dump ya está: $(pg_dump --version)"
    exit 0
  fi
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

installed="$(pg_dump --version | grep -oE '[0-9]+' | head -n 1)"
if [ "${installed:-0}" -lt "$need" ]; then
  echo "pg_dump sigue en una versión vieja (${installed:-desconocida}). Hace falta la ${need} o más nueva."
  exit 1
fi

echo "Instalado: $(pg_dump --version)"
