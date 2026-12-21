import "server-only";
import { klokka, langDato, ukedag } from "@skjold/delt";
import { lagreSendtVarsel } from "./data";

/**
 * Push-varsler via Expo. Vi sender til Expos tjeneste, som videresender til
 * Apple og Google. Ingen nøkler trengs her — tokenet identifiserer telefonen.
 *
 * Dette er den eneste veien menigheten når de frivillige av seg selv. Det
 * er også grunnen til at det er få og korte varsler: én påminnelse dagen
 * før, beskjed når det kommer noe nytt, beskjed når noen melder avbud, og
 * beskjed når noe blir avlyst.
 *
 * En feilet utsending skal aldri velte det som utløste den.
 */

const API = "https://exp.host/--/api/v2/push/send";

export type Varsel = {
  til: string[];
  tittel: string;
  tekst: string;
  /** Sendes med tilbake til appen, så den kan åpne riktig arrangement. */
  data?: Record<string, string>;
};

export function gyldigToken(token: string) {
  return /^Expo(nent)?PushToken\[[^\]]+\]$/.test(token);
}

export async function sendVarsel({ til, tittel, tekst, data }: Varsel) {
  const tokens = [...new Set(til)].filter(gyldigToken);
  if (tokens.length === 0) return { sendt: 0, feilet: 0 };

  let sendt = 0;
  let feilet = 0;
  const kom: string[] = [];

  // Expo tar imot inntil 100 meldinger per kall.
  for (let i = 0; i < tokens.length; i += 100) {
    const bolk = tokens.slice(i, i + 100).map((to) => ({
      to,
      title: tittel,
      body: tekst,
      sound: "default",
      priority: "high",
      ...(data ? { data } : {}),
    }));

    try {
      const svar = await fetch(API, {
        method: "POST",
        headers: { "content-type": "application/json", accept: "application/json" },
        body: JSON.stringify(bolk),
      });

      if (!svar.ok) {
        console.error(`[push] ${svar.status}: ${await svar.text()}`);
        feilet += bolk.length;
        continue;
      }

      const kropp = (await svar.json()) as {
        data?: { status: string; message?: string }[];
      };
      // Kvitteringene kommer i samme rekkefølge som meldingene.
      for (const [n, kvittering] of (kropp.data ?? []).entries()) {
        if (kvittering.status === "ok") {
          sendt++;
          if (bolk[n]) kom.push(bolk[n].to);
        } else {
          feilet++;
          console.warn(`[push] avvist: ${kvittering.message ?? "ukjent grunn"}`);
        }
      }
    } catch (feil) {
      console.error("[push] Nettverksfeil", feil);
      feilet += bolk.length;
    }
  }

  // Det som kom fram, legges også i varslingssenteret i appen. Feiler
  // det, er varselet likevel sendt — det skal ikke velte noe.
  if (kom.length > 0) {
    try {
      await lagreSendtVarsel(
        { tittel, tekst, type: data?.type ?? null, slug: data?.slug ?? null },
        kom,
      );
    } catch (feil) {
      console.error("[push] Kunne ikke lagre varselet til varslingssenteret", feil);
    }
  }

  return { sendt, feilet };
}

/* ── Varslene ──────────────────────────────────────────────────── */

type Oppgave = {
  slug: string;
  tittel: string;
  starter: string;
  sted: string;
};

/**
 * «torsdag kl. 11.00» — nok når varselet handler om noe nært i tid, og
 * mottakeren alt vet hvilken dag det er snakk om.
 */
function nar(starter: string) {
  const start = new Date(starter);
  return `${ukedag(start)} kl. ${klokka(start).replace(":", ".")}`;
}

/**
 * «torsdag 16. august kl. 11.00» — med dato.
 *
 * Varselet om en ny oppgave kan gjelde noe som er flere uker unna, og da
 * sier «torsdag» ingenting om hvilken torsdag. Da må datoen med, ellers må
 * man åpne appen bare for å finne ut om det er aktuelt.
 */
function narMedDato(starter: string) {
  return langDato(new Date(starter));
}

/** Påminnelsen dagen før, til dem som har sagt ja. */
export function varslePaaminnelse(oppgave: Oppgave, tokens: string[]) {
  return sendVarsel({
    til: tokens,
    tittel: `I morgen: ${oppgave.tittel}`,
    tekst: `${nar(oppgave.starter)} i ${oppgave.sted}. Takk for at du stiller!`,
    data: { type: "paaminnelse", slug: oppgave.slug },
  });
}

/**
 * Beskjed til alle med appen om at det er lagt ut noe nytt som trenger
 * folk. Går én gang per arrangement — eller én gang for en hel serie.
 */
