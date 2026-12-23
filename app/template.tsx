import { PAGE_FADE_MS } from "@/lib/motion";

/** A new page settles in with CSS alone, so it never waits for scripts and never blinks. */
export default function Template({ children }: { children: React.ReactNode }) {
  return <div className="page-enter" style={{ ["--page-fade" as string]: `${PAGE_FADE_MS}ms` }}>{children}</div>;
}
