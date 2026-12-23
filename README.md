# Nevada 84th bill desk

Private tracker for the 2027 Nevada Legislature (84th Session). It replaces an Airtable base that stopped at 1,000 records. One person uses it. The schema has no firm or client columns.

Do not publish this app until the owner says so. Nothing here is live.

## Stack

Next.js and Postgres. Grok Build provisions the database when this repo is published, because `cursor-app.json` asks for Postgres and `npm run build` applies `migrations/`. The published app reads `DATABASE_URL` from the platform. Locally the same code uses a Postgres URL in `.env.local`.

The app has its own sign in screen, and nothing opens without it: no page, no read route, no export. It needs three app secrets.

1. Run `node scripts/hash-password.mjs` and type a new password. It prints `OWNER_PASSWORD_HASH` and `SESSION_SECRET`.
2. Save both as app secrets, plus `OWNER_EMAIL` with the address you sign in with.
3. Publish.

Until all three are set, the published app shows a locked screen that says so. Five wrong tries lock an address for 15 minutes. Once signed in, **Change password** sets a new one inside the app and signs other devices out. If it is lost, put a new `OWNER_PASSWORD_HASH` in the secrets and publish: that always replaces the one chosen in the app. Changing `SESSION_SECRET` signs every device out. A Grok Build viewer whose verified address is in `OWNER_EMAIL` also gets in, through `cursor/identity.ts`. Local development opens without a sign in; set `REQUIRE_LOGIN=1` to see the screen.

After sign in, `/` is the home screen with your projects. Bill Desk is the first and opens at `/desk`. To add another, follow the note at the top of `lib/suite.ts`.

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
