import Link from "next/link";
import { sides } from "@/lib/member";

/** How often you have backed or opposed a member's bills. Each side opens those bills. */
export function SideTicker({ id, name, support, oppose }: { id: string; name: string; support: number; oppose: number }) {
  const tally = sides(support, oppose);
  return (
    <div className="sides" role="group" aria-label={`Your sides on bills from ${name}`}>
      <span className="sides-bar" data-empty={tally.taken === 0 ? "" : undefined} style={{ ["--support" as string]: `${tally.supportPct}%` }} aria-hidden />
      {([["Support", support, tally.supportPct], ["Oppose", oppose, tally.opposePct]] as const).map(([side, n, pct]) => {
        const body = <><span className="sides-top"><b>{n}</b>{n ? <small>{pct}%</small> : null}</span><span>{side}</span></>;
        return n ? (
          <Link key={side} className="sides-side" data-side={side} href={`/legislators/${id}?side=${side}#member-bills`} aria-label={`${n} from ${name} you marked ${side}, ${pct} percent of the ones you took a side on`}>{body}</Link>
        ) : <span key={side} className="sides-side" data-side={side}>{body}</span>;
      })}
    </div>
  );
}
