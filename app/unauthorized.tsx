import { Lock } from "lucide-react";
import "./globals.css";

export default function Unauthorized() {
  return (
    <html lang="en">
      <body>
        <main className="gate">
          <div className="card">
            <span className="empty-icon"><Lock size={18} /></span>
            <h1>Sign in to make changes.</h1>
            <p className="muted">This desk can be read without an account. Saving notes, tasks, and other edits needs a signed-in Grok Build viewer.</p>
          </div>
        </main>
      </body>
    </html>
  );
}
