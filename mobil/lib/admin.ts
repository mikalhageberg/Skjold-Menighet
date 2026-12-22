import { useEffect, useState } from "react";
import { Platform } from "react-native";
import * as Device from "expo-device";
import * as SecureStore from "expo-secure-store";
import AsyncStorage from "@react-native-async-storage/async-storage";
import type { Adminprofil, Adminvarsling, AdminArrangement, ArrangementMedAntall, ArrangementSkjemaInn } from "@skjold/delt";
import { API_BASE, ApiFeil } from "@/lib/api";

/**
 * Admin i appen.
 *
 * Den som er administrator på nettsiden, kan logge inn i appen med det
 * samme brukernavnet og passordet. Da får appen en ekstra fane med alle
 * arrangementene, alle påmeldte med kontaktopplysninger, og mulighet til å
 * sende beskjeder og varsler. For alle andre ser appen ut akkurat som før.
 *
 * Serveren gir en nøkkel ved innlogging. Den ligger i telefonens nøkkelring
 * (Keychain på iPhone, Keystore på Android), ikke i vanlig lagring — det
 * er den som gir tilgang til telefonnumrene til alle de frivillige. Under
 * utvikling i nettleseren finnes ingen nøkkelring, og da brukes vanlig
 * lagring.
 *
 * Svarer serveren at nøkkelen ikke virker lenger (logget ut et annet sted,
 * eller ubrukt i 60 dager), logges appen ut av seg selv.
 */

const NOKKEL = "skjold.admin.nokkel.v1";
const NAVN = "skjold.admin.navn.v1";

const lager = {
  hent: (k: string) =>
    Platform.OS === "web" ? AsyncStorage.getItem(k) : SecureStore.getItemAsync(k),
  sett: (k: string, v: string) =>
    Platform.OS === "web" ? AsyncStorage.setItem(k, v) : SecureStore.setItemAsync(k, v),
  slett: (k: string) =>
    Platform.OS === "web" ? AsyncStorage.removeItem(k) : SecureStore.deleteItemAsync(k),
};

/* ── Tilstanden ──────────────────────────────────────────────────────── */

export type Admintilstand = {
  /** null mens vi ennå ikke har sett etter. */
  innlogget: boolean | null;
  navn: string | null;
};

let tilstand: Admintilstand = { innlogget: null, navn: null };
let nokkel: string | null = null;
let lesing: Promise<void> | null = null;
const lyttere = new Set<(t: Admintilstand) => void>();

function sett(ny: Admintilstand) {
  tilstand = ny;
  for (const l of lyttere) l(tilstand);
}

// Deles av alle som spør samtidig ved oppstart, så ingen rekker å tro at
// man er logget ut mens nøkkelen ennå leses.
function lesLagret(): Promise<void> {
  lesing ??= lesNokkel();
  return lesing;
}

async function lesNokkel() {
  try {
    const [n, navn] = await Promise.all([lager.hent(NOKKEL), lager.hent(NAVN)]);
    nokkel = n;
    sett({ innlogget: Boolean(n), navn });
  } catch {
    sett({ innlogget: false, navn: null });
  }
}

/** Om telefonen er logget inn som admin. Fanen og knappene følger denne. */
export function useAdmin(): Admintilstand {
  const [t, settT] = useState(tilstand);
  useEffect(() => {
    lyttere.add(settT);
    settT(tilstand);
    lesLagret();
    return () => {
      lyttere.delete(settT);
    };
  }, []);
  return t;
}

async function glem() {
  nokkel = null;
  await Promise.all([lager.slett(NOKKEL), lager.slett(NAVN)]).catch(() => {});
  sett({ innlogget: false, navn: null });
}

/* ── Snakke med serveren ─────────────────────────────────────────────── */

async function hent<T>(sti: string, init?: RequestInit): Promise<T> {
  await lesLagret();
  let svar: Response;
  try {
    svar = await fetch(`${API_BASE}${sti}`, {
      ...init,
      headers: {
        accept: "application/json",
        ...(init?.body ? { "content-type": "application/json" } : {}),
        ...(nokkel ? { authorization: `Bearer ${nokkel}` } : {}),
        ...(init?.headers ?? {}),
      },
    });
  } catch {
    throw new ApiFeil("Får ikke kontakt. Sjekk at du har nett, og prøv igjen.");
  }

  let kropp: unknown;
  try {
    kropp = await svar.json();
  } catch {
    throw new ApiFeil("Fikk et svar vi ikke forsto. Prøv igjen om litt.");
  }

  // Nøkkelen virker ikke lenger. Logg ut, så appen ber om innlogging.
  if (svar.status === 401 && nokkel) await glem();

  if (!svar.ok) {
    const k = kropp as { feil?: string; melding?: string };
    throw new ApiFeil(k?.feil ?? k?.melding ?? "Noe gikk galt. Prøv igjen om litt.", kropp);
  }
  return kropp as T;
}

/** Logger inn. Gir en feilmelding å vise, eller null når det gikk. */
export async function loggInn(brukernavn: string, passord: string): Promise<string | null> {
  try {
    const svar = await hent<{ nokkel: string; navn: string }>("/api/admin-app/logg-inn", {
      method: "POST",
      body: JSON.stringify({
        brukernavn,
        passord,
        // Så den som er logget inn flere steder, kan kjenne igjen telefonen.
        enhet: [Device.manufacturer, Device.modelName].filter(Boolean).join(" ") || Platform.OS,
      }),
    });
    nokkel = svar.nokkel;
    await Promise.all([lager.sett(NOKKEL, svar.nokkel), lager.sett(NAVN, svar.navn)]);
    sett({ innlogget: true, navn: svar.navn });
    return null;
  } catch (f) {
    return f instanceof Error ? f.message : "Innloggingen gikk ikke. Prøv igjen.";
  }
}

