import { ADMIN_DAGER_BAKOVER, type ArrangementSkjemaInn } from "@skjold/delt";
import { hentAlle } from "@/lib/data";
import { apiSvar, forhandsvarsel } from "../../offentlig/felles";
import { lagreArrangementSkjema } from "@/lib/arrangementer";
import { hvemSporr, ikkeInnlogget, lesKropp } from "../felles";

export const dynamic = "force-dynamic";

/**
 * Arrangementene admin ser i appen: alt som kommer, kladder også, og det
 * som var den siste uka — så man kan sende en takk etterpå. Først det som
 * er nærmest.
 */
export async function GET(foresporsel: Request) {
  if (!hvemSporr(foresporsel)) return ikkeInnlogget();
  try {
    const grense = new Date(Date.now() - ADMIN_DAGER_BAKOVER * 86400_000).toISOString();
    const arrangementer = (await hentAlle())
      .filter((a) => (a.slutter ?? a.starter) >= grense)
      .sort((a, b) => a.starter.localeCompare(b.starter));
    return apiSvar({ ok: true, arrangementer });
  } catch (feil) {
    console.error("[admin-app] Kunne ikke hente arrangementer", feil);
    return apiSvar({ ok: false, feil: "Kunne ikke hente arrangementene." }, 503);
  }
}

/** Oppretter et arrangement, eller en hel serie, fra skjemaet i appen. */
export async function POST(foresporsel: Request) {
  if (!hvemSporr(foresporsel)) return ikkeInnlogget();
  const kropp = await lesKropp<ArrangementSkjemaInn>(foresporsel);
  if (!kropp) return apiSvar({ ok: false, melding: "Ugyldig forespørsel." }, 400);
  return apiSvar(await lagreArrangementSkjema(null, kropp));
}

export function OPTIONS() {
  return forhandsvarsel();
}
