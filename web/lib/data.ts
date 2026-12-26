import "server-only";
import { randomUUID } from "node:crypto";
import { harDatabase, hentDb } from "./db";
import { demolager } from "./demo";
import { ARRANGEMENT_DAGER, enesteGruppe, VARSEL_DAGER, varseletUtloper } from "@skjold/delt";
import type {
  Arrangement,
  ArrangementMedAntall,
  Beskjed,
  Svarmelding,
  Frivillig,
  Gruppe,
  MottattVarsel,
  Oppgave,
  OppgaveValg,
  Pamelding,
  PameldingMedOppgaver,
} from "@skjold/delt";

export { harDatabase };

/* ── Rå rader fra SQLite ─────────────────────────────────────────────── */
// SQLite har ingen boolean-type — sant/usant kommer tilbake som 0/1,
// og må gjøres om ved grensen mot resten av appen.

type ArrangementRad = Omit<
  Arrangement,
  "krev_telefon" | "krev_epost" | "publisert" | "gruppe_ider"
> & {
  krev_telefon: number;
  krev_epost: number;
  publisert: number;
  nyhetsvarsel_sendt: string | null;
  endret: string;
};

type Tall = {
  antallFrivillige: number;
  oppgaverTotalt: number;
  oppgaverLedige: number;
  /** I samme rekkefølge som i lista over grupper. */
  grupper: Gruppe[];
};

function fraArrangementRad(rad: ArrangementRad, tall: Tall): ArrangementMedAntall {
  return {
    id: rad.id,
    slug: rad.slug,
    tittel: rad.tittel,
    ingress: rad.ingress,
    beskrivelse: rad.beskrivelse,
    starter: rad.starter,
    slutter: rad.slutter,
    sted: rad.sted,
    trengs: rad.trengs,
    pamelding_stenger: rad.pamelding_stenger,
    krev_telefon: Boolean(rad.krev_telefon),
    krev_epost: Boolean(rad.krev_epost),
    ansvarlig_navn: rad.ansvarlig_navn,
    ansvarlig_epost: rad.ansvarlig_epost,
    publisert: Boolean(rad.publisert),
    bilde_generert: rad.bilde_generert,
    serie_id: rad.serie_id,
    ...gruppefelt(tall.grupper),
    opprettet: rad.opprettet,
    antall_frivillige: tall.antallFrivillige,
    oppgaver_totalt: tall.oppgaverTotalt,
    oppgaver_ledige: tall.oppgaverLedige,
  };
}

/** Gruppene slik de står på et arrangement, også feltene til eldre apper. */
function gruppefelt(grupper: Gruppe[]) {
  const ider = grupper.map((g) => g.id);
  return {
    gruppe_ider: ider,
    gruppe_id: enesteGruppe(ider),
    gruppe_navn: grupper.map((g) => g.navn).join(", ") || null,
  };
}

/** Antall frivillige og oppgaveplasser per arrangement, i to spørringer. */
function tellPerArrangement(ider: string[]) {
  const frivillige = new Map<string, number>();
  const oppgaver = new Map<string, { totalt: number; ledige: number }>();
  if (ider.length === 0) return { frivillige, oppgaver };

  const plassholdere = ider.map(() => "?").join(",");
  const db = hentDb();
  const rader = db
    .prepare(
      `select arrangement_id, count(*) as antall
         from pameldinger
        where avmeldt is null
          and arrangement_id in (${plassholdere})
        group by arrangement_id`,
    )
    .all(...ider) as { arrangement_id: string; antall: number }[];
  for (const r of rader) frivillige.set(r.arrangement_id, r.antall);

  const oppgaverader = db
    .prepare(
      `select arrangement_id, count(*) as totalt,
              sum(case when pamelding_id is null then 1 else 0 end) as ledige
         from oppgaver
        where arrangement_id in (${plassholdere})
        group by arrangement_id`,
    )
    .all(...ider) as { arrangement_id: string; totalt: number; ledige: number }[];
  for (const r of oppgaverader)
    oppgaver.set(r.arrangement_id, { totalt: r.totalt, ledige: r.ledige ?? 0 });

  return { frivillige, oppgaver };
}

function medAntall(rader: ArrangementRad[]): ArrangementMedAntall[] {
  const { frivillige, oppgaver } = tellPerArrangement(rader.map((r) => r.id));
  const grupper = grupperPerArrangement(rader.map((r) => r.id));
  return rader.map((r) =>
    fraArrangementRad(r, {
      antallFrivillige: frivillige.get(r.id) ?? 0,
      oppgaverTotalt: oppgaver.get(r.id)?.totalt ?? 0,
      oppgaverLedige: oppgaver.get(r.id)?.ledige ?? 0,
      grupper: grupper.get(r.id) ?? [],
    }),
  );
}

function grupperPerArrangement(ider: string[]): Map<string, Gruppe[]> {
  const kart = new Map<string, Gruppe[]>();
  if (ider.length === 0) return kart;
  const rader = hentDb()
    .prepare(
      `select ag.arrangement_id, g.id, g.navn
         from arrangement_grupper ag
         join grupper g on g.id = ag.gruppe_id
        where ag.arrangement_id in (${ider.map(() => "?").join(",")})
        order by g.rekkefolge asc, g.navn asc`,
    )
    .all(...ider) as { arrangement_id: string; id: string; navn: string }[];
  for (const r of rader)
    kart.set(r.arrangement_id, [
      ...(kart.get(r.arrangement_id) ?? []),
      { id: r.id, navn: r.navn },
    ]);
  return kart;
}

/** Demoutgaven av medAntall: samme tall, regnet ut fra lageret i minnet. */
function demoMedAntall(a: Arrangement): ArrangementMedAntall {
  const lager = demolager();
  const oppgaver = lager.oppgaver.filter((o) => o.arrangement_id === a.id);
  return {
    ...a,
    antall_frivillige: tellDemo(lager.pameldinger, a.id),
    ...gruppefelt(lager.grupper.filter((g) => a.gruppe_ider.includes(g.id))),
    oppgaver_totalt: oppgaver.length,
    oppgaver_ledige: oppgaver.filter((o) => !o.pamelding_id).length,
  };
}

/* ── Lesing ──────────────────────────────────────────────────────────── */

export async function hentKommende(): Promise<ArrangementMedAntall[]> {
  const grense = new Date(Date.now() - 3 * 3600_000).toISOString();

  if (!harDatabase()) {
    return demolager()
      .arrangementer.filter((a) => a.publisert && a.starter >= grense)
      .sort((a, b) => a.starter.localeCompare(b.starter))
      .map(demoMedAntall);
  }

  const rader = hentDb()
    .prepare(`select * from arrangementer where publisert = 1 and starter >= ? order by starter asc`)
    .all(grense) as ArrangementRad[];
  return medAntall(rader);
}

export async function hentAlle(): Promise<ArrangementMedAntall[]> {
  if (!harDatabase()) {
    return [...demolager().arrangementer]
      .sort((a, b) => b.starter.localeCompare(a.starter))
      .map(demoMedAntall);
  }

  const rader = hentDb()
    .prepare(`select * from arrangementer order by starter desc`)
    .all() as ArrangementRad[];
  return medAntall(rader);
}

export async function hentArrangement(slug: string): Promise<ArrangementMedAntall | null> {
  if (!harDatabase()) {
    const a = demolager().arrangementer.find((x) => x.slug === slug);
    return a ? demoMedAntall(a) : null;
  }

  const rad = hentDb().prepare(`select * from arrangementer where slug = ?`).get(slug) as
    | ArrangementRad
    | undefined;
  if (!rad) return null;
  return medAntall([rad])[0];
}

export async function hentArrangementMedId(id: string): Promise<ArrangementMedAntall | null> {
  if (!harDatabase()) {
    const a = demolager().arrangementer.find((x) => x.id === id);
    return a ? demoMedAntall(a) : null;
  }

  const rad = hentDb().prepare(`select * from arrangementer where id = ?`).get(id) as
    | ArrangementRad
    | undefined;
  if (!rad) return null;
  return medAntall([rad])[0];
}

