import type { Metadata, Viewport } from "next";
import { GeistMono } from "geist/font/mono";
import { GeistSans } from "geist/font/sans";
import { IdentityError } from "@/cursor/identity";
import { AppShell } from "@/components/app-shell";
import { LoginScreen } from "@/components/login-screen";
import { Installer } from "@/components/pwa";
import { requirePerson, viewerLabel, type Viewer } from "@/lib/auth";
import { SESSION, daysUntil } from "@/lib/format";
import { loginConfig } from "@/lib/session";
import "./globals.css";
import "./liquid.css";
import "./plane.css";

export const metadata: Metadata = {
  title: { default: "Bill Desk · Nevada 84th", template: "%s · Bill Desk" },
  description: "Private tracker for the 2027 Nevada Legislature.",
  applicationName: "Bill Desk",
  manifest: "/manifest.webmanifest",
  appleWebApp: { capable: true, title: "Bill Desk", statusBarStyle: "default" },
  icons: { icon: "/icons/icon-192.png", apple: "/icons/icon-180.png" },
};

export const viewport: Viewport = { themeColor: "#ffffff", viewportFit: "cover" };

export const dynamic = "force-dynamic";

function sessionLabel(): string {
  const toConvene = daysUntil(SESSION.convenes);
  if (toConvene > 0) return `Session in ${toConvene} days`;
  const toSineDie = daysUntil(SESSION.sineDie);
  if (toSineDie >= 0) return `Day ${1 - toConvene} of 120`;
  return "Session adjourned";
}

async function currentViewer(): Promise<Viewer | null> {
  try {
    return await requirePerson();
  } catch (error) {
    if (error instanceof IdentityError) return null;
    throw error;
  }
}

export default async function RootLayout({ children }: { children: React.ReactNode }) {
  const viewer = await currentViewer();
  return (
    <html lang="en" className={`${GeistSans.variable} ${GeistMono.variable}`}>
      <body>
        {viewer ? (
          <>
            <Installer registerOnly />
            <AppShell viewer={viewerLabel(viewer)} via={viewer.via} session={sessionLabel()}>{children}</AppShell>
          </>
        ) : (
          <LoginScreen ready={loginConfig().ready} />
        )}
      </body>
    </html>
  );
}
