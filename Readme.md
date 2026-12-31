# Products API

TypeScript REST API built with Express 5. Authentication uses PostgreSQL with Prisma, short-lived RS256 access tokens signed by AWS KMS, and rotating opaque refresh tokens.

## Features

- Username/password registration and login with scrypt password hashes
- 15-minute RS256 access tokens signed by an AWS KMS asymmetric RSA key
- 30-day refresh tokens stored as SHA-256 hashes, rotated on use, and revoked on reuse
- PostgreSQL persistence managed with Prisma Migrate
- Docker Compose deployment with PostgreSQL, a migration job, API, and Nginx

## Quick start

Requirements: Node.js 22+, pnpm 11.6.0 (Corepack is supported), PostgreSQL, and an AWS KMS asymmetric RSA signing key.

```sh
corepack enable pnpm
pnpm install --frozen-lockfile
```

Copy `.env.example` to `.env`, then set `DATABASE_URL` and `KMS_ID`. The KMS key must support `SIGN_VERIFY`; the AWS identity needs `kms:Sign` and `kms:GetPublicKey`.

```sh
pnpm db:generate
pnpm db:deploy
pnpm app:develop
```

The local API listens on port `3000`. Check readiness at `http://localhost:3000/health`. For full configuration and deployment instructions, see [Setup.md](./Setup.md).

## Authentication API

| Method | Path | Purpose |
| --- | --- | --- |
| `POST` | `/api/v1/auth/register` | Create an account and issue a token pair |
| `POST` | `/api/v1/auth/login` | Authenticate and issue a token pair |
| `POST` | `/api/v1/auth/refresh` | Rotate the refresh token and issue a new access token |
| `POST` | `/api/v1/auth/logout` | Revoke the refresh-token family |

Registration and login accept:

```json
{
  "username": "sample-user",
  "password": "a-long-password"
}
```

The response contains the access token and user details. The refresh token is set in an HttpOnly cookie; browser clients must send cookies with `credentials: "include"`. Access tokens are returned with a 900-second lifetime by default. Override the access or refresh lifetime with `ACCESS_TOKEN_TTL_SECONDS` or `REFRESH_TOKEN_TTL_DAYS`.

## OpenAPI documentation

The interactive Swagger UI is available at `/api-docs`, and the generated OpenAPI 3 document is available at `/openapi.json`. Request validation and the published request schemas share the Zod definitions in `src/schemas/auth.ts`, so the register and login contracts stay aligned with runtime validation.

## Docker Compose

Set `POSTGRES_PASSWORD` and `KMS_ID` in the untracked `compose.env`, then start the stack:

```sh
docker compose --env-file compose.env up --build -d
```

Compose starts PostgreSQL, applies checked-in migrations, and then starts the API and Nginx. Nginx listens on port `80`; the API is only exposed inside the Compose network. PostgreSQL data is kept in the `postgres_data` volume.

```sh
docker compose --env-file compose.env logs -f api migrate postgres
docker compose --env-file compose.env down
```

Use an AWS workload identity in deployed environments. The Compose configuration can pass AWS credential environment variables for local development; do not commit credentials. Configure TLS before exposing authentication endpoints publicly.

## Security notes

- The application requires an **asymmetric RSA KMS key**. A symmetric HS256 key cannot be used by this RS256 implementation.
- Keep `.env` and `compose.env` out of source control; use `.env.example` as a template.
- Use HTTPS in production so the refresh cookie is protected in transit.
- Refresh tokens are not returned in JSON; they are rotated and persisted only as hashes.
