import { execSync } from "node:child_process";
import { databaseUrl, dropDatabase, recreateDatabase } from "./db";
import { afterAll, beforeAll, describe, expect, it } from "vitest";

const url = databaseUrl("nvleg_roster");
const token = "vitest-only-roster-token";

beforeAll(async () => {
  await recreateDatabase("nvleg_roster");
  process.env.DATABASE_URL = url;
  process.env.INGEST_TOKEN = token;
  execSync("node scripts/migrate.mjs", { cwd: process.cwd(), env: { ...process.env, DATABASE_URL: url }, stdio: "pipe" });
  const { getPool } = await import("@/lib/db");
  const db = getPool();
  await db.query(
    `insert into legislators (name, house, district, party, notes, relationship, staff_contact, airtable_id)
     values
       ('Vacant Assembly District 3', 'Assembly', 3, 'Vacant', 'keep this note', 'Ally', 'desk', 'rec-vacant-ad3'),
       ('Shea M. Backus', 'Assembly', 37, 'Democratic', 'her note', 'Persuadable', 'assembly desk', 'rec-backus-ad37'),
       ('Vacant Senate District 6', 'Senate', 6, 'Vacant', null, null, null, 'rec-vacant-sd6'),
       ('Outgoing Member', 'Assembly', 9, 'Republican', null, null, null, 'rec-outgoing-ad9')`,
  );
  const backus = (await db.query("select id from legislators where name = 'Shea M. Backus'")).rows[0].id;
  const outgoing = (await db.query("select id from legislators where name = 'Outgoing Member'")).rows[0].id;
  const bill = (await db.query(
    "insert into bills (bdr_number, bill_number, status, title) values ('84-37', 'AB837', 'Prefiled', 'Backus bill') returning id",
  )).rows[0].id;
  const other = (await db.query(
    "insert into bills (bdr_number, bill_number, status, title) values ('84-9', 'AB809', 'Prefiled', 'Outgoing bill') returning id",
  )).rows[0].id;
  await db.query("insert into sponsorships (bill_id, legislator_id, role, source) values ($1, $2, 'sponsor', 'import')", [bill, backus]);
  await db.query("insert into sponsorships (bill_id, legislator_id, role, source) values ($1, $2, 'sponsor', 'import')", [other, outgoing]);
  await db.query("insert into committees (name, house, airtable_id) values ('Senate Judiciary', 'Senate', 'rec-judiciary')");
}, 60000);

afterAll(async () => {
  const { getPool } = await import("@/lib/db");
  await getPool().end();
  await dropDatabase("nvleg_roster");
});

function call(path: string, body: unknown, bearer = token) {
  return new Request(`http://localhost${path}`, {
    method: "POST",
    headers: { authorization: `Bearer ${bearer}`, "content-type": "application/json" },
    body: JSON.stringify(body),
  });
}

