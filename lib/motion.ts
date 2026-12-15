export const PAGE_FADE_MS = 120;

export function popoverPlacement(width: number): "sheet" | "menu" {
  return width <= 700 ? "sheet" : "menu";
}

export function shouldDismissPopover(input: { key?: string; insideTrigger: boolean; insidePanel: boolean }) {
  if (input.key === "Escape") return true;
  if (input.key) return false;
  return !input.insideTrigger && !input.insidePanel;
}
