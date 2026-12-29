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

## Recommended positions

`POST /api/ingest/evaluations`

One object, a list, or `{ "evaluations": [...] }`, up to 1,500 at a time. This is a recommendation only. It never changes the owner's own position, and human-only fields are rejected.

```json
{
  "bill": "AB13",
  "ai_position": "Oppose",
  "confidence": "Medium",
  "based_on": "text",
  "why": "Two or three plain sentences on what the bill does and why this position fits a pro business, limited government view.",
  "points_for": ["Short point"],
  "points_against": ["Short point"],
  "npri_position": "Oppose",
  "npri_url": "https://nevadapolicy.org/the-page-that-states-it",
  "npri_session": "84th2027",
  "npri_note": "One sentence, in your own words, on their reason."
}
```

`ai_position` is Support, Oppose, Watch or Neutral. `confidence` is High, Medium or Low. `based_on` is `text` when the bill text was read, otherwise `title`. Use `bdr` in place of `bill` for a request with no number.

Send `npri_position` (Support, Oppose or Neutral) only when Nevada Policy, formerly the Nevada Policy Research Institute, has published a position on this exact bill in the 2027 session. It needs `npri_url` on nevadapolicy.org and `npri_session` set to `84th2027`, because bill numbers start over every session. Leave it out when there is none. Never infer it.

When Nevada Policy supports or opposes a bill, that is the position the desk recommends. The AI position is recommended only when Nevada Policy has none or is neutral.

Every bill already shows a recommendation without this endpoint. Bills filed by December 28, 2026 were each read from the official digest and weighed against Nevada Policy's record (`data/first-reads.json`). Every other request gets a first look from its title, the record on that subject and who asked for it (`lib/first-read.ts`). A saved review replaces that first read, except that a review marked `title` does not replace a read of the digest. So the useful work here is new bills and new versions, read from the text.

### How to decide `ai_position`

The owner's view almost always matches Nevada Policy, so judge each bill the way it would. `data/nevada-policy.json` holds its view, what it backs, what it fights and its past bills for every subject, each with a link. The app shows the same thing at `/playbook`.

1. Match the bill to a subject in that file and to the closest past bill. If a past bill did the same thing, take the same side with High confidence and name that bill and its year in `why`.
2. With no close match, ask these in order. Does it widen or narrow what people and businesses may do? Did government cause the problem it wants to fix? Is it lower cost for everyone, or a deal for a few? Does it open or close public records, meetings and money? Is the money one time or permanent?
3. Pro market is not the same as pro business. Nevada Policy opposes film credits, targeted abatements, stadium money and grants to named groups even when a business gains.
4. New taxes, fees, licenses, mandates on employers, price or rent limits, coverage mandates and wider public bargaining are Oppose. Lower fees, fewer licenses, license compacts, school choice, open government, limits on agency rules and freer building are Support.
5. A bill that does some of each is Watch, with the part to split out named in `why`. Pure housekeeping is Neutral.
6. Read the amendment before keeping an old side. Nevada Policy moves when a bill changes.

7. Check whether the bill was tried before. `data/past-bills.json` has the earlier versions found by December 29, 2026, with votes and outcomes. For a newer bill, search its title in the 2025 and 2023 bill lists on NELIS. If it matches, say so in `why` with the old number, the year, the floor votes and how it ended.

A past position is context, not a position on a 2027 bill. Put it in `why`, never in `npri_position`.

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

## POST /api/ingest/legislators

Same bearer token and the same single-object or `{ "items": [...] }` batch rules. More than 200 items returns 400. Human-only fields, including `notes`, `relationship`, `staffContact`, `position`, and `priority`, fail that item and write nothing.

