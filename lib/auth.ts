import { forbidden, unauthorized } from "next/navigation";
import { headers } from "next/headers";
import { IdentityError, requireIdentity, type VerifiedIdentity } from "@/cursor/identity";

export async function requirePerson(): Promise<VerifiedIdentity & { kind: "person" }> {
  const identity = await requireIdentity(await headers(), { onFailure: "throw" });
  if (process.env.NODE_ENV === "production" && identity.simulated && process.env.ALLOW_DEV_VIEWER !== "1") {
    throw new IdentityError(401, "missing_header");
  }
  if (identity.kind !== "person") {
    throw new IdentityError(403, "forbidden");
  }
  return identity;
}

export async function requirePage(): Promise<VerifiedIdentity & { kind: "person" }> {
  try {
    return await requirePerson();
  } catch (error) {
    if (error instanceof IdentityError) {
      if (error.status === 403) forbidden();
      unauthorized();
    }
    throw error;
  }
}

export function viewerLabel(identity: { name: string; email: string; simulated: boolean }): string {
  if (identity.simulated) return "Local preview";
  return identity.name || identity.email || "Signed in";
}
