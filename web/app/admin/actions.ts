"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import {
  endreOppgave,
  fjernLedigePlasser,
  hentArrangementMedId,
  kopierOppgave,
  leggTilOppgave,
  slettBeskjed,
} from "@/lib/data";
import { meldAv } from "@/lib/pamelding";
import {
  avlysArrangement,
  avlysSerie,
  bildeforslag,
  lagreArrangementSkjema,
} from "@/lib/arrangementer";
import {
  fjernAdministrator,
  fullforInvitasjon,
  inviterAdmin,
  lagreAdminprofil,
  settKunApp,
  sendInvitasjonPaaNytt,
  trekkInvitasjon,
} from "@/lib/administratorer";
import { krevAdmin, krevSuperadmin, demomodus } from "@/lib/auth";
import { sendBeskjed, sendVarsel } from "@/lib/meldinger";
import { FOR_MANGE_FORSOK, signIn, signOut } from "@/auth";
import { AuthError, CredentialsSignin } from "next-auth";
import { MAKS_PLASSER, type ArrangementSkjemaInn } from "@skjold/delt";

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
    if (feil instanceof CredentialsSignin && feil.code === FOR_MANGE_FORSOK) {
      return { ok: false, melding: "For mange forsøk. Vent et kvarter og prøv igjen." };
    }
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

/* ── Administratorer ─────────────────────────────────────────────────── */

export type InvitasjonSvar = Svar & { lenke?: string };

export async function inviterAdminAction(
  _forrige: InvitasjonSvar,
  data: FormData,
): Promise<InvitasjonSvar> {
  const admin = await krevSuperadmin();
  const svar = await inviterAdmin(
    admin,
    String(data.get("epost") ?? ""),
    data.get("superadmin") === "på",
  );
  revalidatePath("/admin/administratorer");
  return svar;
}

export async function sendInvitasjonPaaNyttAction(
  _forrige: InvitasjonSvar,
  data: FormData,
): Promise<InvitasjonSvar> {
  const admin = await krevSuperadmin();
  const svar = await sendInvitasjonPaaNytt(admin, String(data.get("id") ?? ""));
  revalidatePath("/admin/administratorer");
  return svar;
}

export async function trekkInvitasjonAction(data: FormData) {
  await krevSuperadmin();
  trekkInvitasjon(String(data.get("id") ?? ""));
  revalidatePath("/admin/administratorer");
}

export async function fjernAdministratorAction(_forrige: Svar, data: FormData): Promise<Svar> {
  const admin = await krevSuperadmin();
  const svar = fjernAdministrator(admin, String(data.get("id") ?? ""));
  revalidatePath("/admin/administratorer");
  return svar;
}

/** Den inviterte lager brukeren sin. Nøkkelen fra e-posten er tilgangen. */
export async function opprettBrukerAction(_forrige: Svar, data: FormData): Promise<Svar> {
  const passord = String(data.get("passord") ?? "");
  const svar = await fullforInvitasjon(String(data.get("nokkel") ?? ""), {
    navn: String(data.get("navn") ?? ""),
    telefon: String(data.get("telefon") ?? ""),
    passord,
    gjentatt: String(data.get("gjentatt") ?? ""),
  });
  if (!svar.ok) return svar;

  try {
    await signIn("credentials", {
      brukernavn: svar.brukernavn,
      passord,
      redirectTo: "/admin/velkommen",
    });
  } catch (feil) {
    // Brukeren er laget. Går ikke innloggingen, kan man logge inn selv.
    if (feil instanceof AuthError) redirect("/admin/logg-inn");
    throw feil;
  }
  return { ok: true };
}

export async function lagreProfilAction(_forrige: Svar, data: FormData): Promise<Svar> {
  const admin = await krevAdmin();
  const svar = lagreAdminprofil(admin.id, {
    navn: String(data.get("navn") ?? ""),
    epost: String(data.get("epost") ?? ""),
    telefon: String(data.get("telefon") ?? ""),
  });
  if (svar.ok) settKunApp(admin.id, data.get("kun_app") === "på");
  revalidatePath("/admin/meg");
  return svar;
}

/* ── Arrangementer ───────────────────────────────────────────────────── */

/**
 * Skjemaet på nettsiden, gjort om til det lib/arrangementer.ts tar imot.
 * Oppgavene kommer som JSON i ett skjult felt, siden lista er dynamisk.
 */
