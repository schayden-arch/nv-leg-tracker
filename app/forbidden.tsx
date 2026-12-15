import { Lock } from "lucide-react";

export default function Forbidden() {
  return (
    <html lang="en">
      <body>
        <main className="gate">
          <div className="card">
            <span className="empty-icon"><Lock size={18} /></span>
            <h1>This desk is private.</h1>
            <p className="muted">This account cannot open the desk.</p>
          </div>
        </main>
      </body>
    </html>
  );
}