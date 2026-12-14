import type { Metadata } from "next";
import { Fraunces, Public_Sans } from "next/font/google";
import { IdentityError } from "@/cursor/identity";
import { requirePerson, viewerLabel } from "@/lib/auth";
import { Shell } from "@/components/shell";
import "./globals.css";

const display = Fraunces({ subsets: ["latin"], variable: "--font-display" });
const sans = Public_Sans({ subsets: ["latin"], variable: "--font-sans" });

export const metadata: Metadata = {
  title: "Nevada 84th — bill desk",
  description: "Private tracker for the 2027 Nevada Legislature.",
};

export const dynamic = "force-dynamic";

export default async function RootLayout({ children }: { children: React.ReactNode }) {
  try {
    const identity = await requirePerson();
    return (
      <html lang="en" className={`${display.variable} ${sans.variable}`}>
        <body>
          <Shell name={viewerLabel(identity)} simulated={identity.simulated}>
            {children}
          </Shell>
        </body>
      </html>
    );
  } catch (error) {
    if (error instanceof IdentityError) {
      return (
        <html lang="en" className={`${display.variable} ${sans.variable}`}>
          <body>
            <main className="gate">
              <p className="kicker">Private</p>
              <h1>This desk is closed.</h1>
              <p>Grok Build sign-in is required. API keys can reach the ingest routes, not the pages.</p>
            </main>
          </body>
        </html>
      );
    }
    throw error;
  }
}