/** Alt om dem som har meldt seg — til admin. Kontaktopplysninger og alt. */
export async function hentPameldinger(arrangementId: string): Promise<PameldingMedOppgaver[]> {
  const oppgaver = await hentOppgaver(arrangementId);
  const perPamelding = new Map<string, string[]>();
  for (const o of oppgaver) {
    if (!o.pamelding_id) continue;
    perPamelding.set(o.pamelding_id, [...(perPamelding.get(o.pamelding_id) ?? []), o.tittel]);
  }

  if (!harDatabase()) {
    return demolager()
      .pameldinger.filter((p) => p.arrangement_id === arrangementId && !p.avmeldt)
      .sort((a, b) => a.opprettet.localeCompare(b.opprettet))
      .map((p) => ({ ...p, oppgaver: perPamelding.get(p.id) ?? [] }));
  }

  const rader = hentDb()
    .prepare(
      `select * from pameldinger
        where arrangement_id = ? and avmeldt is null
        order by opprettet asc`,
    )
    .all(arrangementId) as (Omit<Pamelding, "del_nummer"> & { del_nummer: number })[];
  return rader.map((r) => ({
    ...r,
    del_nummer: Boolean(r.del_nummer),
    oppgaver: perPamelding.get(r.id) ?? [],
  }));
}

/**
 * Lista alle ser: navn og hva hver enkelt bidrar med. Poenget er at man
 * skal kunne se om noen alt har tatt kakebaksten før man melder seg — og
 * at det ikke skal føles tomt å være den første.
 *
 * Numrene følger bare med når `medNumre` er sant, og da bare for dem som
 * selv har krysset av for å dele. `medNumre` settes av den som spør, og
 * skal bare være sann når hun står på lista selv — se `staarPaaLista`.
 *
 * E-postadresser er aldri med. De brukes til utsending fra admin.
 */
export async function hentFrivillige(
  arrangementId: string,
  { medNumre = false }: { medNumre?: boolean } = {},
): Promise<Frivillig[]> {
  const pameldinger = await hentPameldinger(arrangementId);
  return pameldinger.map((p) => ({
    navn: p.navn,
    bidrag: p.bidrag,
    oppgaver: p.oppgaver,
    telefon: medNumre && p.del_nummer ? p.telefon : null,
  }));
}

/**
 * Om en påmeldings-id hører til en som faktisk står på lista til dette
 * arrangementet. Telefonen kjenner sin egen id, og det er den eneste
 * «nøkkelen» som finnes i en app helt uten innlogging — den viser at man
 * har sagt ja til nettopp denne oppgaven.
 */
export async function staarPaaLista(arrangementId: string, pameldingId: string) {
  if (!pameldingId) return false;

  if (!harDatabase()) {
    return demolager().pameldinger.some(
      (p) => p.id === pameldingId && p.arrangement_id === arrangementId && !p.avmeldt,
    );
  }

  const rad = hentDb()
    .prepare(
      `select 1 from pameldinger
        where id = ? and arrangement_id = ? and avmeldt is null
        limit 1`,
    )
    .get(pameldingId, arrangementId);
  return Boolean(rad);
}

/** Påmeldingen slik den ligger i basen — med enheten, som aldri forlater serveren. */
export type PameldingRad = Pamelding & { enhet_id: string | null };

/** Én påmelding, uansett om den er avmeldt eller ikke — brukes til avmelding. */
export async function hentPameldingMedId(id: string): Promise<PameldingRad | null> {
  if (!harDatabase()) {
    const p = demolager().pameldinger.find((x) => x.id === id);
    return p ? { ...p, enhet_id: null } : null;
  }

  return (
    (hentDb().prepare(`select * from pameldinger where id = ?`).get(id) as
      | PameldingRad
      | undefined) ?? null
  );
}

/** Om denne telefonen alt står på lista — så ingen havner der to ganger. */
export async function harMeldtSeg(arrangementId: string, enhetId: string): Promise<boolean> {
  if (!harDatabase()) return false;
  const rad = hentDb()
    .prepare(
      `select 1 from pameldinger
        where arrangement_id = ? and enhet_id = ? and avmeldt is null
        limit 1`,
    )
    .get(arrangementId, enhetId);
  return Boolean(rad);
}

/* ── Skriving ────────────────────────────────────────────────────────── */

export type NyPamelding = {
  arrangementId: string;
  enhetId?: string | null;
  navn: string;
  telefon: string | null;
  epost: string | null;
  bidrag: string | null;
  delNummer: boolean;
  /** Oppgaveplassene hun vil ta, som id-er fra OppgaveValg. */
  oppgaver: string[];
};

/** Kastes når en oppgave ble tatt av noen andre før påmeldingen kom fram. */
export class OppgaveTattFeil extends Error {
  constructor(public tittel: string) {
    super(`Oppgaven «${tittel}» er allerede tatt.`);
    this.name = "OppgaveTattFeil";
  }
}

/** Nøkkelen som gjør at like oppgaveplasser regnes som én oppgave. */
function oppgavenokkel(o: { tittel: string; beskrivelse: string | null }) {
  return `${o.tittel}\u0000${o.beskrivelse ?? ""}`;
}

/**
 * Lagrer påmeldingen og tar oppgaveplassene i samme slengen. Er en av
 * oppgavene blitt tatt av noen andre i mellomtiden, lagres ingenting, og
 * det kastes en OppgaveTattFeil — så ingen står på lista med en oppgave
 * de trodde de hadde.
 *
 * Plassen som ble sendt inn er bare et forslag: er akkurat den tatt, men
 * det finnes en annen ledig plass med samme oppgave, tar vi den. To som
 * velger «Bake kake» samtidig får dermed hver sin kake, så lenge det er
 * to plasser.
 *
 * SQLite kjører én skrivetransaksjon om gangen, og better-sqlite3 er
 * synkron, så det finnes ikke noe vindu der to kan få den samme plassen.
 */
