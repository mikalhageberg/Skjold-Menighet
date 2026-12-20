import { sendVarsel, type VarselInn } from "@/lib/meldinger";
import { apiSvar, forhandsvarsel } from "../../offentlig/felles";
import { hvemSporr, ikkeInnlogget, lesKropp } from "../felles";

export const dynamic = "force-dynamic";

/**
 * Et pushvarsel fra appen, til alle eller til en eller flere grupper —
 * det samme som varslingssenteret i admin.
 */
export async function POST(foresporsel: Request) {
  const admin = hvemSporr(foresporsel);
  if (!admin) return ikkeInnlogget();
  const kropp = await lesKropp<VarselInn>(foresporsel);
  if (!kropp) return apiSvar({ ok: false, melding: "Ugyldig forespørsel." }, 400);

  try {
    const svar = await sendVarsel(admin, {
      tittel: String(kropp.tittel ?? ""),
      tekst: String(kropp.tekst ?? ""),
      mottakere: String(kropp.mottakere ?? ""),
      grupper: Array.isArray(kropp.grupper) ? kropp.grupper.map(String) : [],
      arrangementId: String(kropp.arrangementId ?? ""),
    });
    return apiSvar(svar);
  } catch (feil) {
    console.error("[admin-app] Kunne ikke sende varsel", feil);
    return apiSvar({ ok: false, melding: "Varselet ble ikke sendt. Prøv igjen om litt." }, 503);
  }
}

export function OPTIONS() {
  return forhandsvarsel();
}
