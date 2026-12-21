import "server-only";
import { randomUUID } from "node:crypto";
import { revalidatePath } from "next/cache";
import {
  enesteGruppe,
  fraInputVerdi,
  gjentakelseDager,
  lagSlug,
  MAKS_PLASSER,
  type ArrangementSkjemaInn,
} from "@skjold/delt";
import {
  finnLedigSlug,
  hentArrangementMedId,
  hentTokensFor,
  lagreArrangement,
  leggTilOppgave,
  slettArrangement,
  slettSerie,
  type ArrangementInput,
  type BildeEndring,
} from "./data";
import { genererBilder } from "./gemini";
import { varsleAvlysning } from "./push";
import { varsleOmAvlystSerie, varsleOmNyeOppgaver } from "./varsling";

/**
 * Lagring av skjemaet for et arrangement — nytt, en hel serie, eller
 * endringer på et som finnes — og avlysning og sletting.
 *
 * Ligger her, og ikke i admin-handlingene, fordi både admin på nettsiden og
 * admin i appen bruker det. Den som kaller, har alt sjekket hvem som er
 * logget inn. Innholdet kan komme rett fra JSON, så ingenting tas for gitt.
 */

export type LagreSvar =
  | { ok: true; id: string; antall: number }
  | { ok: false; melding: string };

/** Eldre versjoner av appen sender én `gruppe_id` i stedet for `gruppe_ider`. */
type Inn = Partial<ArrangementSkjemaInn> & { gruppe_id?: unknown };

const rens = (v: unknown) => String(v ?? "").trim();

function lesGrupper(inn: Inn, fraFor: string[]): string[] {
  if (Array.isArray(inn.gruppe_ider))
    return [...new Set(inn.gruppe_ider.map(rens).filter(Boolean))];
  // En eldre app ser ikke at det er flere grupper. Har den ikke endret på
  // den ene den fikk se, skal de som er der, bli stående.
  const eneste = rens(inn.gruppe_id);
  if (eneste === (enesteGruppe(fraFor) ?? "")) return fraFor;
  return eneste ? [eneste] : [];
}

function lesArrangement(inn: Inn, gruppeneFraFor: string[]): Omit<ArrangementInput, "slug"> | string {
  const tekst = (v: unknown) => rens(v) || null;
  const tittel = rens(inn.tittel);
  if (!tittel) return "Arrangementet trenger et navn.";
  // Klokkeslettene i skjemaet er norsk tid. Serveren står i UTC, så de må
  // regnes om her — ikke overlates til new Date(), som ville tolket dem i
  // serverens egen tidssone og flyttet tidspunktet to timer.
  const starter = fraInputVerdi(rens(inn.starter));
  if (!starter) return "Sett et tidspunkt for når det starter.";

  const trengs = inn.trengs ?? null;
  if (trengs !== null && (!Number.isInteger(trengs) || trengs < 1))
    return "Antall frivillige må være et helt tall, eller stå tomt for ingen øvre grense.";

  return {
    tittel,
    ingress: tekst(inn.ingress),
    beskrivelse: tekst(inn.beskrivelse),
    starter,
    slutter: fraInputVerdi(rens(inn.slutter)),
    sted: rens(inn.sted) || "Skjold kirke",
    trengs,
    pamelding_stenger: fraInputVerdi(rens(inn.pamelding_stenger)),
    krev_telefon: inn.krev_telefon === true,
    krev_epost: inn.krev_epost === true,
    ansvarlig_navn: tekst(inn.ansvarlig_navn),
    ansvarlig_epost: tekst(inn.ansvarlig_epost),
    ansvarlig_telefon:
      inn.ansvarlig_telefon === undefined
        ? undefined
        : rens(inn.ansvarlig_telefon).slice(0, 40) || null,
    publisert: inn.publisert === true,
    gruppe_ider: lesGrupper(inn, gruppeneFraFor),
  };
}

type NyOppgave = { tittel: string; beskrivelse: string | null; plasser: number };