/** Logger ut: nøkkelen slettes på serveren og på telefonen. */
export async function loggUt() {
  try {
    await hent("/api/admin-app/logg-ut", { method: "POST" });
  } catch {
    // Får vi ikke kontakt, glemmer telefonen nøkkelen likevel. Den går ut
    // av seg selv på serveren etter 60 dager uten bruk.
  }
  await glem();
}

/** Om telefonen er logget inn som admin, for kode utenfor en komponent. */
export async function erAdmin(): Promise<boolean> {
  await lesLagret();
  return Boolean(nokkel);
}

/**
 * Knytter push-koden til innloggingen, så den ansvarlige får varsel om sine
 * egne arrangementer på denne telefonen. Gjør ingenting når man ikke er
 * logget inn. Feiler stille; det prøves igjen neste gang appen åpnes.
 */
export async function meldInnAdmintelefon(token: string): Promise<void> {
  if (!(await erAdmin())) return;
  try {
    await hent("/api/admin-app/telefon", { method: "POST", body: JSON.stringify({ token }) });
  } catch {
    // En eldre server, eller ikke noe nett.
  }
}

/** Navn, e-post og telefon til den som er logget inn, til nye arrangementer. */
export async function hentAdminprofil(): Promise<Adminprofil | null> {
  const svar = await hent<{ profil?: Adminprofil }>("/api/admin-app/meg");
  return svar.profil ?? null;
}

/** null når serveren er eldre enn valget. */
export async function hentAdminvarsling(): Promise<Adminvarsling | null> {
  const svar = await hent<{ varsling?: Adminvarsling }>("/api/admin-app/meg");
  return svar.varsling ?? null;
}

/** Velger bort (eller til) e-post når en frivillig skriver. */
export async function lagreKunApp(kunApp: boolean): Promise<Adminvarsling> {
  const svar = await hent<{ varsling: Adminvarsling }>("/api/admin-app/meg", {
    method: "POST",
    body: JSON.stringify({ kun_app: kunApp }),
  });
  return svar.varsling;
}

export async function hentAdminArrangementer(): Promise<ArrangementMedAntall[]> {
  const { arrangementer } = await hent<{ arrangementer: ArrangementMedAntall[] }>(
    "/api/admin-app/arrangementer",
  );
  return arrangementer;
}

export async function hentAdminArrangement(id: string): Promise<AdminArrangement> {
  const svar = await hent<AdminArrangement>(`/api/admin-app/arrangementer/${encodeURIComponent(id)}`);
  return {
    ...svar,
    ansvarlig_telefon: svar.ansvarlig_telefon ?? null,
    svar: svar.svar ?? [],
    beskjeder: svar.beskjeder ?? [],
    oppgaver: svar.oppgaver ?? [],
    serie: svar.serie ?? null,
  };
}

export type LagreSvar =
  | { ok: true; id: string; antall: number }
  | { ok: false; melding: string };

/** Oppretter et arrangement (eller en serie), eller lagrer endringer på ett. */
export async function lagreAdminArrangement(
  id: string | null,
  inn: ArrangementSkjemaInn,
): Promise<LagreSvar> {
  try {
    return await hent<LagreSvar>(
      `/api/admin-app/arrangementer${id ? `/${encodeURIComponent(id)}` : ""}`,
      { method: "POST", body: JSON.stringify(inn) },
    );
  } catch (f) {
    return { ok: false, melding: f instanceof Error ? f.message : "Arrangementet ble ikke lagret." };
  }
}

/** Avlyser eller sletter. Gir en feilmelding å vise, eller null når det gikk. */
export async function slettAdminArrangement(
  id: string,
  heleSerien: boolean,
): Promise<string | null> {
  try {
    await hent(
      `/api/admin-app/arrangementer/${encodeURIComponent(id)}${heleSerien ? "?serie=ja" : ""}`,
      { method: "DELETE" },
    );
    return null;
  } catch (f) {
    return f instanceof Error ? f.message : "Arrangementet ble ikke slettet.";
  }
}

/** Tre AI-genererte bildeforslag ut fra navnet, som data-URL-er. */
export async function hentBildeforslag(
  tittel: string,
): Promise<{ ok: true; dataUrler: string[] } | { ok: false; feil: string }> {
  try {
    return await hent("/api/admin-app/bilder", {
      method: "POST",
      body: JSON.stringify({ tittel }),
    });
  } catch (f) {
    return { ok: false, feil: f instanceof Error ? f.message : "Fikk ikke generert bilder." };
  }
}

export type Sendesvar = { ok: boolean; melding?: string };

/** Beskjed til alle påmeldte. Feiler den, står grunnen i meldingen. */
export async function sendAdminBeskjed(
  id: string,
  tekst: string,
  medEpost: boolean,
): Promise<Sendesvar> {
  try {
    return await hent<Sendesvar>(`/api/admin-app/arrangementer/${encodeURIComponent(id)}/beskjed`, {
      method: "POST",
      body: JSON.stringify({ tekst, medEpost }),
    });
  } catch (f) {
    return { ok: false, melding: f instanceof Error ? f.message : "Beskjeden ble ikke sendt." };
  }
}

/** Pushvarsel til alle med appen, eller til en eller flere grupper. */
export async function sendAdminVarsel(inn: {
  tittel: string;
  tekst: string;
  mottakere: "alle" | "grupper";
  grupper: string[];
}): Promise<Sendesvar> {
  try {
    return await hent<Sendesvar>("/api/admin-app/varsel", {
      method: "POST",
      body: JSON.stringify({ ...inn, arrangementId: "" }),
    });
  } catch (f) {
    return { ok: false, melding: f instanceof Error ? f.message : "Varselet ble ikke sendt." };
  }
}
