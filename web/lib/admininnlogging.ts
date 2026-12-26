import "server-only";
import { createHash, randomBytes, randomUUID } from "node:crypto";
import { hash as hashPassord, verify } from "@node-rs/argon2";
import { harDatabase, hentDb } from "./db";
import type { Innlogget } from "./auth";

/**
 * Innlogging for administratorer, både på nettsiden og i appen.
 *
 * Nettsiden har økten i en signert informasjonskapsel (se auth.ts). Appen
 * har ingen informasjonskapsler å snakke om, så den får en egen nøkkel i
 * stedet: en lang tilfeldig tekst som ligger kryptert på telefonen og
 * sendes med hver forespørsel. Her lagres bare en hash av den, så en kopi
 * av databasen ikke gir noen inngang.
 *
 * En nøkkel varer så lenge den brukes. Står den ubrukt i NOKKEL_DAGER,
 * går den ut, og man må logge inn igjen. Logger man ut, slettes den med en
 * gang — og slettes administratoren, går alle nøklene hennes med.
 */

const NOKKEL_DAGER = 60;

type AdminRad = { id: string; brukernavn: string; navn: string | null; passord_hash: string };

/* ── For mange forsøk ────────────────────────────────────────────────── */

// Innloggingen er åpen for alle, på nettsiden og i appen. Uten en grense
// kunne hvem som helst prøvd passord etter passord. Telleren ligger i
// minnet: den nullstilles når serveren starter på nytt, og det holder for å
// gjøre gjetting håpløst tregt. På globalThis, for Next kan laste denne
// modulen én gang per rute, og da hadde hver fått sin egen teller.
//
// Det telles per adresse og brukernavn, ikke bare per brukernavn. Ellers
// kunne hvem som helst stengt en administrator ute ved å skrive feil
// passord for henne. Det høye taket per brukernavn stopper den som gjetter
// fra mange adresser.
const FORSOK_VINDU = 15 * 60 * 1000;
const MAKS_PER_PAR = 8;
const MAKS_PER_ADRESSE = 40;
const MAKS_PER_BRUKERNAVN = 100;

const globalt = globalThis as unknown as { __innloggingsforsok?: Map<string, number[]> };
const forsok = (globalt.__innloggingsforsok ??= new Map<string, number[]>());

/**
 * Noterer et forsøk, eller gir null når det er prøvd for mange ganger.
 * Noteres før passordet sjekkes, så mange forsøk på én gang ikke slipper
 * forbi. Funksjonen man får tilbake, stryker forsøket når passordet stemte.
 */
function reserverForsok(brukernavn: string, adresse: string): (() => void) | null {
  const na = Date.now();
  for (const [nokkel, tider] of forsok) {
    const nylige = tider.filter((t) => na - t < FORSOK_VINDU);
    if (nylige.length === 0) forsok.delete(nokkel);
    else if (nylige.length !== tider.length) forsok.set(nokkel, nylige);
  }

  const par = `p:${adresse} ${brukernavn}`;
  const tak: [string, number][] = [
    [par, MAKS_PER_PAR],
    [`a:${adresse}`, MAKS_PER_ADRESSE],
    [`b:${brukernavn}`, MAKS_PER_BRUKERNAVN],
  ];
  if (tak.some(([nokkel, maks]) => (forsok.get(nokkel)?.length ?? 0) >= maks)) return null;
  for (const [nokkel] of tak) forsok.set(nokkel, [...(forsok.get(nokkel) ?? []), na]);

  return () => {
    forsok.delete(par);
    for (const [nokkel] of tak.slice(1)) {
      const tider = [...(forsok.get(nokkel) ?? [])];
      const i = tider.indexOf(na);
      if (i >= 0) tider.splice(i, 1);
      if (tider.length > 0) forsok.set(nokkel, tider);
      else forsok.delete(nokkel);
    }
  };
}

/** Adressen forespørselen kom fra. Railway setter x-real-ip selv. */
export function adresseFra(hoder: Headers): string {
  return (hoder.get("x-real-ip") ?? "").trim().slice(0, 64) || "ukjent";
}

/* ── Passordet ───────────────────────────────────────────────────────── */

/**
 * Et merke for passordet økten på nettsiden ble laget med. Byttes
 * passordet, stemmer det ikke lenger, og økten slutter å virke.
 */
export function oktmerke(passordHash: string) {
  return createHash("sha256").update(`okt:${passordHash}`).digest("base64url").slice(0, 22);
}

// Sjekkes når brukernavnet ikke finnes, så svaret tar like lang tid.
let blindHash: Promise<string> | null = null;

export type Passordsvar =
  | { ok: true; admin: Innlogget; merke: string }
  | { ok: false; grunn: "feil" | "for mange" };

/**
 * Sjekker brukernavn og passord, med den samme grensen for nettsiden og
 * appen. Sier ikke hva som var feil, og bruker like lang tid enten
 * brukernavnet finnes eller ikke, så ingen kan prøve seg fram til hvilke
 * som finnes.
 */
