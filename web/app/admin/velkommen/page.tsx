import type { Metadata } from "next";
import Link from "next/link";
import { hentAdministratorer } from "@/lib/administratorer";
import { krevAdmin } from "@/lib/auth";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "Brukeren er opprettet" };

/** Kvitteringen etter at en invitert har laget brukeren sin. Hun er alt logget inn. */
export default async function Velkommen() {
  const admin = await krevAdmin();
  const brukernavn = hentAdministratorer().find((a) => a.id === admin.id)?.brukernavn;

  return (
    <section className="side innlogging">
      <p className="merke">For ansvarlige i Skjold menighet</p>
      <h1 className="kvittering__tittel">Brukeren din er opprettet</h1>
      <p className="stille">Velkommen, {admin.navn}. Du er logget inn.</p>
      {brukernavn && (
        <p className="notis notis--klar" style={{ margin: "1.5rem 0" }}>
          Brukernavnet ditt er <strong>{brukernavn}</strong>. Bruk det sammen med passordet du
          valgte, både her og når du logger inn som administrator i appen.
        </p>
      )}
      <Link href="/admin" className="knapp">
        Gå til oversikten
      </Link>
    </section>
  );
}
