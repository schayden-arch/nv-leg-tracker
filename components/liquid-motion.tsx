"use client";

import { useEffect } from "react";

/**
 * The motion and glass physics for the whole app, in one place. It listens at the
 * document, so pages need no wiring:
 *   light     a highlight follows the pointer across glass, cards and buttons
 *   reveal    cards rise in as they come into view
 *   thumb     the pill in a segmented control slides to the choice you make
 *   tilt      anything with data-tilt leans toward the pointer
 *   drag      a board column lights up while a card is held over it
 *   scroll    the phone tab bar steps back as you read down and returns as you scroll up
 *   lens      anything with data-lens bends what is behind its edge (Chromium only)
 * It only animates. If it never runs, everything is still visible and usable.
 */

const LIT = ".lg-glass, .card, .stat, .btn, .task-card, .project-card, .person-card, .space-tile, .topbar, .sidebar";
const RISE = ".card, .stat, .person-card, .project-card, .task-card, .board-col, .task-column, .space-tile, .page-head > *, .desk-hero, .suite-head > *";
const SPRING = "linear(0, .009, .035 2.1%, .141, .281 6.7%, .723 12.9%, .938 16.7%, 1.017, 1.077, 1.121, 1.149 24.3%, 1.159, 1.163, 1.161, 1.154 29.9%, 1.129 32.8%, 1.051 39.6%, 1.017 43.1%, .991, .977 51%, .974 53.8%, .975 57.1%, .997 69.8%, 1.003 76.9%, 1.004 83.8%, 1)";

function lensMap(width: number, height: number, radius: number, rim: number): string {
  // Red moves the backdrop sideways, green up and down. Flat gray in the middle leaves it alone.
  const canvas = document.createElement("canvas");
  canvas.width = Math.max(1, Math.round(width / 2));
  canvas.height = Math.max(1, Math.round(height / 2));
  const paint = canvas.getContext("2d");
  if (!paint) return "";
  const image = paint.createImageData(canvas.width, canvas.height);
  for (let py = 0; py < canvas.height; py += 1) {
    for (let px = 0; px < canvas.width; px += 1) {
      const x = px * 2 + 1 - width / 2;
      const y = py * 2 + 1 - height / 2;
      const qx = Math.abs(x) - (width / 2 - radius);
      const qy = Math.abs(y) - (height / 2 - radius);
      const inside = -(Math.hypot(Math.max(qx, 0), Math.max(qy, 0)) + Math.min(Math.max(qx, qy), 0) - radius);
      let nx = 0;
      let ny = 0;
      if (qx > 0 && qy > 0) { const d = Math.hypot(qx, qy) || 1; nx = (Math.sign(x) * qx) / d; ny = (Math.sign(y) * qy) / d; }
      else if (qx > qy) nx = Math.sign(x);
      else ny = Math.sign(y);
      const bend = inside < 0 || inside > rim ? 0 : (1 - inside / rim) ** 2.4;
      const at = (py * canvas.width + px) * 4;
      image.data[at] = 128 - nx * bend * 127;
      image.data[at + 1] = 128 - ny * bend * 127;
      image.data[at + 2] = 128;
      image.data[at + 3] = 255;
    }
  }
  paint.putImageData(image, 0, 0);
  return canvas.toDataURL("image/png");
}

const SVG = "http://www.w3.org/2000/svg";

