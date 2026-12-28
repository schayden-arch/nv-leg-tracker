export function gutterFaults(blocks, contentLeft, contentRight, tolerance = 2) {
  const faults = [];
  const byParent = new Map();
  for (const block of blocks) {
    const leftGutter = block.left - contentLeft;
    const rightGutter = contentRight - block.right;
    if (Math.abs(leftGutter - rightGutter) > tolerance) {
      faults.push(`gutter ${leftGutter.toFixed(1)}px left / ${rightGutter.toFixed(1)}px right on ${block.name}`);
    }
    const group = byParent.get(block.parent) || [];
    group.push(block);
    byParent.set(block.parent, group);
  }
  for (const group of byParent.values()) {
    const origin = group[0];
    for (const block of group.slice(1)) {
      const delta = Math.abs(block.left - origin.left);
      if (delta > tolerance) faults.push(`left edge of ${block.name} is ${delta.toFixed(1)}px from ${origin.name}`);
    }
  }
  return faults;
}

export function startFault(nameA, leftA, nameB, leftB, tolerance = 2) {
  const delta = Math.abs(leftA - leftB);
  return delta > tolerance ? `${nameA} starts ${delta.toFixed(1)}px from ${nameB}` : "";
}

export function collectGutters() {
  const column = document.querySelector(".main");
  if (!column) return { contentLeft: 0, contentRight: 0, blocks: [], starts: [] };
  const columnStyle = getComputedStyle(column);
  const columnBox = column.getBoundingClientRect();
  const contentLeft = columnBox.left + parseFloat(columnStyle.paddingLeft);
  const contentRight = columnBox.right - parseFloat(columnStyle.paddingRight);
  const contentWidth = contentRight - contentLeft;
  const span = 0.85;
  const shells = ".card, .filterbar, .topbar, .hero, .stat, .page-head, .person-card, .task-card, .project-card, .board-col, .task-column, .bulk-bar";
  const blocks = [];
  const ids = new Map();
  let nextId = 1;
  const idOf = (el) => {
    if (!ids.has(el)) ids.set(el, nextId++);
    return ids.get(el);
  };
  const hidden = (el) => {
    if (!(el instanceof Element)) return true;
    const style = getComputedStyle(el);
    if (style.display === "none" || style.visibility === "hidden" || Number(style.opacity) === 0) return true;
    if (style.position === "fixed" || style.position === "absolute") return true;
    if (el.closest("[hidden]")) return true;
    return false;
  };
  const nameOf = (el) => {
    const cls = typeof el.className === "string" ? el.className.trim().split(/\s+/).filter(Boolean).slice(0, 3).join(".") : "";
    const text = (el.innerText || "").replace(/\s+/g, " ").trim().slice(0, 42);
    return `${el.tagName.toLowerCase()}${cls ? `.${cls}` : ""}${text ? ` "${text}"` : ""}`;
  };
  const layout = (el) => /^(MAIN|DIV|UL|OL|SECTION|ARTICLE|FORM|HEADER|FOOTER|NAV|ASIDE|LI)$/.test(el.tagName);
  const wide = (el) => {
    const rect = el.getBoundingClientRect();
    return rect.width >= contentWidth * span && rect.height >= 8;
  };
  const record = (el) => {
    const rect = el.getBoundingClientRect();
    blocks.push({ name: nameOf(el), left: rect.left, right: rect.right, parent: idOf(el.parentElement || column) });
  };
  const visit = (el) => {
    if (hidden(el)) return;
    const style = getComputedStyle(el);
    if (style.overflowX === "auto" || style.overflowX === "scroll") {
      if (wide(el)) record(el);
      return;
    }
    const shell = el.matches(shells);
    const kids = [...el.children].filter((kid) => layout(kid) && !hidden(kid) && wide(kid));
    let stacked = kids.length > 0;
    for (let i = 1; i < kids.length; i += 1) {
      const previous = kids[i - 1].getBoundingClientRect();
      const next = kids[i].getBoundingClientRect();
      if (next.top < previous.bottom - 4) stacked = false;
    }
    const unwrap = /^(MAIN|DIV|UL|OL|SECTION|ARTICLE|FORM|HEADER|FOOTER|NAV|ASIDE)$/.test(el.tagName);
    if (!shell && unwrap && stacked) {
      for (const kid of kids) visit(kid);
      return;
    }
    if (el !== column && wide(el)) record(el);
  };
  visit(column);
  const starts = [];
  const contentStart = (el) => {
    const rect = el.getBoundingClientRect();
    const style = getComputedStyle(el);
    return rect.left + parseFloat(style.borderLeftWidth) + parseFloat(style.paddingLeft);
  };
  const bar = document.querySelector(".filterbar");
  const save = document.querySelector(".view-save");
  // The bar is glass and floats, so its edge, not its contents, shares the page's left edge.
  if (bar && save && !hidden(bar) && !hidden(save)) {
    starts.push({ name: "filter row", left: bar.getBoundingClientRect().left }, { name: "save row", left: contentStart(save) });
  }
  return { contentLeft, contentRight, blocks, starts };
}
