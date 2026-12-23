"use client";

import { useActionState, useEffect, useRef, useState } from "react";
import { usePathname, useSearchParams } from "next/navigation";
import { ArrowRight, Eye, EyeOff, LoaderCircle } from "lucide-react";
import { signIn, type LoginState } from "@/lib/login-actions";
import { LiquidMotion } from "@/components/liquid-motion";
import { Credit } from "@/components/hero";
import { IMAGES } from "@/lib/credits";
import { SUITE } from "@/lib/suite";

const START: LoginState = { error: "", email: "" };

export function LoginScreen({ ready }: { ready: boolean }) {
  const [state, action, pending] = useActionState(signIn, START);
  const [shown, setShown] = useState(false);
  const card = useRef<HTMLFormElement>(null);
  const pathname = usePathname() || "/";
  const params = useSearchParams();
  const query = params?.toString();
  const image = IMAGES.capitol;

  useEffect(() => {
    if (!state.error || window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    card.current?.animate(
      [0, -9, 8, -6, 4, 0].map((x) => ({ transform: `translateX(${x}px)` })),
      { duration: 380, easing: "ease-out" },
    );
  }, [state]);

  return (
    <main className="login">
      <LiquidMotion />
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img className="login-photo" src={image.src} srcSet={`${image.srcSmall} 800w, ${image.src} 1600w`} sizes="100vw" alt="" fetchPriority="high" />
      <section className="login-copy">
        <div className="login-brand"><span className="brand-mark">{SUITE.mark}</span>{SUITE.name}</div>
        <div className="login-lead">
          <h1>Your work,<br />behind one door.</h1>
          <p>Bills, hearings, notes and projects, ready when you are.</p>
        </div>
      </section>
      <form ref={card} action={action} className="login-card lg-glass" data-lens="">
        <div>
          <div className="eyebrow">Authorized access only</div>
          <h2>Sign in</h2>
        </div>
        {ready ? (
          <>
            <input type="hidden" name="next" value={query ? `${pathname}?${query}` : pathname} />
            <label className="login-field">
              <span>Email</span>
              <input name="email" type="email" autoComplete="username" inputMode="email" autoCapitalize="none" spellCheck={false} defaultValue={state.email} required />
            </label>
            <label className="login-field">
              <span>Password</span>
              <span className="login-secret">
                <input name="password" type={shown ? "text" : "password"} autoComplete="current-password" required />
                <button type="button" onClick={() => setShown((value) => !value)} aria-label={shown ? "Hide password" : "Show password"} aria-pressed={shown}>{shown ? <EyeOff /> : <Eye />}</button>
              </span>
            </label>
            <label className="login-keep"><input name="remember" type="checkbox" defaultChecked /><span className="lg-switch" aria-hidden="true" />Keep me signed in for 30 days</label>
            <p className="login-error" role="alert">{state.error}</p>
            <button type="submit" className="login-go" disabled={pending}>
              {pending ? <><LoaderCircle className="login-spin" /> Signing in</> : <>Sign in <ArrowRight /></>}
            </button>
            <details className="login-forgot">
              <summary>Forgot password?</summary>
              <p>Put a new OWNER_PASSWORD_HASH in the app secrets and publish. It replaces the old password right away.</p>
            </details>
          </>
        ) : (
          <p className="login-setup">This app is locked. To finish setting up sign in, add OWNER_EMAIL, OWNER_PASSWORD_HASH and SESSION_SECRET to the app secrets, then publish again. The README has the steps.</p>
        )}
      </form>
      <Credit image={image} />
    </main>
  );
}
