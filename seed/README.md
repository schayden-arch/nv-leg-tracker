# Airtable export: 2027 Nevada Legislature tracker

Base: appQIr5iAXqbXScnD
Export taken: Monday Dec 14, 2026, about 3:05 PM PT
Mode: read only. No record, field, table, view, interface, or automation in Airtable was created, changed, or deleted.

## Files

| File | Contents |
|---|---|
| schema.json | Every table with ids, primary field, field ids, names, types, full field config, select options, linked table targets and inverse link ids, plus every view with its filters, sorts, and groups. Also holds the interfaces and automations listings. |
| Bills and BDRs.json / .csv | Records of that table |
| Legislators.json / .csv | Records of that table |
| Committees.json / .csv | Records of that table |
| Hearings and Votes.json / .csv | Records of that table (empty, header only CSV) |
| Stakeholders.json / .csv | Records of that table (empty, header only CSV) |
| Tasks and Testimony.json / .csv | Records of that table (empty, header only CSV) |
| Signals.json / .csv | Records of that table |
| Deadlines.json / .csv | Records of that table |
| _raw/ | Raw API responses (tables_meta.json, schema_detail.json, views.json, pages.json, automations.json, per table records keyed by field id) and build.py, which regenerates the JSON and CSV files. |

JSON record shape: { id, createdTime, fields: {field name: raw value}, linkedRecordIds: {link field name: [record ids]}, fieldsById: {field id: raw value} }.
Single select values are objects {id, name, color}. Multiple selects and linked records are arrays of such objects; linked records carry {id, name}, where name is the linked record's primary field.
CSV: record_id, created_time, then one column per field in schema order. Selects show the option name. Linked records show "Name (recId)", separated by "; ". Checkboxes show true or blank. Datetimes are as returned by the API (UTC).

## Record counts

| Table | Table id | Exported | API totalRecordCount | Fields |
|---|---|---|---|---|
| Bills and BDRs | tblR03NjdBJPlPxqd | 897 | 897 | 30 |
| Legislators | tblIYxzyAzvsypDeb | 63 | 63 | 14 |
| Committees | tblPaIjUVgAxk2HIf | 22 | 22 | 11 |
| Hearings and Votes | tblecERs0dnAYfRHC | 0 | 0 | 10 |
| Stakeholders | tblVHpHJvLKLRBARt | 0 | 0 | 5 |
| Tasks and Testimony | tbldpMxtUZAZrjKW2 | 0 | 0 | 8 |
| Signals | tblD1yOpAZIGERK9N | 5 | 5 | 7 |
| Deadlines | tblhmICpV98ROQdRq | 4 | 4 | 3 |
| Total | | 991 | 991 | |

Every table came back in a single page with no nextCursor, and record ids are unique within each table. CSV row counts match the JSON counts.

## Key fields

Bills and BDRs (primary: BDR Number):
BDR Number, Bill Number, Title or Summary, Requester, House (Assembly, Senate, Other), Requester Type (Legislator, Committee, Governor, Agency, Local Government, Other), Status (BDR, Prefiled, Introduced, In Committee, Passed Committee, Passed House of Origin, In Second House, Passed Both, Enrolled, Signed, Vetoed, Died, Withdrawn), Fiscal Note (Yes, No, Unknown), Fiscal Note Detail, Text Posted, Issue Tags (Taxes, Business Regulation, Insurance and Liability, Labor, Elections and Voting, Energy and Data Centers, Guns, Education, Health Care, Immigration, Other), Priority (High, Medium, Low, None), Position (Support, Oppose, Watch, Neutral, Undecided), Plain English Summary, Pro Business Lens, NELIS Link, Date Requested, Last Checked, Governor Agenda, Notes.
Links: Sponsor to Legislators, Current Committee to Committees, Hearings and Votes, Stakeholders, Tasks and Testimony, Signals.
Computed: Next Hearing (rollup), Open Tasks (count), Last Vote Date (rollup), Vote Results (rollup).

Legislators (primary: Name): House, District, Party (Democratic, Republican, Nonpartisan, Vacant), Leadership Role, Counties, Relationship (Ally, Persuadable, Opposed, Unknown), Staff Contact, NELIS Profile, Notes. Links: Sponsored Bills, Chair Of, Vice Chair Of, Committees.

Committees (primary: Name): House (Assembly, Senate, Joint), Meeting Days, Room, Agenda Link, Notes. Links: Bills, Chair, Vice Chair, Members, Hearings and Votes.

Hearings and Votes (primary: Event): Type (Hearing, Work Session, Floor Vote), Date and Time (Pacific), Outcome, Vote Count, Notes, Vote Summary (formula). Links: Bills, Committee, Tasks and Testimony.

Stakeholders (primary: Name): Type (Business Group, Trade Association, Advocacy Group, Client, Ally, Opponent, Agency, Local Government, Other), Contact Person, Notes. Link: Bills.

