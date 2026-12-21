import type { AdminArrangement, ArrangementSkjemaInn } from "@skjold/delt";
import {
  hentArrangementMedId,
  hentBeskjeder,
  hentOppgaveValg,
  hentPameldinger,
  hentSvar,
  hentTokensFor,
} from "@/lib/data";
import { apiSvar, forhandsvarsel } from "../../../offentlig/felles";
import { lagreArrangementSkjema } from "@/lib/arrangementer";
import { hvemSporr, ikkeInnlogget, lesKropp } from "../../felles";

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
    const [pameldte, beskjeder, svar, tokens, oppgaver] = await Promise.all([
      hentPameldinger(id),
      hentBeskjeder(id),
      hentSvar(id),
      hentTokensFor(id),
      hentOppgaveValg(id),
    ]);
    const svarkropp: AdminArrangement = {
      arrangement,
      pameldte,
      beskjeder,
      svar,
      telefoner: tokens.length,
      oppgaver,
    };
    return apiSvar({ ok: true, ...svarkropp });
  } catch (feil) {
    console.error("[admin-app] Kunne ikke hente arrangement", feil);
    return apiSvar({ ok: false, feil: "Kunne ikke hente arrangementet." }, 503);
  }
}

/** Lagrer endringer fra skjemaet i appen. Det samme som på nettsiden. */
export async function POST(foresporsel: Request, { params }: { params: Promise<{ id: string }> }) {
  if (!hvemSporr(foresporsel)) return ikkeInnlogget();
  const { id } = await params;
  const kropp = await lesKropp<ArrangementSkjemaInn>(foresporsel);
  if (!kropp) return apiSvar({ ok: false, melding: "Ugyldig forespørsel." }, 400);
  return apiSvar(await lagreArrangementSkjema(id, kropp));
}

export function OPTIONS() {
  return forhandsvarsel();
}
