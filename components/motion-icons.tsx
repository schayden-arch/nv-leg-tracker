import React, { type ReactNode } from "react";

export const MOTION_ICONS = [
  "layout",
  "scroll",
  "calendar",
  "history",
  "bell",
  "users",
  "landmark",
  "check",
  "folder",
  "news",
  "return",
  "pages",
  "star",
  "settings",
  "search",
  "menu",
] as const;

export type MotionIconName = (typeof MOTION_ICONS)[number];

const NAV_ICONS = new Set<string>(MOTION_ICONS);

export function motionIconName(icon: string): MotionIconName {
  return NAV_ICONS.has(icon) ? (icon as MotionIconName) : "layout";
}

function stroke(extra = "") {
  return `mi-base${extra ? ` ${extra}` : ""}`;
}

function accent(kind: string) {
  return `mi-accent ${kind}`;
}

function Glyph({ name }: { name: MotionIconName }) {
  switch (name) {
    case "layout":
      return (
        <>
          <rect className={stroke("mi-pop mi-delay-1")} x="3.5" y="3.5" width="7" height="7" rx="1.8" />
          <rect className={accent("mi-pop")} x="13.5" y="3.5" width="7" height="7" rx="1.8" />
          <rect className={stroke("mi-pop mi-delay-2")} x="3.5" y="13.5" width="7" height="7" rx="1.8" />
          <rect className={stroke("mi-pop mi-delay-3")} x="13.5" y="13.5" width="7" height="7" rx="1.8" />
        </>
      );
    case "scroll":
      return (
        <>
          <path className={stroke()} d="M7 3.5h7.2L18.5 8v12.5H7A1.5 1.5 0 0 1 5.5 19V5A1.5 1.5 0 0 1 7 3.5Z" />
          <path className={stroke()} d="M14 3.8V8h4.2" />
          <path className={accent("mi-draw")} pathLength={1} d="M8.2 11.2h7.2" />
          <path className={accent("mi-draw mi-delay-2")} pathLength={1} d="M8.2 14.2h7.2" />
          <path className={accent("mi-draw mi-delay-3")} pathLength={1} d="M8.2 17.2h4.6" />
        </>
      );
    case "calendar":
      return (
        <>
          <circle className={stroke()} cx="12" cy="12" r="8" />
          <path className={stroke()} d="M12 12V8.2" />
          <path className={accent("mi-sweep")} d="M12 12.2 16.4 14.2" />
          <circle className={accent("mi-settle")} cx="12" cy="12" r="1.15" />
        </>
      );
    case "history":
      return (
        <>
          <path className={stroke()} d="M5.2 12a6.8 6.8 0 1 0 2-4.8" />
          <path className={stroke()} d="M5 4.8v3.4h3.4" />
          <path className={accent("mi-sweep")} d="M12 12V8.4" />
        </>
      );
    case "return":
      return (
        <>
          <path className={stroke()} d="M6 9.4h8.2a4.4 4.4 0 0 1 0 8.8H9.4" />
          <path className={accent("mi-sweep")} d="M9.4 5.8 5.8 9.4l3.6 3.6" />
        </>
      );
    case "bell":
      return (
        <>
          <path className={stroke()} d="M6.2 16.2h11.6l-1.2-1.6V10a4.6 4.6 0 0 0-9.2 0v4.6Z" />
          <path className={accent("mi-settle")} d="M10 17.4a2 2 0 0 0 4 0" />
        </>
      );
    case "users":
      return (
        <>
          <circle className={stroke()} cx="12" cy="8.2" r="3" />
          <path className={stroke()} d="M5.6 18.6c.7-3 3.1-4.6 6.4-4.6s5.7 1.6 6.4 4.6" />
          <circle className={accent("mi-settle")} cx="17.4" cy="7.2" r="1.7" />
        </>
      );
    case "landmark":
      return (
        <>
          <path className={stroke()} d="M4 9.2 12 4.6l8 4.6" />
          <path className={stroke()} d="M6.2 10.4v6.2M12 10.4v6.2M17.8 10.4v6.2" />
          <path className={stroke()} d="M4.4 18.2h15.2" />
          <path className={accent("mi-settle")} d="M9.2 7.4h5.6" />
        </>
      );
    case "check":
      return (
        <>
          <rect className={stroke()} x="4" y="4" width="16" height="16" rx="4" />
          <path className={accent("mi-draw")} pathLength={1} d="M8 12.2 10.7 15 16.2 9" />
        </>
      );
    case "folder":
      return (
        <>
          <path className={stroke()} d="M3.8 8.2V18a1.6 1.6 0 0 0 1.6 1.6h13.2A1.6 1.6 0 0 0 20.2 18V9.4A1.6 1.6 0 0 0 18.6 7.8h-6.1L10.8 5.6H5.4A1.6 1.6 0 0 0 3.8 7.2Z" />
          <path className={accent("mi-lift")} d="M4.2 10.2h15.6" />
        </>
      );
    case "news":
      return (
        <>
          <circle className={stroke()} cx="12" cy="16.2" r="1.3" />
          <path className={accent("mi-draw")} pathLength={1} d="M8.1 13.1a5.4 5.4 0 0 1 7.8 0" />
          <path className={accent("mi-draw mi-delay-2")} pathLength={1} d="M5.6 10.4a9 9 0 0 1 12.8 0" />
          <path className={stroke()} d="M12 16.2v.2" />
        </>
      );
    case "pages":
      return (
        <>
          <path className={stroke()} d="M7 3.8h7.4L18.6 8v12.2H7A1.4 1.4 0 0 1 5.6 18.8V5.2A1.4 1.4 0 0 1 7 3.8Z" />
          <path className={stroke()} d="M14.2 4v4.2h4.2" />
          <path className={accent("mi-lift")} d="M8.4 13.2h7" />
        </>
      );
    case "star":
      return (
        <>
          <path className={stroke()} d="M12 3.8 14.2 9l5.6.5-4.2 3.7 1.3 5.5L12 15.8 7.1 18.7l1.3-5.5L4.2 9.5 9.8 9Z" />
          <path className={accent("mi-pop")} d="M12 3.8 14.2 9l5.6.5-4.2 3.7 1.3 5.5L12 15.8 7.1 18.7l1.3-5.5L4.2 9.5 9.8 9Z" />
        </>
      );
    case "settings":
      return (
        <g className="mi-gear">
          <path className={stroke()} d="M10.1 3.6h3.8l.45 2.05 1.55.64 1.7-1.2 2.7 2.7-1.2 1.7.64 1.55 2.05.45v3.8l-2.05.45-.64 1.55 1.2 1.7-2.7 2.7-1.7-1.2-1.55.64-.45 2.05h-3.8l-.45-2.05-1.55-.64-1.7 1.2-2.7-2.7 1.2-1.7-.64-1.55L3.6 13.9v-3.8l2.05-.45.64-1.55-1.2-1.7 2.7-2.7 1.7 1.2 1.55-.64Z" />
          <circle className={stroke()} cx="12" cy="12" r="2.7" />
          <path className={accent("mi-settle")} d="M12 3.7v2.3" />
        </g>
      );
    case "search":
      return (
        <>
          <circle className={stroke()} cx="11" cy="11" r="5.4" />
          <path className={accent("mi-draw")} pathLength={1} d="M15.2 15.2 19 19" />
        </>
      );
    case "menu":
      return (
        <>
          <path className={stroke()} d="M5 7.2h14" />
          <path className={accent("mi-draw")} pathLength={1} d="M5 12h14" />
          <path className={stroke()} d="M5 16.8h14" />
        </>
      );
  }
}

