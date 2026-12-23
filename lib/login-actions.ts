"use server";

import { cookies, headers } from "next/headers";
import { redirect } from "next/navigation";
import { requirePerson } from "@/lib/auth";
import { activeHash, saveHash } from "@/lib/credentials";
import { hashPassword, verifyPassword } from "@/lib/password";
import { MIN_PASSWORD } from "@/lib/password-rules";
import { safePath } from "@/lib/safe-path";
import { addressKey, clearFailures, lockedMinutes, recordFailure } from "@/lib/login-limit";
import { createSession, loginConfig, openSession, REMEMBER_DAYS, SESSION_HOURS, sessionCookieName } from "@/lib/session";

export type LoginState = { error: string; email: string };
export type PasswordState = { error: string; saved: boolean };

// Checked when the email is wrong too, so the reply takes the same time either way.
const DECOY = "scrypt:32768:8:1:AAAAAAAAAAAAAAAAAAAAAA:AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA";

async function startSession(email: string, seconds: number, remember: boolean, hash: string) {
  (await cookies()).set(sessionCookieName(), createSession(email, seconds, Date.now(), hash), {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "lax",
    path: "/",
    ...(remember ? { maxAge: seconds } : {}),
  });
}

export async function signIn(_previous: LoginState, form: FormData): Promise<LoginState> {
  const email = String(form.get("email") || "").trim().toLowerCase().slice(0, 200);
  const password = String(form.get("password") || "").slice(0, 400);
  const config = loginConfig();
  if (!config.ready) return { error: "Sign in is not set up on this app yet.", email };
  if (!email || !password) return { error: "Enter your email and password.", email };

  const key = addressKey(await headers());
  const wait = await lockedMinutes(key);
  if (wait > 0) return { error: `Too many tries. Wait ${wait} ${wait === 1 ? "minute" : "minutes"} and try again.`, email };

  const known = config.emails.includes(email);
  const hash = await activeHash();
  const matches = await verifyPassword(password, known ? hash : DECOY);
  if (!known || !matches) {
    await recordFailure(key);
    return { error: "That email and password do not match.", email };
  }

  await clearFailures(key);
  const remember = form.get("remember") === "on";
  const seconds = remember ? REMEMBER_DAYS * 86400 : SESSION_HOURS * 3600;
  await startSession(email, seconds, remember, hash);
  redirect(safePath(form.get("next")));
}

/** Needs the current password even when signed in, so an unlocked phone is not enough. */
export async function changePassword(_previous: PasswordState, form: FormData): Promise<PasswordState> {
  const fail = (error: string): PasswordState => ({ error, saved: false });
  let viewer;
  try {
    viewer = await requirePerson();
  } catch {
    return fail("You are signed out. Reload the page and sign in.");
  }
  if (viewer.via !== "password") return fail("Sign in with your password first.");
  const current = String(form.get("current") || "").slice(0, 400);
  const next = String(form.get("next") || "");
  if (next.length < MIN_PASSWORD) return fail(`Use at least ${MIN_PASSWORD} characters.`);
  if (next.length > 400) return fail("That password is too long.");
  if (next !== String(form.get("again") || "")) return fail("The new passwords do not match.");
  if (next === current) return fail("Pick a password you are not using now.");

  const key = addressKey(await headers());
  const wait = await lockedMinutes(key);
  if (wait > 0) return fail(`Too many tries. Wait ${wait} ${wait === 1 ? "minute" : "minutes"} and try again.`);
  if (!(await verifyPassword(current, await activeHash()))) {
    await recordFailure(key);
    return fail("That is not your current password.");
  }
  await clearFailures(key);

  const hash = await hashPassword(next);
  await saveHash(hash);
  // The old password's sessions end now. This device gets a new one with the time it had left.
  const store = await cookies();
  const session = openSession(store.get(sessionCookieName())?.value);
  const left = session ? Math.max(60, Math.floor((session.expiresAt.getTime() - Date.now()) / 1000)) : SESSION_HOURS * 3600;
  await startSession(viewer.email, left, left > SESSION_HOURS * 3600, hash);
  return { error: "", saved: true };
}

export async function signOut(): Promise<void> {
  (await cookies()).set(sessionCookieName(), "", { httpOnly: true, secure: process.env.NODE_ENV === "production", sameSite: "lax", path: "/", maxAge: 0 });
  redirect("/");
}
