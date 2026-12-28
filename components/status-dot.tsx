import { statusColor } from "@/lib/palette";

export function StatusDot({ status, color }: { status: string; color?: string }) {
  return <i className="status-dot" style={{ ["--c" as string]: color ?? statusColor(status) }} aria-hidden />;
}
