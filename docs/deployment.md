---
title: Deploying ezRepo
description: Production deployment, TLS proxy, backup, restore, upgrade, and rollback guidance for ezRepo.
---

# Deploying ezRepo

ezRepo's Compose stack starts PostgreSQL, applies Prisma migrations once, and then starts the API and web
applications. It does not terminate TLS. Put the web and API services behind a reverse proxy that owns the public
hostname and certificates.

## Prerequisites

- Docker Engine with Docker Compose v2.
- A DNS record for the public hostname.
- A reverse proxy that obtains and renews TLS certificates.
- A private server directory readable only by deployment administrators.

The Compose stack persists PostgreSQL data, including normalized user profile pictures, in its named
`ezrepo-postgres` volume. Do not delete this volume unless you intentionally want to remove all ezRepo data.

## First deployment

1. Check out a released ezRepo version and create the private environment file:

   ```bash
   cp .env.example .env
   chmod 600 .env
   ```

2. Replace every placeholder in `.env`, especially `POSTGRES_PASSWORD`, both database URLs, `AUTH_JWT_SECRET`, and
   `TOKEN_ENCRYPTION_KEY`. Generate the encryption key with:

   ```bash
   openssl rand -base64 32
   ```

3. Set the externally visible URLs. For a deployment at `https://ezrepo.example.com`, use:

   ```dotenv
   PUBLIC_URL=https://ezrepo.example.com
   OIDC_CALLBACK_URL=https://ezrepo.example.com/api/v1/auth/oidc/callback
   CORS_ORIGIN=https://ezrepo.example.com
   NUXT_PUBLIC_API_BASE_URL=https://ezrepo.example.com/api/v1
   OAUTH_CALLBACK_URL=https://ezrepo.example.com/api/v1/provider-accounts/oauth/callback
   ```

4. Bind the container ports to loopback when the reverse proxy runs on the same host:

   ```dotenv
   EZREPO_API_PORT=127.0.0.1:3001
   EZREPO_WEB_PORT=127.0.0.1:3000
   ```

   Otherwise, restrict access to ports 3000 and 3001 with the host firewall. Never expose the PostgreSQL container.

5. Set `EZREPO_VERSION` in `.env` to an exact released image pair, then start the stack:

   ```bash
   docker compose pull
   docker compose up --detach --wait
   ```

   Keep that value in `.env` so every later Compose command uses the same API and web version.

6. Confirm the API health endpoint locally:

   ```bash
   curl --fail http://127.0.0.1:3001/api/health
   ```

7. Open the public ezRepo URL and complete the [one-time first-run setup](./authentication) to create the first
   system administrator.

## Reverse proxy and TLS

Proxy the public web origin to port 3000, and the API and Socket.IO paths to port 3001. For example, a Caddy site block can use:

```caddy
ezrepo.example.com {
  reverse_proxy /api/* 127.0.0.1:3001
  reverse_proxy /socket.io/* 127.0.0.1:3001
  reverse_proxy 127.0.0.1:3000
}
```

The proxy must redirect HTTP to HTTPS, validate upstream connections according to its local policy, and preserve the
public hostname. Configure OAuth providers with the same HTTPS callback URL set in `OAUTH_CALLBACK_URL`.

## Upgrading

### Migrating an earlier installation

ezRepo is a clean-cut rename. Before upgrading an earlier installation, create a verified PostgreSQL dump,
stop the old stack, and retain `TOKEN_ENCRYPTION_KEY`. Configure the new `EZREPO_*` variables, `ezrepo-postgres`
volume, and ezRepo image names, then restore the dump into the new database before starting ezRepo. The migration
invalidates browser sessions because the JWT issuer and browser storage keys changed; users must sign in again.

1. Create and verify a database backup before changing images.
2. Set `EZREPO_VERSION` to the exact release version in `.env`.
3. Pull and apply the release:

   ```bash
   docker compose pull
   docker compose up --detach --wait
   ```

   The `migrate` service applies pending Prisma migrations before the API starts. Inspect it after every update:

   ```bash
   docker compose logs migrate
   ```

