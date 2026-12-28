import { requirePerson } from "@/lib/auth";
import { getPool } from "@/lib/db";
import { runNewsFetch } from "@/lib/news/fetch";
import { warmLogos } from "@/lib/news/logos";
import { CONFIG } from "@/lib/news/sources";

/**
 * Collects news while the desk is open, with no outside scheduler. Each feed still keeps its own
 * next due time, so asking often never means fetching often. One round runs at a time.
 */
const ROW = "news_round";
const ROUND_MS = 20_000;
const LEASE_S = 120;

type Options = { fetchImpl?: typeof fetch; budgetMs?: number; asked?: boolean };

export async function fillNews(options: Options = {}): Promise<{ ran: boolean; more: boolean; feeds: number }> {
  await requirePerson();
  const claimed = await getPool().query(
    `insert into app_state as s (key, value, updated_at)
     values ($1, jsonb_build_object('running', true, 'next', now() + $2 * interval '1 second'), now())
     on conflict (key) do update set value = excluded.value, updated_at = now()
     where (s.value->>'next')::timestamptz <= now() or ($3 and not (s.value->>'running')::boolean)
     returning key`,
    [ROW, LEASE_S, Boolean(options.asked)],
  );
  if (claimed.rowCount !== 1) return { ran: false, more: false, feeds: 0 };
  let more = false;
  let feeds = 0;
  try {
    const report = await runNewsFetch({ budgetMs: options.budgetMs ?? ROUND_MS, fetchImpl: options.fetchImpl });
    more = report.stoppedEarly;
    feeds = report.feeds.length;
  } finally {
    await getPool().query(
      `update app_state set value = jsonb_build_object('running', false, 'next', now() + $2 * interval '1 second'), updated_at = now() where key = $1`,
      [ROW, more ? 0 : CONFIG.settings.pollMinutes * 60],
    );
  }
  if (!options.fetchImpl) await warmLogos().catch(() => 0);
  return { ran: true, more, feeds };
}
