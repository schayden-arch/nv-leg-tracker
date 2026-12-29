import { describe, expect, it } from "vitest";
import data from "@/data/nevada-policy.json";
import reads from "@/data/first-reads.json";
import { firstRead } from "@/lib/first-read";
import { billsOn, forecastBill, forecastTitle, GROUPS, ISSUES, pastUrl } from "@/lib/nevada-policy";
import { npriPage } from "@/lib/recommend";

const DASH = /[-\u2013\u2014]/;
const request = (title: string, requester: string | null = null) => firstRead({ bill_number: null, title, requester, session: "84" });

describe("Nevada Policy playbook", () => {
  it("links every view and every past bill to Nevada Policy's own site", () => {
    for (const [id, issue] of Object.entries(ISSUES)) {
      expect(npriPage(issue.url), id).toBeTruthy();
      expect(DASH.test([issue.name, issue.view, issue.supports, issue.opposes, issue.trend].join(" ")), id).toBe(false);
      for (const past of issue.past) {
        expect(npriPage(pastUrl(past)), `${past.bill} ${past.year}`).toBeTruthy();
        expect(past.year, "a past bill is never from this session").toBeLessThan(2027);
      }
    }
    for (const item of data.principles) expect(npriPage(item.url)).toBeTruthy();
  });

  it("puts every subject on the page once", () => {
    const shown = GROUPS.flatMap((group) => group.ids);
    expect([...shown].sort()).toEqual(Object.keys(ISSUES).sort());
  });

  it("never recommends against the record on a filed bill", () => {
    for (const [number, mapped] of Object.entries(data.bills as Record<string, { issue: string; lean?: string }>)) {
      const read = (reads.bills as Record<string, { position: string }>)[number];
      expect(read, number).toBeTruthy();
      if (mapped.lean) expect(read.position, number).toBe(mapped.lean);
      expect(billsOn(mapped.issue).some((item) => item.bill === number)).toBe(true);
    }
  });

  it("shows the closest past bills first", () => {
    expect(forecastBill("AB 22")).toMatchObject({ lean: "Support", past: [{ bill: "AB33", year: 2025 }, { bill: "AB149" }, { bill: "AB108" }] });
    expect(forecastBill("SB84")?.past.map((past) => past.bill)).toEqual(["SB240"]);
    expect(forecastBill("AB999")).toBeNull();
  });

  it("reads the same bare title both ways, depending on who asked for it", () => {
    expect(request("Revises provisions relating to taxation.", "Senator Ellison")).toMatchObject({ aiPosition: "Support", confidence: "Low" });
    expect(request("Revises provisions relating to taxation.", "Assemblymember Marzola")).toMatchObject({ aiPosition: "Oppose", confidence: "Low" });
    const unknown = request("Revises provisions relating to taxation.", "Assemblymember Pereszlenyi");
    expect(unknown.aiPosition).toBe("Watch");
    expect(unknown.forecast).toMatchObject({ issue: "new-taxes", lean: null });
  });

  it("does not use the sponsor where the record is mixed", () => {
    expect(request("Revises provisions relating to business licenses.", "Senator Pazina").aiPosition).toBe("Watch");
    expect(request("Revises provisions relating to education.", "Senator Daly").aiPosition).toBe("Too early");
    expect(request("Revises provisions relating to housing.", "Senator Doñate").aiPosition).toBe("Too early");
    expect(request("Revises provisions relating to housing.", "Senator Neal")).toMatchObject({ aiPosition: "Oppose", forecast: { issue: "corporate-homes" } });
  });

  it("lets a plain title win over a guess from its subject", () => {
    const read = request("Exempts certain businesses from the requirement to obtain a state business license.", "Senator Daly");
    expect(read).toMatchObject({ aiPosition: "Support", forecast: { issue: "license-fee", lean: "Support" } });
    expect(read.forecast?.sponsor).toBeUndefined();
  });

  it("never reports a position Nevada Policy has not published", () => {
    expect(request("Revises provisions relating to collective bargaining.", "Senator Flores")).toMatchObject({ aiPosition: "Oppose", npriPosition: null, npriUrl: null });
    expect(forecastTitle("Revises provisions relating to zebras.")).toBeNull();
    expect(forecastTitle(null)).toBeNull();
  });
});
