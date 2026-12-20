import { sendBeskjed } from "@/lib/meldinger";
import { apiSvar, forhandsvarsel } from "../../../../offentlig/felles";
import { hvemSporr, ikkeInnlogget, lesKropp } from "../../../felles";

export const dynamic = "force-dynamic";

/**
 * Beskjed til alle påmeldte, fra appen. Det samme som skjemaet på
 * arrangementet i admin: lagres i appen, går ut som pushvarsel, og på
 * e-post når `medEpost` er satt.
 */
export async function POST(foresporsel: Request, { params }: { params: Promise<{ id: string }> }) {
  const admin = hvemSporr(foresporsel);
  if (!admin) return ikkeInnlogget();
  const { id } = await params;
  const kropp = await lesKropp<{ tekst: string; medEpost: boolean }>(foresporsel);
  if (!kropp) return apiSvar({ ok: false, melding: "Ugyldig forespørsel." }, 400);

  try {
    const svar = await sendBeskjed(admin, {
      arrangementId: id,
      tekst: String(kropp.tekst ?? ""),
      medEpost: kropp.medEpost === true,
    });
    return apiSvar(svar);
  } catch (feil) {
    console.error("[admin-app] Kunne ikke sende beskjed", feil);
    return apiSvar({ ok: false, melding: "Beskjeden ble ikke sendt. Prøv igjen om litt." }, 503);
  }
}

export function OPTIONS() {
  return forhandsvarsel();
}