export async function opprettPamelding(
  input: NyPamelding,
): Promise<{ id: string; oppgaver: string[] }> {
  const na = new Date().toISOString();

  if (!harDatabase()) {
    const lager = demolager();
    const valgt = velgPlasserDemo(input.arrangementId, input.oppgaver);
    const id = `p${lager.pameldinger.length}-${Date.now()}`;
    lager.pameldinger.push({
      id,
      arrangement_id: input.arrangementId,
      navn: input.navn,
      telefon: input.telefon,
      epost: input.epost,
      bidrag: input.bidrag,
      del_nummer: input.delNummer,
      avmeldt: null,
      opprettet: na,
    });
    for (const o of valgt) o.pamelding_id = id;
    return { id, oppgaver: valgt.map((o) => o.tittel) };
  }

  const db = hentDb();
  const id = randomUUID();

  const finnRad = db.prepare(
    `select id, tittel, beskrivelse from oppgaver where id = ? and arrangement_id = ?`,
  );
  const finnLedig = db.prepare(
    `select id from oppgaver
      where arrangement_id = ? and tittel = ? and coalesce(beskrivelse, '') = ?
        and pamelding_id is null
      order by (id = ?) desc, rekkefolge asc
      limit 1`,
  );
  const ta = db.prepare(
    `update oppgaver set pamelding_id = ? where id = ? and pamelding_id is null`,
  );

  const lagre = db.transaction(() => {
    db.prepare(
      `insert into pameldinger
         (id, arrangement_id, enhet_id, navn, telefon, epost, bidrag, del_nummer, opprettet)
       values (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    ).run(
      id,
      input.arrangementId,
      input.enhetId ?? null,
      input.navn,
      input.telefon,
      input.epost,
      input.bidrag,
      input.delNummer ? 1 : 0,
      na,
    );

    const titler: string[] = [];
    const sett = new Set<string>();
    for (const oppgaveId of input.oppgaver) {
      const rad = finnRad.get(oppgaveId, input.arrangementId) as
        | { id: string; tittel: string; beskrivelse: string | null }
        | undefined;
      if (!rad) throw new OppgaveTattFeil("en oppgave som ikke finnes lenger");
      // Én plass per oppgave per person, selv om appen skulle sende to.
      const nokkel = oppgavenokkel(rad);
      if (sett.has(nokkel)) continue;
      sett.add(nokkel);

      const ledig = finnLedig.get(
        input.arrangementId,
        rad.tittel,
        rad.beskrivelse ?? "",
        rad.id,
      ) as { id: string } | undefined;
      if (!ledig || ta.run(id, ledig.id).changes !== 1) throw new OppgaveTattFeil(rad.tittel);
      titler.push(rad.tittel);
    }
    return titler;
  });

  return { id, oppgaver: lagre() };
}

function velgPlasserDemo(arrangementId: string, ider: string[]) {
  const alle = demolager().oppgaver.filter((o) => o.arrangement_id === arrangementId);
  const valgt: typeof alle = [];
  const sett = new Set<string>();
  for (const oppgaveId of ider) {
    const rad = alle.find((o) => o.id === oppgaveId);
    if (!rad) throw new OppgaveTattFeil("en oppgave som ikke finnes lenger");
    const nokkel = oppgavenokkel(rad);
    if (sett.has(nokkel)) continue;
    sett.add(nokkel);
    const ledig =
      (!rad.pamelding_id && rad) ||
      alle.find((o) => !o.pamelding_id && oppgavenokkel(o) === nokkel && !valgt.includes(o));
    if (!ledig) throw new OppgaveTattFeil(rad.tittel);
    valgt.push(ledig);
  }
  return valgt;
}

export async function slettPamelding(id: string) {
  if (!harDatabase()) {
    const lager = demolager();
    lager.pameldinger = lager.pameldinger.filter((p) => p.id !== id);
    return;
  }
  hentDb().prepare(`delete from pameldinger where id = ?`).run(id);
}

/**
 * Melder av uten å slette. Den ansvarlige skal fortsatt kunne se hvem som
 * hadde sagt ja, selv om plassen er ledig igjen.
 */
/**
 * Gir `true` bare til den ene forespørselen som faktisk meldte av. To
 * samtidige avbud for samme påmelding skal ikke gi to varsler.
 */
export async function avmeldPamelding(id: string): Promise<boolean> {
  const na = new Date().toISOString();
  if (!harDatabase()) {
    const lager = demolager();
    const pamelding = lager.pameldinger.find((p) => p.id === id);
    if (!pamelding || pamelding.avmeldt) return false;
    pamelding.avmeldt = na;
    for (const o of lager.oppgaver) if (o.pamelding_id === id) o.pamelding_id = null;
    return true;
  }
  // Oppgavene hennes blir ledige igjen i samme transaksjon, så en avløser
  // kan ta dem med én gang varselet om avbudet kommer.
  const db = hentDb();
  return db.transaction(() => {
    const svar = db
      .prepare(`update pameldinger set avmeldt = ? where id = ? and avmeldt is null`)
      .run(na, id);
    if (svar.changes !== 1) return false;
    db.prepare(`update oppgaver set pamelding_id = null where pamelding_id = ?`).run(id);
    return true;
  })();
}

/** Høyst ett avbudsvarsel per arrangement innenfor dette tidsrommet. */
const AVBUDSVARSEL_PAUSE_MS = 30 * 60 * 1000;
const avbudVarsletDemo = new Map<string, number>();

/**
 * Tar plassen for et avbudsvarsel, eller gir `false` hvis det alt har gått
 * ut ett for arrangementet den siste halvtimen.
 *
 * Uten denne kunne hvem som helst melde seg på og av igjen i en løkke og
 * sende «En frivillig har meldt avbud» til alle med appen hver gang. Ett
 * varsel er nok til å si at det er blitt en ledig plass; flere avbud like
 * etter hverandre gjør bare tallet i det større.
 *
 * Oppdateringen er betinget i én setning, så to samtidige avbud ikke
 * begge kan vinne.
 */
export async function reserverAvbudsvarsel(arrangementId: string): Promise<boolean> {
  const na = Date.now();
  const grense = new Date(na - AVBUDSVARSEL_PAUSE_MS).toISOString();
  if (!harDatabase()) {
    const sist = avbudVarsletDemo.get(arrangementId);
    if (sist !== undefined && sist > na - AVBUDSVARSEL_PAUSE_MS) return false;
    avbudVarsletDemo.set(arrangementId, na);
    return true;
  }
  const svar = hentDb()
    .prepare(
      `update arrangementer set avbud_varslet = ?
        where id = ? and (avbud_varslet is null or avbud_varslet < ?)`,
    )
    .run(new Date(na).toISOString(), arrangementId, grense);
  return svar.changes === 1;
}

export type ArrangementInput = Omit<
  Arrangement,
  "id" | "opprettet" | "bilde_generert" | "serie_id"
> & {
  /** undefined = ikke rør nummeret. */
  ansvarlig_telefon?: string | null;
};

/** Numrene i demomodus. Holdes utenfor arrangementet, som er åpent for alle. */
const demoTelefoner = new Map<string, string | null>();

/**
 * Telefonnummeret til den ansvarlige. Ligger med vilje ikke på
 * `Arrangement`: det sendes til hvem som helst, også til nettleseren, og
 * numre skal bare vises for admin og dem som selv står på lista.
 */
export async function hentAnsvarligTelefon(arrangementId: string): Promise<string | null> {
  if (!harDatabase()) return demoTelefoner.get(arrangementId) ?? null;
  const rad = hentDb()
    .prepare(`select ansvarlig_telefon from arrangementer where id = ?`)
    .get(arrangementId) as { ansvarlig_telefon: string | null } | undefined;
  return rad?.ansvarlig_telefon ?? null;
}

/** undefined = ikke rør bildet, null = fjern det, ellers sett dette bildet. */
export type BildeEndring = { data: Buffer; mimeType: string } | null | undefined;

export async function lagreArrangement(
  id: string | null,
  { ansvarlig_telefon, ...input }: ArrangementInput,
  bildeEndring?: BildeEndring,
  serieId?: string | null,
) {
  if (!harDatabase()) {
    const lager = demolager();
    if (id) {
      const i = lager.arrangementer.findIndex((a) => a.id === id);
      if (i >= 0) lager.arrangementer[i] = { ...lager.arrangementer[i], ...input };
      if (ansvarlig_telefon !== undefined) demoTelefoner.set(id, ansvarlig_telefon);
      return id;
    }
    const nyId = `d${Date.now()}`;
    lager.arrangementer.push({
      ...input,
      bilde_generert: bildeEndring ? new Date().toISOString() : null,
      serie_id: serieId ?? null,
      id: nyId,
      opprettet: new Date().toISOString(),
    });
    demoTelefoner.set(nyId, ansvarlig_telefon ?? null);
    return nyId;
  }

  const db = hentDb();
  const na = new Date().toISOString();
  const verdier = {
    slug: input.slug,
    tittel: input.tittel,
    ingress: input.ingress,
    beskrivelse: input.beskrivelse,
    starter: input.starter,
    slutter: input.slutter,
    sted: input.sted,
    trengs: input.trengs,
    pamelding_stenger: input.pamelding_stenger,
    krev_telefon: input.krev_telefon ? 1 : 0,
    krev_epost: input.krev_epost ? 1 : 0,
    ansvarlig_navn: input.ansvarlig_navn,
    ansvarlig_epost: input.ansvarlig_epost,
    publisert: input.publisert ? 1 : 0,
    gruppe_id: input.gruppe_ider[0] ?? null,
  };

  // Bildet er tungt, og de aller fleste lagringer rører det ikke i det
  // hele tatt — derfor egen håndtering i stedet for å alltid skrive over.
  const bildeFelt =
    bildeEndring === undefined
      ? null
      : bildeEndring === null
        ? { bilde: null, bilde_type: null, bilde_generert: null }
        : { bilde: bildeEndring.data, bilde_type: bildeEndring.mimeType, bilde_generert: na };

  const settGrupper = (arrangementId: string) => {
    db.prepare(`delete from arrangement_grupper where arrangement_id = ?`).run(arrangementId);
    const leggInn = db.prepare(
      `insert into arrangement_grupper (arrangement_id, gruppe_id) values (?, ?)`,
    );
    for (const g of input.gruppe_ider) leggInn.run(arrangementId, g);
  };

  const settTelefon = (arrangementId: string) => {
    if (ansvarlig_telefon === undefined) return;
    db.prepare(`update arrangementer set ansvarlig_telefon = ? where id = ?`).run(
      ansvarlig_telefon,
      arrangementId,
    );
  };

  // Samlet, så et arrangement aldri blir stående uten gruppene sine — da
  // ville varselet gått til alle.
  return db.transaction(() => {
    if (id) {
      db.prepare(
        `update arrangementer set
           slug = @slug, tittel = @tittel, ingress = @ingress, beskrivelse = @beskrivelse,
           starter = @starter, slutter = @slutter, sted = @sted, trengs = @trengs,
           pamelding_stenger = @pamelding_stenger,
           krev_telefon = @krev_telefon, krev_epost = @krev_epost,
           ansvarlig_navn = @ansvarlig_navn, ansvarlig_epost = @ansvarlig_epost,
           publisert = @publisert, gruppe_id = @gruppe_id, endret = @endret
         where id = @id`,
      ).run({ ...verdier, endret: na, id });

      if (bildeFelt) {
        db.prepare(
          `update arrangementer set bilde = @bilde, bilde_type = @bilde_type, bilde_generert = @bilde_generert
           where id = @id`,
        ).run({ ...bildeFelt, id });
      }
      settGrupper(id);
      settTelefon(id);
      return id;
    }

    const nyId = randomUUID();
    db.prepare(
      `insert into arrangementer
         (id, slug, tittel, ingress, beskrivelse, starter, slutter, sted, trengs,
          pamelding_stenger, krev_telefon, krev_epost,
          ansvarlig_navn, ansvarlig_epost, publisert, gruppe_id,
          bilde, bilde_type, bilde_generert, serie_id, opprettet, endret)
       values
         (@id, @slug, @tittel, @ingress, @beskrivelse, @starter, @slutter, @sted, @trengs,
          @pamelding_stenger, @krev_telefon, @krev_epost,
          @ansvarlig_navn, @ansvarlig_epost, @publisert, @gruppe_id,
          @bilde, @bilde_type, @bilde_generert, @serie_id, @opprettet, @endret)`,
    ).run({
      ...verdier,
      ...(bildeFelt ?? { bilde: null, bilde_type: null, bilde_generert: null }),
      serie_id: serieId ?? null,
      id: nyId,
      opprettet: na,
      endret: na,
    });
    settGrupper(nyId);
    settTelefon(nyId);
    return nyId;
  })();
}

/** De andre forekomstene i samme serie, til navigering fra én forekomst. */
export async function hentArrangementerISerie(
  serieId: string,
  unntattId?: string,
): Promise<{ id: string; tittel: string; starter: string }[]> {
  if (!harDatabase()) {
    return demolager()
      .arrangementer.filter((a) => a.serie_id === serieId && a.id !== unntattId)
      .sort((a, b) => a.starter.localeCompare(b.starter))
      .map((a) => ({ id: a.id, tittel: a.tittel, starter: a.starter }));
  }
  return hentDb()
    .prepare(
      `select id, tittel, starter from arrangementer
        where serie_id = ? and id != ?
        order by starter asc`,
    )
    .all(serieId, unntattId ?? "") as { id: string; tittel: string; starter: string }[];
}

/**
 * Hvem som har sagt ja til noe i serien, og til hva. Én rad per påmelding,
 * så den som står på flere datoer, kommer med flere ganger.
 */
export async function hentPameldteISerie(
  serieId: string,
): Promise<{ expo_token: string; tittel: string; starter: string }[]> {
  if (!harDatabase()) return [];
  return hentDb()
    .prepare(
      `select e.expo_token, a.tittel, a.starter
         from pameldinger p
         join enheter e on e.id = p.enhet_id
         join arrangementer a on a.id = p.arrangement_id
        where a.serie_id = ? and p.avmeldt is null
        order by a.starter asc`,
    )
    .all(serieId) as { expo_token: string; tittel: string; starter: string }[];
}

/** Sletter alle forekomstene i en serie, inkludert påmeldingene deres. */
export async function slettSerie(serieId: string) {
  if (!harDatabase()) {
    const lager = demolager();
    const ider = new Set(
      lager.arrangementer.filter((a) => a.serie_id === serieId).map((a) => a.id),
    );
    lager.arrangementer = lager.arrangementer.filter((a) => a.serie_id !== serieId);
    lager.pameldinger = lager.pameldinger.filter((p) => !ider.has(p.arrangement_id));
    lager.oppgaver = lager.oppgaver.filter((o) => !ider.has(o.arrangement_id));
    return;
  }
  hentDb().prepare(`delete from arrangementer where serie_id = ?`).run(serieId);
}

/** Bildebytene til et arrangement, til /api/offentlig/bilde/{id}. */
export async function hentBilde(id: string): Promise<GenerertBildeRad | null> {
  if (!harDatabase()) return null;
  const rad = hentDb()
    .prepare(`select bilde, bilde_type from arrangementer where id = ?`)
    .get(id) as { bilde: Buffer | null; bilde_type: string | null } | undefined;
  if (!rad?.bilde || !rad.bilde_type) return null;
  return { data: rad.bilde, mimeType: rad.bilde_type };
}

type GenerertBildeRad = { data: Buffer; mimeType: string };

export async function slettArrangement(id: string) {
  if (!harDatabase()) {
    const lager = demolager();
    lager.arrangementer = lager.arrangementer.filter((a) => a.id !== id);
    lager.pameldinger = lager.pameldinger.filter((p) => p.arrangement_id !== id);
    lager.oppgaver = lager.oppgaver.filter((o) => o.arrangement_id !== id);
    return;
  }
  hentDb().prepare(`delete from arrangementer where id = ?`).run(id);
}

/**
 * Sletter arrangementer som var ferdige for mer enn 30 dager siden, kladder
 * også. Påmeldinger, oppgaver, beskjeder og svar går med i dragsuget. Ingen
 * får varsel, for det er lenge over. Kjøres av timesjobben.
 */
export async function slettGamleArrangementer(): Promise<number> {
  if (!harDatabase()) return 0;
  const grense = new Date(Date.now() - ARRANGEMENT_DAGER * 86400_000).toISOString();
  return hentDb()
    .prepare(`delete from arrangementer where coalesce(slutter, starter) < ?`)
    .run(grense).changes;
}

/**
 * Nettadressen lages av tittelen, ikke for hånd. Finnes den allerede — to
 * kirkekaffer heter det samme — legger vi på et tall til den er ledig.
 */
export async function finnLedigSlug(basis: string): Promise<string> {
  const brukte = new Set<string>();

  if (!harDatabase()) {
    demolager().arrangementer.forEach((a) => brukte.add(a.slug));
  } else {
    const rader = hentDb()
      .prepare(`select slug from arrangementer where slug like ?`)
      .all(`${basis}%`) as { slug: string }[];
    rader.forEach((r) => brukte.add(r.slug));
  }

  if (!brukte.has(basis)) return basis;
  for (let n = 2; n < 200; n++) {
    if (!brukte.has(`${basis}-${n}`)) return `${basis}-${n}`;
  }
  return `${basis}-${Date.now()}`;
}

/* ── Enheter (telefoner som skal ha varsler) ─────────────────────────── */

/**
 * Lagrer eller oppdaterer en Expo-push-token, og gir tilbake enhetens id.
 *
 * `grupper` er gruppene telefonen vil høre fra. Utelatt betyr «ikke rør
 * det som ligger der» — det er det påmeldingen sender, og det en eldre
 * app uten gruppevalg sender. En tom liste er noe annet: da har man valgt
 * å ikke følge noen grupper, og får bare varsler om det man selv står på.
 */
export async function lagreEnhet(
  token: string,
  plattform: string | null,
  grupper?: string[],
) {
  if (!harDatabase()) return `demo-enhet-${token.slice(-8)}`;

  const na = new Date().toISOString();
  const db = hentDb();
  const rad = db
    .prepare(
      `insert into enheter (id, expo_token, plattform, opprettet, sist_sett)
       values (?, ?, ?, ?, ?)
       on conflict(expo_token) do update set
         sist_sett = excluded.sist_sett,
         plattform = coalesce(excluded.plattform, enheter.plattform)
       returning id`,
    )
    .get(randomUUID(), token, plattform, na, na) as { id: string };

  if (grupper) {
    const kjente = new Set((hentGrupperSync() ?? []).map((g) => g.id));
    const gyldige = [...new Set(grupper)].filter((g) => kjente.has(g));
    db.transaction(() => {
      db.prepare(`delete from enhet_grupper where enhet_id = ?`).run(rad.id);
      const leggTil = db.prepare(
        `insert into enhet_grupper (enhet_id, gruppe_id) values (?, ?)`,
      );
      for (const g of gyldige) leggTil.run(rad.id, g);
      db.prepare(`update enheter set grupper_valgt = ? where id = ?`).run(na, rad.id);
    })();
  }

  return rad.id;
}

/**
 * Glemmer telefoner Expo sier ikke finnes lenger, eller som hører til en
 * annen app. Påmeldingene deres blir stående. Er appen der likevel, melder
 * den seg inn igjen neste gang den åpnes.
 */
export async function slettEnheter(tokens: string[]) {
  if (!harDatabase() || tokens.length === 0) return;
  const db = hentDb();
  const slett = db.prepare(`delete from enheter where expo_token = ?`);
  const glemAdmin = db.prepare(`update admin_okter set expo_token = null where expo_token = ?`);
  db.transaction(() => {
    for (const t of tokens) {
      slett.run(t);
      glemAdmin.run(t);
    }
  })();
}

export type Paaminnelse = {
  pamelding_id: string;
  expo_token: string;
  slug: string;
  tittel: string;
  starter: string;
  sted: string;
};

/**
 * Frivillige til arrangementer som starter om mellom 20 og 28 timer, der
 * telefonen skal ha påminnelse og den ikke er sendt fra før.
 */
export async function hentForfaltePaaminnelser(): Promise<Paaminnelse[]> {
  if (!harDatabase()) return [];

  const na = Date.now();
  const fra = new Date(na + 20 * 3600_000).toISOString();
  const til = new Date(na + 28 * 3600_000).toISOString();

  return hentDb()
    .prepare(
      `select p.id as pamelding_id, e.expo_token, a.slug, a.tittel, a.starter, a.sted
         from pameldinger p
         join enheter e on e.id = p.enhet_id
         join arrangementer a on a.id = p.arrangement_id
        where p.avmeldt is null
          and p.paaminnelse_sendt is null
          and a.publisert = 1
          and a.starter between ? and ?`,
    )
    .all(fra, til) as Paaminnelse[];
}

export async function merkPaaminnelseSendt(pameldingIder: string[]) {
  if (!harDatabase() || pameldingIder.length === 0) return;
  const plassholdere = pameldingIder.map(() => "?").join(",");
  hentDb()
    .prepare(`update pameldinger set paaminnelse_sendt = ? where id in (${plassholdere})`)
    .run(new Date().toISOString(), ...pameldingIder);
}

/** Push-koden til én telefon. */
export async function hentTokenForEnhet(enhetId: string): Promise<string | null> {
  if (!harDatabase()) return null;
  const rad = hentDb().prepare(`select expo_token from enheter where id = ?`).get(enhetId) as
    | { expo_token: string }
    | undefined;
  return rad?.expo_token ?? null;
}

/** Push-tokens til de frivillige på ett arrangement. */
export async function hentTokensFor(arrangementId: string): Promise<string[]> {
  if (!harDatabase()) return [];
  const rader = hentDb()
    .prepare(
      `select distinct e.expo_token
         from pameldinger p
         join enheter e on e.id = p.enhet_id
        where p.arrangement_id = ? and p.avmeldt is null`,
    )
    .all(arrangementId) as { expo_token: string }[];
  return rader.map((r) => r.expo_token);
}

/**
 * Alle telefoner som har appen — mottakerne av «det trengs en frivillig».
 *
 * `unntattEnhetId` holder den som nettopp meldte avbud utenfor, og
 * `unntattArrangementId` holder dem som alt står på lista utenfor: de har
 * allerede sagt ja, og trenger ikke en oppfordring om å gjøre det igjen.
 */
export async function hentAlleTokens(
  {
    unntattEnhetId,
    unntattArrangementId,
    grupper,
  }: {
    unntattEnhetId?: string | null;
    unntattArrangementId?: string | null;
    /**
     * Bare telefoner som følger minst én av disse gruppene. Utelatt eller
     * null = alle telefoner. Telefoner som aldri har valgt grupper — en
     * eldre versjon av appen — er alltid med, så de ikke blir stille.
     */
    grupper?: string[] | null;
  } = {},
): Promise<string[]> {
  if (!harDatabase()) return [];

  const betingelser: string[] = [];
  const verdier: string[] = [];
  if (grupper) {
    if (grupper.length === 0) {
      betingelser.push(`e.grupper_valgt is null`);
    } else {
      betingelser.push(
        `(e.grupper_valgt is null or exists (
           select 1 from enhet_grupper eg
            where eg.enhet_id = e.id and eg.gruppe_id in (${grupper.map(() => "?").join(",")})
         ))`,
      );
      verdier.push(...grupper);
    }
  }
  if (unntattEnhetId) {
    betingelser.push(`e.id != ?`);
    verdier.push(unntattEnhetId);
  }
  if (unntattArrangementId) {
    betingelser.push(
      `not exists (
         select 1 from pameldinger p
          where p.enhet_id = e.id and p.arrangement_id = ? and p.avmeldt is null
       )`,
    );
    verdier.push(unntattArrangementId);
  }

  const rader = hentDb()
    .prepare(
      `select e.expo_token from enheter e
        ${betingelser.length ? `where ${betingelser.join(" and ")}` : ""}`,
    )
    .all(...verdier) as { expo_token: string }[];
  return rader.map((r) => r.expo_token);
}

/* ── Varsel om nye oppgaver ──────────────────────────────────────────── */

/** Husker hvilke som er varslet i demomodus, der databasen ikke finnes. */
const demoVarslet = new Set<string>();

/**
 * Publiserte arrangementer som ennå ikke har utløst et «her trengs det
 * frivillige»-varsel. Serier deler ett varsel, ikke ett per forekomst.
 */
export async function hentUvarsledeArrangementer(): Promise<ArrangementMedAntall[]> {
  const grense = new Date().toISOString();

  if (!harDatabase()) {
    return demolager()
      .arrangementer.filter((a) => a.publisert && a.starter >= grense && !demoVarslet.has(a.id))
      .map(demoMedAntall);
  }

  const rader = hentDb()
    .prepare(
      `select * from arrangementer
        where publisert = 1
          and nyhetsvarsel_sendt is null
          and starter >= ?
        order by starter asc`,
    )
    .all(grense) as ArrangementRad[];
  return medAntall(rader);
}

export async function merkNyhetsvarselSendt(ider: string[]) {
  if (ider.length === 0) return;
  if (!harDatabase()) {
    ider.forEach((id) => demoVarslet.add(id));
    return;
  }
  const plassholdere = ider.map(() => "?").join(",");
  hentDb()
    .prepare(`update arrangementer set nyhetsvarsel_sendt = ? where id in (${plassholdere})`)
    .run(new Date().toISOString(), ...ider);
}

/* ── Hjelpere ────────────────────────────────────────────────────────── */

function tellDemo(pameldinger: Pamelding[], arrangementId: string) {
  return pameldinger.filter((p) => p.arrangement_id === arrangementId && !p.avmeldt).length;
}

/* ── Jobbkjøringer ───────────────────────────────────────────────────── */

/**
 * Kvitteringen fra timesjobben: den skriver hit hver gang den kommer
 * gjennom, og admin leser det for å kunne si fra når det er for lenge
 * siden sist. Uten dette er en cron-jobb som aldri ble satt opp helt
 * usynlig — se merknaden i schema.sql.
 */
export async function merkJobbKjort(navn: string) {
  if (!harDatabase()) return;
  hentDb()
    .prepare(
      `insert into jobbkjoringer (navn, sist_kjort)
       values (?, ?)
       on conflict(navn) do update set sist_kjort = excluded.sist_kjort`,
    )
    .run(navn, new Date().toISOString());
}

/** Når jobben sist kom gjennom, eller null om den aldri har gjort det. */
export async function hentSistKjort(navn: string): Promise<string | null> {
  if (!harDatabase()) return new Date().toISOString();
  const rad = hentDb()
    .prepare(`select sist_kjort from jobbkjoringer where navn = ?`)
    .get(navn) as { sist_kjort: string } | undefined;
  return rad?.sist_kjort ?? null;
}

/* ── Grupper ─────────────────────────────────────────────────────────── */

/** Synkron, fordi den brukes inni andre spørringer. null i demomodus. */
function hentGrupperSync(): Gruppe[] | null {
  if (!harDatabase()) return null;
  return hentDb()
    .prepare(`select id, navn from grupper order by rekkefolge asc, navn asc`)
    .all() as Gruppe[];
}

export async function hentGrupper(): Promise<Gruppe[]> {
  return hentGrupperSync() ?? demolager().grupper;
}

/** Hvor mange telefoner som følger hver gruppe — til varslingssenteret. */
export async function tellEnheterPerGruppe(): Promise<{
  alle: number;
  ikkeValgt: number;
  perGruppe: Record<string, number>;
  /**
   * Telefonene som har valgt, samlet etter hvilken kombinasjon av grupper
   * de følger. Uten dette kan ikke skjemaet si hvor mange som nås når flere
   * grupper er valgt: en telefon som følger to av dem, ville blitt telt to
   * ganger. Telefoner som har valgt bort alt, er ikke med.
   */
  kombinasjoner: { grupper: string[]; antall: number }[];
}> {
  if (!harDatabase()) return { alle: 0, ikkeValgt: 0, perGruppe: {}, kombinasjoner: [] };
  const db = hentDb();
  const { alle, ikkeValgt } = db
    .prepare(
      `select count(*) as alle,
              sum(case when grupper_valgt is null then 1 else 0 end) as ikkeValgt
         from enheter`,
    )
    .get() as { alle: number; ikkeValgt: number | null };
  const rader = db
    .prepare(`select gruppe_id, count(*) as antall from enhet_grupper group by gruppe_id`)
    .all() as { gruppe_id: string; antall: number }[];
  const kombinasjoner = db
    .prepare(
      `select grupper, count(*) as antall
         from (select e.id,
                      (select group_concat(gruppe_id, ',')
                         from (select gruppe_id from enhet_grupper
                                where enhet_id = e.id order by gruppe_id)) as grupper
                 from enheter e
                where e.grupper_valgt is not null)
        where grupper is not null
        group by grupper`,
    )
    .all() as { grupper: string; antall: number }[];
  return {
    alle,
    ikkeValgt: ikkeValgt ?? 0,
    perGruppe: Object.fromEntries(rader.map((r) => [r.gruppe_id, r.antall])),
    kombinasjoner: kombinasjoner.map((k) => ({ grupper: k.grupper.split(","), antall: k.antall })),
  };
}

/* ── Oppgaver ────────────────────────────────────────────────────────── */

type OppgaveRad = Omit<Oppgave, "tatt_av">;

/** Alle oppgaveplassene på et arrangement, med hvem som har tatt dem. */
export async function hentOppgaver(arrangementId: string): Promise<Oppgave[]> {
  if (!harDatabase()) {
    const lager = demolager();
    return lager.oppgaver
      .filter((o) => o.arrangement_id === arrangementId)
      .sort((a, b) => a.rekkefolge - b.rekkefolge)
      .map((o) => ({
        ...o,
        tatt_av: lager.pameldinger.find((p) => p.id === o.pamelding_id)?.navn ?? null,
      }));
  }
  return hentDb()
    .prepare(
      `select o.*, p.navn as tatt_av
         from oppgaver o
         left join pameldinger p on p.id = o.pamelding_id
        where o.arrangement_id = ?
        order by o.rekkefolge asc, o.opprettet asc`,
    )
    .all(arrangementId) as Oppgave[];
}

/**
 * Oppgavene slik de frivillige får velge dem: like plasser slått sammen,
 * i den rekkefølgen den ansvarlige la dem inn.
 */
export async function hentOppgaveValg(arrangementId: string): Promise<OppgaveValg[]> {
  return grupperOppgaver(await hentOppgaver(arrangementId)).map((plasser) => {
    const ledige = plasser.filter((o) => !o.pamelding_id);
    return {
      id: (ledige[0] ?? plasser[0]).id,
      tittel: plasser[0].tittel,
      beskrivelse: plasser[0].beskrivelse,
      plasser: plasser.length,
      ledige: ledige.length,
    };
  });
}

/** Slår like oppgaveplasser sammen, i rekkefølgen den første av dem står. */
export function grupperOppgaver<T extends { tittel: string; beskrivelse: string | null }>(
  oppgaver: T[],
): T[][] {
  const kart = new Map<string, T[]>();
  for (const o of oppgaver) {
    const nokkel = oppgavenokkel(o);
    kart.set(nokkel, [...(kart.get(nokkel) ?? []), o]);
  }
  return [...kart.values()];
}

async function nesteRekkefolge(arrangementId: string): Promise<number> {
  if (!harDatabase()) {
    const alle = demolager().oppgaver.filter((o) => o.arrangement_id === arrangementId);
    return alle.reduce((m, o) => Math.max(m, o.rekkefolge), -1) + 1;
  }
  const rad = hentDb()
    .prepare(`select coalesce(max(rekkefolge), -1) + 1 as neste from oppgaver where arrangement_id = ?`)
    .get(arrangementId) as { neste: number };
  return rad.neste;
}

/**
 * Legger inn en oppgave med så mange plasser som trengs. Brukes både når
 * den ansvarlige legger til én, og når et nytt arrangement (eller en hel
 * serie) opprettes med oppgaver fra skjemaet.
 */
export async function leggTilOppgave(
  arrangementId: string,
  { tittel, beskrivelse, plasser }: { tittel: string; beskrivelse: string | null; plasser: number },
  rekkefolge?: number,
) {
  const na = new Date().toISOString();
  const plass = rekkefolge ?? (await nesteRekkefolge(arrangementId));

  if (!harDatabase()) {
    const lager = demolager();
    for (let i = 0; i < plasser; i++) {
      lager.oppgaver.push({
        id: `o${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
        arrangement_id: arrangementId,
        tittel,
        beskrivelse,
        rekkefolge: plass,
        pamelding_id: null,
      });
    }
    return;
  }

  const db = hentDb();
  const leggInn = db.prepare(
    `insert into oppgaver (id, arrangement_id, tittel, beskrivelse, rekkefolge, opprettet)
     values (?, ?, ?, ?, ?, ?)`,
  );
  db.transaction(() => {
    for (let i = 0; i < plasser; i++)
      leggInn.run(randomUUID(), arrangementId, tittel, beskrivelse, plass, na);
  })();
}

