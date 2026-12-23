export type Lean = "Support" | "Oppose" | "Watch" | "Neutral";

export type Evaluation = {
  aiPosition: Lean | null;
  confidence: "High" | "Medium" | "Low" | null;
  basedOn: "text" | "title";
  why: string | null;
  pointsFor: string[];
  pointsAgainst: string[];
  npriPosition: "Support" | "Oppose" | "Neutral" | null;
  npriUrl: string | null;
  npriNote: string | null;
  evaluatedAt: string;
};

export type Recommendation = { position: Lean; from: "npri" | "ai"; agree: boolean | null };

/**
 * Nevada Policy leads. When it supports or opposes this bill, that is the recommendation, and a
 * different AI view is shown as a disagreement. Otherwise the AI view stands on its own.
 */
export function recommend(evaluation: Evaluation | null): Recommendation | null {
  if (!evaluation) return null;
  const { npriPosition: npri, aiPosition: ai } = evaluation;
  if (npri === "Support" || npri === "Oppose") return { position: npri, from: "npri", agree: ai ? ai === npri : null };
  if (ai) return { position: ai, from: "ai", agree: npri ? ai === npri : null };
  return npri ? { position: npri, from: "npri", agree: null } : null;
}

/** Nevada Policy was the Nevada Policy Research Institute, so both addresses are its own. */
export function npriPage(raw: unknown): string | null {
  if (typeof raw !== "string") return null;
  try {
    const url = new URL(raw);
    if (url.protocol !== "https:" || url.username || url.password) return null;
    return /(^|\.)(nevadapolicy|npri)\.org$/i.test(url.hostname) ? url.toString() : null;
  } catch {
    return null;
  }
}
