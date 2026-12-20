import { hentMottatteVarsler } from "@/lib/data";
import { gyldigToken } from "@/lib/push";
import { apiSvar, forhandsvarsel } from "../felles";

export const dynamic = "force-dynamic";

/**
 * Varslingssenteret i appen: varslene denne telefonen har fått og som ikke
 * har gått ut ennå — se hentMottatteVarsler.
 *
 * POST og ikke GET, så push-koden står i kroppen og ikke i adressen — den
 * havner da ikke i loggene underveis. Den som har koden, kan bare se
 * varsler sendt til den samme telefonen.
 */
export async function POST(forespørsel: Request) {
  let kropp: { token?: string };
  try {
    kropp = (await forespørsel.json()) as typeof kropp;
  } catch {
    return apiSvar({ ok: false, feil: "Ugyldig forespørsel." }, 400);
  }

  const token = (kropp?.token ?? "").trim();
  if (!gyldigToken(token)) {
    return apiSvar({ ok: false, feil: "Ugyldig push-token." }, 400);
  }

  try {
    return apiSvar({ ok: true, varsler: await hentMottatteVarsler(token) });
  } catch (feil) {
    console.error("[api] Kunne ikke hente varsler", feil);
    return apiSvar({ ok: false, feil: "Kunne ikke hente varslene." }, 503);
  }
}

export function OPTIONS() {
  return forhandsvarsel();
}
