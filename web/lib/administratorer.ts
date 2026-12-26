import "server-only";
import { createHash, randomBytes, randomUUID } from "node:crypto";
import { hash } from "@node-rs/argon2";
import { headers } from "next/headers";
import type { Adminprofil, Adminvarsling } from "@skjold/delt";
import type { Innlogget } from "./auth";
import { hentAdmintelefoner } from "./admininnlogging";
import { sendAdmininvitasjon } from "./brevo";
import { harDatabase, hentDb } from "./db";
import { nettstedUrl } from "./lenker";

/**
 * Administratorene: hvem de er, og hvordan nye kommer inn.
 *
 * En superadmin oppgir e-postadressen, og den inviterte får en lenke der
 * hun skriver navn og telefon og velger passord. Adressen blir
 * brukernavnet. Ingen andre enn den inviterte ser passordet.
 *
 * Lenken er det eneste som skal til for å bli administrator, så nøkkelen i
 * den er lang og tilfeldig, lagres bare som hash, virker én gang og går ut.
 */

export const INVITASJON_DAGER = 7;
export const MIN_PASSORD = 10;

const UTEN_DATABASE = { ok: false as const, melding: "Databasen er ikke satt opp ennå." };

type Svar = { ok: true; melding?: string } | { ok: false; melding: string };

function hashNokkel(nokkel: string) {
  return createHash("sha256").update(nokkel).digest("hex");
}

/* ── Lista ───────────────────────────────────────────────────────────── */

export type Administrator = {
  id: string;
  brukernavn: string;
  navn: string | null;
  telefon: string | null;
  sist_innlogget: string | null;
  superadmin: boolean;
};

export function hentAdministratorer(): Administrator[] {
  if (!harDatabase()) return [];
  const rader = hentDb()
    .prepare(
      `select id, brukernavn, navn, telefon, sist_innlogget, superadmin
         from administratorer order by lower(coalesce(navn, brukernavn))`,
    )
    .all() as (Omit<Administrator, "superadmin"> & { superadmin: number })[];
  return rader.map((r) => ({ ...r, superadmin: r.superadmin === 1 }));
}

export type Invitasjon = {
  id: string;
  epost: string;
  opprettet: string;
  utloper: string;
  superadmin: boolean;
};

export function hentInvitasjoner(): Invitasjon[] {
  if (!harDatabase()) return [];
  const rader = hentDb()
    .prepare(
      `select id, epost, opprettet, utloper, superadmin
         from admin_invitasjoner order by opprettet desc`,
    )
    .all() as (Omit<Invitasjon, "superadmin"> & { superadmin: number })[];
  return rader.map((r) => ({ ...r, superadmin: r.superadmin === 1 }));
}

/**
 * Tar fra en administrator tilgangen, på nettsiden og i appen: innloggingene
 * fra appen går med i dragsuget, og økten på nettsiden slås opp hver gang.
 * Arrangementene hun har laget, blir stående. Invitasjoner hun har sendt og
 * som ikke er brukt, trekkes tilbake — ellers kunne hun sluppet seg inn igjen.
 *
 * Man kan ikke fjerne seg selv. Da er det alltid minst én superadmin igjen.
 */
export function fjernAdministrator(av: Innlogget, id: string): Svar {
  if (!harDatabase()) return UTEN_DATABASE;
  if (id === av.id) return { ok: false, melding: "Du kan ikke fjerne deg selv." };
  const db = hentDb();
  const fjernet = db.transaction(() => {
    // Først, for invitert_av nullstilles når administratoren slettes.
    db.prepare(`delete from admin_invitasjoner where invitert_av = ?`).run(id);
    return db.prepare(`delete from administratorer where id = ?`).run(id).changes === 1;
  })();
  return fjernet
    ? { ok: true }
    : { ok: false, melding: "Administratoren er alt fjernet." };
}

/* ── Invitere ────────────────────────────────────────────────────────── */

/** `lenke` er med bare når e-posten ikke gikk, så den kan sendes for hånd. */
export type Invitasjonssvar = { ok: boolean; melding: string; lenke?: string };

