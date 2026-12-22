export type Arrangement = {
  id: string;
  slug: string;
  tittel: string;
  ingress: string | null;
  beskrivelse: string | null;
  starter: string;
  slutter: string | null;
  sted: string;
  /** Hvor mange frivillige oppgaven trenger. null = ingen øvre grense. */
  trengs: number | null;
  pamelding_stenger: string | null;
  /** Påmelding krever bare navn. Trenger oppgaven mer, skrus det på her. */
  krev_telefon: boolean;
  krev_epost: boolean;
  ansvarlig_navn: string | null;
  ansvarlig_epost: string | null;
  publisert: boolean;
  /**
   * Tidspunktet et AI-generert headline-bilde sist ble satt, eller null om
   * arrangementet ikke har noe. Selve bildet hentes separat via
   * /api/offentlig/bilde/{id} — brukes også som cache-nøkkel i URL-en.
   */
  bilde_generert: string | null;
  /**
   * Satt når arrangementet ble opprettet som del av en serie med
   * gjentakelser — delt av alle forekomstene serien ble laget med. Hver
   * forekomst er ellers en helt vanlig, selvstendig rad.
   */
  serie_id: string | null;
  /**
   * Gruppene arrangementet hører til. Varselet om at det trengs folk, og om
   * avbud, går bare til telefonene som følger minst én av dem. Tom liste =
   * alle får det.
   */
  gruppe_ider: string[];
  opprettet: string;
};

export type ArrangementMedAntall = Arrangement & {
  antall_frivillige: number;
  /**
   * For eldre versjoner av appen, som bare kjenner til én gruppe. null også
   * når det er flere: da viser de arrangementet for alle, i stedet for å
   * skjule det for dem som følger en av de andre gruppene.
   */
  gruppe_id: string | null;
  /** Navnene på gruppene, til visning. null når arrangementet ikke har noen. */
  gruppe_navn: string | null;
  /**
   * Hvor mange oppgaveplasser arrangementet har, og hvor mange som ennå
   * ikke er tatt. Har det oppgaver, er det de som avgjør om det trengs
   * flere — ikke `trengs`.
   */
  oppgaver_totalt: number;
  oppgaver_ledige: number;
};

/** En av gruppene i menigheten, som telefonen kan velge å følge. */
export type Gruppe = {
  id: string;
  navn: string;
};

/* ── Beskjeder fra den ansvarlige ────────────────────────────────────── */

/** Hvor lange beskjeder og svar kan være. */
export const MAKS_BESKJED = 1000;
export const MAKS_SVAR = 500;

/** Det den ansvarlige har skrevet til alle som har sagt ja. */
export type Beskjed = {
  id: string;
  tittel: string | null;
  tekst: string;
  fra: string | null;
  opprettet: string;
};

/** Det en frivillig har skrevet tilbake. Bare hun selv og den ansvarlige ser det. */
export type Svarmelding = {
  id: string;
  navn: string;
  tekst: string;
  opprettet: string;
};

export type SvarmeldingInn = { tekst: string };
export type SvarmeldingSvar = { ok: true; svar: Svarmelding } | { ok: false; feil: string };

/**
 * Hvor lenge et arrangement blir liggende etter at det er ferdig. Så
 * slettes det av seg selv, med påmeldingene, beskjedene og svarene.
 */
export const ARRANGEMENT_DAGER = 30;

/** Hvor lenge et varsel blir liggende i appens varslingssenter. */
export const VARSEL_DAGER = 30;

/** Et push-varsel telefonen har fått, slik varslingssenteret i appen viser det. */
export type MottattVarsel = {
  id: string;
  tittel: string;
  tekst: string;
  type: string | null;
  /** Arrangementet varselet gjelder. Mangler når det ikke er noe å åpne. */
  slug: string | null;
  /** Iden til det samme arrangementet, så admin kan åpne det i admin. */
  arrangement_id?: string | null;
  sendt: string;
  /**
   * Når varselet slettes: 30 dager etter arrangementet det gjelder, eller
   * 30 dager etter at det ble sendt når det ikke hører til noe arrangement.
   * Mangler fra en server som er eldre enn regelen — se `varseletUtloper`.
   */
  utloper?: string;
};

/**
 * Når et varsel slettes. Varsler om et arrangement blir liggende til 30
 * dager etter at arrangementet er ferdig, så påminnelsen og beskjedene om
 * noe som er en måned unna ikke forsvinner før det har vært. Andre varsler
 * slettes 30 dager etter at de ble sendt.
 *
 * `arrangementSlutt` er når arrangementet slutter (eller starter, om det
 * ikke har noen slutt). null når varselet ikke hører til noe arrangement,
 * eller arrangementet er slettet.
 */
export function varseletUtloper(sendt: string, arrangementSlutt: string | null): string {
  const fra = new Date(arrangementSlutt ?? sendt).getTime();
  return new Date(fra + VARSEL_DAGER * 24 * 60 * 60 * 1000).toISOString();
}

/**
 * Én oppgaveplass slik admin ser den. Trengs det to kakebakere, er det to
 * slike med samme tittel.
 */
export type Oppgave = {
  id: string;
  arrangement_id: string;
  tittel: string;
  beskrivelse: string | null;
  rekkefolge: number;
  pamelding_id: string | null;
  /** Navnet på den som har tatt plassen, eller null om den er ledig. */
  tatt_av: string | null;
};

/**
 * En oppgave slik den frivillige får velge den: like plasser er slått
 * sammen til én, med tall for hvor mange som er ledige.
 *
 * `id` er en av de ledige plassene (eller den første, om ingen er ledige).
 * Det er den appen sender tilbake ved påmelding; serveren tar en annen
 * ledig plass med samme oppgave om akkurat den ble tatt i mellomtiden.
 */
