import { unauthorized } from "next/navigation";
import { cookies, headers } from "next/headers";
import { IdentityError, requireIdentity } from "@/cursor/identity";
import { activeHash } from "@/lib/credentials";
import { loginConfig, openSession, sessionCookieName, version } from "@/lib/session";

/** The one person this desk is for. "password" is the desk's own sign in, "grok" the platform's. */
export type Viewer = {
  kind: "person";
  via: "password" | "grok" | "local";
  sub: string;
  name: string;
  email: string;
  simulated: boolean;
};

/**
 * Every page, read and write goes through here. There is no guest view: this desk holds
 * positions, notes and contacts, so a visitor who has not signed in gets nothing.
 */
export async function requirePerson(): Promise<Viewer> {
  const list = await headers();
  const session = openSession((await cookies()).get(sessionCookieName())?.value);
  if (session && session.version === version(await activeHash())) return { kind: "person", via: "password", sub: `owner:${session.email}`, name: "", email: session.email, simulated: false };

  const identity = await requireIdentity(list, { onFailure: "throw" });
  if (identity.simulated) {
    const blocked = process.env.NODE_ENV === "production" ? process.env.ALLOW_DEV_VIEWER !== "1" : process.env.REQUIRE_LOGIN === "1";
    if (blocked) throw new IdentityError(401, "missing_header");
  }
  if (identity.kind !== "person") throw new IdentityError(403, "forbidden");
  // On a public app the platform names any signed in Grok user. Only the owner gets in, and
  // with no OWNER_EMAIL set nobody does.
  const { emails } = loginConfig();
  if (!identity.simulated && !(identity.emailVerified && emails.includes(identity.email.toLowerCase()))) {
    throw new IdentityError(401, "missing_header");
  }
  return { kind: "person", via: identity.simulated ? "local" : "grok", sub: identity.sub, name: identity.name, email: identity.email, simulated: identity.simulated };
}

/** For pages. The layout shows the sign in screen; this stops the page itself from running. */
export async function requirePage(): Promise<Viewer> {
  try {
    return await requirePerson();
  } catch (error) {
    if (error instanceof IdentityError) unauthorized();
    throw error;
  }
}

export function viewerLabel(viewer: { name: string; email: string; simulated?: boolean }): string {
  if (viewer.simulated) return "Local preview";
  return viewer.name || viewer.email || "Signed in";
}
