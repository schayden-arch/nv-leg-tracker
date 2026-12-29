# Review checklist

This note is for an outside code reviewer. The app is a private desk for one owner, covering the 2027 Nevada Legislature (84th Session).

## Architecture

The app is Next.js 15 (App Router, React 19) on managed Postgres. `cursor-app.json` sets `"database": "postgres"`. The platform creates the database and injects `DATABASE_URL` for the build and for the running app. Local development uses the same variable from `.env.local`. Names starting with `DATABASE_URL`, `POSTGRES_`, `PG`, and `NEON_` are reserved and must not be reused as custom secrets.

`npm run build` does three things in order: compile the Next.js app, run `scripts/migrate.mjs`, then run `scripts/post-migrate.mjs`. Grok Build production does not set `APP_STAGE`, so those steps run on publish. `instrumentation.ts` runs the same idempotent bootstrap when the process starts, once for each release: it records a `release:` row in `schema_migrations` and later starts skip it. Instrumentation logs a bootstrap failure and keeps serving; it does not throw, because a missing runtime script previously crashed every route with a raw 500. `GET /api/health` reports database connectivity and bill, legislator, committee, and signal counts.

Migrations are the SQL files in `migrations/`, applied in filename order. The migrate script records each file in `schema_migrations` and takes advisory lock `84012027` so overlapping builds do not apply the same file twice. If the bill table is empty, the post migrate step imports `seed/` once. Later builds leave an existing bill table alone. Official photo URLs are filled only for legislators that still have none.

Main modules:

- `app/` pages and route handlers
- `lib/queries.ts` reads for the desk, the timeline, and the activity chart
- `lib/ingest.ts` writes from the outside scan
- `lib/auth.ts` decides who gets in; `lib/session.ts`, `lib/password.ts`, `lib/login-actions.ts` and `lib/login-limit.ts` are the app's own sign in
- `lib/suite.ts` lists the projects on the home screen
- `app/globals.css` holds tokens and layout; `app/liquid.css` holds the glass, and `components/liquid-motion.tsx` its motion
- `cursor/identity.ts` is the platform identity helper (do not edit it)
- `lib/human.ts` lists fields the scan must not write
- `lib/news/` fetches public feeds, matches bills, ranks sources, and applies the relevance filter
- `lib/workspace.ts` and `lib/workspace-actions.ts` notes, tasks, projects, and pages
- `lib/storage.ts` stores file bytes in Postgres
- `scripts/` migrate, seed import, and news maintenance
- `seed/` the legislative export (bills, legislators, committees, deadlines, a few real signals)
- `tests/` the vitest suite

Pages a person opens: `/`, `/bills`, `/bills/[slug]`, `/legislators`, `/legislators/[id]`, `/committees`, `/committees/[slug]`, `/calendar`, `/changes`, `/news`, `/tasks`, `/projects`, `/projects/[id]`, `/pages/[id]`.

Routes that require a signed in person: `GET /api/search`, `GET /api/news`, `GET /api/photos/[id]`, `POST /api/files`, `GET` and `DELETE /api/files/[id]`, `GET /api/reminders`, `GET /api/push/key`, `POST /api/push/subscribe`.

`GET /api/health` reports database connectivity and bill, legislator, committee, and signal counts. It returns no secrets. It is open on a public app.

Routes that require the scan token instead: `POST /api/ingest/bills`, `POST /api/ingest/legislators`, `POST /api/ingest/committees`, `POST /api/ingest/hearings`, `POST /api/ingest/signals`, `GET` and `POST /api/ingest/evaluations`, `POST /api/ingest/social-posts`, `POST /api/ingest/news`, and `POST /api/jobs/fetch-news`.

The root layout calls `requirePerson()` before any page is rendered.

## Scan token

`INGEST_TOKEN` is read only from the environment. On the published app that value must come from platform Secrets, under the name `INGEST_TOKEN`. On a developer machine it lives only in `.env.local`, which is gitignored. `.env.example` ships the variable empty. Do not commit a real value, paste it into a review, or print it in a log.

`authorized()` in `lib/ingest.ts` is the only check. If `INGEST_TOKEN` is unset, the function returns false and the route responds with HTTP 401. The caller sends `Authorization: Bearer` plus the token. The function compares the two values with `timingSafeEqual` after requiring the same length. A missing header, a wrong scheme, or a wrong value is HTTP 401.

Every ingest route and `POST /api/jobs/fetch-news` call `authorized()` before doing work. Nothing in the app logs the header or the token. Migrate, import, and news scripts print counts and feed names only.

To rotate the token: generate a new random value, replace the platform secret named `INGEST_TOKEN`, and update the scanner that posts to this app. The next request is checked against the new value, so the old value stops working. Repeat the same change in `.env.local` for local runs. Do not write the new value into git.

