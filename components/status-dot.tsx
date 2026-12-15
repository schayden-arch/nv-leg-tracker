import { statusColor } from "@/lib/palette";

export function StatusDot({ status }: { status: string }) {
  return <i className="status-dot" style={{ ["--c" as string]: statusColor(status) }} aria-hidden />;
}
