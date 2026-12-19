import { lagreEnhet } from "@/lib/data";
import { gyldigToken } from "@/lib/push";
import { apiSvar, forhandsvarsel } from "../felles";

export const dynamic = "force-dynamic";

/**
 * Appen melder inn push-tokenet sitt når den starter, ikke først når noen
 * melder seg på noe. Uten det ville varselet om en ny oppgave — eller om et
 * avbud — bare nådd dem som alt hadde sagt ja til noe, og det er jo motsatt
 * av hvem vi trenger å nå.
 *
 * Vi lagrer ingenting om personen her, bare tokenet Expo bruker for å nå
 * telefonen, hvilken plattform den er, og hvilke grupper den vil høre fra.
 *
 * `grupper` er valgfri. Sendes den ikke — en eldre app — blir det som
 * ligger der stående, og en telefon som aldri har valgt får alle varsler.
 */
export async function POST(forespørsel: Request) {
  let kropp: { token?: string; plattform?: string; grupper?: unknown };
  try {
    kropp = (await forespørsel.json()) as typeof kropp;
  } catch {
    return apiSvar({ ok: false, feil: "Ugyldig forespørsel." }, 400);
  }

  const token = (kropp?.token ?? "").trim();
  if (!gyldigToken(token)) {
    return apiSvar({ ok: false, feil: "Ugyldig push-token." }, 400);
  }

  const plattform = (kropp.plattform ?? "").trim().slice(0, 20) || null;
  const grupper = Array.isArray(kropp.grupper)
    ? kropp.grupper.filter((g): g is string => typeof g === "string").slice(0, 50)
    : undefined;

  try {
    await lagreEnhet(token, plattform, grupper);
  } catch (feil) {
    console.error("[api] Kunne ikke lagre enhet", feil);
    return apiSvar({ ok: false, feil: "Kunne ikke lagre enheten." }, 503);
  }

  return apiSvar({ ok: true });
}

export function OPTIONS() {
  return forhandsvarsel();
}
