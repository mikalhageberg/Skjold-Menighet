"use server";

import { registrerPamelding } from "@/lib/pamelding";

export type Skjemastatus =
  | {
      steg: "skjema";
      feil?: string;
      feltfeil?: Record<string, string>;
      /** En oppgave ble tatt mens man valgte; siden må lastes på nytt. */
      oppgaverEndret?: boolean;
    }
  /** `plasser` er hvor mange plasser man tok, til å tenne like mange ruter. */
  | { steg: "kvittert"; plasser: number };

export async function meldPa(
  _forrige: Skjemastatus,
  data: FormData,
): Promise<Skjemastatus> {
  const svar = await registrerPamelding({
    slug: String(data.get("slug") ?? ""),
    navn: String(data.get("navn") ?? ""),
    telefon: String(data.get("telefon") ?? ""),
    epost: String(data.get("epost") ?? ""),
    oppgaver: data.getAll("oppgaver").map(String),
    delNummer: data.get("del_nummer") === "på",
  });

  if (!svar.ok) {
    return svar.feltfeil
      ? { steg: "skjema", feltfeil: svar.feltfeil }
      : { steg: "skjema", feil: svar.feil, oppgaverEndret: svar.oppgaverEndret };
  }

  return { steg: "kvittert", plasser: Math.max(1, data.getAll("oppgaver").length) };
}
