import "server-only";
import { redirect } from "next/navigation";
import { auth } from "@/auth";
import { harDatabase, hentDb } from "./db";

/** Sant når databasen ikke er satt opp – da er admin åpen, med tydelig varsel i grensesnittet. */
export function demomodus() {
  return !harDatabase();
}

export type Innlogget = { id: string; navn: string };

/** Slås opp hver gang, så rettigheten ikke henger igjen i en gammel økt. */
export function erSuperadmin(id: string): boolean {
  if (demomodus()) return true;
  const rad = hentDb().prepare(`select superadmin from administratorer where id = ?`).get(id) as
    | { superadmin: number }
    | undefined;
  return rad?.superadmin === 1;
}

/** Som krevAdmin, men bare for dem som kan invitere andre. */
export async function krevSuperadmin(): Promise<Innlogget> {
  const admin = await krevAdmin();
  if (!erSuperadmin(admin.id)) redirect("/admin");
  return admin;
}

/**
 * Hvem som er logget inn på nettsiden, eller null.
 *
 * Økten ligger i en informasjonskapsel som varer i tolv timer, så brukeren
 * slås opp hver gang: er hun fjernet i mellomtiden, er hun ute med en gang.
 * Bruk denne og ikke auth() direkte.
 */
export async function hentInnlogget(): Promise<Innlogget | null> {
  if (demomodus()) return { id: "demo", navn: "Demovisning" };

  const id = (await auth())?.user?.id;
  if (!id) return null;
  const rad = hentDb().prepare(`select brukernavn, navn from administratorer where id = ?`).get(id) as
    | { brukernavn: string; navn: string | null }
    | undefined;
  return rad ? { id, navn: rad.navn ?? rad.brukernavn } : null;
}

/** Krever innlogget administrator. Sender til innlogging hvis ikke. */
export async function krevAdmin(): Promise<Innlogget> {
  const admin = await hentInnlogget();
  if (!admin) redirect("/admin/logg-inn");
  return admin;
}