async function hentOppgaveRad(id: string): Promise<OppgaveRad | null> {
  if (!harDatabase()) return demolager().oppgaver.find((o) => o.id === id) ?? null;
  return (
    (hentDb().prepare(`select * from oppgaver where id = ?`).get(id) as OppgaveRad | undefined) ??
    null
  );
}

/** Alle plassene som hører til samme oppgave som denne. */
async function plasserISammeOppgave(id: string): Promise<OppgaveRad[]> {
  const rad = await hentOppgaveRad(id);
  if (!rad) return [];
  const nokkel = oppgavenokkel(rad);
  const alle = await hentOppgaver(rad.arrangement_id);
  return alle.filter((o) => oppgavenokkel(o) === nokkel);
}

/** «Én plass til» — en kopi av oppgaven, ledig. Gir arrangement-id-en. */
export async function kopierOppgave(id: string): Promise<string | null> {
  const rad = await hentOppgaveRad(id);
  if (!rad) return null;
  await leggTilOppgave(
    rad.arrangement_id,
    { tittel: rad.tittel, beskrivelse: rad.beskrivelse, plasser: 1 },
    rad.rekkefolge,
  );
  return rad.arrangement_id;
}

/**
 * Fjerner én ledig plass, eller alle de ledige plassene når `alle` er satt.
 * Plasser noen har tatt røres aldri — den som har sagt ja til å bake kake,
 * skal ikke miste oppgaven sin uten å få vite det. Gir antallet som ble
 * fjernet, og hvor mange som er tatt og ble stående.
 */
