import "server-only";
import { revalidatePath } from "next/cache";
import { MAKS_BESKJED } from "@skjold/delt";
import {
  hentAlleTokens,
  hentArrangementMedId,
  hentGrupper,
  hentPameldinger,
  hentTokensFor,
  lagreBeskjed,
  lagreUtsending,
} from "./data";
import { demomodus, type Innlogget } from "./auth";
import { sendTilFrivillige } from "./brevo";
import { varsleFraAdmin } from "./push";

/**
 * Det admin sender: beskjeder til de påmeldte på ett arrangement, og
 * pushvarsler fra varslingssenteret.
 *
 * Ligger her, og ikke i admin-handlingene, fordi både admin på nettsiden og
 * admin i appen sender det samme. Den som kaller, har alt sjekket hvem som
 * er logget inn.
 */

export type Sendesvar = { ok: boolean; melding?: string; nullstill?: boolean };

/** Hvor mye av beskjeden som får plass i et pushvarsel. */
function forkort(tekst: string, maks: number) {
  const en = tekst.replace(/\s+/g, " ").trim();
  return en.length <= maks ? en : `${en.slice(0, maks - 1).trimEnd()}…`;
}

function oppdaterArrangementssider(arrangementId: string) {
  revalidatePath("/");
  revalidatePath("/admin");
  revalidatePath(`/admin/arrangement/${arrangementId}`);
}

/* ── Beskjed til de påmeldte ─────────────────────────────────────────── */

/**
 * En beskjed fra den ansvarlige til alle som har sagt ja.
 *
 * Den lagres på arrangementet, så den står i appen hos dem som er påmeldt,
 * og går ut som pushvarsel til telefonene deres. De som meldte seg på
 * nettsida har ingen app å se den i — de kan få den på e-post i tillegg,
 * og svarer de på e-posten, går svaret rett til den ansvarlige.
 */
export async function sendBeskjed(
  admin: Innlogget,
  inn: { arrangementId: string; tekst: string; medEpost: boolean },
): Promise<Sendesvar> {
  const { arrangementId, medEpost } = inn;
  const tekst = inn.tekst.trim();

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
      const svar = await sendTilFrivillige(
        arrangement,
        mottakere,
        `Beskjed om ${arrangement.tittel.toLowerCase()}`,
        tekst,
      );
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

  const sendt =
    deler.length > 0 ? `Lagret i appen, og sendt som ${deler.join(" og ")}.` : "Lagret i appen.";
  return {
    ok: problemer.length === 0,
    nullstill: true,
    melding: problemer.length > 0 ? `${sendt} Men ${problemer.join("; ")}.` : sendt,
  };
}

/* ── Varsel fra varslingssenteret ────────────────────────────────────── */

export type VarselInn = {
  tittel: string;
  tekst: string;
  mottakere: string;
  /** Gruppene, når mottakere er «grupper». */
  grupper: string[];
  /** Arrangementet, når mottakere er «arrangement». */
  arrangementId: string;
};

/**
 * Et pushvarsel den ansvarlige skriver selv, til alle, til en eller flere
 * grupper, eller til alle påmeldte til ett arrangement.
 *
 * Telefoner som aldri har valgt grupper (en eldre app) regnes med i hver
 * gruppe — samme regel som for varslene som går av seg selv.
 */
export async function sendVarsel(admin: Innlogget, inn: VarselInn): Promise<Sendesvar> {
  const tittel = inn.tittel.trim();
  const tekst = inn.tekst.trim();
  const { mottakere } = inn;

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
    const valgt = inn.grupper.filter((g) => alleGrupper.some((x) => x.id === g));
    if (valgt.length === 0) return { ok: false, melding: "Velg minst én gruppe." };
    tokens = await hentAlleTokens({ grupper: valgt });
    beskrivelse = alleGrupper
      .filter((g) => valgt.includes(g.id))
      .map((g) => g.navn)
      .join(", ");
    mal = valgt.join(",");
  } else if (mottakere === "arrangement") {
    const arrangement = inn.arrangementId ? await hentArrangementMedId(inn.arrangementId) : null;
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
          ? "Ingen av de påmeldte har appen med varsler på, så det er ingen å sende til."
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
