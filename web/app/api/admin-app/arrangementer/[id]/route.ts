import type { AdminArrangement } from "@skjold/delt";
import {
  hentArrangementMedId,
  hentBeskjeder,
  hentPameldinger,
  hentSvar,
  hentTokensFor,
} from "@/lib/data";
import { apiSvar, forhandsvarsel } from "../../../offentlig/felles";
import { hvemSporr, ikkeInnlogget } from "../../felles";

export const dynamic = "force-dynamic";

/**
 * Ett arrangement med alle påmeldte — navn, telefon, e-post og hva de tar —
 * og samtalen: beskjedene som er sendt, og svarene som har kommet.
 */
export async function GET(foresporsel: Request, { params }: { params: Promise<{ id: string }> }) {
  if (!hvemSporr(foresporsel)) return ikkeInnlogget();
  const { id } = await params;
  try {
    const arrangement = await hentArrangementMedId(id);
    if (!arrangement) return apiSvar({ ok: false, feil: "Fant ikke arrangementet." }, 404);
    const [pameldte, beskjeder, svar, tokens] = await Promise.all([
      hentPameldinger(id),
      hentBeskjeder(id),
      hentSvar(id),
      hentTokensFor(id),
    ]);
    const svarkropp: AdminArrangement = {
      arrangement,
      pameldte,
      beskjeder,
      svar,
      telefoner: tokens.length,
    };
    return apiSvar({ ok: true, ...svarkropp });
  } catch (feil) {
    console.error("[admin-app] Kunne ikke hente arrangement", feil);
    return apiSvar({ ok: false, feil: "Kunne ikke hente arrangementet." }, 503);
  }
}

export function OPTIONS() {
  return forhandsvarsel();
}