export async function fjernLedigePlasser(
  id: string,
  { alle = false }: { alle?: boolean } = {},
): Promise<{ arrangementId: string | null; fjernet: number; tatt: number }> {
  const plasser = await plasserISammeOppgave(id);
  if (plasser.length === 0) return { arrangementId: null, fjernet: 0, tatt: 0 };

  const ledige = plasser.filter((o) => !o.pamelding_id);
  const tatt = plasser.length - ledige.length;
  // Den sist lagt til forsvinner først, så rekkefølgen ellers står fast.
  const fjern = (alle ? ledige : ledige.slice(-1)).map((o) => o.id);

  if (!harDatabase()) {
    const lager = demolager();
    lager.oppgaver = lager.oppgaver.filter((o) => !fjern.includes(o.id));
  } else if (fjern.length > 0) {
    hentDb()
      .prepare(
        `delete from oppgaver where pamelding_id is null and id in (${fjern.map(() => "?").join(",")})`,
      )
      .run(...fjern);
  }
  return { arrangementId: plasser[0].arrangement_id, fjernet: fjern.length, tatt };
}

/** Endrer tittel og beskrivelse på alle plassene i en oppgave. */
export async function endreOppgave(
  id: string,
  { tittel, beskrivelse }: { tittel: string; beskrivelse: string | null },
): Promise<string | null> {
  const plasser = await plasserISammeOppgave(id);
  if (plasser.length === 0) return null;
  const ider = plasser.map((o) => o.id);

  if (!harDatabase()) {
    for (const o of demolager().oppgaver)
      if (ider.includes(o.id)) Object.assign(o, { tittel, beskrivelse });
  } else {
    hentDb()
      .prepare(
        `update oppgaver set tittel = ?, beskrivelse = ? where id in (${ider.map(() => "?").join(",")})`,
      )
      .run(tittel, beskrivelse, ...ider);
  }
  return plasser[0].arrangement_id;
}

