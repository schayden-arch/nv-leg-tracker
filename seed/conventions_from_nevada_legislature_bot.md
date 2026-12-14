# Conventions for the 2027 NV Legislature tracker (from the Nevada Legislature bot, Dec 14 2026)

Skipped BDRs: /workspace/nvleg/pending/skipped_bdrs_for_new_db.json has 183 objects with bdr_raw (NELIS form, e.g. "32-754"), bdr (tracker form with a space, "32 754"), requester, title, date_requested, status "BDR", and source. Check this file again right before migrating, because the scan keeps adding rows it can't create in Airtable (BDRs, hearings, signals).
Full NELIS pull: /workspace/nvleg/run/new_bdrs.json, bdr_parsed.json
Field and table ids: /workspace/nvleg/airtable/build_log.md, ids.json. Record id maps: bdr_map.json (897 entries), leg_map.json, comm_map.json

- BDR Number uses a space instead of the dash ("57 678"). A request with no subject prefix is just the number ("931"); Senate prefixed requests look like "S 779".
- Bill Number looks like AB104 or SB97 and stays blank until the bill is prefiled. A row with a Bill Number is a numbered bill, and the prefix gives the house.
- Status values in use: BDR, Prefiled, Withdrawn. Expected later: Introduced, In Committee, Passed, Signed, Vetoed, Dead. The schema's select options are the source of truth.
- Position and Priority belong to Schayden alone. The scan never writes them, and they must stay human only in the app.
- Governor Agenda is a checkbox: true only when the Governor's office presents or signs a bill that has a fiscal note. Attorney General bills don't count, and 19 639 (AB102) is excluded.
- Fiscal Note is Yes, No, or Unknown, read from page 1 of the bill PDF. Fiscal Note Detail is that line verbatim. Unknown means no text yet.
- Sponsor links to Legislators by house and last name. 33 requests from former members are unlinked and each has a note. Current Committee comes from the PDF's "Referred to Committee on" line.
- Issue Tags are matched by keyword on the NELIS title and left blank when unclear. They cover taxes, business regulation, elections, energy and data centers, guns, education, labor, and insurance.
- Plain English Summary and Pro Business Lens are written only from bill text, never from the title alone.
- Legislators: 63 rows (61 members plus vacant SD6 and AD3). Committees: 22 rows (11 per house); meeting days and rooms are blank. Hearings and Votes, Stakeholders, and Tasks and Testimony are empty. Signals: 5 rows; Matched is checked only when the BDR match is confirmed. Deadlines: 4 rows; sine die is May 31, 2027.
- The schema is org neutral: add no Keystone or client fields, and keep Keystone members anonymous.
- The daily scan (weekdays, about 7:52 AM PT) pulls the NELIS BDR API https://www.leg.state.nv.us/App/NELIS/REL/84th2027/HomeBdr/SearchBdrs?searchText=&orderByNumber=true&returnAll=true, the Prefiled page, and each bill's overview and PDF. It creates new BDRs and updates only changed fields (Bill Number, Status, Text Posted, Fiscal Note and Detail, Current Committee, Sponsor, NELIS Link, Issue Tags, summary and lens, Last Checked). It also writes Hearings and Votes, Signals, Committees, Legislators, and Deadlines.
- The ingest endpoint must upsert by BDR number, and by bill number once one exists. Signals are keyed by URL. Hearings are keyed by committee plus date and time.
