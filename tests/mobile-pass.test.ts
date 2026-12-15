import { describe, expect, it } from "vitest";
import { cardPositionLine, controlsAboveFold, filterBarSlots, FOLD_HEIGHT, phoneBillCard, PHONE_MAX, positionLabel, sessionTrackMode, TAP_MIN } from "@/lib/mobile";

describe("phone layout", () => {
  it("keeps the sticky filter bar to search and Filters on a phone", () => {
    expect(filterBarSlots(390)).toEqual(["search", "filters"]);
    expect(filterBarSlots(PHONE_MAX)).toEqual(["search", "filters"]);
    expect(filterBarSlots(701)).toEqual(["search", "status", "charts", "filters", "group", "view"]);
  });

  it("stacks a bill card with number, title, status, next hearing, and position", () => {
    expect(phoneBillCard({
      number: "AB104",
      title: "Revises provisions relating to fees",
      status: "Prefiled",
      nextHearing: "Feb 2, 2027",
      position: "Support",
    })).toEqual({
      number: "AB104",
      title: "Revises provisions relating to fees",
      status: "Prefiled",
      nextHearing: "Feb 2, 2027",
      position: "Support",
    });
    expect(phoneBillCard({ number: "BDR 52-596", title: "", status: "BDR", nextHearing: "—", position: null }).position).toBeNull();
    expect(cardPositionLine(null)).toBeNull();
    expect(cardPositionLine("")).toBeNull();
    expect(cardPositionLine("Support")).toBe("Position: Support");
    expect(positionLabel(null)).toBe("Position: not set");
    expect(positionLabel("Oppose")).toBe("Position: Oppose");
  });

  it("turns the road to sine die into a vertical list and keeps controls above the fold", () => {
    expect(sessionTrackMode(390)).toBe("list");
    expect(sessionTrackMode(1440)).toBe("rail");
    expect(TAP_MIN).toBeGreaterThanOrEqual(44);
    expect(controlsAboveFold(180, 220, FOLD_HEIGHT)).toBe(true);
    expect(controlsAboveFold(700, 200, FOLD_HEIGHT)).toBe(false);
  });
});
