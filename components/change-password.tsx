"use client";

import { useActionState, useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { Check, KeyRound, X } from "lucide-react";
import { changePassword, type PasswordState } from "@/lib/login-actions";
import { MIN_PASSWORD } from "@/lib/password-rules";

const START: PasswordState = { error: "", saved: false };

export function ChangePassword({ email }: { email: string }) {
  const [open, setOpen] = useState(false);
  return (
    <>
      <button type="button" className="btn btn-sm key-btn" title="Change password" aria-haspopup="dialog" onClick={() => setOpen(true)}><KeyRound /><span>Change password</span></button>
      {open ? createPortal(<Dialog email={email} onClose={() => setOpen(false)} />, document.body) : null}
    </>
  );
}

function Dialog({ email, onClose }: { email: string; onClose: () => void }) {
  const [state, action, pending] = useActionState(changePassword, START);
  const [shown, setShown] = useState(false);
  const first = useRef<HTMLInputElement>(null);
  const type = shown ? "text" : "password";

  useEffect(() => {
    const before = document.activeElement as HTMLElement | null;
    first.current?.focus();
    const onKey = (event: KeyboardEvent) => { if (event.key === "Escape") onClose(); };
    document.addEventListener("keydown", onKey);
    return () => { document.removeEventListener("keydown", onKey); before?.focus(); };
  }, [onClose]);

  return (
    <div className="modal-overlay key-overlay" onClick={onClose}>
      <div className="modal glass-strong key-dialog" role="dialog" aria-modal="true" aria-label="Change password" onClick={(event) => event.stopPropagation()}>
        <div className="row">
          <h2>{state.saved ? "Password changed" : "Change password"}</h2>
          <button type="button" className="btn btn-ghost icon-btn spacer-left" aria-label="Close" onClick={onClose}><X /></button>
        </div>
        {state.saved ? (
          <>
            <p className="key-saved" role="status"><Check /> Use your new password next time. Your other devices are signed out.</p>
            <button type="button" className="login-go" onClick={onClose}>Done</button>
          </>
        ) : (
          <form action={action} className="key-form">
            <input type="text" name="username" autoComplete="username" value={email} readOnly hidden />
            <label className="login-field"><span>Current password</span><input ref={first} name="current" type={type} autoComplete="current-password" required /></label>
            <label className="login-field"><span>New password</span><input name="next" type={type} autoComplete="new-password" minLength={MIN_PASSWORD} aria-describedby="key-hint" required /></label>
            <p id="key-hint" className="muted">{MIN_PASSWORD} characters or more. A few random words work well.</p>
            <label className="login-field"><span>New password again</span><input name="again" type={type} autoComplete="new-password" required /></label>
            <label className="login-keep"><input type="checkbox" checked={shown} onChange={() => setShown((value) => !value)} /><span className="lg-switch" aria-hidden="true" />Show passwords</label>
            <p className="login-error" role="alert">{state.error}</p>
            <button type="submit" className="login-go" disabled={pending}>{pending ? "Saving" : "Save password"}</button>
          </form>
        )}
      </div>
    </div>
  );
}
