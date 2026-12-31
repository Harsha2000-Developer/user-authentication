# Setup and Operations

This guide covers local development, database migrations, authentication configuration, and the Docker Compose deployment.

## Requirements

- Node.js 22 or later
- pnpm 11.6.0, preferably managed by Corepack
- PostgreSQL 17 or a compatible managed PostgreSQL service
- AWS credentials available through the AWS SDK credential provider chain
- An enabled AWS KMS asymmetric RSA key with `SIGN_VERIFY` usage

The KMS identity needs `kms:Sign` and `kms:GetPublicKey` for the configured key. This application signs RS256 tokens, so a symmetric KMS key used for HS256 is not compatible.

## Install

From the repository root:

```sh
corepack enable pnpm
pnpm install --frozen-lockfile
```

On Windows PowerShell, create the application environment file with:

```powershell
Copy-Item .env.example .env
```

On macOS or Linux, use `cp .env.example .env`.

## Configure the application

Set these values in `.env` for local runs:

| Variable | Required | Description |
| --- | --- | --- |
| `DATABASE_URL` | Yes | PostgreSQL connection string, for example `postgresql://user:password@localhost:5432/products_api?schema=public` |
| `KMS_ID` | Yes | KMS asymmetric RSA key ID or alias |
| `AWS_REGION` | No | KMS region; defaults to `us-east-2` |
| `JWT_ISSUER` | No | Access-token issuer; defaults to `products-api` |
| `AUDIENCE` | No | Access-token audience; defaults to `products-api` |
| `FRONTEND_ORIGIN` | No | Allowed browser origin; defaults to `http://localhost:8080` |
| `PORT` | No | Local API port; defaults to `3000` |
| `ACCESS_TOKEN_TTL_SECONDS` | No | Access-token lifetime; defaults to `900` |
| `REFRESH_TOKEN_TTL_DAYS` | No | Refresh-token lifetime; defaults to `30` |

Do not put AWS access keys in `.env`. Use an IAM role or another supported credential provider. URL-encode special characters in the PostgreSQL connection string.

## Database setup

Generate the Prisma client and apply the checked-in migrations:

```sh
pnpm db:generate
pnpm db:deploy
```

For schema changes during development, update `prisma/schema.prisma` and create a migration:

```sh
pnpm db:migrate --name describe-the-change
```

Commit both the schema and generated migration. Use `pnpm db:deploy` in production; do not run `prisma migrate dev` against a production database.

## Run locally

```sh
pnpm app:develop
```

The server listens on port `3000` by default. Check readiness:

```sh
curl http://localhost:3000/health
```

## Authentication flow

All auth endpoints accept JSON and are mounted under `/api/v1/auth`.

1. `POST /register` creates a user. `POST /login` validates the username and password.
2. Both return an RS256 access token in the response JSON and set an HttpOnly refresh-token cookie.
3. `POST /refresh` uses the cookie to rotate the refresh token and return a new access token. It does not require the expired access token.
4. `POST /logout` revokes the refresh-token family and clears the cookie.

Browser clients must send cookies on refresh and logout requests (`credentials: "include"`). In production, use HTTPS; the refresh cookie is marked `Secure` when `NODE_ENV=production`.

## Docker Compose deployment

Add these values to the untracked `compose.env`:

```dotenv
COMPOSE_PROJECT_NAME=products-api
POSTGRES_PASSWORD=use-a-unique-url-safe-password
KMS_ID=alias/ProductsApiSigning
AWS_REGION=us-east-2
JWT_ISSUER=products-api
AUDIENCE=products-api
FRONTEND_ORIGIN=https://your-frontend.example
```

Provide AWS credentials through an IAM workload identity or, for local development only, environment variables. Do not commit credentials or put them in the image.

Build and start the services:

```sh
docker compose --env-file compose.env up --build -d
```

The Compose stack starts PostgreSQL, applies Prisma migrations, and then starts the API and Nginx. Nginx exposes port `80`; configure TLS termination before public use. Check services and logs with:

```sh
docker compose --env-file compose.env ps
docker compose --env-file compose.env logs -f api migrate postgres
```

Stop the stack without deleting persistent PostgreSQL data:

```sh
docker compose --env-file compose.env down
```

## Environment-file encryption

`env.sh` uses Bash and the AWS CLI. On Windows, run these scripts from Git Bash or another Bash environment with the AWS CLI configured:

```sh
pnpm encrypt development
pnpm decrypt development
```

Supported environment names are `development`, `staging`, and `production`. Encryption does not overwrite an existing output unless `--force` is provided.

## Troubleshooting

- **Prisma cannot find `DATABASE_URL`:** confirm `.env` is in the repository root and contains a valid PostgreSQL URL.
- **KMS rejects signing:** confirm `KMS_ID` points to an enabled asymmetric RSA key with `SIGN_VERIFY` usage, in the configured region, and that the AWS identity has the required KMS permissions.
- **Refresh fails in a browser:** ensure the request includes cookies, the browser origin matches `FRONTEND_ORIGIN`, and production traffic uses HTTPS.
- **API is unhealthy in Compose:** inspect `migrate` and API logs; the health endpoint checks PostgreSQL connectivity.

## Useful commands

| Command | Purpose |
| --- | --- |
| `pnpm app:develop` | Generate Prisma client, compile, and run locally |
| `pnpm app:build` | Generate Prisma client and compile |
| `pnpm db:generate` | Regenerate Prisma client |
| `pnpm db:migrate --name <name>` | Create/apply a development migration |
| `pnpm db:deploy` | Apply checked-in migrations |
