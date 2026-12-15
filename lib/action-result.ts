export type ActionResult<T extends object = Record<string, never>> =
  | ({ ok: true } & T)
  | { ok: false; error: string };

export function ok<T extends object>(data?: T): ActionResult<T> {
  return { ok: true, ...(data || ({} as T)) };
}

export function fail(error: unknown): { ok: false; error: string } {
  const message = error instanceof Error && error.message ? error.message : "Not saved";
  return { ok: false, error: message };
}

export async function run<T extends object>(work: () => Promise<T | void | null>): Promise<ActionResult<T>> {
  try {
    const value = await work();
    if (value && typeof value === "object") return ok(value);
    return ok({} as T);
  } catch (error) {
    return fail(error);
  }
}
