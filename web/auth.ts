import NextAuth from "next-auth";
import Credentials from "next-auth/providers/credentials";
import { harDatabase } from "@/lib/db";
import { sjekkPassord } from "@/lib/admininnlogging";

/**
 * Innlogging for admin.
 *
 * Brukernavn og passord mot vår egen `administratorer`-tabell. Passordet
 * lagres aldri — bare en argon2-hash. Økten ligger i en signert cookie, så
 * det trengs ingen tabell for økter.
 *
 * Brukernavnet er bevisst ikke en e-postadresse. Adressen ble aldri brukt
 * til å sende noe, bare til å logge inn med, og et brukernavn er kortere å
 * taste. Gamle innlogginger virker som før — der er e-postadressen
 * fortsatt brukernavnet.
 *
 * Brukere legges til med `npm run ny-admin`; det finnes med vilje ingen
 * selvbetjent registrering. Appen logger inn mot de samme brukerne, men
 * med en egen nøkkel i stedet for informasjonskapsel — se
 * lib/admininnlogging.ts.
 */
export const { handlers, signIn, signOut, auth } = NextAuth({
  // Reserven gjelder bare demomodus uten database, der ingen kan logge inn
  // uansett. Med database må AUTH_SECRET være satt: står den tom, er
  // secret udefinert, og Auth.js nekter å lage eller godta økter i stedet
  // for å signere dem med en tekst som ligger åpent i repoet.
  secret:
    process.env.AUTH_SECRET || (harDatabase() ? undefined : "bare-for-utvikling-uten-database"),
  trustHost: true,
  session: { strategy: "jwt", maxAge: 60 * 60 * 12 },
  pages: { signIn: "/admin/logg-inn" },

  providers: [
    Credentials({
      credentials: { brukernavn: {}, passord: {} },
      async authorize(oppgitt) {
        const admin = await sjekkPassord(
          String(oppgitt?.brukernavn ?? ""),
          String(oppgitt?.passord ?? ""),
        );
        // Auth.js har ingen plass til et brukernavn, og «email» ville vært
        // et misvisende sted å legge det. Navnet er det eneste vi viser.
        return admin ? { id: admin.id, name: admin.navn } : null;
      },
    }),
  ],

  callbacks: {
    authorized: ({ auth: økt }) => Boolean(økt?.user),
  },
});