export async function inviterAdmin(
  av: Innlogget,
  oppgitt: string,
  superadmin: boolean,
): Promise<Invitasjonssvar> {
  if (!harDatabase()) return UTEN_DATABASE;

  const epost = oppgitt.trim().toLowerCase();
  if (epost.length > 254 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(epost))
    return { ok: false, melding: "Skriv en gyldig e-postadresse." };

  const db = hentDb();
  if (db.prepare(`select 1 from administratorer where lower(brukernavn) = ?`).get(epost))
    return { ok: false, melding: `${epost} er alt administrator.` };

  const nokkel = randomBytes(32).toString("base64url");
  const na = Date.now();
  // Inviteres den samme på nytt, slutter den forrige lenken å virke.
  db.prepare(
    `insert into admin_invitasjoner (id, epost, nokkel_hash, invitert_av, opprettet, utloper, superadmin)
     values (?, ?, ?, ?, ?, ?, ?)
     on conflict(epost) do update set
       nokkel_hash = excluded.nokkel_hash, invitert_av = excluded.invitert_av,
       opprettet = excluded.opprettet, utloper = excluded.utloper,
       superadmin = excluded.superadmin`,
  ).run(
    randomUUID(),
    epost,
    hashNokkel(nokkel),
    av.id,
    new Date(na).toISOString(),
    new Date(na + INVITASJON_DAGER * 86400_000).toISOString(),
    superadmin ? 1 : 0,
  );

  const lenke = `${await nettadresse()}/admin/ny-bruker/${nokkel}`;
  const sendt = await sendAdmininvitasjon(epost, lenke, av.navn, INVITASJON_DAGER, superadmin);
  if (sendt.sendt) return { ok: true, melding: `Invitasjonen er sendt til ${epost}.` };
  return {
    ok: false,
    melding: `E-posten til ${epost} ble ikke sendt. Du kan sende lenken selv — bare til den det gjelder, for den gir tilgang:`,
    lenke,
  };
}

export async function sendInvitasjonPaaNytt(
  av: Innlogget,
  id: string,
): Promise<Invitasjonssvar> {
  if (!harDatabase()) return UTEN_DATABASE;
  const rad = hentDb().prepare(`select epost, superadmin from admin_invitasjoner where id = ?`).get(id) as
    | { epost: string; superadmin: number }
    | undefined;
  if (!rad) return { ok: false, melding: "Invitasjonen finnes ikke lenger." };
  return inviterAdmin(av, rad.epost, rad.superadmin === 1);
}

export function trekkInvitasjon(id: string) {
  if (!harDatabase()) return;
  hentDb().prepare(`delete from admin_invitasjoner where id = ?`).run(id);
}

/** Adressen fra oppsettet, og ellers den man står på — det siste er lokalt. */
async function nettadresse() {
  const fast = nettstedUrl();
  if (fast) return fast;
  const vert = (await headers()).get("host") ?? "localhost:3000";
  return `${/^(localhost|127\.)/.test(vert) ? "http" : "https"}://${vert}`;
}

/** Rydder bort invitasjoner som gikk ut for en måned siden. Timesjobben. */
export function slettGamleInvitasjoner() {
  if (!harDatabase()) return;
  hentDb()
    .prepare(`delete from admin_invitasjoner where utloper < ?`)
    .run(new Date(Date.now() - 30 * 86400_000).toISOString());
}

/* ── Opprette brukeren ───────────────────────────────────────────────── */

/** E-postadressen invitasjonen gjelder. null når lenken ikke virker lenger. */
export function finnInvitasjon(nokkel: string): string | null {
  if (!harDatabase() || !nokkel) return null;
  const rad = hentDb()
    .prepare(`select epost from admin_invitasjoner where nokkel_hash = ? and utloper > ?`)
    .get(hashNokkel(nokkel), new Date().toISOString()) as { epost: string } | undefined;
  return rad?.epost ?? null;
}

const UGYLDIG_LENKE = {
  ok: false as const,
  melding: "Lenken virker ikke lenger. Be om en ny invitasjon.",
};

