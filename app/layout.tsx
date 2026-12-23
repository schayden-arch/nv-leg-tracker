import type { Metadata, Viewport } from "next";
import { GeistMono } from "geist/font/mono";
import { GeistSans } from "geist/font/sans";
import { forbidden, unauthorized } from "next/navigation";
import { IdentityError } from "@/cursor/identity";
import { AppShell } from "@/components/app-shell";
import { Installer } from "@/components/pwa";
import { isGuest, requireReader, viewerLabel } from "@/lib/auth";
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

export const viewport: Viewport = { themeColor: "#f4f5f7" };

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
    const identity = await requireReader();
    return (
      <html lang="en" className={fonts}>
        <body>
          <Installer registerOnly />
          <AppShell viewer={viewerLabel(identity)} simulated={identity.simulated} readOnly={isGuest(identity)} session={sessionLabel()}>
            {children}
          </AppShell>
        </body>
      </html>
    );
  } catch (error) {
    if (error instanceof IdentityError) {
      if (error.status === 403) forbidden();
      unauthorized();
    }
    throw error;
  }
}
