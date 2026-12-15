import { Lock } from "lucide-react";

export default function Unauthorized() {
  return (
    <html lang="en">
      <body>
        <main className="gate">
          <div className="card">
            <span className="empty-icon" style={{ width: 40, height: 40, borderRadius: 12, display: "grid", placeItems: "center", background: "var(--accent-50)", color: "var(--accent)" }}><Lock size={18} /></span>
            <h1>This desk is private.</h1>
            <p className="muted">Sign in with Grok Build to open it. API keys reach the ingest routes, not these pages.</p>
          </div>
        </main>
      </body>
    </html>
  );
}
