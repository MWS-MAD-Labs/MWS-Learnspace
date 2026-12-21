# Learnspace Staging Deployment

## Komodo Stack

Use the GitHub repository that contains the Staging branch Komodo should deploy. Set these Stack fields:

- Branch: `staging`
- Commit Hash: leave blank
- Clone Path: leave blank to use Komodo's default
- Reclone: Disabled
- Run Directory: `.`
- File Paths: `docker-compose.staging.yml`

Do not use the root `docker-compose.yml` for Staging. It only starts local development Postgres and Redis.

## Required Stack Environment

Set these in Komodo's Environment field. Keep secret values in Komodo and do not add them to Git.

| Variable | Value |
| --- | --- |
| `POSTGRES_PASSWORD` | A strong URL-safe secret. A 64-character hexadecimal value works because Compose also uses it in `DATABASE_URL`. |
| `APP_BASE_URL` | The public Staging URL ending in `/learnspace`, for example `https://app-stg.example.com/learnspace`. |
| `CORS_ORIGINS` | The same public origin without a path, for example `https://app-stg.example.com`. |
| `HUB_BASE_URL` | The public Staging Hub origin. |
| `PUBLIC_HUB_BASE_URL` | The public Staging Hub origin, supplied as a frontend build argument for the Back to Hub link. |
| `CENTRAL_API_BASE_URL` | The internal API address as Central shows it, ending with `/api/internal`. An origin alone also works: Learnspace adds the path. |
| `CENTRAL_API_TOKEN` | The Staging Learnspace token issued by Central. |

The following settings are optional:

- `CENTRAL_ORGANIZATION_ID` when Central requires the organization header.
- `LEARNSPACE_GATEWAY_ALIAS`, default `learnspace-fe`. Change it only if the gateway upstream alias is changed to match.
- `GATEWAY_NETWORK`, default `mws-unified`.
- `GOOGLE_WORKSPACE_ENABLED`, default `false`. To send mail, set it to `true`, add `GMAIL_SENDER_EMAIL`, and provide either `GMAIL_CREDENTIALS_B64` or `GOOGLE_WORKSPACE_CREDENTIALS_B64`.
  On Staging keep it `false`: guardians synced from Central can carry real parent addresses. With it off no mail leaves, report notices are recorded as failed, and Guardian Portal sign-in links are not sent.
- `GOOGLE_WORKSPACE_ADMIN_SUBJECT`, `GMAIL_SENDER_NAME` as needed by the delegated Gmail setup.

The frontend joins both the private Compose app network and the external `mws-unified` gateway network. Postgres, Redis, and the API are not published on host ports. Database, Redis, and private report media use named volumes.

## Gateway Prerequisite

The shared gateway must already be attached to `mws-unified` and have the `/learnspace/` location configured to proxy to `learnspace-fe:80`. The frontend route strips `/learnspace/` before serving the static app; the built frontend embeds `/learnspace` as its public base path.

## Before Deploying

Confirm the selected GitHub repository has the intended Staging commit on its `staging` branch. This checkout is currently on `master`, so its uncommitted deployment files do not appear in Komodo until the user publishes them to the repository's Staging branch.