describe("legislator and committee ingest", () => {
  it("rejects a missing, wrong, or unset token", async () => {
    const legislators = await import("@/app/api/ingest/legislators/route");
    const committees = await import("@/app/api/ingest/committees/route");
    const body = { name: "Natalia Jordan", house: "Assembly", district: 3, party: "Democratic" };
    expect((await legislators.POST(call("/api/ingest/legislators", body, "wrong-token"))).status).toBe(401);
    expect((await committees.POST(new Request("http://localhost/api/ingest/committees", { method: "POST", body: "{}" }))).status).toBe(401);
    const previous = process.env.INGEST_TOKEN;
    delete process.env.INGEST_TOKEN;
    try {
      expect((await legislators.POST(call("/api/ingest/legislators", body))).status).toBe(401);
    } finally {
      process.env.INGEST_TOKEN = previous;
    }
  });

  it("rejects human-only fields and writes nothing", async () => {
    const legislators = await import("@/app/api/ingest/legislators/route");
    const committees = await import("@/app/api/ingest/committees/route");
    const { getPool } = await import("@/lib/db");
    for (const field of ["notes", "relationship", "staffContact", "staff_contact", "position", "priority"]) {
      const denied = await legislators.POST(call("/api/ingest/legislators", {
        name: "Natalia Jordan",
        house: "Assembly",
        district: 3,
        party: "Democratic",
        [field]: "no",
      }));
      expect(denied.status, field).toBe(400);
      expect(await denied.json()).toEqual({ ok: false, error: expect.stringContaining("human-only") });
    }
    const committeeDenied = await committees.POST(call("/api/ingest/committees", { name: "Senate Judiciary", notes: "no" }));
    expect(committeeDenied.status).toBe(400);
    const seat = await getPool().query("select name, notes from legislators where house = 'Assembly' and district = 3");
    expect(seat.rows[0]).toEqual({ name: "Vacant Assembly District 3", notes: "keep this note" });
  });

  it("fills a vacant seat, moves a member without dropping sponsorships, and seats a replacement", async () => {
    const legislators = await import("@/app/api/ingest/legislators/route");
    const { getPool } = await import("@/lib/db");
    const db = getPool();

    const jordan = await legislators.POST(call("/api/ingest/legislators", {
      name: "Natalia Jordan",
      house: "Assembly",
      district: 3,
      party: "Democratic",
      counties: "Clark (Part)",
      airtableId: "rec-vacant-ad3",
      photoSourceUrl: null,
    }));
    expect(jordan.status).toBe(200);
    expect(await jordan.json()).toMatchObject({ ok: true, action: "updated" });
    const ad3 = await db.query("select name, party, notes, relationship, staff_contact from legislators where house = 'Assembly' and district = 3");
    expect(ad3.rows).toEqual([{ name: "Natalia Jordan", party: "Democratic", notes: "keep this note", relationship: "Ally", staff_contact: "desk" }]);

    const backus = await legislators.POST(call("/api/ingest/legislators", {
      name: "Shea M. Backus",
      house: "Senate",
      district: 6,
      party: "Democratic",
      nelisProfile: "https://www.leg.state.nv.us/App/Legislator/A/Senate/84th2027/6",
      photoSourceUrl: "https://www.leg.state.nv.us/Session/84th2027/legislators/Senators/Images/Backus.Shea.368.jpg",
      airtableId: "rec-vacant-sd6",
    }));
    expect(backus.status).toBe(200);
    expect((await backus.json()).action).toBe("updated");
    const moved = await db.query(
      `select l.name, l.house, l.district, l.photo_source_url, l.notes, count(s.*)::int as sponsorships
       from legislators l left join sponsorships s on s.legislator_id = l.id
       where l.name = 'Shea M. Backus'
       group by l.id`,
    );
    expect(moved.rows).toHaveLength(1);
    expect(moved.rows[0]).toMatchObject({
      house: "Senate",
      district: 6,
      photo_source_url: "https://www.leg.state.nv.us/Session/84th2027/legislators/Senators/Images/Backus.Shea.368.jpg",
      notes: "her note",
      sponsorships: 1,
    });
    expect((await db.query("select count(*)::int as n from legislators where name ilike 'Vacant Senate District 6'")).rows[0].n).toBe(0);

    const warnke = await legislators.POST(call("/api/ingest/legislators", {
      name: "Richmond Warnke",
      house: "Assembly",
      district: 37,
      party: "Democratic",
    }));
    expect(warnke.status).toBe(200);
    expect((await warnke.json()).action).toBe("created");
    const ad37 = await db.query(
      `select l.name, count(s.*)::int as sponsorships
       from legislators l left join sponsorships s on s.legislator_id = l.id
       where l.house = 'Assembly' and l.district = 37
       group by l.id order by l.name`,
    );
    expect(ad37.rows).toEqual([{ name: "Richmond Warnke", sponsorships: 0 }]);
    expect((await db.query("select count(*)::int as n from sponsorships s join legislators l on l.id = s.legislator_id where l.name = 'Shea M. Backus'")).rows[0].n).toBe(1);

    const again = await legislators.POST(call("/api/ingest/legislators", {
      items: [
        { name: "Natalia Jordan", house: "Assembly", district: 3, party: "Democratic", counties: "Clark (Part)", airtableId: "rec-vacant-ad3", photoSourceUrl: null },
        { name: "Shea M. Backus", house: "Senate", district: 6, party: "Democratic", nelisProfile: "https://www.leg.state.nv.us/App/Legislator/A/Senate/84th2027/6", photoSourceUrl: "https://www.leg.state.nv.us/Session/84th2027/legislators/Senators/Images/Backus.Shea.368.jpg", airtableId: "rec-vacant-sd6" },
        { name: "Richmond Warnke", house: "Assembly", district: 37, party: "Democratic" },
      ],
    }));
    const replay = await again.json();
    expect(replay.results.map((item: { action: string }) => item.action)).toEqual(["unchanged", "unchanged", "unchanged"]);
  });

  it("does not rename an outgoing member when the seat is still occupied", async () => {
    const legislators = await import("@/app/api/ingest/legislators/route");
    const { getPool } = await import("@/lib/db");
    const response = await legislators.POST(call("/api/ingest/legislators", {
      name: "Incoming Member",
      house: "Assembly",
      district: 9,
      party: "Democratic",
    }));
    const body = await response.json();
    expect(body.action).toBe("created");
    expect(body.warnings.join(" ")).toMatch(/Outgoing Member/);
    const rows = await getPool().query(
      `select l.name, count(s.*)::int as sponsorships
       from legislators l left join sponsorships s on s.legislator_id = l.id
       where l.house = 'Assembly' and l.district = 9
       group by l.id order by l.name`,
    );
    expect(rows.rows).toEqual([
      { name: "Incoming Member", sponsorships: 0 },
      { name: "Outgoing Member", sponsorships: 1 },
    ]);
  });

  it("upserts a committee, syncs members, and replaces them only when asked", async () => {
    const committees = await import("@/app/api/ingest/committees/route");
    const { getPool } = await import("@/lib/db");
    const db = getPool();
    const jordan = (await db.query("select id from legislators where name = 'Natalia Jordan'")).rows[0].id;
    const backus = (await db.query("select id from legislators where name = 'Shea M. Backus'")).rows[0].id;
    await db.query(
      "insert into committee_memberships (committee_id, legislator_id, role, source) select id, $1, 'member', 'import' from committees where name = 'Senate Judiciary'",
      [jordan],
    );

    const updated = await committees.POST(call("/api/ingest/committees", {
      name: "Senate Judiciary",
      house: "Senate",
      room: "Room 2134",
      meetingDays: "Monday",
      members: [
        { legislatorName: "Shea M. Backus", role: "vice_chair" },
        { legislatorName: "Nobody Here", role: "member" },
      ],
    }));
    const body = await updated.json();
    expect(body.action).toBe("updated");
    expect(body.warnings).toContain("unknown member: Nobody Here");
    const members = await db.query(
      `select l.name, m.role, m.source
       from committee_memberships m join legislators l on l.id = m.legislator_id
       join committees c on c.id = m.committee_id
       where c.name = 'Senate Judiciary'
       order by l.name`,
    );
    expect(members.rows).toEqual([
      { name: "Natalia Jordan", role: "member", source: "import" },
      { name: "Shea M. Backus", role: "vice_chair", source: "ingest" },
    ]);

    const replaced = await committees.POST(call("/api/ingest/committees", {
      name: "Senate Judiciary",
      replaceMembers: true,
      members: [{ legislatorId: backus, role: "chair" }],
    }));
    expect((await replaced.json()).action).toBe("updated");
    const after = await db.query(
      `select l.name, m.role from committee_memberships m
       join legislators l on l.id = m.legislator_id
       join committees c on c.id = m.committee_id
       where c.name = 'Senate Judiciary'`,
    );
    expect(after.rows).toEqual([{ name: "Shea M. Backus", role: "chair" }]);

    const same = await committees.POST(call("/api/ingest/committees", {
      name: "Senate Judiciary",
      house: "Senate",
      room: "Room 2134",
      meetingDays: "Monday",
      airtableId: "rec-judiciary",
      replaceMembers: true,
      members: [{ legislatorId: backus, role: "chair" }],
    }));
    expect((await same.json()).action).toBe("unchanged");
  });
});
