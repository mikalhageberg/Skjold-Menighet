import "server-only";
import { klokka, langDato, ukedag } from "@skjold/delt";
import { lagreSendtVarsel, slettEnheter } from "./data";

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
  // Ekte koder er rundt 40 tegn. Uten et tak kunne én kjempelang kode gjort
  // hele utsendingen for stor for Expo.
  return token.length <= 200 && /^Expo(nent)?PushToken\[[^\]]+\]$/.test(token);
}

/** Appen vår hos Expo: «owner» og «slug» fra mobil/app.json. */
const EXPO_PROSJEKT = "@mikalhageberg/skjold-menighet";

/** Så lenge venter vi på Expo før vi gir opp ett kall. */
const TIDSFRIST_MS = 20_000;

type Melding = { to: string; title: string; body: string } & Record<string, unknown>;

type Bolksvar = {
  /** Kodene Expo tok imot. */
  kom: string[];
  /** Koder som aldri kan virke hos oss, og som skal ut av databasen. */
  ugyldige: string[];
  /** Hvor mange som feilet av noe forbigående, og kan prøves på nytt. */
  forbigaaende: number;
};

type Expofeil = { code?: string; details?: unknown };

/** Kodene fra andre Expo-prosjekter, når Expo sier hvilke det er. */
function fremmedeKoder(feil: Expofeil[], bolk: Melding[]): string[] {
  const detaljer = feil.find((f) => f.code === "PUSH_TOO_MANY_EXPERIENCE_IDS")?.details;
  if (!detaljer || typeof detaljer !== "object") return [];
  const perProsjekt = detaljer as Record<string, unknown>;
  // Står ikke vårt eget prosjekt der, vet vi ikke hvem som er de fremmede.
  if (!Array.isArray(perProsjekt[EXPO_PROSJEKT])) return [];
  const egne = new Set<unknown>(perProsjekt[EXPO_PROSJEKT]);
  const andre = new Set<unknown>(
    Object.entries(perProsjekt).flatMap(([prosjekt, koder]) =>
      prosjekt !== EXPO_PROSJEKT && Array.isArray(koder) ? koder : [],
    ),
  );
  return bolk.map((m) => m.to).filter((to) => andre.has(to) && !egne.has(to));
}

/**
 * Sender én bolk. Avviser Expo hele bolken, er det ofte bare én kode som er
 * gal: hvem som helst kan melde inn en, og en kode fra et annet
 * Expo-prosjekt velter alle de andre i samme kall. Da tas de fremmede ut,
 * eller bolken deles i to, til resten er kommet fram.
 */
async function sendBolk(bolk: Melding[]): Promise<Bolksvar> {
  const ut: Bolksvar = { kom: [], ugyldige: [], forbigaaende: 0 };
  if (bolk.length === 0) return ut;

  let status: number;
  let kropp: {
    data?: { status: string; message?: string; details?: { error?: string } }[];
    errors?: Expofeil[];
  } | null;
  try {
    const svar = await fetch(API, {
      method: "POST",
      headers: { "content-type": "application/json", accept: "application/json" },
      body: JSON.stringify(bolk),
      signal: AbortSignal.timeout(TIDSFRIST_MS),
    });
    status = svar.status;
    kropp = await svar.json().catch(() => null);
  } catch (feil) {
    console.error("[push] Nettverksfeil", feil);
    return { ...ut, forbigaaende: bolk.length };
  }

  if (Array.isArray(kropp?.data)) {
    // Kvitteringene kommer i samme rekkefølge som meldingene.
    for (const [n, melding] of bolk.entries()) {
      const kvittering = kropp.data[n];
      if (kvittering?.status === "ok") {
        ut.kom.push(melding.to);
        continue;
      }
      // Appen er slettet fra telefonen, eller koden har aldri vært ekte.
      if (kvittering?.details?.error === "DeviceNotRegistered") ut.ugyldige.push(melding.to);
      console.warn(`[push] avvist: ${kvittering?.details?.error ?? "ukjent grunn"}`);
    }
    return ut;
  }

  const feil = Array.isArray(kropp?.errors) ? kropp.errors : [];
  console.error(`[push] ${status}: ${feil.map((f) => f.code).join(", ") || "ukjent feil"}`);

  // Bare disse handler om innholdet. Alt annet er noe forbigående, eller noe
  // galt med tilgangen, og blir ikke bedre av å sende det i mindre biter.
  const innholdet =
    status === 400 || status === 413 || feil.some((f) => f.code === "PUSH_TOO_MANY_EXPERIENCE_IDS");
  if (!innholdet) return { ...ut, forbigaaende: bolk.length };

  const fremmede = new Set(fremmedeKoder(feil, bolk));
  if (fremmede.size > 0) {
    const resten = await sendBolk(bolk.filter((m) => !fremmede.has(m.to)));
    return { ...resten, ugyldige: [...resten.ugyldige, ...fremmede] };
  }

  // Avvist helt alene. Vi sletter den ikke: det kan være noe annet enn
  // koden som er galt, og da ville vi mistet telefonene til alle.
  if (bolk.length === 1) return ut;

  const midt = Math.ceil(bolk.length / 2);
  const a = await sendBolk(bolk.slice(0, midt));
  const b = await sendBolk(bolk.slice(midt));
  return {
    kom: [...a.kom, ...b.kom],
    ugyldige: [...a.ugyldige, ...b.ugyldige],
    forbigaaende: a.forbigaaende + b.forbigaaende,
  };
}

/**
 * `forbigaaende` er den delen av `feilet` som kan komme fram senere, fordi
 * Expo var nede, travel eller ikke slapp oss til.
 */
export async function sendVarsel({ til, tittel, tekst, data }: Varsel) {
  const tokens = [...new Set(til)].filter(gyldigToken);
  const kom: string[] = [];
  const ugyldige: string[] = [];
  let forbigaaende = 0;

  // Expo tar imot inntil 100 meldinger per kall.
  for (let i = 0; i < tokens.length; i += 100) {
    const svar = await sendBolk(
      tokens.slice(i, i + 100).map((to) => ({
        to,
        title: tittel,
        body: tekst,
        sound: "default",
        priority: "high",
        ...(data ? { data } : {}),
      })),
    );
    kom.push(...svar.kom);
    ugyldige.push(...svar.ugyldige);
    forbigaaende += svar.forbigaaende;
  }

  if (ugyldige.length > 0) {
    try {
      await slettEnheter(ugyldige);
    } catch (feil) {
      console.error("[push] Kunne ikke slette ugyldige koder", feil);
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

  return { sendt: kom.length, feilet: tokens.length - kom.length, forbigaaende };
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