Tasks and Testimony (primary: Task): Type (Testimony, Written Testimony, Call Member, Alert, One Pager, Other), Due Date, Owner, Status (To Do, In Progress, Done), Attachment. Links: Bill, Hearing.

Signals (primary: Signal): Source (X, News, Press Release, Other), URL, Date, Matched, Notes. Link: Bill.

Deadlines (primary: Deadline): Date, Description.

## Views and dashboard or interface info

Interfaces: none. listPagesForBase returned no interfaces, no pages, no draft pages, and no forms.
Automations: none.
Views:
* Bills and BDRs: Grid view; Dashboard (grid, hides Status Withdrawn, Died, Vetoed; sorted by Next Hearing then Priority); By Position (kanban, hides Withdrawn and Died); By Priority (Priority not empty, grouped by Priority); By Committee (Current Committee not empty, grouped by House and Current Committee); By Sponsor (Sponsor not empty, grouped by Sponsor); New This Week (Date Requested in past week); Governor Agenda (checkbox true); Governor Requests (Requester Type Governor); No Text Yet (Text Posted false and Status not Withdrawn); Withdrawn or Dead (Status Withdrawn, Died, or Vetoed).
* Legislators: Grid view; By House and Party.
* Committees: Grid view.
* Hearings and Votes: Grid view; Hearing Calendar (calendar).
* Stakeholders: Grid view.
* Tasks and Testimony: Grid view; Open Tasks (kanban); Due Soon.
* Signals: Grid view; Unmatched (Matched false).
* Deadlines: Grid view; Calendar.
The separate dashboard Page mentioned for this tracker (cursor.com/canvas/...) is a Grok Bot Page, not part of the Airtable base, and was not exported here.

## Oddities found

Bills and BDRs
* No duplicate BDR Numbers and no duplicate Bill Numbers. Every BDR Number is filled. 204 rows have a Bill Number (AB1 to AB106, SB1 to SB97, AJR1).
* Status is consistent with Bill Number: all 204 Prefiled rows have a Bill Number; all 688 BDR rows and all 5 Withdrawn rows do not. Status values in use: BDR 688, Prefiled 204, Withdrawn 5.
* BDR Number format varies by design: most are "NN NNN" with a space, some have no subject prefix ("931"), some are Senate prefixed ("S 779"), 6 are "R NNN" (for example R 208, which is AJR1), and one is "C 404". Keep the space form on migration; the pending file uses "32-754" style raw values alongside the space form.
* 4 Prefiled rows have Text Posted unchecked: AB104 (BDR 54 21), AB105 (BDR 19 44), AB106 (BDR 25 327), SB97 (BDR 24 642).
* 1 numbered bill has no Current Committee: SB1 (BDR S 605, requester Legislative Counsel).
* 363 rows have no Sponsor link. 38 of them are Requester Type Legislator: 31 are former members not on the 84th roster (28 noted "not a member", 3 noted "not matched"), 5 are "Assembly Minority Leader" office requests, and 2 are "Speaker of the Assembly" requests with no note. The other 325 are Committee, Agency, Local Government, Governor, or Other requesters.
* Empty on every row: Priority, Position, Plain English Summary, Pro Business Lens, Governor Agenda. Issue Tags empty on 414 of 897. Notes filled on 36.
* NELIS Link, Fiscal Note Detail: filled on the 204 numbered bills only. Fiscal Note: Unknown 693, Yes 144, No 60.
* Last Checked: 733 rows on 2026-12-08, 4 on 2026-12-09, 160 on 2026-12-14.
* Many BDR titles repeat verbatim across different BDRs (for example "Revises provisions relating to education." 66 times). These are distinct requests, not duplicates.
* Linked record ids: no dangling links; every Sponsor and Current Committee link points to an exported Legislators or Committees record. No row has more than one Sponsor or more than one Current Committee.

Legislators
* 63 rows: 61 members plus Vacant Senate District 6 and Vacant Assembly District 3 (Party = Vacant).
* Relationship and Staff Contact empty on all rows. Leadership Role filled on 20.

Committees
* 22 rows, 11 per house. Meeting Days and Room empty on all rows.
* Both Committees of the Whole have no Chair, Vice Chair, or Members linked, by design. Senate Judiciary has no Vice Chair linked (Shea Backus listed pending appointment to SD6).

Signals
* 5 rows. Matched is unchecked on all 5, including the Hampton Safe Access Act signal, which is linked to BDR 23 704 but noted as not confirmed.

Other tables
* Hearings and Votes, Stakeholders, Tasks and Testimony: 0 records.
* Deadlines: 4 rows; sine die May 31, 2027.

Outside the base
* nvleg_pending/skipped_bdrs_for_new_db.json (placed in this folder by another agent) holds 183 BDRs that could not be added to Airtable. None of them match a BDR Number already in the base, and there are no duplicates within the file. If added, the total would be 897 + 183 = 1,080 Bills and BDRs rows.
* conventions_from_nevada_legislature_bot.md in this folder is also from another agent and describes tracker conventions and the daily scan.