export async function sjekkPassord(
  oppgittBrukernavn: string,
  passord: string,
  adresse: string,
): Promise<Passordsvar> {
  const feil = { ok: false, grunn: "feil" } as const;
  if (!harDatabase()) return feil;

  const brukernavn = oppgittBrukernavn.trim().toLowerCase();
  if (!brukernavn || !passord) return feil;
  if (brukernavn.length > 254 || passord.length > 1000) return feil;

  const strykForsoket = reserverForsok(brukernavn, adresse);
  if (!strykForsoket) return { ok: false, grunn: "for mange" };

  const blind = await (blindHash ??= hashPassord(randomBytes(32).toString("hex")));
  const admin = hentDb()
    .prepare(
      `select id, brukernavn, navn, passord_hash
         from administratorer
        where lower(brukernavn) = ?
        limit 1`,
    )
    .get(brukernavn) as AdminRad | undefined;

  let riktig = false;
  try {
    riktig = await verify(admin?.passord_hash ?? blind, passord);
  } catch {
    return feil;
  }
  if (!admin || !riktig) return feil;

  strykForsoket();
  hentDb()
    .prepare(`update administratorer set sist_innlogget = ? where id = ?`)
    .run(new Date().toISOString(), admin.id);

  // Navnet er det eneste vi viser, så brukernavnet trer inn når personen
  // ikke har oppgitt noe navn.
  return {
    ok: true,
    admin: { id: admin.id, navn: admin.navn ?? admin.brukernavn },
    merke: oktmerke(admin.passord_hash),
  };
}

/* ── Nøkkelen til appen ──────────────────────────────────────────────── */

function hash(nokkel: string) {
  return createHash("sha256").update(nokkel).digest("hex");
}

/** Lager en ny nøkkel til en telefon. Gis bare ut én gang. */
export function lagAppNokkel(adminId: string, enhet: string | null): string {
  const nokkel = randomBytes(32).toString("base64url");
  const na = new Date().toISOString();
  hentDb()
    .prepare(
      `insert into admin_okter (id, admin_id, nokkel_hash, enhet, opprettet, sist_brukt)
       values (?, ?, ?, ?, ?, ?)`,
    )
    .run(randomUUID(), adminId, hash(nokkel), enhet?.slice(0, 80) ?? null, na, na);
  return nokkel;
}

/** Leser nøkkelen fra `authorization: Bearer …`. */
function nokkelFra(foresporsel: Request): string | null {
  const hode = foresporsel.headers.get("authorization") ?? "";
  const treff = /^Bearer\s+(\S+)$/i.exec(hode.trim());
  return treff ? treff[1] : null;
}

/**
 * Hvem som spør, ut fra nøkkelen. null når den mangler, er ukjent eller
 * har gått ut. Bruken skrives ned høyst én gang i timen, så hver
 * forespørsel ikke blir en skriving i databasen.
 */
export function adminFraNokkel(foresporsel: Request): Innlogget | null {
  const nokkel = nokkelFra(foresporsel);
  if (!nokkel || !harDatabase()) return null;

  const grense = new Date(Date.now() - NOKKEL_DAGER * 86400_000).toISOString();
  const rad = hentDb()
    .prepare(
      `select o.id as okt_id, o.sist_brukt, a.id, a.brukernavn, a.navn
         from admin_okter o
         join administratorer a on a.id = o.admin_id
        where o.nokkel_hash = ? and o.sist_brukt >= ?`,
    )
    .get(hash(nokkel), grense) as
    | { okt_id: string; sist_brukt: string; id: string; brukernavn: string; navn: string | null }
    | undefined;
  if (!rad) return null;

  if (Date.now() - new Date(rad.sist_brukt).getTime() > 3600_000) {
    hentDb()
      .prepare(`update admin_okter set sist_brukt = ? where id = ?`)
      .run(new Date().toISOString(), rad.okt_id);
  }
  return { id: rad.id, navn: rad.navn ?? rad.brukernavn };
}

/** Logger ut telefonen: nøkkelen slettes og virker aldri igjen. */
export function slettAppNokkel(foresporsel: Request) {
  const nokkel = nokkelFra(foresporsel);
  if (!nokkel || !harDatabase()) return;
  hentDb().prepare(`delete from admin_okter where nokkel_hash = ?`).run(hash(nokkel));
}

/* ── Telefonen til administratoren ───────────────────────────────────── */

/**
 * Knytter push-koden til innloggingen den kom med. En telefon hører til én
 * innlogging om gangen: logger noen andre inn på den, flytter koden med.
 */
export function settOkttelefon(foresporsel: Request, expoToken: string) {
  const nokkel = nokkelFra(foresporsel);
  if (!nokkel || !harDatabase()) return;
  const db = hentDb();
  const nokkelHash = hash(nokkel);
  db.transaction(() => {
    db.prepare(`update admin_okter set expo_token = null where expo_token = ? and nokkel_hash != ?`)
      .run(expoToken, nokkelHash);
    db.prepare(`update admin_okter set expo_token = ? where nokkel_hash = ?`)
      .run(expoToken, nokkelHash);
  })();
}

export type Admintelefon = {
  id: string;
  brukernavn: string;
  navn: string | null;
  epost: string | null;
  /** Vil ikke ha e-post når noen skriver. */
  kun_app: boolean;
  expo_token: string;
};

/** Telefonene som er logget inn som admin og har varsler på. */
export function hentAdmintelefoner(): Admintelefon[] {
  if (!harDatabase()) return [];
  const grense = new Date(Date.now() - NOKKEL_DAGER * 86400_000).toISOString();
  const rader = hentDb()
    .prepare(
      `select a.id, a.brukernavn, a.navn, a.epost, a.kun_app, o.expo_token
         from admin_okter o
         join administratorer a on a.id = o.admin_id
        where o.expo_token is not null and o.sist_brukt >= ?`,
    )
    .all(grense) as (Omit<Admintelefon, "kun_app"> & { kun_app: number })[];
  return rader.map((r) => ({ ...r, kun_app: r.kun_app === 1 }));
}

/** Rydder bort nøkler som har gått ut. Kjøres av timesjobben. */
export function slettUtgaatteNokler(): number {
  if (!harDatabase()) return 0;
  const grense = new Date(Date.now() - NOKKEL_DAGER * 86400_000).toISOString();
  return hentDb().prepare(`delete from admin_okter where sist_brukt < ?`).run(grense).changes;
}
