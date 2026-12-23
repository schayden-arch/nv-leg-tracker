"use server";

import { cookies, headers } from "next/headers";
import { redirect } from "next/navigation";
import { verifyPassword } from "@/lib/password";
import { safePath } from "@/lib/safe-path";
import { addressKey, clearFailures, lockedMinutes, recordFailure } from "@/lib/login-limit";
import { createSession, loginConfig, REMEMBER_DAYS, SESSION_HOURS, sessionCookieName } from "@/lib/session";

export type LoginState = { error: string; email: string };

// Checked when the email is wrong too, so the reply takes the same time either way.
const DECOY = "scrypt:32768:8:1:AAAAAAAAAAAAAAAAAAAAAA:AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA";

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
  const matches = await verifyPassword(password, known ? config.passwordHash : DECOY);
  if (!known || !matches) {
    await recordFailure(key);
    return { error: "That email and password do not match.", email };
  }

  await clearFailures(key);
  const remember = form.get("remember") === "on";
  const seconds = remember ? REMEMBER_DAYS * 86400 : SESSION_HOURS * 3600;
  (await cookies()).set(sessionCookieName(), createSession(email, seconds), {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "lax",
    path: "/",
    ...(remember ? { maxAge: seconds } : {}),
  });
  redirect(safePath(form.get("next")));
}

export async function signOut(): Promise<void> {
  (await cookies()).set(sessionCookieName(), "", { httpOnly: true, secure: process.env.NODE_ENV === "production", sameSite: "lax", path: "/", maxAge: 0 });
  redirect("/");
}