/* ── Utsendinger fra varslingssenteret ───────────────────────────────── */

export type Utsending = {
  id: string;
  tittel: string;
  tekst: string;
  mottakere: "alle" | "grupper" | "arrangement";
  mal: string | null;
  beskrivelse: string;
  antall: number;
  sendt_av: string | null;
  opprettet: string;
};

const demoUtsendinger: Utsending[] = [];

export async function lagreUtsending(u: Omit<Utsending, "id" | "opprettet">) {
  const rad: Utsending = { ...u, id: randomUUID(), opprettet: new Date().toISOString() };
  if (!harDatabase()) {
    demoUtsendinger.unshift(rad);
    return;
  }
  hentDb()
    .prepare(
      `insert into utsendinger
         (id, tittel, tekst, mottakere, mal, beskrivelse, antall, sendt_av, opprettet)
       values (@id, @tittel, @tekst, @mottakere, @mal, @beskrivelse, @antall, @sendt_av, @opprettet)`,
    )
    .run(rad);
}

export async function hentUtsendinger(grense = 30): Promise<Utsending[]> {
  if (!harDatabase()) return demoUtsendinger.slice(0, grense);
  return hentDb()
    .prepare(`select * from utsendinger order by opprettet desc limit ?`)
    .all(grense) as Utsending[];
}