export function varsleNyOppgave(
  oppgave: Oppgave,
  tokens: string[],
  { antallISerie = 1 }: { antallISerie?: number } = {},
) {
  return sendVarsel({
    til: tokens,
    tittel: "Det trengs frivillige",
    tekst:
      antallISerie > 1
        ? `${oppgave.tittel} — ${antallISerie} ganger framover, første gang ${narMedDato(
            oppgave.starter,
          )}. Se om det passer for deg.`
        : `${oppgave.tittel}, ${narMedDato(oppgave.starter)} i ${oppgave.sted}. Se om det passer for deg.`,
    data: { type: "ny-oppgave", slug: oppgave.slug },
  });
}

/**
 * Beskjed når noen har meldt avbud. Den som melder avbud skal slippe å
 * ringe rundt selv — det er hele grunnen til at avbud er en knapp og ikke
 * en telefonsamtale.
 *
 * Datoen må med av samme grunn som i varselet om en ny oppgave: et avbud
 * kan gjelde noe som er uker unna, og da sier ukedagen ingenting.
 */
export function varsleAvbud(
  oppgave: Oppgave,
  tokens: string[],
  { mangler, oppgaver = false }: { mangler: number | null; oppgaver?: boolean },
) {
  return sendVarsel({
    til: tokens,
    tittel: "En frivillig har meldt avbud",
    tekst:
      mangler === null
        ? `${oppgave.tittel}, ${narMedDato(oppgave.starter)}. Kan du steppe inn?`
        : oppgaver
          ? `${oppgave.tittel}, ${narMedDato(oppgave.starter)}. ${
              mangler === 1 ? "Én plass er ledig" : `${mangler} plasser er ledige`
            } nå.`
          : `${oppgave.tittel}, ${narMedDato(oppgave.starter)}. Det mangler nå ${mangler} ${
              mangler === 1 ? "frivillig" : "frivillige"
            }.`,
    data: { type: "avbud", slug: oppgave.slug },
  });
}

export type AnsvarligHendelse = "pamelding" | "avbud" | "svar";

const HENDELSER: Record<AnsvarligHendelse, string> = {
  pamelding: "Ny påmelding",
  avbud: "Avbud",
  svar: "Ny melding",
};

/**
 * Til den ansvarlige, om hennes eget arrangement. Uten navn på den det
 * gjelder — se ansvarligvarsel.ts. Iden er med, så appen kan åpne
 * arrangementet i admin.
 */
export function varsleAnsvarlig(
  hendelse: AnsvarligHendelse,
  oppgave: Oppgave & { id: string },
  tokens: string[],
  status: string,
) {
  return sendVarsel({
    til: tokens,
    tittel: `${HENDELSER[hendelse]}: ${oppgave.tittel}`,
    tekst:
      hendelse === "svar"
        ? `En frivillig har skrevet til deg. Åpne appen for å lese og svare.`
        : `${narMedDato(oppgave.starter)}. ${status}.`,
    data: { type: `admin-${hendelse}`, slug: oppgave.slug, arrangement: oppgave.id },
  });
}

/**
 * En beskjed den ansvarlige har skrevet selv i varslingssenteret. Gjelder
 * den et arrangement, følger slug-en med, så et trykk åpner det.
 */
export function varsleFraAdmin(
  { tittel, tekst, slug }: { tittel: string; tekst: string; slug?: string | null },
  tokens: string[],
) {
  return sendVarsel({
    til: tokens,
    tittel,
    tekst,
    data: slug ? { type: "melding", slug } : { type: "melding" },
  });
}

/**
 * Beskjed til dem som har sagt ja, når arrangementet blir avlyst. Ingen
 * skal møte opp til en låst kirkedør fordi lista forsvant i stillhet.
 *
 * Varselet har ingen slug med seg: arrangementet er slettet, så det er
 * ingenting å åpne. Et trykk tar en bare inn i appen.
 */
export function varsleAvlysning(
  oppgave: Pick<Oppgave, "tittel" | "starter">,
  tokens: string[],
  { antallGanger = 1 }: { antallGanger?: number } = {},
) {
  return sendVarsel({
    til: tokens,
    tittel: `Avlyst: ${oppgave.tittel}`,
    tekst:
      antallGanger > 1
        ? `${oppgave.tittel} er dessverre avlyst — alle de ${antallGanger} gangene du hadde sagt ja til, fra ${narMedDato(
            oppgave.starter,
          )}. Takk for at du ville stille!`
        : `${oppgave.tittel}, ${narMedDato(oppgave.starter)}, er dessverre avlyst. Takk for at du ville stille!`,
    data: { type: "avlyst" },
  });
}
