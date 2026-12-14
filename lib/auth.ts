import { headers } from "next/headers";
import { IdentityError, requireIdentity, type VerifiedIdentity } from "@/cursor/identity";

export async function requirePerson(): Promise<VerifiedIdentity & { kind: "person" }> {
  const identity = await requireIdentity(await headers(), { onFailure: "throw" });
  if (identity.kind !== "person") {
    throw new IdentityError(403, "forbidden");
  }
  return identity;
}

export function viewerLabel(identity: { name: string; email: string; simulated: boolean }): string {
  if (identity.simulated) return "Local preview";
  return identity.name || identity.email || "Signed in";
}
