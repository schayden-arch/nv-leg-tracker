import { statusColor } from "@/lib/palette";

export function StatusDot({ status }: { status: string }) {
  return <i style={{ display: "inline-block", width: 7, height: 7, borderRadius: 3, background: statusColor(status), marginRight: 4 }} aria-hidden />;
}