```json
{
  "name": "Natalia Jordan",
  "house": "Assembly",
  "district": 3,
  "party": "Democratic",
  "leadershipRole": null,
  "counties": "Clark (Part)",
  "nelisProfile": "https://www.leg.state.nv.us/App/Legislator/A/Assembly/84th2027/3",
  "photoSourceUrl": null,
  "airtableId": "recEXAMPLE",
  "aliases": ["N. Jordan"],
  "replaces": "Vacant Assembly District 3",
  "changeDate": "2026-12-16",
  "sourceNote": "NELIS roster"
}
```

`name`, `house` (`Assembly` or `Senate`), and `district` are required. `party` is `Democratic`, `Republican`, `Nonpartisan`, or `Vacant`. `replaces`, `changeDate`, and `sourceNote` are not stored as columns. `aliases` are merged into `legislator_aliases`.

Matching, in order:

1. `airtableId`, when it matches a legislator who is not a vacant placeholder.
2. Exact case-insensitive `name`, ignoring vacant placeholders. A member who changes chamber keeps the same row, so sponsorships and committee memberships stay attached.
3. `airtableId` or `(house, district)` when that row is vacant (`party` is `Vacant` or the name starts with `Vacant`). The vacant row is updated in place.
4. Otherwise a new row is inserted. If a different non-vacant legislator still holds that seat, the new row is still inserted and the result includes a warning. The outgoing row is not renamed and its bills are not moved.

When the matched member moves onto a seat held by a separate empty vacant placeholder, that placeholder is deleted if it has no sponsorships and no committee memberships. `notes`, `relationship`, and `staff_contact` are never written. Posting the same payload again returns `"action": "unchanged"`. A create or update writes a `change_log` row.

```json
{ "ok": true, "id": "…", "action": "updated", "changed": ["house", "district"], "warnings": [] }
```

## POST /api/ingest/committees

Same bearer token, batch rules, and human-only rejection. Upsert by `airtableId` when it matches, otherwise by case-insensitive `name`. `name` is required. `house` is `Assembly`, `Senate`, or `Joint`.

```json
{
  "name": "Senate Judiciary",
  "house": "Senate",
  "meetingDays": "Monday",
  "room": "Room 2134",
  "agendaLink": "https://www.leg.state.nv.us/App/NELIS/REL/84th2027/Committee/1/Overview",
  "airtableId": "recEXAMPLE",
  "replaceMembers": false,
  "members": [
    { "legislatorName": "Shea M. Backus", "role": "vice_chair" },
    { "legislatorId": "…", "role": "member" }
  ]
}
```

`members` is optional. Each member needs `role` (`chair`, `vice_chair`, or `member`) and either `legislatorId` or `legislatorName`. A name matches one legislator by exact name, normalized name, or alias. A matched member is upserted into `committee_memberships` with `source` set to `ingest`. An unknown name is returned in `warnings` and the committee row is kept. `replaceMembers` defaults to false. When it is true and every member matched, memberships missing from the list are removed. If any name failed to match, the removal is skipped and the result says so. Posting the same payload again returns `"action": "unchanged"`. A create or update writes a `change_log` row.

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

Stores NELIS bill PDFs. The same bearer token as the other jobs. The token stays in the environment. This route does not change the Airtable bill scan.

The Nevada Legislature bot posts its feed unchanged: a JSON array of bill entries. Send the full list or only the entries that changed. The body can be up to 4 MB and 1,500 entries. The seed copy of the 2026-12-15 list is `data/bill-pdf-backfill-2026-12-15.json`.

```json
[
  {
    "bill": "AB 1",
    "bill_raw": "AB1",
    "bdr": "43 156",
    "bill_key": "13014",
    "nelis_url": "https://www.leg.state.nv.us/App/NELIS/REL/84th2027/Bill/13014/Overview",
    "pdf_url": "https://www.leg.state.nv.us/Session/84th2027/Bills/AB/AB1.pdf",
    "version": "As Introduced",
    "versions": [
      {
        "version": "As Introduced",
        "pdf_url": "https://www.leg.state.nv.us/Session/84th2027/Bills/AB/AB1.pdf",
        "posted_date": "2026-10-26",
        "http_status": 200,
        "pdf_ok": true
      }
    ],
    "text_posted": true,
    "checked_at": "2026-12-15T14:31:58-08:00",
    "airtable_record_id": "recEXAMPLE",
    "on_prefiled_list": true,
    "notes": []
  }
]
```

