import { readFileSync } from "node:fs";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { MOTION_ICONS, MotionCheck, MotionIcon, motionIconName } from "@/components/motion-icons";
import { NAV } from "@/lib/nav";

describe("motion icons", () => {
  it("renders every nav icon as a monochrome svg with an accent moving piece", () => {
    for (const group of NAV) {
      for (const item of group.items) {
        const html = renderToStaticMarkup(createElement(MotionIcon, { name: motionIconName(item.icon), active: true }));
        expect(html, item.label).toContain(`data-icon="${motionIconName(item.icon)}"`);
        expect(html, item.label).toContain('data-active="true"');
        expect(html, item.label).toContain("is-active");
        expect(html, item.label).toContain("mi-accent");
        expect(html, item.label).toContain('aria-hidden="true"');
        expect(html, item.label).not.toContain("<title>");
      }
    }
  });

  it("keeps inactive icons unmarked and names an icon when a title is given", () => {
    const idle = renderToStaticMarkup(createElement(MotionIcon, { name: "scroll" }));
    expect(idle).toContain('data-active="false"');
    expect(idle).not.toContain("is-active");
    const named = renderToStaticMarkup(createElement(MotionIcon, { name: "settings", title: "Settings" }));
    expect(named).toContain("<title>Settings</title>");
    expect(named).toContain('role="img"');
    expect(named).not.toContain("aria-hidden");
  });

  it("covers the section icons used across the desk", () => {
    for (const name of MOTION_ICONS) {
      const html = renderToStaticMarkup(createElement(MotionIcon, { name, active: true }));
      expect(html).toContain(`data-icon="${name}"`);
      expect(html).toContain("mi-base");
    }
    const check = renderToStaticMarkup(createElement(MotionCheck, { checked: true, onChange: () => undefined, children: "Call the sponsor" }));
    expect(check).toContain('type="checkbox"');
    expect(check).toContain("checked");
    expect(check).toContain("mi-draw");
    expect(check).toContain("Call the sponsor");
    expect(check).toContain("is-on");
  });

  it("honors reduced motion and wires the icons into the existing shell", () => {
    const css = readFileSync("app/globals.css", "utf8");
    const reduced = css.slice(css.indexOf("@media (prefers-reduced-motion: reduce)"));
    expect(reduced).toContain(".motion-icon .mi-draw");
    expect(reduced).toContain("stroke-dashoffset: 0");
    expect(css).toContain("var(--accent)");
    expect(css).toContain(".nav-link.active .mi-accent");
    expect(css).not.toContain(".nav-link.active svg { color: var(--accent); }");
    const shell = readFileSync("components/app-shell.tsx", "utf8");
    expect(shell).toContain("MotionIcon");
    expect(shell).toContain('name="menu"');
    expect(shell).toContain('name="search"');
    const tasks = readFileSync("components/task-board.tsx", "utf8");
    expect(tasks).toContain("MotionCheck");
    const hearing = readFileSync("components/hearing-prep.tsx", "utf8");
    expect(hearing).toContain("MotionCheck");
    expect(css).toContain(".hero .motion-icon.is-active { color: #fff; }");
    expect(reduced).toContain("animation: none !important");
    const bills = readFileSync("components/bill-controls.tsx", "utf8");
    expect(bills).toContain("watch-chip");
    const news = readFileSync("components/news-feed.tsx", "utf8");
    expect(news).toContain("motion-refresh");
    const reader = readFileSync("components/bill-reader.tsx", "utf8");
    expect(reader).toContain("bill-mark-tools");
    expect(css).toContain(".bill-mark-tools .btn:active");
    expect(css).toContain(".segmented button.on");
  });
});