/* ── Varslingssenteret i appen ───────────────────────────────────────── */

/** Tidspunktet varsler eldre enn dette slettes fra. */
function varselgrense() {
  return new Date(Date.now() - VARSEL_DAGER * 24 * 60 * 60 * 1000).toISOString();
}

/**
 * Husker et push-varsel og hvilke telefoner det gikk til, så appen kan vise
 * det i varslingssenteret sitt. Én rad per varsel, og én per mottaker.
 */
export async function lagreSendtVarsel(
  varsel: { tittel: string; tekst: string; type: string | null; slug: string | null },
  tokens: string[],
) {
  if (!harDatabase() || tokens.length === 0) return;
  const db = hentDb();
  const id = randomUUID();
  db.transaction(() => {
    db.prepare(
      `insert into varsler (id, tittel, tekst, type, slug, sendt) values (?, ?, ?, ?, ?, ?)`,
    ).run(id, varsel.tittel, varsel.tekst, varsel.type, varsel.slug, new Date().toISOString());
    const leggTil = db.prepare(
      `insert or ignore into varsel_mottakere (varsel_id, expo_token) values (?, ?)`,
    );
    for (const t of tokens) leggTil.run(id, t);
  })();
}

/**
 * Varslene én telefon har, nyeste først.
 *
 * Et varsel om et arrangement blir med til 30 dager etter at arrangementet
 * er ferdig; et varsel uten arrangement til 30 dager etter at det ble
 * sendt. Er arrangementet slettet, vet vi ikke lenger når det var, og da
 * gjelder regelen for varsler uten arrangement.
 */
export async function hentMottatteVarsler(token: string): Promise<MottattVarsel[]> {
  if (!harDatabase()) return [];
  const grense = varselgrense();
  const rader = hentDb()
    .prepare(
      `select v.id, v.tittel, v.tekst, v.type, v.slug, v.sendt,
              a.id as arrangement_id,
              coalesce(a.slutter, a.starter) as arrangement_slutt
         from varsler v
         join varsel_mottakere m on m.varsel_id = v.id
         left join arrangementer a on a.slug = v.slug
        where m.expo_token = ?
          and case when a.id is null then v.sendt >= ?
                   else coalesce(a.slutter, a.starter) >= ? end
        order by v.sendt desc
        limit 200`,
    )
    .all(token, grense, grense) as (MottattVarsel & { arrangement_slutt: string | null })[];
  return rader.map(({ arrangement_slutt, ...v }) => ({
    ...v,
    utloper: varseletUtloper(v.sendt, arrangement_slutt),
  }));
}

