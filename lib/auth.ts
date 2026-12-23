import { forbidden, unauthorized } from "next/navigation";
import { headers } from "next/headers";
import { IdentityError, requireIdentity, type VerifiedIdentity } from "@/cursor/identity";

export type PersonViewer = VerifiedIdentity & { kind: "person" };

export type GuestViewer = {
  kind: "guest";
  name: "Public preview";
  email: "";
  simulated: false;
};

export type Reader = PersonViewer | GuestViewer;

export const GUEST_VIEWER: GuestViewer = {
  kind: "guest",
  name: "Public preview",
  email: "",
  simulated: false,
};

export async function requirePerson(): Promise<PersonViewer> {
  const identity = await requireIdentity(await headers(), { onFailure: "throw" });
  if (process.env.NODE_ENV === "production" && identity.simulated && process.env.ALLOW_DEV_VIEWER !== "1") {
    throw new IdentityError(401, "missing_header");
  }
  if (identity.kind !== "person") {
    throw new IdentityError(403, "forbidden");
  }
  return identity;
}

export async function requireReader(): Promise<Reader> {
  try {
    return await requirePerson();
  } catch (error) {
    if (error instanceof IdentityError && error.status === 401) return GUEST_VIEWER;
    throw error;
  }
}

export async function requirePage(): Promise<Reader> {
  try {
    return await requireReader();
  } catch (error) {
    if (error instanceof IdentityError) {
      if (error.status === 403) forbidden();
      unauthorized();
    }
    throw error;
  }
}

export function isGuest(identity: { kind?: string }): boolean {
  return identity.kind === "guest";
}

export function viewerLabel(identity: { name: string; email: string; simulated?: boolean; kind?: string }): string {
  if (identity.kind === "guest") return "Public preview";
  if (identity.simulated) return "Local preview";
  return identity.name || identity.email || "Signed in";
}
