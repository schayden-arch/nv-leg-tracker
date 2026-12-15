# Ingest API

Daily scans run outside this app. They post changes here. The app does not call X or a language model. It does fetch public RSS and Atom feeds when `POST /api/jobs/fetch-news` is called.

When the app is published, Grok Build sign-in sits in front of every route. A scanner also sends a Grok Build API key in `x-cursor-app-token`. That header gets the request through the sign-in gate. It is not a substitute for the ingest token below. Locally there is no gate, so only the ingest token is checked.

## Auth

```
Authorization: Bearer $INGEST_TOKEN
Content-Type: application/json
```

`INGEST_TOKEN` is an environment variable. It is not in the repository. If it is unset, every ingest call is rejected. Comparison is timing-safe. A missing or wrong token returns `401`.

```json
{ "error": "unauthorized" }
```

Position, priority, notes, files, tasks, projects, pages, reminders, checklists, and saved views are human-only. Sending any of those fields to an ingest route fails the item and writes nothing:

```json
{ "ok": false, "error": "human-only fields cannot be ingested: position, priority, notes" }
```

## Shape

Send one object, or many:

```json
{ "items": [ { "...": "..." }, { "...": "..." } ] }
```

A single object returns one result. If that one item fails, the HTTP status is 400. A batch returns 200 even when some items fail. A batch of more than 200 items returns 400 and writes nothing:

```json
{
  "ok": false,
  "results": [
    { "ok": true, "id": "…", "action": "updated", "changed": ["status"] },
    { "ok": false, "error": "bill not found for AB9999" }
  ]
}
```

`action` is `created`, `updated`, or `unchanged`. Only keys present in the JSON are written. Omitted keys stay as they are. Re-posting the same payload is safe.

## Bills

`POST /api/ingest/bills`

Upsert by `bdrNumber`. If `billNumber` is sent, an existing row with that bill number is the same target. If the two keys point at different rows, the item returns a conflict and neither row changes.

Create requires `bdrNumber`. A new row starts as status `BDR` unless `status` is sent. A status change appends `status_history` and a change-log row. Every other changed field is a change-log row with source `ingest`.

```json
{
  "bdrNumber": "54 21",
  "bdrRaw": "54-21",
  "billNumber": "AB104",
  "title": "Revises provisions relating to health care.",
  "requester": "Assemblymember Example",
  "house": "Assembly",
  "requesterType": "Legislator",
  "status": "Introduced",
  "textPosted": true,
  "plainEnglishSummary": "Short read of the posted text.",
  "proBusinessLens": "What the text changes for businesses.",
  "nelisLink": "https://www.leg.state.nv.us/App/NELIS/REL/84th2027/Bill/AB104",
  "dateRequested": "2026-08-01",
  "lastChecked": "2026-12-14",
  "governorAgenda": false,
  "fiscalNote": "Yes",
  "fiscalNoteDetail": "The fiscal note on page 1, copied verbatim.",
  "issueTags": ["Health Care"],
  "sponsorName": "Erica P. Roth",
  "committeeName": "Assembly Commerce and Labor"
}
```

Allowed values:

- `house`: Assembly, Senate, Other
- `requesterType`: Legislator, Committee, Governor, Agency, Local Government, Other
- `status`: BDR, Prefiled, Introduced, In Committee, Passed Committee, Passed House of Origin, In Second House, Passed Both, Enrolled, Signed, Vetoed, Died, Withdrawn
- `fiscalNote`: Yes, No, Unknown
- `issueTags`: Taxes, Business Regulation, Insurance and Liability, Labor, Elections and Voting, Energy and Data Centers, Guns, Education, Health Care, Immigration, Other

`sponsorLegislatorId` may be sent instead of `sponsorName`. The name must match one legislator. Sending a sponsor replaces the primary sponsor and leaves cosponsors in place. `committeeName` sets the current referral. An unknown committee name is created.

A partial update, which does not touch the title, sponsor, or notes:

```json
{ "bdrNumber": "54 21", "lastChecked": "2026-12-15" }
```

```json
{ "ok": true, "id": "…", "action": "updated", "changed": ["last_checked"], "warnings": [] }
```

Posting that body again returns `"action": "unchanged"`.

## Signals

`POST /api/ingest/signals`

Upsert by `url`.

```json
{
  "url": "https://thenevadaindependent.com/article/example",
  "signal": "Headline as the scan saw it",
  "source": "News",
  "date": "2026-12-11",
  "matched": false,
  "scanNotes": "BDR number not in the story.",
  "bdrNumber": "23 704"
}
```

