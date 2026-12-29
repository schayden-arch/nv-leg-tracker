import { describe, expect, it } from "vitest";
import data from "@/data/past-bills.json";
import { earlierVersions, finalVotes, reachedOverride, refiledAs, returningVetoes, samePerson, secondPassage, stillServing, type PastBill } from "@/lib/past-bills";

const PAST = data.past as unknown as Record<string, PastBill>;
const members = data.members as Record<string, string[]>;

describe("earlier versions", () => {
  it("adds up every roll call and names each no vote", () => {
    for (const [key, past] of Object.entries(PAST)) {
      expect(past.url, key).toMatch(/^https:\/\/www\.leg\.state\.nv\.us\//);
      expect(past.steps.length, key).toBeGreaterThan(1);
      expect([...past.steps].sort((a, b) => a.date.localeCompare(b.date)).map((step) => step.date), key).toEqual(past.steps.map((step) => step.date));
      for (const vote of past.votes) {
        const size = vote.chamber === "Assembly" ? 42 : 21;
        expect(vote.yes + vote.no + (vote.away?.length ?? 0), key).toBe(size);
        expect(vote.against.length, key).toBe(vote.no);
        for (const name of vote.against) expect(members[`${past.year} ${vote.chamber}`], key).toContain(name);
      }
    }
  });

  it("finds a bill by number and a request by title, for this session only", () => {
    expect(earlierVersions({ bill_number: "SB 84", title: "x", session: "84" })).toMatchObject({ kind: "same", past: [{ bill: "SB240", year: 2025 }] });
    expect(earlierVersions({ bill_number: "SB84", title: "x", session: "85" })).toBeNull();
    expect(earlierVersions({ bill_number: null, title: "Prescribes certain rights for agricultural workers.", session: "84" })?.past[0].bill).toBe("SB172");
    // A request keeps its match once it is filed and gets a number.
    expect(earlierVersions({ bill_number: "AB999", title: "Prescribes certain rights for agricultural workers.", session: "84" })?.past[0].bill).toBe("SB172");
    expect(earlierVersions({ bill_number: "SB1", title: "Prescribes certain rights for agricultural workers.", session: "84" })).toBeNull();
    expect(earlierVersions({ bill_number: null, title: "Revises provisions relating to education.", session: "84" })).toBeNull();
  });

  it("tells the story of how a bill ended", () => {
    expect(PAST["SB240 2025"].outcome).toBe("Passed the Senate 21 to 0, then died in Assembly Ways and Means when the session ended.");
    expect(PAST["AB44 2025"]).toMatchObject({ status: "vetoed", returns: true });
    expect(PAST["SB102 2025"]).toMatchObject({ status: "vetoed" });
    expect(PAST["SB102 2025"].returns).toBeUndefined();
    // A bill can be voted on twice in one house. The last one counts.
    expect(finalVotes(PAST["AB44 2025"]).find((vote) => vote.chamber === "Senate")).toMatchObject({ yes: 13, no: 8 });
  });

  it("lists what comes back on its own", () => {
    expect(returningVetoes()).toHaveLength(54);
    expect(secondPassage().map((past) => past.bill)).toEqual(["AJR8"]);
    expect(reachedOverride(PAST["SB121 2025"], "Senate")).toBe(true);
    expect(reachedOverride(PAST["AB44 2025"], "Senate")).toBe(false);
    expect(refiledAs(PAST["SB447 2025"])).toEqual(["SB39"]);
  });

  it("matches people across sessions without mixing up shared last names", () => {
    expect(samePerson("Max E. Carter II", "Max Carter")).toBe(true);
    expect(samePerson('Michelee "Shelly" Cruz-Crawford', "Michelee Shelly Cruz-Crawford")).toBe(true);
    expect(samePerson("C.H. Miller", "Cameron Miller")).toBe(true);
    expect(samePerson("C.H. Miller", "Brittney Miller")).toBe(false);
    expect(samePerson("Ira Hansen", "Alexis Hansen")).toBe(false);
    expect(samePerson("Rochelle T. Nguyen", "Duy Nguyen")).toBe(false);
    const vote = PAST["SB336 2025"].votes[0];
    const now = stillServing(PAST["SB336 2025"], vote, ["Ira Hansen", "Skip Daly"]);
    expect(now.yes.length + now.no.length).toBe(2);
  });
});
