# Nevada 84th bill desk

Private tracker for the 2027 Nevada Legislature (84th Session). It replaces an Airtable base that stopped at 1,000 records. One person uses it. The schema has no firm or client columns.

Do not publish this app until the owner says so. Nothing here is live.

## Stack

Next.js and Postgres. Grok Build provisions the database when this repo is published, because `cursor-app.json` asks for Postgres and `npm run build` applies `migrations/`. The published app reads `DATABASE_URL` from the platform. Locally the same code uses a Postgres URL in `.env.local`.

Sign-in is Grok Build's app identity helper in `cursor/identity.ts`. Pages call `requireIdentity`. There is no password form. A published private app admits only the people invited in the Apps dashboard. Leave that list at the owner.

The ingest API is separate. Scanners send `Authorization: Bearer $INGEST_TOKEN`. See [API.md](API.md). Position, priority, and bill notes live on `bill_stances`. Ingest has no writer for that table.

## Database

Managed Postgres on publish. One database per app. The platform injects `DATABASE_URL` for the build (migrations) and for the running app. Names starting with `DATABASE_URL`, `POSTGRES_`, `PG`, and `NEON_` are reserved, so they cannot be reused as custom secrets.

Published limits are not documented: no row cap, storage quota, connection cap, region, or backup policy is stated on the Apps docs. That is the point relative to Airtable's 1,000-record ceiling. This import loads 1,080 bills. Enterprise plans can unpublish an idle app after a retention window, and that database cannot be recovered.

Local development uses Postgres on the machine you run, with the same migrations. The local role in `.env.example` is only for that.

## Run locally

```bash
npm install
# create a database, then:
cp .env.example .env.local
# put a real INGEST_TOKEN in .env.local
npm run migrate
npm run import
npm run dev
```

`npm run import` reads `seed/` (or a directory you pass). It is idempotent. Run it again when `seed/nvleg_pending/skipped_bdrs_for_new_db.json` grows. It checks the counts in `seed/README.md`: 897 Airtable bills plus 183 pending BDRs, 63 legislators, 22 committees, 5 signals, 4 deadlines, and empty hearings, stakeholders, and tasks.

Human edits to position, priority, and notes are kept on re-import.

## Layout

- `/` desk: status, countdowns to January 13, February 1, and May 31, 2027, priority, hearings, deadlines
- `/bills` search and filters, watchlists
- `/bills/AB104` or `/bills/bdr-54~21` bill page
- `/legislators`, `/committees`
- `/calendar`
- `/changes` built from `change_log`

## Backup

Grok Build production builds and starts migrate automatically and load the committed seed plus catch-up data when the bill table is empty. Set `APP_STAGE=preview` only on a preview that must not open the database; that build logs `migrate skipped`. Runtime bootstrap failures are logged and do not take the site down. `GET /api/health` reports whether Postgres is reachable and the current row counts.
`npm run migrate` still applies migrations on your machine.
`GET /api/export`, while signed in, downloads notes, stances, tasks, projects, pages, views, watchlists, legislator notes, and file names.
`POST /api/jobs/export` with the ingest token returns the same JSON, for a copy that lives outside this app.
There is no interactions table yet, so that list is empty.
