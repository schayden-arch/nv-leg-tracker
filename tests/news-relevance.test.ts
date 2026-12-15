import { describe, expect, it } from "vitest";
import { isLegislativeCoverage, isNevadaIndependent, legislatorMention } from "@/lib/news/relevance";

const names = ["Nicole J. Cannizzaro", "Brittney M. Miller", "Duy Nguyen", "Kamilah A. Bywaters", "C.H. Miller"];

describe("legislative coverage filter", () => {
  it("keeps Nevada government and bill coverage", () => {
    expect(isLegislativeCoverage("Lawmakers prefile dozens of bills before the Nevada Legislature")).toBe(true);
    expect(isLegislativeCoverage("Governor Lombardo outlines the budget in Carson City")).toBe(true);
    expect(isLegislativeCoverage("A law passed last year moves the collective bargaining timeline before the legislative session starts.")).toBe(true);
    expect(isLegislativeCoverage("AB9 would change collective bargaining for state workers")).toBe(true);
    expect(isLegislativeCoverage("BDR 23-395 revises education funding")).toBe(true);
    expect(isLegislativeCoverage("Interim committee hears from the Gaming Control Board")).toBe(true);
    expect(isLegislativeCoverage("Secretary of State sets the ballot order")).toBe(true);
    expect(isLegislativeCoverage("Senator Cannizzaro is the majority leader", { names })).toBe(true);
    expect(isLegislativeCoverage("Assemblywoman Brittney Miller introduces a school meals measure", { names })).toBe(true);
    expect(isLegislativeCoverage("Lombardo meets advisers at the White House")).toBe(true);
    expect(isLegislativeCoverage("Lawmakers take up officer-involved shootings")).toBe(true);
    expect(isLegislativeCoverage("Coverage note", { linked: true })).toBe(true);
    expect(isLegislativeCoverage("Lombardo amends an emergency order over the Carlin Tunnels")).toBe(true);
    expect(isLegislativeCoverage("Outnumbered in Carson City, Republicans weigh a watchdog role")).toBe(true);
    expect(isLegislativeCoverage("What the 2027 Legislature will bring back")).toBe(true);
  });

  it("drops sports, crime, entertainment, and national stories", () => {
    expect(isLegislativeCoverage("Golden Knights forward out indefinitely following fight in Toronto")).toBe(false);
    expect(isLegislativeCoverage("Raiders fall to the Chiefs on a last-minute touchdown")).toBe(false);
    expect(isLegislativeCoverage("Judge dismisses classified leak case against ex-FBI director James Comey")).toBe(false);
    expect(isLegislativeCoverage("Las Vegas mother gets probation after child struck by vehicle")).toBe(false);
    expect(isLegislativeCoverage("Metro Police has named the officer involved in a Saturday night shooting")).toBe(false);
    expect(isLegislativeCoverage("Hackers exploited a Microsoft flaw to target federal, state and local agencies")).toBe(false);
    expect(isLegislativeCoverage("Carson City police investigate a homicide downtown")).toBe(false);
    expect(isLegislativeCoverage("Miller scores two goals for the Golden Knights", { names })).toBe(false);
    expect(isLegislativeCoverage("New album tops the Billboard Hot chart")).toBe(false);
    expect(isLegislativeCoverage("Appeal headline")).toBe(false);
    expect(isLegislativeCoverage("Senator girls wrestlers place two atop the podium")).toBe(false);
    expect(isLegislativeCoverage("Carson City named a gold-level mural friendly city")).toBe(false);
    expect(isLegislativeCoverage("Obituary for John Kowalski | Serving Carson City for over 160 years")).toBe(false);
    expect(isLegislativeCoverage("Carson City woman sentenced for grand larceny of $11,000")).toBe(false);
    expect(isLegislativeCoverage("Westbound Carlin Tunnel closure expected after a multi-vehicle crash")).toBe(false);
    expect(isLegislativeCoverage("Shutdown averted: Republicans face a final legislative sprint before Democrats take Congress")).toBe(false);
    expect(isLegislativeCoverage("ECSD Attendance Committee to review changes to attendance policy")).toBe(false);
  });

  it("recognizes the Independent and a titled legislator", () => {
    expect(isNevadaIndependent("www.thenevadaindependent.com", "Review-Journal")).toBe(true);
    expect(isNevadaIndependent("reviewjournal.com", "The Nevada Independent: Government category")).toBe(true);
    expect(isNevadaIndependent("lasvegassun.com", "Las Vegas Sun")).toBe(false);
    expect(legislatorMention("Duy Nguyen said the committee should wait", names)).toBe(true);
    expect(legislatorMention("Miller scores", names)).toBe(false);
  });
});
