import { Platform } from "react-native";
import Constants from "expo-constants";
import type {
  ArrangementMedAntall,
  AvmeldingSvar,
  Beskjed,
  Frivillig,
  Gruppe,
  MottattVarsel,
  OppgaveValg,
  PameldingInn,
  PameldingSvar,
  Svarmelding,
  SvarmeldingSvar,
} from "@skjold/delt";

/**
 * Appen snakker med det samme nettstedet som admin kjører på. Ingen nøkler
 * ligger i appen — serveren eier databasen, appen spør bare pent.
 *
 * Under utvikling på fysisk telefon må EXPO_PUBLIC_API_BASE peke på maskinens
 * IP-adresse på nettverket; «localhost» finnes ikke på telefonen.
 */
export const API_BASE =
  process.env.EXPO_PUBLIC_API_BASE ??
  (Constants.expoConfig?.extra?.apiBase as string | undefined) ??
  "http://localhost:3000";

export class ApiFeil extends Error {
  /** Svaret fra serveren, når det fantes et. */
  kropp?: unknown;
  constructor(melding: string, kropp?: unknown) {
    super(melding);
    this.name = "ApiFeil";
    this.kropp = kropp;
  }
}

async function hent<T>(sti: string, init?: RequestInit): Promise<T> {
  let svar: Response;
  try {
    svar = await fetch(`${API_BASE}${sti}`, {
      ...init,
      headers: { accept: "application/json", ...(init?.headers ?? {}) },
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

  if (!svar.ok) {
    const feil = (kropp as { feil?: string })?.feil;
    throw new ApiFeil(feil ?? "Noe gikk galt. Prøv igjen om litt.", kropp);
  }
  return kropp as T;
}

export async function hentArrangementer(): Promise<ArrangementMedAntall[]> {
  const { arrangementer } = await hent<{ arrangementer: ArrangementMedAntall[] }>(
    "/api/offentlig/arrangementer",
  );
  for (const a of arrangementer) kjente.set(a.slug, a);
  return arrangementer;
}

/**
 * Arrangementene appen alt har sett siden den ble åpnet. Trykker man på et
 * kort, kan siden vises med én gang, i stedet for en tom skjerm som venter
 * på det den nettopp viste. Det ferske hentes uansett.
 */
const kjente = new Map<string, ArrangementMedAntall>();

export function kjentArrangement(slug: string): ArrangementMedAntall | null {
  return kjente.get(slug) ?? null;
}

/**
 * Ett arrangement med lista over hvem som alt har sagt ja.
 *
 * `pameldingId` er ens egen påmelding til nettopp dette arrangementet, om
 * man har en. Den viser serveren at man står på lista selv, og er det som
 * avgjør om telefonnumrene til de andre følger med. Uten den kommer lista
 * uten numre — som er det en tilfeldig forbipasserende skal få.
 */
export async function hentArrangement(
  slug: string,
  pameldingId?: string | null,
): Promise<{
  arrangement: ArrangementMedAntall;
  frivillige: Frivillig[];
  oppgaver: OppgaveValg[];
  /** Nummeret til den ansvarlige. Bare med når man står på lista selv. */
  ansvarligTelefon: string | null;
  /** Beskjedene fra den ansvarlige. Bare med når man står på lista selv. */
  beskjeder: Beskjed[];
  /** Det man selv har skrevet til den ansvarlige. */
  mineSvar: Svarmelding[];
}> {
  const svar = await hent<{
    arrangement: ArrangementMedAntall;
    frivillige?: Frivillig[];
    oppgaver?: OppgaveValg[];
    ansvarlig_telefon?: string | null;
    beskjeder?: Beskjed[];
    mine_svar?: Svarmelding[];
  }>(
    `/api/offentlig/arrangementer/${encodeURIComponent(slug)}`,
    pameldingId ? { headers: { "x-pamelding-id": pameldingId } } : undefined,
  );
  // En server som ennå ikke har oppgaver eller grupper sender ikke feltene.
  return {
    arrangement: {
      ...svar.arrangement,
      gruppe_ider: svar.arrangement.gruppe_ider ?? [],
      gruppe_navn: svar.arrangement.gruppe_navn ?? null,
      oppgaver_totalt: svar.arrangement.oppgaver_totalt ?? 0,
      oppgaver_ledige: svar.arrangement.oppgaver_ledige ?? 0,
    },
    frivillige: (svar.frivillige ?? []).map((f) => ({ ...f, oppgaver: f.oppgaver ?? [] })),
    oppgaver: svar.oppgaver ?? [],
    ansvarligTelefon: svar.ansvarlig_telefon ?? null,
    beskjeder: svar.beskjeder ?? [],
    mineSvar: svar.mine_svar ?? [],
  };
}

/**
 * Skriver til den ansvarlige for et arrangement man står på lista til.
 * Går bare til den ansvarlige, ikke til de andre frivillige.
 */
export async function sendSvar(
  slug: string,
  pameldingId: string,
  tekst: string,
): Promise<SvarmeldingSvar> {
  try {
    return await hent<SvarmeldingSvar>(
      `/api/offentlig/arrangementer/${encodeURIComponent(slug)}/svar`,
      {
        method: "POST",
        headers: { "content-type": "application/json", "x-pamelding-id": pameldingId },
        body: JSON.stringify({ tekst }),
      },
    );
  } catch (feil) {
    if (feil instanceof ApiFeil) return { ok: false, feil: feil.message };
    throw feil;
  }
}

/** Gruppene man kan velge å følge. */
export async function hentGrupper(): Promise<Gruppe[]> {
  const { grupper } = await hent<{ grupper: Gruppe[] }>("/api/offentlig/grupper");
  return grupper;
}

/**
 * Melder telefonen inn så den kan få varsler — også om ting den ennå ikke
 * har sagt ja til. Uten dette ville «det trengs en frivillig» bare nådd dem
 * som alt står på en liste, og det er motsatt av hvem vi vil nå.
 *
 * `grupper` sendes bare når man har valgt; uten den får telefonen varsler
 * fra alle grupper.
 *
 * Feiler stille: appen skal virke like godt uten varsler.
 */
export async function registrerEnhet(token: string, grupper?: string[] | null): Promise<void> {
  try {
    await hent<{ ok: boolean }>("/api/offentlig/enheter", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({
        token,
        plattform: Platform.OS,
        ...(grupper ? { grupper } : {}),
      }),
    });
  } catch {
    // Neste gang appen åpnes prøver vi igjen.
  }
}

/** Varslene denne telefonen har fått de siste 30 dagene. */
export async function hentMottatteVarsler(token: string): Promise<MottattVarsel[]> {
  const { varsler } = await hent<{ varsler: MottattVarsel[] }>("/api/offentlig/varsler", {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ token }),
  });
  return varsler ?? [];
}

export async function meldPa(input: PameldingInn): Promise<PameldingSvar> {
  try {
    return await hent<PameldingSvar>("/api/offentlig/pameldinger", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify(input),
    });
  } catch (feil) {
    if (feil instanceof ApiFeil) {
      // Et avslag fra serveren har mer i seg enn meldingen: hvilke felt som
      // mangler, og om en oppgave ble tatt mens man valgte.
      const kropp = feil.kropp as Partial<Extract<PameldingSvar, { ok: false }>> | undefined;
      return {
        ok: false,
        feil: feil.message,
        feltfeil: kropp?.feltfeil,
        oppgaverEndret: kropp?.oppgaverEndret,
      };
    }
    throw feil;
  }
}

export async function meldAv(pameldingId: string): Promise<AvmeldingSvar> {
  try {
    return await hent<AvmeldingSvar>(
      `/api/offentlig/pameldinger/${encodeURIComponent(pameldingId)}`,
      { method: "DELETE" },
    );
  } catch (feil) {
    if (feil instanceof ApiFeil) return { ok: false, feil: feil.message };
    throw feil;
  }
}
