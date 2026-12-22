import "server-only";
import { createHash, randomBytes, randomUUID } from "node:crypto";
import { verify } from "@node-rs/argon2";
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

/* ── Passordet ───────────────────────────────────────────────────────── */

/**
 * Sjekker brukernavn og passord. Gir administratoren når de stemmer, og
 * null ellers — uten å si hva som var feil, så ingen kan prøve seg fram
 * til hvilke brukernavn som finnes.
 */
export async function sjekkPassord(
  oppgittBrukernavn: string,
  passord: string,
): Promise<Innlogget | null> {
  if (!harDatabase()) return null;

  const brukernavn = oppgittBrukernavn.trim().toLowerCase();
  if (!brukernavn || !passord) return null;

  const admin = hentDb()
    .prepare(
      `select id, brukernavn, navn, passord_hash
         from administratorer
        where lower(brukernavn) = ?
        limit 1`,
    )
    .get(brukernavn) as AdminRad | undefined;
  if (!admin) return null;

  let riktig = false;
  try {
    riktig = await verify(admin.passord_hash, passord);
  } catch {
    return null;
  }
  if (!riktig) return null;

  hentDb()
    .prepare(`update administratorer set sist_innlogget = ? where id = ?`)
    .run(new Date().toISOString(), admin.id);

  // Navnet er det eneste vi viser, så brukernavnet trer inn når personen
  // ikke har oppgitt noe navn.
  return { id: admin.id, navn: admin.navn ?? admin.brukernavn };
}

/* ── For mange forsøk ────────────────────────────────────────────────── */

// Innloggingen i appen er en åpen rute. Uten en grense kunne hvem som helst
// prøve passord etter passord. Telleren ligger i minnet: den nullstilles
// når serveren starter på nytt, og det holder for å gjøre gjetting
// håpløst tregt.
const MAKS_FORSOK = 8;
const FORSOK_VINDU = 15 * 60 * 1000;
const forsok = new Map<string, number[]>();

/** Sant når det er prøvd for mange ganger med dette brukernavnet nylig. */
export function forMangeForsok(brukernavn: string): boolean {
  const na = Date.now();
  const nylige = (forsok.get(brukernavn.trim().toLowerCase()) ?? []).filter(
    (t) => na - t < FORSOK_VINDU,
  );
  return nylige.length >= MAKS_FORSOK;
}

export function noterMislyktForsok(brukernavn: string) {
  const nokkel = brukernavn.trim().toLowerCase();
  const na = Date.now();
  const nylige = (forsok.get(nokkel) ?? []).filter((t) => na - t < FORSOK_VINDU);
  forsok.set(nokkel, [...nylige, na]);
}

export function nullstillForsok(brukernavn: string) {
  forsok.delete(brukernavn.trim().toLowerCase());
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
