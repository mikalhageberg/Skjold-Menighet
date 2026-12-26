import NextAuth, { CredentialsSignin } from "next-auth";
import Credentials from "next-auth/providers/credentials";
import { harDatabase } from "@/lib/db";
import { adresseFra, sjekkPassord } from "@/lib/admininnlogging";

/** Koden på feilen når det er prøvd for mange ganger. Leses av loggInn. */
export const FOR_MANGE_FORSOK = "for-mange";

class ForMangeForsok extends CredentialsSignin {
  code = FOR_MANGE_FORSOK;
}

/**
 * Innlogging for admin.
 *
 * Brukernavn og passord mot vår egen `administratorer`-tabell. Passordet
 * lagres aldri — bare en argon2-hash. Økten ligger i en signert cookie, så
 * det trengs ingen tabell for økter. I den ligger også et merke for
 * passordet, så økten slutter å virke når passordet byttes — se lib/auth.ts.
 *
 * De som blir invitert av en superadmin, har e-postadressen som
 * brukernavn. De som er lagt til med `npm run ny-admin`, kan ha noe annet.
 *
 * Det finnes med vilje ingen åpen registrering: man må ha en invitasjon
 * (se lib/administratorer.ts) eller tilgang til serveren. Appen logger inn mot de samme brukerne, men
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
      async authorize(oppgitt, foresporsel) {
        const svar = await sjekkPassord(
          String(oppgitt?.brukernavn ?? ""),
          String(oppgitt?.passord ?? ""),
          adresseFra(foresporsel.headers),
        );
        if (!svar.ok) {
          if (svar.grunn === "for mange") throw new ForMangeForsok();
          return null;
        }
        // Auth.js har ingen plass til et brukernavn, og «email» ville vært
        // et misvisende sted å legge det. Navnet er det eneste vi viser.
        return { id: svar.admin.id, name: svar.admin.navn, merke: svar.merke };
      },
    }),
  ],

  callbacks: {
    authorized: ({ auth: økt }) => Boolean(økt?.user),
    // `user` er med bare ved selve innloggingen.
    jwt: ({ token, user }) => {
      if (user) token.merke = (user as { merke?: string }).merke;
      return token;
    },
    // Auth.js legger ikke id-en på økten av seg selv når den ligger i en
    // informasjonskapsel. Uten den vet vi ikke hvem som er superadmin.
    session: ({ session, token }) => {
      if (session.user && token.sub) session.user.id = token.sub;
      if (session.user) Object.assign(session.user, { merke: token.merke });
      return session;
    },
  },
});