`bill_raw` is the upsert key (`AB1`, `SB96`). A bill already stored under that number, or under `bdr` when the number is still blank, is updated in place. `bill_key` matches a NELIS overview URL that contains `/Bill/{bill_key}/`. A bill that is in the feed and not in the desk is created from `bill_raw`, `bdr`, `nelis_url`, `airtable_record_id`, and `on_prefiled_list`, and listed in `created`. An entry with no matching row and no `bdr` is returned in `failed` and is not dropped. `notes` are not written onto the bill.

Each object in `versions` is fetched. `pdf_url` on the entry is used when `versions` is empty. `version` is stored as the label. Kind and order come from that string: `As Introduced` or `Introduced` is introduced, `1st Reprint` or `Reprint 2` is that reprint, an amendment phrase with a number is that amendment, and `Enrolled` or `As Enrolled` is enrolled. A phrase the desk cannot classify is returned as a failed result. A version with `pdf_ok: false` or an `http_status` other than 200 is recorded as missing and is not fetched.

`pdf_url` must be `https` on `www.leg.state.nv.us`, `leg.state.nv.us`, or `archive.leg.state.nv.us`, and the path must end in `.pdf`. Any other host is rejected and not fetched. Redirects stay on those hosts. An unchanged file is skipped when the ETag or Last-Modified header matches, or when the sha256 matches a copy already stored for that bill. The same bytes with a new NELIS label keep one row and take the new label. A new hash is a new version. The PDF bytes stay in the database and are served only to a signed-in viewer at `GET /api/bill-text/{id}`.

`posted_date` is a `YYYY-MM-DD` calendar date, or null. When it is present it is stored on that version and shown in the version picker, including when the PDF bytes are unchanged. A null `posted_date` leaves the stored date as it is. The date is the introduction date for As Introduced, the history-line date for a reprint, and the enrolled date for As Enrolled.

A newly stored version writes a change-log row. A watched bill also gets a `version` alert. Creating a bill from the feed writes a change-log row and does not alert.

```json
{
  "ok": true,
  "scanned": 0,
  "fetched": 1,
  "unchanged": 213,
  "missing": 0,
  "extractFailed": 0,
  "failed": [],
  "created": [{ "bill": "SB96", "bdr": "17 40", "id": "…" }],
  "results": [
    { "ok": true, "bill": "AB1", "version_label": "As Introduced", "url": "https://www.leg.state.nv.us/Session/84th2027/Bills/AB/AB1.pdf", "action": "unchanged" }
  ]
}
```

`action` is `stored`, `unchanged`, or `missing`. A failed version has `"ok": false` and an `error`. The array returns HTTP 200 with a result per version. A missing or wrong token returns 401 and `{ "error": "unauthorized" }`.

`{}` or `{ "scan": true }` still checks numbered bills by the NELIS filename pattern (`SB105.pdf`, `SB105_R1.pdf`, `SB105_EN.pdf`) and stops at the first missing reprint. That scan does not guess amendment filenames. A short push still works and does not scan unless `scan` is true. More than 200 short items returns 400.

```json
{ "scan": false, "items": [ { "bill": "SB105", "version_label": "1st Reprint", "url": "https://www.leg.state.nv.us/Session/84th2027/Bills/SB/SB105_R1.pdf" } ] }
```

## POST /api/jobs/fetch-news

Same bearer token. There is no in-app scheduler, so an outside job calls this. `?perBill=0` fetches only the standing feeds. A run stops at its time budget and continues on the next call. Items that are not Nevada legislative or political coverage are skipped. The Nevada Independent stays the highest-weighted source.
