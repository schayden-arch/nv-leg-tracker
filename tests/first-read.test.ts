import { describe, expect, it } from "vitest";
import reads from "@/data/first-reads.json";
import { firstRead, withFirstRead } from "@/lib/first-read";
import { recommend, type Evaluation } from "@/lib/recommend";
import { readTitle } from "@/lib/title-read";

const bill = (bill_number: string | null, title: string | null, session: string | number | null = "84") => ({ bill_number, title, session });
const saved = (over: Partial<Evaluation>): Evaluation => ({ aiPosition: null, confidence: null, basedOn: "title", why: null, pointsFor: [], pointsAgainst: [], npriPosition: null, npriUrl: null, npriNote: null, evaluatedAt: "2027-01-05T00:00:00Z", ...over });
const DASH = /[-\u2013\u2014]/;

describe("first read", () => {
  it("gives every bill a position and a reason, even with no number and no title", () => {
    for (const item of [bill(null, null), bill(null, ""), bill("AB999", "Revises provisions relating to zebras."), bill(null, "Revises provisions relating to education."), bill("SB84", null)]) {
      const read = firstRead(item);
      expect(recommend(read)?.position).toBeTruthy();
      expect(read.why).toBeTruthy();
    }
  });

  it("has a complete, plainly written read for each filed bill", () => {
    const entries = Object.entries(reads.bills as Record<string, { position: string; confidence: string; why: string; for?: string; against?: string }>);
    expect(entries.length).toBe(228);
    for (const [number, read] of entries) {
      expect(["Support", "Oppose", "Watch", "Neutral"], number).toContain(read.position);
      expect(["High", "Medium", "Low"], number).toContain(read.confidence);
      expect(DASH.test([read.why, read.for, read.against].join(" ")), number).toBe(false);
      if (read.position !== "Neutral") expect(Boolean(read.for && read.against), number).toBe(true);
    }
  });

  it("does not carry a read over to the same number in another session", () => {
    expect(firstRead(bill("SB84", "Test")).basedOn).toBe("digest");
    expect(firstRead(bill("SB 84", "Test")).aiPosition).toBe("Support");
    expect(firstRead(bill("SB84", "Test", "85")).basedOn).toBe("title");
  });

  it("only takes a side from a title that says what the bill does", () => {
    expect(readTitle("Imposes a tax on the retail sale of certain digital products.").position).toBe("Oppose");
    expect(readTitle("Exempts certain businesses from the requirement to obtain a state business license.").position).toBe("Support");
    for (const title of ["Revises provisions relating to taxation.", "Revises provisions relating to education.", "Revises provisions relating to labor.", "Revises provisions governing the Commerce Tax."]) {
      expect(readTitle(title)).toMatchObject({ position: "Watch", confidence: "Low" });
    }
  });

  it("keeps Watch for titles worth reading and never guesses at a placeholder", () => {
    const at = (title: string) => firstRead(bill(null, title)).aiPosition;
    expect(at("Revises provisions relating to education.")).toBe("Too early");
    expect(at("Revises provisions relating to economic development.")).toBe("Too early");
    expect(at("Revises provisions relating to hospice.")).toBe("Neutral");
    expect(at("Revises provisions relating to data centers.")).toBe("Watch");
    expect(at("Revises provisions relating to firearms.")).toBe("Watch");
    expect(firstRead(bill(null, "Revises provisions relating to parole.")).why).toContain("Nevada Policy has a record");
  });

  it("matches whole words, so one subject is not mistaken for another", () => {
    expect(readTitle("Provides for the creation of the Nevada Robotic Competition Grant Program.").why).toContain("education");
    expect(readTitle("Revises provisions relating to identification cards.").why).toContain("transportation");
    expect(readTitle("Revises provisions relating to pupils who are dependents of members of the military.").why).not.toContain("health");
    expect(readTitle("Revises provisions relating to the Public Employees' Retirement System.").why).toContain("government");
  });

  it("shows where Nevada Policy's record points without calling it a position on the bill", () => {
    const read = firstRead(bill("SB31", "Revises provisions relating to trade practices."));
    expect(read.forecast).toMatchObject({ issue: "price-controls", lean: "Oppose" });
    expect(read.npriPosition).toBeNull();
    expect(recommend(read)?.from).toBe("ai");
    expect(firstRead(bill("SB31", "Test", "85")).forecast).toBeNull();
  });

  it("does not let a review of the title replace the app's own read of it", () => {
    const first = firstRead(bill(null, "Revises provisions relating to education."));
    expect(withFirstRead(first, saved({ aiPosition: "Support", basedOn: "title" })).aiPosition).toBe("Too early");
  });

  it("lets a better review and Nevada Policy replace it, but not a title over a digest", () => {
    const first = firstRead(bill("SB84", "Test"));
    expect(withFirstRead(first, null)).toBe(first);
    expect(withFirstRead(first, saved({ aiPosition: "Watch", basedOn: "text" })).aiPosition).toBe("Watch");
    expect(withFirstRead(first, saved({ aiPosition: "Watch", basedOn: "title" }))).toMatchObject({ aiPosition: "Support", basedOn: "digest" });
    const npri = withFirstRead(first, saved({ npriPosition: "Oppose", npriUrl: "https://nevadapolicy.org/x" }));
    expect(npri).toMatchObject({ aiPosition: "Support", npriPosition: "Oppose" });
    expect(recommend(npri)).toMatchObject({ position: "Oppose", from: "npri", agree: false });
  });
});