On a published app the platform sign in gate still sits in front of these routes. A scanner also sends `x-cursor-app-token` to pass that gate. That header is not a substitute for `INGEST_TOKEN`. See `API.md`.

## Auth and data protections

`requirePerson()` in `lib/auth.ts` guards every page, read and write. It accepts the app's own signed session first, then a platform identity whose verified address is in `OWNER_EMAIL`. Anything else is refused, and with no `OWNER_EMAIL` nobody gets in. There is no guest view. The password is stored as a scrypt hash in `OWNER_PASSWORD_HASH`. A password changed inside the app is stored the same way in `owner_password` (`migrations/015_owner_password.sql`, `lib/credentials.ts`) and counts only while the secret it was chosen under is unchanged. The session is an HttpOnly, Secure cookie signed with `SESSION_SECRET` and tied to the current password. `migrations/014_login_attempts.sql` holds failed tries by hashed address: five lock that address for 15 minutes, sixty from anywhere lock password sign in for everyone. `app/layout.tsx` shows the sign in screen, and `requirePage()` stops a page from running on its own.

Locally, when the process is not a published app, `cursor/identity.ts` uses the simulated viewer in `cursor/identity.dev.ts`. A deployed app does not take that path.

These fields are human only, listed in `lib/human.ts`: position, priority, notes, stance, blocks, documents, attachments, files, tasks, projects, pages, reminders, checklists, and saved views. `rejectHuman()` runs before an ingest write. A key matches after the name is lowercased and underscores or hyphens are removed, so `Notes`, `saved_view`, and a saved view key written with a hyphen all count. If any of those fields are present, that item is not written. A single item returns HTTP 400. Tests for this live in `tests/human.test.ts` and `tests/ingest-guard.test.ts`.

File upload is `POST /api/files`, and only after `requirePerson()`. The cap is 25 MB (`MAX_FILE_BYTES` in `lib/storage.ts`). The handler also checks the size before reading the body into the store. The store sniffs the bytes and allows only PDF, JPEG, PNG, WebP, GIF, and plain text. Bytes are stored in `attachments.bytes`. Ingest cannot create a file.

News relevance is `isLegislativeCoverage()` in `lib/news/relevance.ts`. A story is kept when it is tied to a tracked bill or BDR by an explicit link, or when the text shows Nevada government or legislature signals (the legislature, a lawmaker, a bill number, the governor, Carson City politics, an interim committee, LCB, a legislator name, an agency, a ballot, or an election official). Sports, crime, entertainment, traffic, fluff, and national only stories are dropped unless a real legislative anchor is present. The fetch job skips failures. Ingest of an unlinked story that fails the filter throws, and a single item returns HTTP 400. The public feed filters again at read time. On the global feed, The Nevada Independent is ranked first. Tests are in `tests/news-relevance.test.ts`.

## How to run the checks and the import

From the repo root, with Postgres running and `DATABASE_URL` set (locally that means `.env.local`):

```
npm install
npm run typecheck
npm test
npm run migrate
npm run import
```

`npm run typecheck` runs the TypeScript compiler and emits no files. `npm test` runs vitest. The ingest guard test uses a throwaway database and a fixture token that exists only inside that test. `npm run import` reads `seed/` and checks the counts recorded in `seed/README.md`. Running it again is safe. Human edits to position, priority, and notes are kept. `npm run build` applies migrations, and it imports the seed only when the bill table is still empty.

## What a reviewer should check

1. `cursor/identity.ts` is untouched. Every page goes through `requirePerson()` in `app/layout.tsx` and again in the page. Every person API route calls `requirePerson()` itself. Ingest and `POST /api/jobs/fetch-news` call `authorized()` and do not treat a person session as enough.
2. `INGEST_TOKEN` is unset in `.env.example`, absent from git history, and absent from logs. An unset token fails closed (HTTP 401).
3. Posting `notes`, `priority`, `position`, `tasks`, `projects`, `pages`, or `files` to any ingest route returns HTTP 400 and writes nothing. A batch reports the failed item without writing it.
4. A sports, crime, entertainment, or national story with no Nevada government signal and no bill link is not stored. Linked bill coverage is kept. The Nevada Independent still leads the global feed.
5. `POST /api/files` rejects anything over 25 MB and rejects a type outside the allow list. Reading or deleting a file requires `requirePerson()`.
6. A second build does not apply a migration twice and does not import the seed over bills that already exist.
7. The schema has no firm or client columns. Position, priority, notes, files, tasks, projects, and pages are written only by signed in person actions.
8. Photo fetches allow only `leg.state.nv.us` hosts, follow redirects only to those hosts, and reject the generic placeholder image.
9. This file, the tests, and the commit history contain no real token. The fixture string in `tests/ingest-guard.test.ts` is not a production secret.
