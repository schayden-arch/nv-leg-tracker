import { describe, expect, it } from "vitest";
import { currentBillSlug, shortcutFor } from "@/lib/shortcuts";

describe("shortcuts", () => {
  it("jumps with g then a letter, opens a task, focuses a note, and lists help", () => {
    expect(shortcutFor("", "g", "/")).toEqual({ next: "g", action: { kind: "arm" } });
    expect(shortcutFor("g", "b", "/")).toEqual({ next: "", action: { kind: "go", href: "/bills" } });
    expect(shortcutFor("g", "t", "/bills")).toEqual({ next: "", action: { kind: "go", href: "/tasks" } });
    expect(shortcutFor("g", "c", "/")).toEqual({ next: "", action: { kind: "go", href: "/calendar" } });
    expect(shortcutFor("g", "d", "/bills")).toEqual({ next: "", action: { kind: "go", href: "/desk" } });
    expect(shortcutFor("", "n", "/")).toEqual({ next: "", action: { kind: "task" } });
    expect(shortcutFor("", "e", "/bills/AB104")).toEqual({ next: "", action: { kind: "note" } });
    expect(shortcutFor("", "e", "/tasks")).toEqual({ next: "", action: null });
    expect(shortcutFor("", "?", "/")).toEqual({ next: "", action: { kind: "help" } });
    expect(currentBillSlug("/bills/AB104")).toBe("AB104");
    expect(currentBillSlug("/bills")).toBeNull();
  });
});