`source` is X, News, Press Release, or Other. `scanNotes` is the scanner's own note. `notes` is human-only and is rejected. `bdrNumber` or `billNumber` links a bill. Omit both to leave the link alone. Send JSON `null` for both to clear it. `matched` stays false until the scan is sure.

## Social posts

`POST /api/ingest/social-posts`

Upsert by `url`. This is the only way posts enter the app.

```json
{
  "url": "https://x.com/example/status/1",
  "authorHandle": "example",
  "authorType": "reporter",
  "text": "What the post said.",
  "postedAt": "2026-12-11T18:04:00Z",
  "engagement": { "likes": 12, "reposts": 3, "replies": 1, "quotes": 0 },
  "sentiment": "neutral",
  "sentimentScore": 0.05,
  "billNumbers": ["AB104"],
  "bdrNumbers": ["54 21"]
}
```

- `authorType`: reporter, legislator, org, other. Required when the URL is new.
- `sentiment`: positive, negative, or neutral.
- `sentimentScore`: number from -1 to 1.
- Engagement counts are integers, zero or greater.
- `billNumbers` and `bdrNumbers`, when either key is present, replace the post's bill links. Omit both to leave links alone.

## Hearings

`POST /api/ingest/hearings`

Upsert by committee name plus `startsAt`. Same committee and same timestamp is the same hearing. Agenda items are the bills on that hearing. Votes hang off the hearing and store one row per member.

```json
{
  "committee": "Assembly Commerce and Labor",
  "startsAt": "2027-02-04T09:00:00-08:00",
  "type": "Hearing",
  "event": "Sample hearing posted by the scan",
  "outcome": null,
  "scanNotes": "Not an official NELIS agenda.",
  "agenda": [
    { "billNumber": "AB104", "bdrNumber": "54 21", "sortOrder": 1 }
  ],
  "votes": [
    {
      "billNumber": "AB104",
      "outcome": "Do pass",
      "yea": 8,
      "nay": 5,
      "takenAt": "2027-02-04T11:10:00-08:00",
      "members": [
        { "legislator": "Erica P. Roth", "vote": "yea" }
      ]
    }
  ]
}
```

`type` is Hearing, Work Session, or Floor Vote. Member `vote` is yea, nay, excused, absent, or not_voting. `agenda` replaces the agenda when the key is present. `members` replaces that vote's member rows when the key is present. Other vote fields update only when sent.

An unknown committee name is created. An unknown bill number fails that hearing item. An unknown member name does not. The hearing, its agenda, and the members who match are saved, and the result includes `unknown member: ` plus the name. Matching is the exact name, or the same name after punctuation and a suffix such as Jr are removed, or a row in `legislator_aliases`. A last-name fragment is not enough. `scanNotes` on a hearing or a vote is the scanner's note. `notes` is rejected.

## POST /api/ingest/amendments

Upserts amendments and versions for one bill. An amendment is keyed by bill plus `number`. A version is keyed by bill plus `label`. Both lists are newest-first on the bill page. A watched bill gets an alert for each row.

```json
{
  "billNumber": "AB104",
  "amendments": [
    { "number": "1", "house": "Assembly", "proposedBy": "Smith", "adopted": true, "adoptedAt": "2027-03-01T10:00:00-08:00", "url": "https://example.com/a1" }
  ],
  "versions": [
    { "label": "As introduced", "postedAt": "2027-02-01T09:00:00-08:00", "url": "https://example.com/v1" }
  ]
}
```

`adopted` defaults to false. `notes` and other human fields are rejected. A missing bill returns an error for that item.

## POST /api/ingest/news

Upserts one story into the same ranked feed as the RSS fetch. Keyed by `url`. Only sent fields change.

```json
{
  "url": "https://example.com/story",
  "source": "The Nevada Independent",
  "sourceType": "news",
  "author": "Jane Reporter",
  "publishedAt": "2026-12-02T15:00:00Z",
  "title": "AB104 clears committee",
  "excerpt": "The bill moved.",
  "sentiment": "support",
  "aiSummary": "One or two sentences from the outside scan.",
  "billNumbers": ["AB104"],
  "bdrNumbers": ["52-596"]
}
```

`sourceType` is news, press_release, op_ed, or social. `sentiment` is support, oppose, neutral, or mixed. A story that is not Nevada legislative or political coverage is rejected, unless `billNumbers` or `bdrNumbers` ties it to a tracked bill, or the story already on file is already linked or already relevant. A later post may send only `url` and `aiSummary`. Sports, crime, entertainment, and national-only items are not stored. A summary for a Nevada Appeal URL is dropped: that publisher's text is never stored as an AI summary. Two posts with the same `canonicalUrl` become one row. Social posts still go to `POST /api/ingest/social-posts`, which now also accepts `aiSummary`.

## POST /api/jobs/alerts

