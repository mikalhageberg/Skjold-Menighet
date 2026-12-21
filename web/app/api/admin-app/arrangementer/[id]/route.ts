import type { AdminArrangement, ArrangementSkjemaInn } from "@skjold/delt";
import {
  hentAnsvarligTelefon,
  hentArrangementerISerie,
  hentArrangementMedId,
  hentBeskjeder,
  hentOppgaveValg,
  hentPameldinger,
  hentSvar,
  hentTokensFor,
} from "@/lib/data";
import { apiSvar, forhandsvarsel } from "../../../offentlig/felles";
import { avlysArrangement, avlysSerie, lagreArrangementSkjema } from "@/lib/arrangementer";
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
    const iSerien = arrangement.serie_id
      ? await hentArrangementerISerie(arrangement.serie_id)
      : [];
    const svarkropp: AdminArrangement = {
      arrangement,
      ansvarlig_telefon: await hentAnsvarligTelefon(id),
      pameldte,
      beskjeder,
      svar,
      telefoner: tokens.length,
      oppgaver,
      serie:
        iSerien.length > 1
          ? {
              antall: iSerien.length,
              harKommende: iSerien.some((x) => new Date(x.starter).getTime() > Date.now()),
            }
          : null,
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

/**
 * Avlyser eller sletter arrangementet. Med `?serie=ja` gjelder det alle i
 * serien. De påmeldte med appen får varsel om det som ligger framover.
 */
export async function DELETE(
  foresporsel: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  if (!hvemSporr(foresporsel)) return ikkeInnlogget();
  const { id } = await params;
  const heleSerien = new URL(foresporsel.url).searchParams.get("serie") === "ja";
  try {
    const arrangement = await hentArrangementMedId(id);
    if (!arrangement)
      return apiSvar({ ok: false, melding: "Arrangementet er alt slettet." }, 404);
    if (heleSerien && arrangement.serie_id) await avlysSerie(arrangement.serie_id);
    else await avlysArrangement(id);
    return apiSvar({ ok: true });
  } catch (feil) {
    console.error("[admin-app] Kunne ikke slette arrangementet", feil);
    return apiSvar({ ok: false, melding: "Arrangementet ble ikke slettet. Prøv igjen." }, 503);
  }
}

export function OPTIONS() {
  return forhandsvarsel();
}
