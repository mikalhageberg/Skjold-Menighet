import type { Metadata } from "next";
import { Fraunces, Schibsted_Grotesk } from "next/font/google";
import Link from "next/link";
import { hentInnlogget } from "@/lib/auth";
import "./globals.css";

const display = Fraunces({
  subsets: ["latin"],
  axes: ["SOFT", "WONK", "opsz"],
  variable: "--font-display",
  display: "swap",
});

const tekst = Schibsted_Grotesk({
  subsets: ["latin"],
  variable: "--font-tekst",
  display: "swap",
});

export const metadata: Metadata = {
  title: {
    default: "Skjold menighet — frivillige",
    template: "%s — Skjold menighet",
  },
  description:
    "Se hva Skjold kirke trenger hjelp til, og meld deg som frivillig til det som passer.",
};

/**
 * Toppen viser hvem som er innlogget, så ingen side kan lages på forhånd.
 * Uten denne ville bygget, som ikke har noen database, frosset «Demovisning»
 * inn i hjelp og personvern.
 */
export const dynamic = "force-dynamic";

export default async function RotLayout({ children }: { children: React.ReactNode }) {
  const innlogget = await hentInnlogget();
  return (
    <html lang="nb" className={`${display.variable} ${tekst.variable}`}>
      <body>
        <header className="topp">
          <div className="topp__rad">
            <Link href="/" className="topp__navn">
              Skjold menighet
            </Link>
            {/* Navnet lenker allerede hjem, så «Hva skjer» ville sagt det samme to ganger. */}
            <nav className="topp__lenker">
              <Link
                href="/admin"
                className="topp__lenke"
                aria-label={innlogget ? `${innlogget.navn}, gå til admin` : undefined}
              >
                {innlogget?.navn ?? "For ansvarlige"}
              </Link>
            </nav>
          </div>
        </header>

        <main>{children}</main>

        <footer className="bunn">
          <div className="bunn__rad">
            <span>Skjold menighet</span>
            <span className="bunn__lenker">
              <Link href="/hjelp">Hjelp</Link>
              <Link href="/personvern">Personvern</Link>
            </span>
          </div>
        </footer>
      </body>
    </html>
  );
}