4. Verify the health endpoint and the proxy-served dashboard before considering the update complete. If ezRepo reports a
   missing database update, see [Database update missing](#database-update-missing).

## Database update missing

After an update, ezRepo compares the migrations in the API image with the database. When one is missing or failed, every
page shows **Database update missing**, the status bar shows the same text, and pages load no data. The API answers
requests with status 503 and the code `DATABASE_SCHEMA_OUTDATED`, and background jobs pause. Provider webhook deliveries
also receive this status, so you can send them again from the provider.

1. Check the state. `"schema":"outdated"` confirms the problem:

   ```bash
   curl http://127.0.0.1:3001/api/health
   ```

2. Read the output of the `migrate` service. The API log lists the missing migrations:

   ```bash
   docker compose logs migrate
   docker compose logs api
   ```

3. Create a [database backup](#database-backup), then apply the pending migrations:

   ```bash
   docker compose pull migrate
   docker compose run --rm migrate
   ```

ezRepo checks the database again within 15 seconds and continues without a restart. Open pages reload on their own.

### The API was updated without the migrate service

This happens when only the API container is replaced, for example by a tool that updates single containers or by
`docker compose up --no-deps api`. Apply the migrations as described above. For later updates, use the commands in
[Upgrading](#upgrading), which run `migrate` before the API starts. Keep `EZREPO_VERSION` the same for all services.

If you deploy without this Compose file, run the same command with the API image and its `DATABASE_URL` and
`SHADOW_DATABASE_URL` before you start the new API:

```bash
node_modules/.bin/prisma migrate deploy --config prisma.config.ts
```

### A migration failed

The log of `migrate` then contains `P3018` or `P3009` and the name of the migration. Prisma applies no further migrations
until the failed one is resolved. Replace `MIGRATION_NAME` in these commands with the name from the log.

1. Read the database error in the log and fix its cause, for example a full disk.
2. Undo the statements that already ran. Prisma does not undo them, so a table or column that the migration created
   before the error still exists and would make the next attempt fail. This shows the statements of the migration:

   ```bash
   docker compose run --rm migrate cat prisma/migrations/MIGRATION_NAME/migration.sql
   ```

3. Mark the migration as rolled back and apply it again:

   ```bash
   docker compose run --rm migrate node_modules/.bin/prisma migrate resolve \
     --rolled-back MIGRATION_NAME --config prisma.config.ts
   docker compose run --rm migrate
   ```

If the migration fails again, return to the previous version as described in [Rollback](#rollback).

## Database backup

Run backups from the deployment directory. This writes a PostgreSQL custom-format dump to the host without printing
credentials or putting them in the command line:

```bash
mkdir -p backups
backup_file="backups/ezrepo-$(date +%F-%H%M%S).dump"
docker compose exec -T postgres sh -c 'pg_dump -U "$POSTGRES_USER" -Fc "$POSTGRES_DB"' \
  > "$backup_file"
pg_restore --list "$backup_file"
```

Store encrypted copies off-host and periodically test restores on a separate system.

## Database restore

Restoring replaces current database objects. Take a new backup first and schedule downtime.

```bash
docker compose stop api web
docker compose exec -T postgres sh -c 'pg_restore -U "$POSTGRES_USER" --clean --if-exists --no-owner -d "$POSTGRES_DB"' \
  < backups/ezrepo-YYYY-MM-DD-HHMMSS.dump
docker compose up --detach --wait
```

Afterward, check `docker compose logs migrate` and the API health endpoint. Restore a dump made by a compatible
ezRepo version when rolling back across schema changes.

## Rollback

1. Keep the backup made immediately before the failed upgrade.
2. Set `EZREPO_VERSION` in `.env` to the last known-good image version.
3. Run `docker compose pull` and `docker compose up --detach --wait`.
4. If the newer release migrated the database incompatibly, stop API and web, restore the compatible backup, and then
   start the previous image version again.

Never use `docker compose down --volumes` as an update or rollback command: it removes the named PostgreSQL volume.