function mountLens(element: HTMLElement, defs: SVGSVGElement): () => void {
  const id = `lens-${Math.random().toString(36).slice(2)}`;
  const filter = document.createElementNS(SVG, "filter");
  filter.id = id;
  filter.setAttribute("color-interpolation-filters", "sRGB");
  filter.setAttribute("filterUnits", "userSpaceOnUse");
  filter.setAttribute("primitiveUnits", "userSpaceOnUse");
  const map = document.createElementNS(SVG, "feImage");
  map.setAttribute("result", "map");
  map.setAttribute("preserveAspectRatio", "none");
  const bend = document.createElementNS(SVG, "feDisplacementMap");
  bend.setAttribute("in", "SourceGraphic");
  bend.setAttribute("in2", "map");
  bend.setAttribute("scale", "52");
  bend.setAttribute("xChannelSelector", "R");
  bend.setAttribute("yChannelSelector", "G");
  filter.append(map, bend);
  defs.append(filter);
  let last = "";
  const draw = () => {
    const width = element.offsetWidth;
    const height = element.offsetHeight;
    if (!width || !height || `${width}x${height}` === last) return;
    last = `${width}x${height}`;
    const radius = Math.min(parseFloat(getComputedStyle(element).borderTopLeftRadius) || 0, height / 2, width / 2);
    map.setAttribute("href", lensMap(width, height, radius, Math.min(26, height / 2.4)));
    for (const node of [filter, map]) {
      node.setAttribute("x", "0");
      node.setAttribute("y", "0");
      node.setAttribute("width", String(width));
      node.setAttribute("height", String(height));
    }
    element.style.setProperty("--lens", `url(#${id})`);
  };
  draw();
  const watch = new ResizeObserver(draw);
  watch.observe(element);
  return () => { watch.disconnect(); filter.remove(); element.style.removeProperty("--lens"); };
}

