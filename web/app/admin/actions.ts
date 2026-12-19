"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { randomUUID } from "node:crypto";
import {
  endreOppgave,
  finnLedigSlug,
  fjernLedigePlasser,
  hentAlleTokens,
  hentArrangementMedId,
  hentGrupper,
  hentPameldinger,
  hentTokensFor,
  kopierOppgave,
  lagreArrangement,
  lagreUtsending,
  leggTilOppgave,
  lagreBeskjed,
  slettBeskjed,
  slettArrangement,
  slettSerie,
  type ArrangementInput,
  type BildeEndring,
} from "@/lib/data";
import { meldAv } from "@/lib/pamelding";
import { varsleOmAvlystSerie, varsleOmNyeOppgaver } from "@/lib/varsling";
import { sendTilFrivillige } from "@/lib/brevo";
import { varsleAvlysning, varsleFraAdmin } from "@/lib/push";
import { genererBilder } from "@/lib/gemini";
import { krevAdmin, demomodus } from "@/lib/auth";
import { signIn, signOut } from "@/auth";
import { AuthError } from "next-auth";
import { MAKS_BESKJED, fraInputVerdi, lagSlug } from "@skjold/delt";

export type Svar = { ok: boolean; melding?: string };

/* ── Innlogging ──────────────────────────────────────────────────────── */

export async function loggInn(_forrige: Svar, data: FormData): Promise<Svar> {
  if (demomodus()) return { ok: false, melding: "Databasen er ikke satt opp ennå." };

  const brukernavn = String(data.get("brukernavn") ?? "").trim();
  const passord = String(data.get("passord") ?? "");
  if (!brukernavn || !passord)
    return { ok: false, melding: "Fyll inn brukernavn og passord." };

  try {
    await signIn("credentials", { brukernavn, passord, redirectTo: "/admin" });
  } catch (feil) {
    // signIn kaster en omdirigering ved suksess — den skal boble videre.
    if (feil instanceof AuthError) {
      return { ok: false, melding: "Feil brukernavn eller passord." };
    }
    throw feil;
  }

  return { ok: true };
}

export async function loggUt() {
  await signOut({ redirectTo: "/admin/logg-inn" });
}

/* ── Arrangementer ───────────────────────────────────────────────────── */

type ArrangementUtenSlug = Omit<ArrangementInput, "slug">;

function lesArrangement(data: FormData): ArrangementUtenSlug | string {
  const tittel = String(data.get("tittel") ?? "").trim();
  const starter = String(data.get("starter") ?? "");
  if (!tittel) return "Arrangementet trenger et navn.";
  if (!starter) return "Sett et tidspunkt for når det starter.";

  const tall = (n: string) => {
    const v = String(data.get(n) ?? "").trim();
    return v === "" ? null : Number(v);
  };
  const tekst = (n: string) => {
    const v = String(data.get(n) ?? "").trim();
    return v === "" ? null : v;
  };
  // Klokkeslettene i skjemaet er norsk tid. Serveren står i UTC, så de må
  // regnes om her — ikke overlates til new Date(), som ville tolket dem i
  // serverens egen tidssone og flyttet tidspunktet to timer.
  const tid = (n: string) => fraInputVerdi(String(data.get(n) ?? "").trim());

  const trengs = tall("trengs");
  if (trengs !== null && (!Number.isInteger(trengs) || trengs < 1))
    return "Antall frivillige må være et helt tall, eller stå tomt for ingen øvre grense.";

  return {
    tittel,
    ingress: tekst("ingress"),
    beskrivelse: tekst("beskrivelse"),
    starter: fraInputVerdi(starter)!,
    slutter: tid("slutter"),
    sted: String(data.get("sted") ?? "").trim() || "Skjold kirke",
    trengs,
    pamelding_stenger: tid("pamelding_stenger"),
    krev_telefon: data.get("krev_telefon") === "på",
    krev_epost: data.get("krev_epost") === "på",
    ansvarlig_navn: tekst("ansvarlig_navn"),
    ansvarlig_epost: tekst("ansvarlig_epost"),
    publisert: data.get("publisert") === "på",
    gruppe_id: tekst("gruppe_id"),
  };
}

type NyOppgave = { tittel: string; beskrivelse: string | null; plasser: number };

const MAKS_PLASSER = 50;

/**
 * Oppgavene fra skjemaet for et nytt arrangement. De kommer som JSON i ett
 * skjult felt, siden lista er dynamisk. Tomme rader hoppes over.
 */
