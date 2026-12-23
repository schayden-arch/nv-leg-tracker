import { createHash, createHmac, timingSafeEqual } from "node:crypto";

/**
 * The owner's own sign in. Three secrets turn it on: OWNER_EMAIL, OWNER_PASSWORD_HASH
 * and SESSION_SECRET. The session is a signed cookie. Changing the password or the
 * secret signs every device out.
 */
export const SESSION_HOURS = 12;
export const REMEMBER_DAYS = 30;

type Claims = { e: string; x: number; v: string };

export function sessionCookieName(): string {
  return process.env.NODE_ENV === "production" ? "__Host-bill_desk" : "bill_desk";
}

export function loginConfig() {
  const emails = (process.env.OWNER_EMAIL || "").split(",").map((value) => value.trim().toLowerCase()).filter(Boolean);
  const passwordHash = (process.env.OWNER_PASSWORD_HASH || "").trim();
  const secret = (process.env.SESSION_SECRET || "").trim();
  return { emails, passwordHash, secret, ready: emails.length > 0 && passwordHash.startsWith("scrypt:") && secret.length >= 32 };
}

function version(passwordHash: string) {
  return createHash("sha256").update(passwordHash).digest("base64url").slice(0, 12);
}

function sign(body: string, secret: string) {
  return createHmac("sha256", secret).update(body).digest();
}

export function createSession(email: string, seconds: number, now = Date.now()): string {
  const config = loginConfig();
  if (!config.ready) throw new Error("Sign in is not set up");
  const claims: Claims = { e: email.toLowerCase(), x: Math.floor(now / 1000) + seconds, v: version(config.passwordHash) };
  const body = Buffer.from(JSON.stringify(claims)).toString("base64url");
  return `${body}.${sign(body, config.secret).toString("base64url")}`;
}

export function readSession(token: string | null | undefined, now = Date.now()): { email: string; expiresAt: Date } | null {
  const config = loginConfig();
  if (!config.ready || !token) return null;
  const [body, signature, extra] = token.split(".");
  if (!body || !signature || extra !== undefined) return null;
  const given = Buffer.from(signature, "base64url");
  const expected = sign(body, config.secret);
  if (given.length !== expected.length || !timingSafeEqual(given, expected)) return null;
  try {
    const claims = JSON.parse(Buffer.from(body, "base64url").toString("utf8")) as Claims;
    if (typeof claims.x !== "number" || claims.x * 1000 <= now) return null;
    if (claims.v !== version(config.passwordHash)) return null;
    if (!config.emails.includes(claims.e)) return null;
    return { email: claims.e, expiresAt: new Date(claims.x * 1000) };
  } catch {
    return null;
  }
}

export function cookieFrom(header: string | null | undefined, name: string): string | null {
  for (const part of (header || "").split(";")) {
    const at = part.indexOf("=");
    if (at > 0 && part.slice(0, at).trim() === name) return part.slice(at + 1).trim();
  }
  return null;
}