/** Oppgavene på et nytt arrangement. Tomme rader hoppes over. */
function lesNyeOppgaver(liste: unknown): NyOppgave[] | string {
  if (!Array.isArray(liste)) return [];
  const oppgaver: NyOppgave[] = [];
  for (const rad of liste as Record<string, unknown>[]) {
    const tittel = rens(rad?.tittel).slice(0, 120);
    const beskrivelse = rens(rad?.beskrivelse).slice(0, 500) || null;
    if (!tittel) {
      if (beskrivelse) return "En av oppgavene har beskrivelse, men mangler tittel.";
      continue;
    }
    const plasser = Number(rad?.plasser ?? 1);
    if (!Number.isInteger(plasser) || plasser < 1 || plasser > MAKS_PLASSER)
      return `«${tittel}»: antall plasser må være et helt tall mellom 1 og ${MAKS_PLASSER}.`;
    oppgaver.push({ tittel, beskrivelse, plasser });
  }
  return oppgaver;
}

async function leggInnOppgaver(arrangementId: string, oppgaver: NyOppgave[]) {
  for (const [i, o] of oppgaver.entries()) await leggTilOppgave(arrangementId, o, i);
}

function lesBildeEndring(bilde: unknown): BildeEndring {
  if (bilde === null) return null;
  const match = String(bilde ?? "").match(/^data:(image\/(?:png|jpeg|webp));base64,(.+)$/);
  if (!match) return undefined;
  return { mimeType: match[1], data: Buffer.from(match[2], "base64") };
}

/** Flytter en «YYYY-MM-DDTHH:mm»-verdi et antall hele dager. */
function skyvDager(naiv: string, dager: number): string {
  if (!naiv || dager === 0) return naiv;
  const [datoDel, resten] = naiv.split("T");
  const ny = new Date(Date.parse(`${datoDel}T00:00:00Z`) + dager * 86400_000);
  return `${ny.toISOString().slice(0, 10)}${resten ? `T${resten}` : ""}`;
}

/**
 * Regner ut hvor mange dager hver forekomst skal flyttes fra den første.
 * Selve gjentakelsesregelen lagres aldri — bare de ferdige datoene, som
 * hver blir en helt vanlig, selvstendig rad.
 */
function lesGjentakelse(inn: Inn): number[] | string | null {
  if (!inn.gjenta) return null;
  const hverUker = Number(inn.gjenta.hverUker);
  if (!Number.isInteger(hverUker) || hverUker < 1 || hverUker > 52)
    return "Ugyldig intervall for gjentakelse.";

  const til = rens(inn.gjenta.til);
  if (!til) return "Sett en sluttdato for gjentakelsen.";
  const fra = rens(inn.starter).split("T")[0];
  if (til < fra) return "Sluttdatoen for gjentakelsen må være etter startdatoen.";

  const dager = gjentakelseDager(fra, hverUker, til);
  return dager.length > 0 ? dager : "Fant ingen datoer innenfor perioden du valgte.";
}