/**
 * Sletter varslene som har gått ut, med mottakerne: varsler om et
 * arrangement 30 dager etter at det var, andre 30 dager etter at de ble
 * sendt. Kjøres av timesjobben. Henteren over ser bort fra dem uansett,
 * så et døgn der jobben ikke gikk, viser aldri noe for gammelt.
 */
export async function slettGamleVarsler(): Promise<number> {
  if (!harDatabase()) return 0;
  const grense = varselgrense();
  return hentDb()
    .prepare(
      `delete from varsler
        where id in (
          select v.id
            from varsler v
            left join arrangementer a on a.slug = v.slug
           where case when a.id is null then v.sendt < ?
                      else coalesce(a.slutter, a.starter) < ? end
        )`,
    )
    .run(grense, grense).changes;
}


/* ── Beskjeder fra den ansvarlige, og svarene på dem ─────────────────── */

/** Beskjedene på ett arrangement, eldste først — slik en samtale leses. */
export async function hentBeskjeder(arrangementId: string): Promise<Beskjed[]> {
  if (!harDatabase()) {
    return demolager()
      .beskjeder.filter((b) => b.arrangement_id === arrangementId)
      .map(({ arrangement_id: _, ...b }) => b);
  }
  return hentDb()
    .prepare(
      `select id, tittel, tekst, fra, opprettet
         from beskjeder
        where arrangement_id = ?
        order by opprettet`,
    )
    .all(arrangementId) as Beskjed[];
}

export async function lagreBeskjed(b: {
  arrangementId: string;
  tittel: string | null;
  tekst: string;
  fra: string | null;
}): Promise<Beskjed> {
  const beskjed: Beskjed = {
    id: randomUUID(),
    tittel: b.tittel,
    // Skjemaer i nettleseren sender \r\n; avsnittene deles på \n.
    tekst: b.tekst.replace(/\r\n?/g, "\n"),
    fra: b.fra,
    opprettet: new Date().toISOString(),
  };
  if (!harDatabase()) {
    demolager().beskjeder.push({ ...beskjed, arrangement_id: b.arrangementId });
    return beskjed;
  }
  hentDb()
    .prepare(
      `insert into beskjeder (id, arrangement_id, tittel, tekst, fra, opprettet)
       values (?, ?, ?, ?, ?, ?)`,
    )
    .run(beskjed.id, b.arrangementId, beskjed.tittel, beskjed.tekst, beskjed.fra, beskjed.opprettet);
  return beskjed;
}

export async function slettBeskjed(id: string, arrangementId: string) {
  if (!harDatabase()) {
    const lager = demolager();
    lager.beskjeder = lager.beskjeder.filter((b) => !(b.id === id && b.arrangement_id === arrangementId));
    return;
  }
  hentDb().prepare(`delete from beskjeder where id = ? and arrangement_id = ?`).run(id, arrangementId);
}

/** Alt de frivillige har skrevet tilbake på ett arrangement — det admin ser. */
export async function hentSvar(
  arrangementId: string,
): Promise<(Svarmelding & { telefon: string | null })[]> {
  if (!harDatabase()) {
    const lager = demolager();
    return lager.svar
      .filter((s) => s.arrangement_id === arrangementId)
      .map((s) => ({
        id: s.id,
        navn: s.navn,
        tekst: s.tekst,
        opprettet: s.opprettet,
        telefon: lager.pameldinger.find((p) => p.id === s.pamelding_id)?.telefon ?? null,
      }));
  }
  return hentDb()
    .prepare(
      `select s.id, s.navn, s.tekst, s.opprettet, p.telefon
         from svar s
         left join pameldinger p on p.id = s.pamelding_id
        where s.arrangement_id = ?
        order by s.opprettet`,
    )
    .all(arrangementId) as (Svarmelding & { telefon: string | null })[];
}

/** Det én frivillig selv har skrevet. Ingen andres svar følger med. */
export async function hentMineSvar(pameldingId: string): Promise<Svarmelding[]> {
  if (!harDatabase()) {
    return demolager()
      .svar.filter((s) => s.pamelding_id === pameldingId)
      .map(({ id, navn, tekst, opprettet }) => ({ id, navn, tekst, opprettet }));
  }
  return hentDb()
    .prepare(
      `select id, navn, tekst, opprettet from svar
        where pamelding_id = ?
        order by opprettet`,
    )
    .all(pameldingId) as Svarmelding[];
}

/**
 * Hvor mange svar én påmelding har sendt det siste døgnet. Brukes som en
 * enkel bremse, så en telefon som henger seg opp ikke fyller innboksen til
 * den ansvarlige.
 */
export async function tellSvarSisteDogn(pameldingId: string): Promise<number> {
  const grense = new Date(Date.now() - 86400_000).toISOString();
  if (!harDatabase()) {
    return demolager().svar.filter((s) => s.pamelding_id === pameldingId && s.opprettet >= grense)
      .length;
  }
  const rad = hentDb()
    .prepare(`select count(*) as n from svar where pamelding_id = ? and opprettet >= ?`)
    .get(pameldingId, grense) as { n: number };
  return rad.n;
}

/**
 * Lagrer et svar fra en frivillig. Navnet hentes fra påmeldingen, ikke fra
 * det appen sender — det er den eneste måten å vite hvem det er fra i en
 * app uten innlogging.
 */
export async function lagreSvar(pameldingId: string, tekst: string): Promise<Svarmelding | null> {
  tekst = tekst.replace(/\r\n?/g, "\n");
  const opprettet = new Date().toISOString();
  const id = randomUUID();

  if (!harDatabase()) {
    const lager = demolager();
    const p = lager.pameldinger.find((x) => x.id === pameldingId && !x.avmeldt);
    if (!p) return null;
    const svar = { id, navn: p.navn, tekst, opprettet };
    lager.svar.push({ ...svar, arrangement_id: p.arrangement_id, pamelding_id: p.id });
    return svar;
  }

  const db = hentDb();
  const p = db
    .prepare(`select arrangement_id, navn from pameldinger where id = ? and avmeldt is null`)
    .get(pameldingId) as { arrangement_id: string; navn: string } | undefined;
  if (!p) return null;

  db.prepare(
    `insert into svar (id, arrangement_id, pamelding_id, navn, tekst, opprettet)
     values (?, ?, ?, ?, ?, ?)`,
  ).run(id, p.arrangement_id, pameldingId, p.navn, tekst, opprettet);
  return { id, navn: p.navn, tekst, opprettet };
}

export type UvarsledeSvar = {
  arrangement: ArrangementMedAntall;
  svar: (Svarmelding & { telefon: string | null })[];
};

/** Svar den ansvarlige ennå ikke har fått på e-post, samlet per arrangement. */
export async function hentUvarsledeSvar(): Promise<UvarsledeSvar[]> {
  if (!harDatabase()) return [];
  const rader = hentDb()
    .prepare(
      `select s.id, s.arrangement_id, s.navn, s.tekst, s.opprettet, p.telefon
         from svar s
         left join pameldinger p on p.id = s.pamelding_id
        where s.varslet is null
        order by s.opprettet`,
    )
    .all() as (Svarmelding & { arrangement_id: string; telefon: string | null })[];

  const perArrangement = new Map<string, UvarsledeSvar["svar"]>();
  for (const { arrangement_id, ...s } of rader) {
    perArrangement.set(arrangement_id, [...(perArrangement.get(arrangement_id) ?? []), s]);
  }

  const ut: UvarsledeSvar[] = [];
  for (const [arrangementId, svar] of perArrangement) {
    const arrangement = await hentArrangementMedId(arrangementId);
    if (arrangement) ut.push({ arrangement, svar });
  }
  return ut;
}

export async function merkSvarVarslet(ider: string[]) {
  if (!harDatabase() || ider.length === 0) return;
  const db = hentDb();
  const na = new Date().toISOString();
  const merk = db.prepare(`update svar set varslet = ? where id = ?`);
  db.transaction(() => {
    for (const id of ider) merk.run(na, id);
  })();
}
