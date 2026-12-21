import { bildeforslag } from "@/lib/arrangementer";
import { apiSvar, forhandsvarsel } from "../../offentlig/felles";
import { hvemSporr, ikkeInnlogget, lesKropp } from "../felles";

export const dynamic = "force-dynamic";

/**
 * Tre AI-genererte forslag til headline-bilde, ut fra navnet på
 * arrangementet. Ingenting lagres; det valgte følger med skjemaet.
 */
export async function POST(foresporsel: Request) {
  if (!hvemSporr(foresporsel)) return ikkeInnlogget();
  const kropp = await lesKropp<{ tittel: string }>(foresporsel);
  return apiSvar(await bildeforslag(String(kropp?.tittel ?? "")));
}

export function OPTIONS() {
  return forhandsvarsel();
}