export async function lagreArrangementSkjema(id: string | null, inn: Inn): Promise<LagreSvar> {
  const eksisterende = id ? await hentArrangementMedId(id) : null;
  if (id && !eksisterende) return { ok: false, melding: "Fant ikke arrangementet." };

  const felt = lesArrangement(inn, eksisterende?.gruppe_ider ?? []);
  if (typeof felt === "string") return { ok: false, melding: felt };
  const bilde = lesBildeEndring(inn.bilde);

  // Oppgavene i skjemaet gjelder bare nye arrangementer. På et som alt
  // finnes, styres de for seg på arrangementssiden — der noen kan ha tatt dem.
  const oppgaver = id ? [] : lesNyeOppgaver(inn.oppgaver);
  if (typeof oppgaver === "string") return { ok: false, melding: oppgaver };

  // Gjentakelse er bare et alternativ når man oppretter et helt nytt
  // arrangement — å gjøre et allerede lagret om til en serie i etterkant
  // er en annen, mer forvirrende operasjon vi ikke tilbyr.
  const gjentakelse = id ? null : lesGjentakelse(inn);
  if (typeof gjentakelse === "string") return { ok: false, melding: gjentakelse };

  let lagretId = id ?? "";
  // Nettadressen lages av tittelen og settes én gang. Den står fast når
  // tittelen endres senere, ellers ville lenker folk har delt slutte å virke.
  let slug = "";
  try {
    if (id && eksisterende) {
      slug = eksisterende.slug;
      await lagreArrangement(id, { ...felt, slug }, bilde);
    } else {
      // Én rad per forekomst, med samme innhold og en delt serie-id.
      const serieId = gjentakelse ? randomUUID() : null;
      for (const dager of gjentakelse ?? [0]) {
        const tid = (v: unknown) => fraInputVerdi(skyvDager(rens(v), dager));
        slug = await finnLedigSlug(lagSlug(felt.tittel) || "arrangement");
        const nyId = await lagreArrangement(
          null,
          {
            ...felt,
            slug,
            starter: tid(inn.starter)!,
            slutter: tid(inn.slutter),
            pamelding_stenger: tid(inn.pamelding_stenger),
          },
          bilde,
          serieId,
        );
        // Hver gang i serien får sine egne plasser — å bake kake den første
        // søndagen er ikke det samme som å ha sagt ja til alle.
        await leggInnOppgaver(nyId, oppgaver);
        lagretId ||= nyId;
      }
    }
  } catch (feil) {
    console.error("Kunne ikke lagre arrangement", feil);
    return {
      ok: false,
      melding: gjentakelse
        ? "Serien ble ikke lagret. Prøv igjen."
        : "Arrangementet ble ikke lagret. Prøv igjen.",
    };
  }

  // Er det nettopp blitt publisert, skal alle med appen få vite at det
  // trengs folk. Varselet går bare én gang per arrangement, og en hel serie
  // deler ett — se varsling.ts. Oppgavene er alt lagt inn, så tallet på
  // ledige plasser stemmer fra start.
  // Arrangementet er lagret nå, så en feil her skal ikke se ut som om det
  // ikke ble det; timesjobben tar igjen varselet.
  try {
    await varsleOmNyeOppgaver();
  } catch (feil) {
    console.error("[varsel] Varselet om nye oppgaver feilet", feil);
  }

  oppdaterLister();
  revalidatePath(`/arrangement/${slug}`);
  return { ok: true, id: lagretId, antall: gjentakelse?.length ?? 1 };
}

function oppdaterLister() {
  revalidatePath("/");
  revalidatePath("/admin");
  revalidatePath("/admin/arrangementer");
}

/**
 * Avlysning, eller sletting av noe som alt er over. Er det framover i tid,
 * får de frivillige med appen beskjed før lista forsvinner — tokenene må
 * hentes først, for de går med i dragsuget når arrangementet slettes.
 */
export async function avlysArrangement(id: string) {
  const arrangement = await hentArrangementMedId(id);
  if (arrangement && new Date(arrangement.starter).getTime() > Date.now()) {
    try {
      const tokens = await hentTokensFor(id);
      if (tokens.length > 0) await varsleAvlysning(arrangement, tokens);
    } catch (feil) {
      // Et varsel som ikke gikk skal ikke stå i veien for avlysningen.
      console.error(`[varsel] Avlysning av «${arrangement.slug}» feilet`, feil);
    }
  }
  await slettArrangement(id);
  oppdaterLister();
}

/** Det samme for alle forekomstene i en serie. Hver telefon får ett varsel. */
export async function avlysSerie(serieId: string) {
  // Varselet må ut før påmeldingene forsvinner sammen med serien.
  try {
    await varsleOmAvlystSerie(serieId);
  } catch (feil) {
    console.error(`[varsel] Avlysning av serien «${serieId}» feilet`, feil);
  }
  await slettSerie(serieId);
  oppdaterLister();
}

/**
 * Tre forslag til headline-bilde som data-URL-er, uten å lagre noe —
 * arrangementet finnes kanskje ikke i databasen ennå.
 */
export async function bildeforslag(
  tittel: string,
): Promise<{ ok: true; dataUrler: string[] } | { ok: false; feil: string }> {
  if (!tittel.trim()) return { ok: false, feil: "Skriv inn et navn på arrangementet først." };
  const svar = await genererBilder(tittel.trim());
  if (!svar.ok) return { ok: false, feil: svar.grunn };
  return {
    ok: true,
    dataUrler: svar.bilder.map((b) => `data:${b.mimeType};base64,${b.data.toString("base64")}`),
  };
}
