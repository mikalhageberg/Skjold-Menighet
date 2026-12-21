import { settOkttelefon } from "@/lib/admininnlogging";
import { demomodus } from "@/lib/auth";
import { gyldigToken } from "@/lib/push";
import { apiSvar, forhandsvarsel } from "../../offentlig/felles";
import { hvemSporr, ikkeInnlogget, lesKropp } from "../felles";

export const dynamic = "force-dynamic";

/**
 * Appen melder inn push-koden sin på innloggingen, så den ansvarlige kan få
 * varsel om sine egne arrangementer. Koden forsvinner når hun logger ut.
 */
export async function POST(foresporsel: Request) {
  if (!hvemSporr(foresporsel)) return ikkeInnlogget();
  const kropp = await lesKropp<{ token: string }>(foresporsel);
  const token = typeof kropp?.token === "string" ? kropp.token.trim() : "";
  if (!gyldigToken(token)) return apiSvar({ ok: false, feil: "Ugyldig push-token." }, 400);
  if (!demomodus()) settOkttelefon(foresporsel, token);
  return apiSvar({ ok: true });
}

export function OPTIONS() {
  return forhandsvarsel();
}