export async function fullforInvitasjon(
  nokkel: string,
  inn: { navn: string; telefon: string; passord: string; gjentatt: string },
): Promise<{ ok: true; brukernavn: string } | { ok: false; melding: string }> {
  if (!harDatabase()) return UTEN_DATABASE;
  const epost = finnInvitasjon(nokkel);
  if (!epost) return UGYLDIG_LENKE;

  const person = lesPerson(inn);
  if (typeof person === "string") return { ok: false, melding: person };
  if (inn.passord.length < MIN_PASSORD)
    return { ok: false, melding: `Passordet må være minst ${MIN_PASSORD} tegn.` };
  if (inn.passord.length > 200) return { ok: false, melding: "Passordet er for langt." };
  if (inn.passord !== inn.gjentatt) return { ok: false, melding: "Passordene er ikke like." };

  const passordHash = await hash(inn.passord);
  const db = hentDb();
  // Invitasjonen brukes opp i samme slengen, så to trykk ikke gir to brukere.
  const laget = db.transaction(() => {
    const brukt = db
      .prepare(`delete from admin_invitasjoner where nokkel_hash = ? returning superadmin`)
      .get(hashNokkel(nokkel)) as { superadmin: number } | undefined;
    if (!brukt) return false;
    if (db.prepare(`select 1 from administratorer where lower(brukernavn) = ?`).get(epost))
      return false;
    db.prepare(
      `insert into administratorer
         (id, brukernavn, navn, epost, telefon, passord_hash, opprettet, superadmin)
       values (?, ?, ?, ?, ?, ?, ?, ?)`,
    ).run(
      randomUUID(),
      epost,
      person.navn,
      epost,
      person.telefon,
      passordHash,
      new Date().toISOString(),
      brukt.superadmin,
    );
    return true;
  })();
  return laget ? { ok: true, brukernavn: epost } : UGYLDIG_LENKE;
}

function lesPerson(inn: { navn: string; telefon: string }) {
  const navn = inn.navn.trim().slice(0, 120);
  const telefon = inn.telefon.trim().slice(0, 40);
  if (!navn) return "Skriv navnet ditt.";
  if (!/^[+\d\s()-]+$/.test(telefon) || telefon.replace(/\D/g, "").length < 8)
    return "Skriv et gyldig telefonnummer.";
  return { navn, telefon };
}

/* ── Egne opplysninger ───────────────────────────────────────────────── */

/** Det som fylles ut som ansvarlig på et nytt arrangement. */
export function hentAdminprofil(id: string): Adminprofil {
  const tom = { navn: "", epost: "", telefon: "" };
  if (!harDatabase()) return tom;
  const rad = hentDb()
    .prepare(`select brukernavn, navn, epost, telefon from administratorer where id = ?`)
    .get(id) as
    | { brukernavn: string; navn: string | null; epost: string | null; telefon: string | null }
    | undefined;
  if (!rad) return tom;
  return {
    navn: rad.navn ?? "",
    // De som kom inn før adressen ble lagret, kan ha den som brukernavn.
    epost: rad.epost ?? (rad.brukernavn.includes("@") ? rad.brukernavn : ""),
    telefon: rad.telefon ?? "",
  };
}

export function lagreAdminprofil(id: string, inn: Adminprofil): Svar {
  if (!harDatabase()) return UTEN_DATABASE;
  const person = lesPerson(inn);
  if (typeof person === "string") return { ok: false, melding: person };
  const epost = inn.epost.trim().slice(0, 254);
  if (epost && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(epost))
    return { ok: false, melding: "Skriv en gyldig e-postadresse." };

  const svar = hentDb()
    .prepare(`update administratorer set navn = ?, epost = ?, telefon = ? where id = ?`)
    .run(person.navn, epost || null, person.telefon, id);
  return svar.changes === 1
    ? { ok: true, melding: "Opplysningene er lagret." }
    : { ok: false, melding: "Fant ikke brukeren din. Logg ut og inn igjen." };
}

/* ── Varsel når noen skriver ─────────────────────────────────────────── */

export function hentAdminvarsling(id: string): Adminvarsling {
  if (!harDatabase()) return { kun_app: false, har_telefon: false };
  const rad = hentDb().prepare(`select kun_app from administratorer where id = ?`).get(id) as
    | { kun_app: number }
    | undefined;
  return {
    kun_app: rad?.kun_app === 1,
    har_telefon: hentAdmintelefoner().some((t) => t.id === id),
  };
}

export function settKunApp(id: string, kunApp: boolean) {
  if (!harDatabase()) return;
  hentDb().prepare(`update administratorer set kun_app = ? where id = ?`).run(kunApp ? 1 : 0, id);
}