export function LiquidMotion() {
  useEffect(() => {
    const still = window.matchMedia("(prefers-reduced-motion: reduce)");
    const solid = window.matchMedia("(prefers-reduced-transparency: reduce)");
    const stops: Array<() => void> = [];

    // Light and tilt
    let queued: PointerEvent | null = null;
    let tilted: HTMLElement | null = null;
    const settle = () => {
      tilted?.style.setProperty("--rx", "0deg");
      tilted?.style.setProperty("--ry", "0deg");
      tilted = null;
    };
    const follow = () => {
      const event = queued;
      queued = null;
      if (!event || !(event.target instanceof Element)) return;
      for (let lit = event.target.closest<HTMLElement>(LIT); lit; lit = lit.parentElement?.closest<HTMLElement>(LIT) ?? null) {
        const box = lit.getBoundingClientRect();
        lit.style.setProperty("--mx", `${Math.round(event.clientX - box.left)}px`);
        lit.style.setProperty("--my", `${Math.round(event.clientY - box.top)}px`);
      }
      const lean = event.target.closest<HTMLElement>("[data-tilt]");
      if (tilted && tilted !== lean) settle();
      if (lean && !still.matches) {
        const box = lean.getBoundingClientRect();
        lean.style.setProperty("--ry", `${(((event.clientX - box.left) / box.width - 0.5) * 4).toFixed(2)}deg`);
        lean.style.setProperty("--rx", `${((0.5 - (event.clientY - box.top) / box.height) * 4).toFixed(2)}deg`);
        tilted = lean;
      }
    };
    const onMove = (event: PointerEvent) => {
      if (event.pointerType === "touch") return;
      if (!queued) requestAnimationFrame(follow);
      queued = event;
    };
    document.addEventListener("pointermove", onMove, { passive: true });
    document.documentElement.addEventListener("pointerleave", settle);
    stops.push(() => { document.removeEventListener("pointermove", onMove); document.documentElement.removeEventListener("pointerleave", settle); });

    // Reveal
    const seen = new WeakSet<Element>();
    let order = 0;
    let orderTimer = 0;
    const rise = new IntersectionObserver((entries) => {
      for (const entry of entries) {
        if (!entry.isIntersecting) continue;
        rise.unobserve(entry.target);
        if (still.matches) continue;
        entry.target.animate(
          [{ opacity: 0, transform: "translateY(18px) scale(.985)" }, { opacity: 1, transform: "none" }],
          { duration: 560, delay: Math.min(order, 9) * 42, easing: "cubic-bezier(.22,1,.36,1)", fill: "backwards" },
        );
        order += 1;
        window.clearTimeout(orderTimer);
        orderTimer = window.setTimeout(() => { order = 0; }, 90);
      }
    }, { rootMargin: "0px 0px -4% 0px" });
    stops.push(() => rise.disconnect());

    // Lens
    const chromium = "userAgentData" in navigator;
    const defs = document.createElementNS(SVG, "svg");
    defs.setAttribute("class", "lens-defs");
    defs.setAttribute("aria-hidden", "true");
    document.body.append(defs);
    const lenses = new Map<HTMLElement, () => void>();
    stops.push(() => { for (const stop of lenses.values()) stop(); defs.remove(); });

    const scan = () => {
      for (const node of document.querySelectorAll(RISE)) {
        if (seen.has(node)) continue;
        seen.add(node);
        // Cards inside cards move with their parent.
        if (!node.parentElement?.closest(RISE)) rise.observe(node);
      }
      if (!chromium || solid.matches) return;
      for (const [node, stop] of lenses) if (!node.isConnected) { stop(); lenses.delete(node); }
      for (const node of document.querySelectorAll<HTMLElement>("[data-lens]")) if (!lenses.has(node)) lenses.set(node, mountLens(node, defs));
    };
    scan();

    // Segmented thumb, and anything new on the page
    let scanQueued = false;
    const watch = new MutationObserver((changes) => {
      for (const change of changes) {
        if (change.type === "childList") {
          if (!scanQueued && change.addedNodes.length) {
            scanQueued = true;
            requestAnimationFrame(() => { scanQueued = false; scan(); });
          }
          continue;
        }
        const next = change.target as HTMLElement;
        if (still.matches || !next.classList.contains("on") || !next.parentElement?.matches(".segmented")) continue;
        if ((change.oldValue || "").split(/\s+/).includes("on")) continue;
        const from = thumbs.get(next.parentElement);
        const to = next.getBoundingClientRect();
        thumbs.set(next.parentElement, to);
        if (!from || !to.width) continue;
        next.animate(
          [{ transform: `translate(${from.left - to.left}px, ${from.top - to.top}px) scaleX(${from.width / to.width})` }, { transform: "none" }],
          { duration: 520, easing: SPRING, pseudoElement: "::before" },
        );
      }
    });
    const thumbs = new WeakMap<Element, DOMRect>();
    const remember = (event: Event) => {
      const group = event.target instanceof Element ? event.target.closest(".segmented") : null;
      const on = group?.querySelector(".on");
      if (group && on) thumbs.set(group, on.getBoundingClientRect());
    };
    document.addEventListener("pointerdown", remember, true);
    document.addEventListener("keydown", remember, true);
    watch.observe(document.body, { subtree: true, childList: true, attributes: true, attributeFilter: ["class"], attributeOldValue: true });
    stops.push(() => { watch.disconnect(); document.removeEventListener("pointerdown", remember, true); document.removeEventListener("keydown", remember, true); });

    // The top bar gathers itself once content slides under it
    let lastY = window.scrollY;
    const onScroll = () => {
      const y = window.scrollY;
      const root = document.documentElement;
      root.toggleAttribute("data-scrolled", y > 12);
      if (Math.abs(y - lastY) < 8) return;
      root.toggleAttribute("data-reading", y > lastY && y > 120 && y + window.innerHeight < root.scrollHeight - 40);
      lastY = y;
    };
    onScroll();
    window.addEventListener("scroll", onScroll, { passive: true });
    stops.push(() => window.removeEventListener("scroll", onScroll));

    // Boards
    let over: Element | null = null;
    const hold = (next: Element | null) => {
      if (next === over) return;
      over?.removeAttribute("data-over");
      next?.setAttribute("data-over", "");
      over = next;
    };
    const onDrag = (event: DragEvent) => hold(event.target instanceof Element ? event.target.closest(".board-col") : null);
    const onDrop = () => hold(null);
    document.addEventListener("dragover", onDrag);
    document.addEventListener("drop", onDrop, true);
    document.addEventListener("dragend", onDrop, true);
    stops.push(() => { document.removeEventListener("dragover", onDrag); document.removeEventListener("drop", onDrop, true); document.removeEventListener("dragend", onDrop, true); });

    return () => { for (const stop of stops) stop(); };
  }, []);
  return null;
}