function lesSkjema(data: FormData): ArrangementSkjemaInn | string {
  const tekst = (n: string) => String(data.get(n) ?? "").trim();
  const paa = (n: string) => data.get(n) === "på";

  let oppgaver: ArrangementSkjemaInn["oppgaver"];
  try {
    oppgaver = JSON.parse(tekst("oppgaver_json") || "[]");
  } catch {
    return "Klarte ikke å lese oppgavene. Prøv igjen.";
  }

  return {
    tittel: tekst("tittel"),
    ingress: tekst("ingress"),
    beskrivelse: tekst("beskrivelse"),
    starter: tekst("starter"),
    slutter: tekst("slutter"),
    pamelding_stenger: tekst("pamelding_stenger"),
    sted: tekst("sted"),
    trengs: tekst("trengs") === "" ? null : Number(tekst("trengs")),
    krev_telefon: paa("krev_telefon"),
    krev_epost: paa("krev_epost"),
    ansvarlig_navn: tekst("ansvarlig_navn"),
    ansvarlig_epost: tekst("ansvarlig_epost"),
    ansvarlig_telefon: tekst("ansvarlig_telefon"),
    publisert: paa("publisert"),
    gruppe_ider: data.getAll("gruppe_ider").map(String),
    bilde: paa("bilde_fjern") ? null : tekst("bilde_data") || undefined,
    oppgaver,
    gjenta: paa("gjenta")
      ? { hverUker: Number(data.get("gjenta_hver_uker") ?? 1), til: tekst("gjenta_til") }
      : null,
  };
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
  return bildeforslag(tittel);
}

export async function lagreArrangementAction(_forrige: Svar, data: FormData): Promise<Svar> {
  await krevAdmin();

  const inn = lesSkjema(data);
  if (typeof inn === "string") return { ok: false, melding: inn };

  const id = String(data.get("id") ?? "") || null;
  const svar = await lagreArrangementSkjema(id, inn);
  if (!svar.ok) return svar;

  const antall = svar.antall > 1 ? `&antall=${svar.antall}` : "";
  redirect(`/admin/arrangement/${svar.id}?lagret=${id ? "endret" : "ny"}${antall}`);
}

export async function slettSerieAction(data: FormData) {
  await krevAdmin();
  const serieId = String(data.get("serie_id") ?? "");
  if (!serieId) return;

  await avlysSerie(serieId);
  redirect("/admin/arrangementer");
}

export async function slettArrangementAction(data: FormData) {
  await krevAdmin();
  const id = String(data.get("id") ?? "");
  if (!id) return;
  await avlysArrangement(id);
  redirect("/admin/arrangementer");
}

/**
 * Avbud på vegne av noen som har ringt i stedet for å trykke i appen.
 * Går gjennom samme vei som appen, så de andre får det samme varselet om
 * at det er blitt en ledig plass.
 */
export async function meldAvAction(data: FormData) {
  const admin = await krevAdmin();
  const id = String(data.get("pamelding_id") ?? "");
  const arrangementId = String(data.get("arrangement_id") ?? "");
  if (!id) return;
  await meldAv(id, { adminId: admin.id });
  revalidatePath(`/admin/arrangement/${arrangementId}`);
}

/* ── Melding til de frivillige ───────────────────────────────────────── */

export type BeskjedSvar = Svar & { nullstill?: boolean };

/**
 * En beskjed fra den ansvarlige til alle som har sagt ja. Selve jobben
 * gjøres i lib/meldinger.ts, som appen også bruker.
 */
export async function sendBeskjedAction(_forrige: BeskjedSvar, data: FormData): Promise<BeskjedSvar> {
  const admin = await krevAdmin();
  return sendBeskjed(admin, {
    arrangementId: String(data.get("arrangement_id") ?? ""),
    tekst: String(data.get("tekst") ?? ""),
    medEpost: data.get("epost") === "ja",
  });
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
 * Et pushvarsel den ansvarlige skriver selv. Selve jobben gjøres i
 * lib/meldinger.ts, som appen også bruker.
 */
export async function sendVarselAction(_forrige: VarselSvar, data: FormData): Promise<VarselSvar> {
  const admin = await krevAdmin();
  return sendVarsel(admin, {
    tittel: String(data.get("tittel") ?? ""),
    tekst: String(data.get("tekst") ?? ""),
    mottakere: String(data.get("mottakere") ?? ""),
    grupper: data.getAll("grupper").map(String),
    arrangementId: String(data.get("arrangement_id") ?? ""),
  });
}
