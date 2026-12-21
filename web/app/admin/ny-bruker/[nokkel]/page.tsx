import type { Metadata } from "next";
import Link from "next/link";
import { NyBrukerSkjema } from "@/components/NyBrukerSkjema";
import { finnInvitasjon, MIN_PASSORD } from "@/lib/administratorer";

export const dynamic = "force-dynamic";

// Adressen er selve tilgangen, så den skal ikke indekseres eller følge med
// som henvisning når man trykker seg videre.
export const metadata: Metadata = {
  title: "Opprett bruker",
  robots: { index: false, follow: false },
  referrer: "no-referrer",
};

export default async function NyBruker({ params }: { params: Promise<{ nokkel: string }> }) {
  const { nokkel } = await params;
  const epost = finnInvitasjon(nokkel);

  return (
    <section className="side innlogging">
      <p className="merke">For ansvarlige i Skjold menighet</p>
      {epost ? (
        <>
          <h1 className="kvittering__tittel">Opprett brukeren din</h1>
          <p className="stille" style={{ marginBottom: "2rem" }}>
            Navn, telefon og e-post fylles ut som ansvarlig når du lager et arrangement. Navn og
            e-post vises åpent der, mens telefonnummeret bare vises for dem som har meldt seg på.
          </p>
          <NyBrukerSkjema nokkel={nokkel} epost={epost} minPassord={MIN_PASSORD} />
        </>
      ) : (
        <>
          <h1 className="kvittering__tittel">Lenken virker ikke lenger</h1>
          <p className="stille">
            Den er brukt, har gått ut eller er erstattet av en nyere. Har du alt laget brukeren
            din, kan du <Link href="/admin/logg-inn">logge inn</Link>. Ellers må du be om en ny
            invitasjon.
          </p>
        </>
      )}
    </section>
  );
}
