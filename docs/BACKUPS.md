# Backups de la base

La base de La Pecosa está en Neon (Postgres). El backup diario es un `pg_dump` que corre en GitHub Actions, se cifra en el runner y se guarda como artifact del repositorio privado. Neon no guarda esa copia.

El archivo incluye datos de clientes (teléfonos, direcciones) y los PIN de los empleados. No lo subas a un Drive público, no lo mandes por mail y no lo dejes en la compu sin la cifra.

## Por qué este camino

Vercel Hobby alcanza para un cron por día, pero la función no trae `pg_dump`. Un export armado a mano desde la app se quedaría corto y haría pasar los datos de los clientes por el servidor de la app. Vercel Blob en Hobby incluye 1 GB, y aun así el archivo viviría en la misma cuenta que el sistema.

GitHub Actions, en este repo privado, alcanza sin otra cuenta y sin costo extra mientras el dump entre en los 500 MB de artifacts del plan Free (30 copias de una rotisería entran holgadas). El runner tiene `pg_dump` de verdad, el archivo queda cifrado y GitHub lo borra a los 30 días.

No hay botón en el panel de admin. Bajar la base desde la app implicaría generar el dump en Vercel, sin `pg_dump`, y entregar datos de clientes por el navegador. El backup manual es el mismo workflow, disparado a mano.

## Qué corre

- Todos los días a las 06:00 de Argentina (09:00 UTC). GitHub a veces lo atrasa.
- También a mano: Actions → **Backup de la base** → **Run workflow**.
- El programado solo arranca cuando este workflow está en la rama `main`. En otra rama no se agenda.
- Cada archivo se llama `db-backup-<run>` y GitHub lo borra a los 30 días.
- Si el repo deja de ser privado, el workflow se niega a correr.

El log muestra el tamaño y el SHA-256. No muestra la URL, la contraseña, la frase secreta ni filas de la base. Si Neon tenía `-pooler` en el host, el script lo saca: `pg_dump` necesita la conexión directa.

## Qué ofrece Neon en el plan actual

El código no dice en qué plan está el proyecto. La app se conecta con `@neondatabase/serverless` y `DATABASE_URL`. Para ver el plan: [console.neon.tech](https://console.neon.tech) → el proyecto → **Billing**. La ventana de historial está en **Settings → Postgres → History window**.

Esa ventana es el point-in-time restore de Neon (lo llaman instant restore). No es una copia afuera de Neon. Si se borra el proyecto, el historial se va con él.

| Plan | Hasta dónde podés volver | Notas |
| --- | --- | --- |
| Free | 6 horas, tope 1 GB de cambios | Sin cargo. No se puede alargar. 1 snapshot manual. Neon no programa backups en Free. |
| Launch | Hasta 7 días (el default es 1 día) | El historial se cobra a US$ 0,20 por GB-mes. |
| Scale | Hasta 30 días (el default es 1 día) | El mismo precio de historial. |

En Free, un error de ayer ya no está en Neon. Por eso existe este backup de 30 días.

Para volver atrás dentro de esa ventana: proyecto → branch → **Postgres database → Backup & Restore → Restore from history**. Neon guarda el estado previo en un branch `..._old_...`. Guía de Neon: [instant restore](https://neon.com/docs/postgres/backup-restore/branch-restore) y [history window](https://neon.com/docs/postgres/backup-restore/history-window).

Los snapshots de Neon también viven dentro de Neon. No reemplazan este archivo.

## Secrets que tenés que cargar

Son secrets de **GitHub Actions**, no variables de Vercel. La app ya tiene su `DATABASE_URL` en Vercel; esta es otra copia, solo para el backup, y conviene que sea la conexión **directa** (el host sin `-pooler`).

### 1. Frase secreta

En una terminal:

```bash
openssl rand -base64 32
```

Copiá el resultado a un administrador de contraseñas (o al llavero). Sin esta frase no se puede abrir ningún backup. GitHub no te la vuelve a mostrar.

No la pegues en el repo, en un issue, en un chat ni en Vercel.

### 2. URL directa de Neon

1. Entrá a [console.neon.tech](https://console.neon.tech) y abrí el proyecto de La Pecosa.
2. Abrí **Connect**.
3. Elegí la conexión **directa**, no la pooled. En el host no tiene que aparecer `-pooler`.
4. Copiá la connection string. Empieza con `postgresql://`. Pegala tal cual. No la armes a mano.

Si pegás la pooled por error, el script le saca `-pooler` al host. Igual guardá la directa.

### 3. Cargar los dos secrets

1. Abrí `https://github.com/JuancRene/lapecosaordenes/settings/secrets/actions`.
2. **New repository secret**.
3. Name: `DATABASE_URL`. Secret: la URI del paso anterior. **Add secret**.
4. Otra vez **New repository secret**.
5. Name: `BACKUP_PASSPHRASE`. Secret: la frase del paso 1. **Add secret**.

Los nombres tienen que ser exactos. Espacios al principio o al final el script los ignora. No pongas comillas.

### 4. Probarlo

El cron no corre hasta que el workflow está en `main`. Cuando este PR y el de auth estén mergeados a `main`:

1. Andá a `https://github.com/JuancRene/lapecosaordenes/actions`.
2. A la izquierda, **Backup de la base**.
3. **Run workflow** → Branch: `main` → **Run workflow**.
4. Cuando quede en verde, abrí la corrida. Abajo, en **Artifacts**, bajá `db-backup-...`.
5. Adentro hay un `.dump.enc` y un `.json` con el tamaño y el SHA-256. No hay un `.sql` legible.

Si dice que faltan secrets, los nombres no coinciden. Si falla la conexión, volvé a correrlo: en Free, Neon apaga la base cuando nadie la usa y a veces tarda en despertar. Si ves `server version mismatch`, el cliente del workflow no alcanza; hoy instala PostgreSQL 19, que cubre los Postgres 14 a 19 de Neon.

A partir de ahí corre solo, alrededor de las 06:00 de Argentina. Si falla, GitHub manda mail si tenés las notificaciones del repo prendidas. Mirá también la pestaña Actions.

## Retención y lugar

- 30 días, uno por corrida (la diaria más las que dispares a mano).
- Los baja quien tenga acceso de lectura al repo. El repo es privado: no están en internet abierto.
- GitHub cifra sus discos, pero eso no impide que un colaborador con lectura baje el archivo. Para abrirlo hace falta la frase, y esa frase solo está en los secrets (hace falta admin del repo para verlos o cambiarlos) y en tu administrador de contraseñas.
- Plan Free de GitHub: 500 MB de artifacts. En el log de cada corrida ves el tamaño. Si GitHub avisa que te quedaste sin espacio, borrá corridas viejas en Actions.

Para abrir un backup y volver a cargar la base, seguí [RESTORE.md](./RESTORE.md).
