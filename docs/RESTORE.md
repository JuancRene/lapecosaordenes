# Restaurar un backup

El archivo `.dump.enc` no se abre con un descompresor. Lo abre `scripts/db-backup/restore.mjs` con la frase secreta (`BACKUP_PASSPHRASE`) y lo carga con `pg_restore`.

Restaurar **pisa** la base de destino: borra las tablas y las vuelve a crear con lo que había en el backup. No lo corras contra producción para probar.

La prueba automática (`pnpm test:backup`, y el job **Probar dump y restauración** en cada PR) hace esto contra una Postgres descartable: crea un cliente y un empleado, dumpea, cifra, comprueba que el log no muestra el teléfono, el PIN ni la contraseña, rechaza una frase incorrecta y restaura en otra base vacía. Eso no toca la base de Neon.

## Antes de pisar producción

Si el problema tiene menos tiempo que la ventana de Neon, usá primero el instant restore de Neon. En Free son 6 horas. Está en el proyecto → branch → **Backup & Restore → Restore from history**. Detalle en [BACKUPS.md](./BACKUPS.md).

Si necesitás un backup nuestro:

1. En Neon, creá un **branch** desde producción. Es una copia para probar. No uses todavía la URL de producción.
2. En **Connect** de ese branch, copiá la connection string **directa** (host sin `-pooler`).
3. En GitHub: **Actions → Backup de la base →** la corrida del día que necesitás → **Artifacts** → bajá el zip. Adentro está el `.dump.enc` y el `.json`.

## Qué tenés que tener instalado

- Node 20 o más nuevo (`node --version`).
- `pg_restore` de PostgreSQL 19, o igual o más nuevo que la base (`pg_restore --version`). El de Neon puede ser 17, 18 o 19. Con el cliente 19 alcanza.

El instalador de [postgresql.org](https://www.postgresql.org/download/) trae el cliente. En el workflow de GitHub se instala solo con `scripts/db-backup/install-pg-client.sh`.

## Restaurar en el branch de prueba

Parate en el repo, en la carpeta donde está el `.dump.enc`. La frase y la URL se leen sin mostrarlas y sin dejarlas en el historial del shell:

```bash
read -r -s BACKUP_PASSPHRASE
echo
read -r -s DATABASE_URL
echo
export BACKUP_PASSPHRASE DATABASE_URL
node scripts/db-backup/restore.mjs --file lapecosa-XXXXXXXX.dump.enc --confirm
unset BACKUP_PASSPHRASE DATABASE_URL
```

Sin `--confirm` el script solo muestra el host y el nombre de la base, y no toca nada.

Si al lado está el `.json`, el script compara el SHA-256 antes de restaurar. Si no coincide, corta.

En PowerShell, si no tenés bash:

```powershell
$env:BACKUP_PASSPHRASE = Read-Host "Frase secreta"
$env:DATABASE_URL = Read-Host "URL directa del branch"
node scripts/db-backup/restore.mjs --file .\lapecosa-XXXXXXXX.dump.enc --confirm
Remove-Item Env:BACKUP_PASSPHRASE, Env:DATABASE_URL
```

`Read-Host` muestra lo que escribís. Cerrá esa ventana cuando termines.

## Fijarte que quedó bien

En el SQL Editor de Neon, con el branch de prueba elegido:

```sql
SELECT count(*) FROM pedidos;
SELECT count(*) FROM clientes;
```

Los números tienen que parecerse a lo que esperabas de ese día. Si el branch está mal, borralo y no toques producción.

## Recién ahí, producción

Repetí el comando con la URL directa de **producción** solo si de verdad querés reemplazar lo que hay ahora. Eso borra los pedidos y clientes actuales y pone los del archivo.

Si te equivocás de archivo y lo notás dentro de la ventana de Neon (6 horas en Free), podés volver atrás con instant restore. Después de esa ventana, el otro recurso es un backup nuestro más nuevo o más viejo.

Cuando termines, `unset` de las dos variables, como en el ejemplo.
