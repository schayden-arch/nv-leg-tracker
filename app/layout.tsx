import type { Metadata, Viewport } from "next";
import { GeistMono } from "geist/font/mono";
import { GeistSans } from "geist/font/sans";
import { Lock } from "lucide-react";
import { IdentityError } from "@/cursor/identity";
import { AppShell } from "@/components/app-shell";
import { Installer } from "@/components/pwa";
import { requirePerson, viewerLabel } from "@/lib/auth";
import { SESSION, daysUntil } from "@/lib/format";
import "./globals.css";

export const metadata: Metadata = {
  title: { default: "Bill Desk · Nevada 84th", template: "%s · Bill Desk" },
  description: "Private tracker for the 2027 Nevada Legislature.",
  applicationName: "Bill Desk",
  manifest: "/manifest.webmanifest",
  appleWebApp: { capable: true, title: "Bill Desk", statusBarStyle: "default" },
  icons: { icon: "/icons/icon-192.png", apple: "/icons/icon-180.png" },
};

export const viewport: Viewport = { themeColor: "#ffffff" };

export const dynamic = "force-dynamic";

function sessionLabel(): string {
  const toConvene = daysUntil(SESSION.convenes);
  if (toConvene > 0) return `Session in ${toConvene} days`;
  const toSineDie = daysUntil(SESSION.sineDie);
  if (toSineDie >= 0) return `Day ${1 - toConvene} of 120`;
  return "Session adjourned";
}

export default async function RootLayout({ children }: { children: React.ReactNode }) {
  const fonts = `${GeistSans.variable} ${GeistMono.variable}`;
  try {
    const identity = await requirePerson();
    return (
      <html lang="en" className={fonts}>
        <body>
          <Installer registerOnly />
          <AppShell viewer={viewerLabel(identity)} simulated={identity.simulated} session={sessionLabel()}>
            {children}
          </AppShell>
        </body>
      </html>
    );
  } catch (error) {
    if (error instanceof IdentityError) {
      return (
        <html lang="en" className={fonts}>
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
    throw error;
  }
}