export function MotionIcon({
  name,
  active = false,
  title,
}: {
  name: MotionIconName;
  active?: boolean;
  title?: string;
}) {
  return (
    <svg
      className={active ? "motion-icon is-active" : "motion-icon"}
      viewBox="0 0 24 24"
      width="16"
      height="16"
      fill="none"
      aria-hidden={title ? undefined : true}
      role={title ? "img" : undefined}
      data-icon={name}
      data-active={active ? "true" : "false"}
    >
      {title ? <title>{title}</title> : null}
      <Glyph name={name} />
    </svg>
  );
}

export function MotionCheck({
  checked,
  onChange,
  children,
}: {
  checked: boolean;
  onChange: () => void;
  children: ReactNode;
}) {
  return (
    <label className={checked ? "motion-check is-on" : "motion-check"}>
      <input type="checkbox" checked={checked} onChange={onChange} />
      <svg className="motion-icon" viewBox="0 0 24 24" width="16" height="16" fill="none" aria-hidden="true" data-icon="check" data-active={checked ? "true" : "false"}>
        <rect className="mi-base" x="4" y="4" width="16" height="16" rx="4" />
        <path className="mi-accent mi-draw" pathLength={1} d="M8 12.2 10.7 15 16.2 9" />
      </svg>
      <span>{children}</span>
    </label>
  );
}