Sends push for alerts that have not been pushed. The header is `Authorization: Bearer $INGEST_TOKEN`. An alert is written during ingest when a watched bill (priority, position, or a list) gets a hearing, a status change, a vote, an amendment, a new version, or a fiscal-note change. Each type can be turned off in the inbox.

## POST /api/jobs/reminders

Sends reminders that are due. The header is `Authorization: Bearer $INGEST_TOKEN`. Call it from a scheduler so a reminder still fires when the desk is closed. A reminder time is Pacific local time. Moving `reminder_at` clears the sent flag so the new time can fire.

## POST /api/jobs/export

Same JSON as `GET /api/export`. The header is `Authorization: Bearer $INGEST_TOKEN`. The file is the human data: stances, notes, tasks, projects, pages, views, watchlists, legislator notes, and file names. File bytes are not included.

## POST /api/jobs/bill-text

Checks NELIS for bill PDFs and stores each new version. The same bearer token as the other jobs. The token stays in the environment. This route does not change the Airtable bill scan.

Send `{}` or `{ "scan": true }` to check every numbered bill. The check requests, in order, and stops early:

- `https://www.leg.state.nv.us/Session/84th2027/Bills/{prefix}/{bill}.pdf` (introduced), for example `https://www.leg.state.nv.us/Session/84th2027/Bills/SB/SB105.pdf`
- `{bill}_R1.pdf`, `{bill}_R2.pdf`, and so on, until one reprint is missing (at most six)
- `{bill}_EN.pdf` (enrolled)

If the introduced PDF is missing, reprints and the enrolled file are not requested. Amendment filenames are not guessed. Post those URLs in `items`.

A call that includes `items` does not scan every bill unless `scan` is true. Use that for the Nevada Legislature bot feed. One object, or `{ "items": [ ... ] }`. More than 200 items returns 400 and writes nothing.

```json
{
  "scan": false,
  "items": [
    {
      "bill": "SB105",
      "version_label": "Amendment 1",
      "url": "https://www.leg.state.nv.us/Session/84th2027/Bills/SB/SB105_A1.pdf"
    }
  ]
}
```

`bill` is the bill number, such as `SB105` or `SB 105`. `version_label` is one of:

- `Introduced`
- `Reprint N` where N is 1 through 99
- `Amendment N` where N is 1 through 99
- `Enrolled`

If `version_label` is omitted, the PDF filename is used. `SB105.pdf` is Introduced, `SB105_R1.pdf` is Reprint 1, `SB105_EN.pdf` is Enrolled, and `SB105_A1.pdf` is Amendment 1.

`url` must be `https` on `www.leg.state.nv.us`, `leg.state.nv.us`, or `archive.leg.state.nv.us`, and the path must end in `.pdf`. Any other host is rejected and not fetched. Redirects are followed only to those hosts.

An unchanged file is skipped when the ETag or Last-Modified header matches the stored copy, or when the sha256 of the bytes matches a copy already stored for that bill. A new hash is a new version. The stored row keeps the version label, kind, source URL, fetched time, sha256, byte size, and page count. The PDF bytes stay in the database and are served only to a signed-in viewer at `GET /api/bill-text/{id}`. That route is not a public file URL.

A newly stored version writes a change-log row. A watched bill (a position, a priority, or a list) also gets a `version` alert. A bill that is not watched does not.

```json
{
  "ok": true,
  "scanned": 204,
  "fetched": 1,
  "unchanged": 200,
  "missing": 408,
  "extractFailed": 0,
  "failed": [],
  "results": [
    { "ok": true, "bill": "SB105", "version_label": "Amendment 1", "url": "https://www.leg.state.nv.us/Session/84th2027/Bills/SB/SB105_A1.pdf", "action": "stored" }
  ]
}
```

`results` is the pushed list. `scanned`, `fetched`, `unchanged`, and `missing` include the scan. `action` is `stored`, `unchanged`, or `missing`. A failed item has `"ok": false` and an `error`. One posted object that fails returns HTTP 400. A batch returns HTTP 200 with a result per item. A missing or wrong token returns 401 and `{ "error": "unauthorized" }`.

To scan every bill and accept a push in the same call:

```json
{ "scan": true, "items": [ { "bill": "SB105", "version_label": "Amendment 1", "url": "https://www.leg.state.nv.us/Session/84th2027/Bills/SB/SB105_A1.pdf" } ] }
```

## POST /api/jobs/fetch-news

Same bearer token. There is no in-app scheduler, so an outside job calls this. `?perBill=0` fetches only the standing feeds. A run stops at its time budget and continues on the next call. Items that are not Nevada legislative or political coverage are skipped. The Nevada Independent stays the highest-weighted source.