export type OppgaveValg = {
  id: string;
  tittel: string;
  beskrivelse: string | null;
  plasser: number;
  ledige: number;
};

/**
 * Én frivillig som har meldt seg, slik de andre ser henne.
 *
 * Telefonnummeret er bare med når tre ting stemmer samtidig: oppgaven
 * krever nummer, hun har krysset av for å dele det, og den som spør står
 * selv på lista. Ellers er det null. E-postadressen deles aldri.
 */
export type Frivillig = {
  navn: string;
  /** Fritekst fra før oppgavene fantes. Nye påmeldinger har den ikke. */
  bidrag: string | null;
  /** Titlene på oppgavene hun har tatt. */
  oppgaver: string[];
  telefon: string | null;
};

export type Pamelding = {
  id: string;
  arrangement_id: string;
  navn: string;
  telefon: string | null;
  epost: string | null;
  /** «Jeg bidrar med» — hva den frivillige har sagt at hun tar. */
  bidrag: string | null;
  /** Om hun har sagt ja til at nummeret vises til de andre på oppgaven. */
  del_nummer: boolean;
  avmeldt: string | null;
  opprettet: string;
};

/** Påmeldingen med oppgavene den har tatt — det admin ser. */
export type PameldingMedOppgaver = Pamelding & { oppgaver: string[] };

/* ── Det appen sender og får tilbake ─────────────────────────────────── */

export type PameldingInn = {
  slug: string;
  navn: string;
  telefon: string | null;
  epost: string | null;
  bidrag?: string | null;
  /**
   * Oppgavene hun vil ta, som id-ene fra `OppgaveValg`. Har arrangementet
   * oppgaver, må minst én være med.
   */
  oppgaver?: string[];
  /** Om nummeret skal vises til de andre frivillige. Avslått som standard. */
  delNummer?: boolean;
  /** Expo-push-token, så telefonen kan få påminnelsen dagen før. */
  pushToken?: string | null;
};

export type PameldingSvar =
  | { ok: true; pameldingId: string; oppgaver: string[] }
  | {
      ok: false;
      feil: string;
      feltfeil?: Record<string, string>;
      /**
       * Satt når en av oppgavene ble tatt av noen andre mens man valgte.
       * Appen henter da lista på nytt og lar en velge igjen.
       */
      oppgaverEndret?: boolean;
    };

export type AvmeldingSvar = { ok: true } | { ok: false; feil: string };

/* ── Admin i appen ───────────────────────────────────────────────────── */

/** Et svar fra en frivillig, slik admin ser det: med nummeret, om hun har gitt det. */
export type AdminSvarmelding = Svarmelding & { telefon: string | null };

/** Alt admin i appen ser om ett arrangement. */
export type AdminArrangement = {
  arrangement: ArrangementMedAntall;
  /** Nummeret til den ansvarlige. Ligger ikke på arrangementet, som er åpent. */
  ansvarlig_telefon: string | null;
  /** De påmeldte, med kontaktopplysninger og oppgavene de har tatt. */
  pameldte: PameldingMedOppgaver[];
  beskjeder: Beskjed[];
  svar: AdminSvarmelding[];
  /** Hvor mange av de påmeldte som har appen med varsler på. */
  telefoner: number;
  /** Oppgavene, med hvor mange plasser som er ledige. */
  oppgaver: OppgaveValg[];
  /**
   * Serien arrangementet hører til: hvor mange det er igjen i den, dette
   * medregnet, og om noen av dem ligger framover. null når det står alene.
   */
  serie: { antall: number; harKommende: boolean } | null;
};

/**
 * Skjemaet for et arrangement, slik det sendes til serveren — likt fra
 * nettsiden og appen. Tomme tekstfelt er tom tekst. Tidene er
 * «2026-09-16T14:00» i norsk tid; det er serveren som regner dem om.
 */
export type ArrangementSkjemaInn = {
  tittel: string;
  ingress: string;
  beskrivelse: string;
  starter: string;
  slutter: string;
  pamelding_stenger: string;
  sted: string;
  trengs: number | null;
  krev_telefon: boolean;
  krev_epost: boolean;
  ansvarlig_navn: string;
  ansvarlig_epost: string;
  /** Mangler feltet — en eldre versjon av appen — står nummeret urørt. */
  ansvarlig_telefon?: string;
  publisert: boolean;
  gruppe_ider: string[];
  /** Bildet som data-URL. null fjerner det, og mangler feltet, står det urørt. */
  bilde?: string | null;
  /** Bare for nye arrangementer. */
  oppgaver?: { tittel: string; beskrivelse: string; plasser: number }[];
  /** Bare for nye arrangementer. `til` er «2026-12-24», og er med. */
  gjenta?: { hverUker: number; til: string } | null;
};

/** Det som fylles ut som ansvarlig når en administrator lager noe nytt. */
export type Adminprofil = { navn: string; epost: string; telefon: string };

/** Hvordan en administrator får vite at noen har skrevet til henne. */
export type Adminvarsling = {
  /** Bare varsel i appen, ingen e-post. */
  kun_app: boolean;
  /** Om en telefon med varsler på er logget inn. Uten den kommer e-posten likevel. */
  har_telefon: boolean;
};

/** Den ene gruppa eldre versjoner av appen får se — se `gruppe_id` over. */
export function enesteGruppe(gruppeIder: string[]): string | null {
  return gruppeIder.length === 1 ? gruppeIder[0] : null;
}

/** Hvor mange plasser én oppgave kan ha. */
export const MAKS_PLASSER = 50;

/** Hvor mange dager bakover admin i appen viser arrangementer. */
export const ADMIN_DAGER_BAKOVER = 7;
