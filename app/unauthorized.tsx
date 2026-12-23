"use client";

import { Lock } from "lucide-react";

/** Shown when a session ends while the app is open. A reload brings up the sign in screen for the same page. */
export default function Unauthorized() {
  return (
    <main className="gate">
      <div className="card">
        <span className="empty-icon"><Lock size={18} /></span>
        <h1>You are signed out</h1>
        <p className="muted">Sign in again to pick up on this page.</p>
        <button type="button" className="btn btn-primary" onClick={() => window.location.reload()}>Sign in</button>
      </div>
    </main>
  );
}
