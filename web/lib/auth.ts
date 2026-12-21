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

/** Krever innlogget administrator. Sender til innlogging hvis ikke. */
export async function krevAdmin(): Promise<Innlogget> {
  if (demomodus()) {
    return { id: "demo", navn: "Demovisning" };
  }

  const økt = await auth();
  if (!økt?.user) redirect("/admin/logg-inn");

  return { id: økt.user.id ?? "", navn: økt.user.name ?? "Administrator" };
}
