import { MAKS_SVAR, type SvarmeldingInn, type SvarmeldingSvar } from "@skjold/delt";
import { hentArrangement, lagreSvar, staarPaaLista, tellSvarSisteDogn } from "@/lib/data";
import { siFraTilAnsvarlig } from "@/lib/ansvarligvarsel";
import { apiSvar, forhandsvarsel } from "../../../felles";

export const dynamic = "force-dynamic";

/** Mer enn dette på ett døgn er en telefon som har hengt seg opp, ikke en samtale. */
const MAKS_PER_DOGN = 20;

/**
 * En frivillig skriver til den ansvarlige fra appen.
 *
 * Bare den som står på lista kan skrive, vist med påmeldings-iden i
 * `x-pamelding-id` — samme vei som telefonnumrene åpnes. Navnet tas fra
 * påmeldingen, så ingen kan skrive i et annet navn.
 *
 * Svaret går ikke til de andre på lista. Den ansvarlige ser det i admin,
 * får et pushvarsel om at det er kommet, og får det på e-post med timesjobben
 * — med mindre hun har valgt å bare få varsel i appen.
 */
export async function POST(
  forespørsel: Request,
  { params }: { params: Promise<{ slug: string }> },
) {
  const { slug } = await params;
  const pameldingId = forespørsel.headers.get("x-pamelding-id") ?? "";

  let kropp: SvarmeldingInn;
  try {
    kropp = (await forespørsel.json()) as SvarmeldingInn;
  } catch {
    return svar({ ok: false, feil: "Ugyldig forespørsel." }, 400);
  }

  const tekst = typeof kropp?.tekst === "string" ? kropp.tekst.trim() : "";
  if (!tekst) return svar({ ok: false, feil: "Skriv noe først." }, 400);
  if (tekst.length > MAKS_SVAR)
    return svar({ ok: false, feil: `Meldingen er for lang. Hold den under ${MAKS_SVAR} tegn.` }, 400);

  try {
    const arrangement = await hentArrangement(slug);
    if (!arrangement || !arrangement.publisert)
      return svar({ ok: false, feil: "Fant ikke arrangementet." }, 404);

    if (!(await staarPaaLista(arrangement.id, pameldingId)))
      return svar(
        { ok: false, feil: "Bare de som har meldt seg, kan skrive til den ansvarlige." },
        403,
      );

    if ((await tellSvarSisteDogn(pameldingId)) >= MAKS_PER_DOGN)
      return svar(
        { ok: false, feil: "Du har skrevet mye i dag. Ring den ansvarlige om det haster." },
        429,
      );

    const lagret = await lagreSvar(pameldingId, tekst);
    if (!lagret) return svar({ ok: false, feil: "Fant ikke påmeldingen din." }, 404);
    siFraTilAnsvarlig("svar", arrangement.id, { svarId: lagret.id });
    return svar({ ok: true, svar: lagret }, 201);
  } catch (feil) {
    console.error("[api] Kunne ikke lagre svar", feil);
    return svar({ ok: false, feil: "Fikk ikke sendt. Prøv igjen om litt." }, 503);
  }
}

function svar(kropp: SvarmeldingSvar, status: number) {
  return apiSvar(kropp, status);
}

export function OPTIONS() {
  return forhandsvarsel();
}