function lesNyeOppgaver(data: FormData): NyOppgave[] | string {
  const raa = String(data.get("oppgaver_json") ?? "").trim();
  if (!raa) return [];
  let liste: unknown;
  try {
    liste = JSON.parse(raa);
  } catch {
    return "Klarte ikke å lese oppgavene. Prøv igjen.";
  }
  if (!Array.isArray(liste)) return [];

  const oppgaver: NyOppgave[] = [];
  for (const rad of liste as Record<string, unknown>[]) {
    const tittel = String(rad?.tittel ?? "").trim().slice(0, 120);
    const beskrivelse = String(rad?.beskrivelse ?? "").trim().slice(0, 500) || null;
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

/** Tolker de skjulte feltene fra BildeVelger. */
function lesBildeEndring(data: FormData): BildeEndring {
  if (data.get("bilde_fjern") === "på") return null;
  const dataUrl = String(data.get("bilde_data") ?? "");
  const match = dataUrl.match(/^data:([^;]+);base64,(.+)$/);
  if (!match) return undefined;
  return { mimeType: match[1], data: Buffer.from(match[2], "base64") };
}

/**
 * Genererer tre forslag til headline-bilde for BildeVelger, uten å lagre
 * noe — arrangementet finnes kanskje ikke i databasen ennå. Bytene sendes
 * tilbake som data-URL-er; bare det valgte følger med skjemaet ved lagring.
 */
export async function genererBilderAction(
  tittel: string,
): Promise<{ ok: true; dataUrler: string[] } | { ok: false; feil: string }> {
  await krevAdmin();
  if (!tittel.trim()) return { ok: false, feil: "Skriv inn et navn på arrangementet først." };

  const svar = await genererBilder(tittel.trim());
  if (!svar.ok) return { ok: false, feil: svar.grunn };

  return {
    ok: true,
    dataUrler: svar.bilder.map((b) => `data:${b.mimeType};base64,${b.data.toString("base64")}`),
  };
}

/** Flytter en «YYYY-MM-DDTHH:mm»-e.l. inputverdi et antall hele dager. */
function skyvDager(naiv: string, dager: number): string {
  if (!naiv || dager === 0) return naiv;
  const [datoDel, resten] = naiv.split("T");
  const [aar, maned, dag] = datoDel.split("-").map(Number);
  const ny = new Date(aar, maned - 1, dag + dager);
  const p = (n: number) => String(n).padStart(2, "0");
  const nyDatoDel = `${ny.getFullYear()}-${p(ny.getMonth() + 1)}-${p(ny.getDate())}`;
  return resten ? `${nyDatoDel}T${resten}` : nyDatoDel;
}

const MAKS_FOREKOMSTER = 52;

/**
 * Leser gjentakelsesfeltene og regner ut hvor mange dager hver forekomst
 * skal flyttes fra den første. Selve gjentakelsesregelen lagres aldri —
 * bare de ferdige datoene, som hver blir en helt vanlig, selvstendig rad.
 */
function lesGjentakelse(data: FormData): number[] | string | null {
  if (data.get("gjenta") !== "på") return null;

  const hverUker = Number(data.get("gjenta_hver_uker") ?? 1);
  if (!Number.isInteger(hverUker) || hverUker < 1 || hverUker > 52) {
    return "Ugyldig intervall for gjentakelse.";
  }

  const til = String(data.get("gjenta_til") ?? "").trim();
  if (!til) return "Sett en sluttdato for gjentakelsen.";

  const startDatoDel = String(data.get("starter") ?? "").split("T")[0];
  if (!startDatoDel) return "Sett et starttidspunkt først.";

  const [aar0, maned0, dag0] = startDatoDel.split("-").map(Number);
  const [aarT, manedT, dagT] = til.split("-").map(Number);
  const sisteDato = new Date(aarT, manedT - 1, dagT);

  if (sisteDato < new Date(aar0, maned0 - 1, dag0)) {
    return "Sluttdatoen for gjentakelsen må være etter startdatoen.";
  }

  const offsets: number[] = [];
  for (let k = 0; offsets.length < MAKS_FOREKOMSTER; k++) {
    const dagerOffset = k * hverUker * 7;
    if (new Date(aar0, maned0 - 1, dag0 + dagerOffset) > sisteDato) break;
    offsets.push(dagerOffset);
  }
  return offsets.length > 0 ? offsets : "Fant ingen datoer innenfor perioden du valgte.";
}

export async function lagreArrangementAction(_forrige: Svar, data: FormData): Promise<Svar> {
  await krevAdmin();

  const resultat = lesArrangement(data);
  if (typeof resultat === "string") return { ok: false, melding: resultat };

  const id = String(data.get("id") ?? "") || null;
  const bildeEndring = lesBildeEndring(data);

  // Oppgavene i skjemaet gjelder bare nye arrangementer. På et som alt
  // finnes, styres de for seg på arrangementssiden — der noen kan ha tatt dem.
  const nyeOppgaver = id ? [] : lesNyeOppgaver(data);
  if (typeof nyeOppgaver === "string") return { ok: false, melding: nyeOppgaver };

  // Gjentakelse er bare et alternativ når man oppretter et helt nytt
  // arrangement — å gjøre et allerede lagret om til en serie i etterkant
  // er en annen, mer forvirrende operasjon vi ikke tilbyr.
  const gjentakelse = id ? null : lesGjentakelse(data);
  if (typeof gjentakelse === "string") return { ok: false, melding: gjentakelse };

  if (id || !gjentakelse) {
    // Nettadressen lages av tittelen og settes én gang. Den står fast når
    // tittelen endres senere, ellers ville lenker folk har delt slutte å virke.
    let slug: string;
    if (id) {
      const eksisterende = await hentArrangementMedId(id);
      if (!eksisterende) return { ok: false, melding: "Fant ikke arrangementet." };
      slug = eksisterende.slug;
    } else {
      slug = await finnLedigSlug(lagSlug(resultat.tittel) || "arrangement");
    }

    let lagretId: string;
    try {
      lagretId = await lagreArrangement(id, { ...resultat, slug }, bildeEndring);
      // Før varselet går ut, så tallet på ledige oppgaver stemmer fra start.
      await leggInnOppgaver(lagretId, nyeOppgaver);
    } catch (feil) {
      console.error("Kunne ikke lagre arrangement", feil);
      return { ok: false, melding: "Arrangementet ble ikke lagret. Prøv igjen." };
    }

    // Er det nettopp blitt publisert, skal alle med appen få vite at det
    // trengs folk. Varselet går bare én gang per arrangement — se varsling.ts.
    await varsleOmNyeOppgaver();

    revalidatePath("/");
    revalidatePath("/admin");
    revalidatePath("/admin/arrangementer");
    revalidatePath(`/arrangement/${slug}`);
    redirect(`/admin/arrangement/${lagretId}?lagret=${id ? "endret" : "ny"}`);
  }

  // Gjentakelse: samme innhold, én rad per forekomst, delt serie-id.
  const serieId = randomUUID();
  const raStarter = String(data.get("starter") ?? "");
  const raSlutter = String(data.get("slutter") ?? "").trim();
  const raFrist = String(data.get("pamelding_stenger") ?? "").trim();

  let forsteId: string | null = null;
  try {
    for (const dagerOffset of gjentakelse) {
      const starter = fraInputVerdi(skyvDager(raStarter, dagerOffset))!;
      const slutter = raSlutter ? fraInputVerdi(skyvDager(raSlutter, dagerOffset)) : null;
      const pameldingStenger = raFrist
        ? fraInputVerdi(skyvDager(raFrist, dagerOffset))
        : null;

      const slug = await finnLedigSlug(lagSlug(resultat.tittel) || "arrangement");
      const nyId = await lagreArrangement(
        null,
        { ...resultat, slug, starter, slutter, pamelding_stenger: pameldingStenger },
        bildeEndring,
        serieId,
      );
      // Hver gang i serien får sine egne plasser — å bake kake den første
      // søndagen er ikke det samme som å ha sagt ja til alle.
      await leggInnOppgaver(nyId, nyeOppgaver);
      forsteId ??= nyId;
    }
  } catch (feil) {
    console.error("Kunne ikke lagre arrangementserien", feil);
    return { ok: false, melding: "Serien ble ikke lagret. Prøv igjen." };
  }

  // Hele serien deler ett varsel, ikke ett per forekomst.
  await varsleOmNyeOppgaver();

  revalidatePath("/");
  revalidatePath("/admin");
  revalidatePath("/admin/arrangementer");
  redirect(`/admin/arrangement/${forsteId}?lagret=ny&antall=${gjentakelse.length}`);
}

export async function slettSerieAction(data: FormData) {
  await krevAdmin();
  const serieId = String(data.get("serie_id") ?? "");
  if (!serieId) return;

  // Varselet må ut før påmeldingene forsvinner sammen med serien.
  try {
    await varsleOmAvlystSerie(serieId);
  } catch (feil) {
    console.error(`[varsel] Avlysning av serien «${serieId}» feilet`, feil);
  }

  await slettSerie(serieId);
  revalidatePath("/");
  revalidatePath("/admin");
  revalidatePath("/admin/arrangementer");
  redirect("/admin/arrangementer");
}

/**
 * Avlysning, eller sletting av noe som alt er over. Er det framover i tid,
 * får de frivillige med appen beskjed før lista forsvinner — tokenene må
 * hentes først, for de går med i dragsuget når arrangementet slettes.
 */
export async function slettArrangementAction(data: FormData) {
  await krevAdmin();
  const id = String(data.get("id") ?? "");
  if (!id) return;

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
  revalidatePath("/");
  revalidatePath("/admin");
  revalidatePath("/admin/arrangementer");
  redirect("/admin/arrangementer");
}

/**
 * Avbud på vegne av noen som har ringt i stedet for å trykke i appen.
 * Går gjennom samme vei som appen, så de andre får det samme varselet om
 * at det er blitt en ledig plass.
 */
export async function meldAvAction(data: FormData) {
  await krevAdmin();
  const id = String(data.get("pamelding_id") ?? "");
  const arrangementId = String(data.get("arrangement_id") ?? "");
  if (!id) return;
  await meldAv(id);
  revalidatePath(`/admin/arrangement/${arrangementId}`);
}

/* ── Melding til de frivillige ───────────────────────────────────────── */

export type BeskjedSvar = Svar & { nullstill?: boolean };

/** Hvor mye av beskjeden som får plass i et pushvarsel. */
function forkort(tekst: string, maks: number) {
  const en = tekst.replace(/\s+/g, " ").trim();
  return en.length <= maks ? en : `${en.slice(0, maks - 1).trimEnd()}…`;
}

/**
 * En beskjed fra den ansvarlige til alle som har sagt ja.
 *
 * Den lagres på arrangementet, så den står i appen hos dem som er påmeldt,
 * og går ut som pushvarsel til telefonene deres. De som meldte seg på
 * nettsida har ingen app å se den i — de kan få den på e-post i tillegg,
 * og svarer de på e-posten, går svaret rett til den ansvarlige.
 */
export async function sendBeskjedAction(_forrige: BeskjedSvar, data: FormData): Promise<BeskjedSvar> {
  const admin = await krevAdmin();

  const arrangementId = String(data.get("arrangement_id") ?? "");
  const tekst = String(data.get("tekst") ?? "").trim();
  const medEpost = data.get("epost") === "ja";

  if (!tekst) return { ok: false, melding: "Skriv beskjeden først." };
  if (tekst.length > MAKS_BESKJED)
    return { ok: false, melding: `Beskjeden er for lang. Hold den under ${MAKS_BESKJED} tegn.` };

  const arrangement = await hentArrangementMedId(arrangementId);
  if (!arrangement) return { ok: false, melding: "Fant ikke arrangementet." };

  const pameldinger = await hentPameldinger(arrangementId);
  if (pameldinger.length === 0)
    return { ok: false, melding: "Ingen har meldt seg ennå, så det er ingen å sende til." };

  const fra = arrangement.ansvarlig_navn ?? admin.navn ?? null;
  await lagreBeskjed({ arrangementId, tittel: null, tekst, fra });
  oppdaterArrangementssider(arrangementId);

  if (demomodus())
    return {
      ok: true,
      nullstill: true,
      melding: "Demovisning: beskjeden er lagret, men ingen varsler eller e-poster gikk ut.",
    };

  const deler: string[] = [];
  const problemer: string[] = [];

  const tokens = await hentTokensFor(arrangementId);
  if (tokens.length > 0) {
    const tittel = forkort(`Beskjed: ${arrangement.tittel}`, 65);
    const kort = forkort(tekst, 178);
    const resultat = await varsleFraAdmin(
      { tittel, tekst: kort, slug: arrangement.publisert ? arrangement.slug : null },
      tokens,
    );
    await lagreUtsending({
      tittel,
      tekst: kort,
      mottakere: "arrangement",
      mal: arrangement.id,
      beskrivelse: `Påmeldt: ${arrangement.tittel}`,
      antall: resultat.sendt,
      sendt_av: admin.navn ?? null,
    });
    revalidatePath("/admin/varsler");
    if (resultat.sendt > 0)
      deler.push(`varsel til ${resultat.sendt} ${resultat.sendt === 1 ? "telefon" : "telefoner"}`);
    if (resultat.feilet > 0) problemer.push(`${resultat.feilet} telefoner tok ikke imot varselet`);
  }

  if (medEpost) {
    const mottakere = pameldinger
      .filter((p) => p.epost)
      .map((p) => ({ email: p.epost!, name: p.navn }));
    if (mottakere.length > 0) {
      // Én e-post per mottaker, så ingen ser adressen til de andre.
      const svar = await sendTilFrivillige(arrangement, mottakere, `Beskjed om ${arrangement.tittel.toLowerCase()}`, tekst);
      if (svar.grunn === "ikke konfigurert") {
        problemer.push("e-posten gikk ikke, for Brevo er ikke satt opp");
      } else {
        if (svar.sendt > 0) deler.push(`e-post til ${svar.sendt}`);
        if (svar.feilet.length > 0)
          problemer.push(
            `disse fikk ikke e-posten: ${svar.feilet.map((f) => `${f.epost} (${f.grunn})`).join(", ")}`,
          );
      }
    }
  }

  const sendt = deler.length > 0 ? `Lagret i appen, og sendt som ${deler.join(" og ")}.` : "Lagret i appen.";
  return {
    ok: problemer.length === 0,
    nullstill: true,
    melding: problemer.length > 0 ? `${sendt} Men ${problemer.join("; ")}.` : sendt,
  };
}

export async function slettBeskjedAction(data: FormData) {
  await krevAdmin();
  const id = String(data.get("id") ?? "");
  const arrangementId = String(data.get("arrangement_id") ?? "");
  if (!id || !arrangementId) return;
  await slettBeskjed(id, arrangementId);
  oppdaterArrangementssider(arrangementId);
}

/* ── Oppgaver på et arrangement ──────────────────────────────────────── */

function oppdaterArrangementssider(arrangementId: string) {
  revalidatePath("/");
  revalidatePath("/admin");
  revalidatePath(`/admin/arrangement/${arrangementId}`);
}

export async function leggTilOppgaveAction(_forrige: Svar, data: FormData): Promise<Svar> {
  await krevAdmin();
  const arrangementId = String(data.get("arrangement_id") ?? "");
  const tittel = String(data.get("tittel") ?? "").trim().slice(0, 120);
  const beskrivelse = String(data.get("beskrivelse") ?? "").trim().slice(0, 500) || null;
  const plasser = Number(data.get("plasser") ?? 1);

  if (!tittel) return { ok: false, melding: "Oppgaven trenger en tittel." };
  if (!Number.isInteger(plasser) || plasser < 1 || plasser > MAKS_PLASSER)
    return { ok: false, melding: `Antall plasser må være mellom 1 og ${MAKS_PLASSER}.` };

  const arrangement = await hentArrangementMedId(arrangementId);
  if (!arrangement) return { ok: false, melding: "Fant ikke arrangementet." };

  await leggTilOppgave(arrangementId, { tittel, beskrivelse, plasser });
  oppdaterArrangementssider(arrangementId);
  return {
    ok: true,
    melding:
      plasser === 1 ? `«${tittel}» er lagt til.` : `«${tittel}» er lagt til med ${plasser} plasser.`,
  };
}

/** «Én plass til» — trengs det to kakebakere i stedet for én. */
export async function kopierOppgaveAction(data: FormData) {
  await krevAdmin();
  const arrangementId = await kopierOppgave(String(data.get("oppgave_id") ?? ""));
  if (arrangementId) oppdaterArrangementssider(arrangementId);
}

/** «Én plass færre», eller hele oppgaven når `alle` er satt. Tatte plasser står. */
export async function fjernPlassAction(data: FormData) {
  await krevAdmin();
  const { arrangementId } = await fjernLedigePlasser(String(data.get("oppgave_id") ?? ""), {
    alle: data.get("alle") === "på",
  });
  if (arrangementId) oppdaterArrangementssider(arrangementId);
}

export async function endreOppgaveAction(data: FormData) {
  await krevAdmin();
  const tittel = String(data.get("tittel") ?? "").trim().slice(0, 120);
  const beskrivelse = String(data.get("beskrivelse") ?? "").trim().slice(0, 500) || null;
  if (!tittel) return;
  const arrangementId = await endreOppgave(String(data.get("oppgave_id") ?? ""), {
    tittel,
    beskrivelse,
  });
  if (arrangementId) oppdaterArrangementssider(arrangementId);
}

/* ── Varslingssenteret ───────────────────────────────────────────────── */

export type VarselSvar = Svar & { nullstill?: boolean };

/**
 * Et pushvarsel den ansvarlige skriver selv, til alle, til en eller flere
 * grupper, eller til dem som står på lista til ett arrangement.
 *
 * Telefoner som aldri har valgt grupper (en eldre app) regnes med i hver
 * gruppe — samme regel som for varslene som går av seg selv.
 */
export async function sendVarselAction(_forrige: VarselSvar, data: FormData): Promise<VarselSvar> {
  const admin = await krevAdmin();

  const tittel = String(data.get("tittel") ?? "").trim();
  const tekst = String(data.get("tekst") ?? "").trim();
  const mottakere = String(data.get("mottakere") ?? "");

  if (!tittel || !tekst) return { ok: false, melding: "Både overskrift og tekst må fylles ut." };
  if (tittel.length > 65)
    return { ok: false, melding: "Overskriften er for lang — telefonen kutter den etter rundt 65 tegn." };
  if (tekst.length > 240)
    return { ok: false, melding: "Teksten er for lang for et varsel. Hold den under 240 tegn." };

  let tokens: string[];
  let beskrivelse: string;
  let mal: string | null = null;
  let slug: string | null = null;
  // Går varselet til dem på ett arrangement, blir det også liggende som en
  // beskjed der, så det står i appen etter at varselet er sveipet bort.
  let beskjedPaa: { id: string; fra: string | null } | null = null;

  if (mottakere === "alle") {
    tokens = await hentAlleTokens();
    beskrivelse = "Alle med appen";
  } else if (mottakere === "grupper") {
    const alleGrupper = await hentGrupper();
    const valgt = data
      .getAll("grupper")
      .map(String)
      .filter((g) => alleGrupper.some((x) => x.id === g));
    if (valgt.length === 0) return { ok: false, melding: "Velg minst én gruppe." };
    tokens = await hentAlleTokens({ grupper: valgt });
    beskrivelse = alleGrupper
      .filter((g) => valgt.includes(g.id))
      .map((g) => g.navn)
      .join(", ");
    mal = valgt.join(",");
  } else if (mottakere === "arrangement") {
    const arrangementId = String(data.get("arrangement_id") ?? "");
    const arrangement = arrangementId ? await hentArrangementMedId(arrangementId) : null;
    if (!arrangement) return { ok: false, melding: "Velg hvilket arrangement det gjelder." };
    tokens = await hentTokensFor(arrangement.id);
    beskrivelse = `Påmeldt: ${arrangement.tittel}`;
    mal = arrangement.id;
    slug = arrangement.publisert ? arrangement.slug : null;
    beskjedPaa = { id: arrangement.id, fra: arrangement.ansvarlig_navn ?? admin.navn ?? null };
  } else {
    return { ok: false, melding: "Velg hvem varselet skal gå til." };
  }

  if (demomodus()) {
    return {
      ok: true,
      melding: "Demovisning: det finnes ingen telefoner her, så ingenting ble sendt.",
    };
  }
  if (tokens.length === 0) {
    return {
      ok: false,
      melding:
        mottakere === "arrangement"
          ? "Ingen av dem som står på lista meldte seg i appen med varsler på, så det er ingen å sende til."
          : "Ingen telefoner følger det du valgte ennå, så det er ingen å sende til.",
    };
  }

  const resultat = await varsleFraAdmin({ tittel, tekst, slug }, tokens);
  if (beskjedPaa && resultat.sendt > 0) {
    await lagreBeskjed({ arrangementId: beskjedPaa.id, tittel, tekst, fra: beskjedPaa.fra });
    oppdaterArrangementssider(beskjedPaa.id);
  }
  await lagreUtsending({
    tittel,
    tekst,
    mottakere: mottakere as "alle" | "grupper" | "arrangement",
    mal,
    beskrivelse,
    antall: resultat.sendt,
    sendt_av: admin.navn ?? null,
  });
  revalidatePath("/admin/varsler");

  if (resultat.sendt === 0)
    return { ok: false, melding: "Varselet kom ikke fram til noen. Prøv igjen om litt." };
  return {
    ok: true,
    nullstill: true,
    melding:
      resultat.feilet > 0
        ? `Sendt til ${resultat.sendt} telefoner. ${resultat.feilet} tok ikke imot — som regel telefoner der appen er slettet.`
        : `Sendt til ${resultat.sendt} ${resultat.sendt === 1 ? "telefon" : "telefoner"}.`,
  };
}
