import { hentGrupper } from "@/lib/data";
import { apiSvar, forhandsvarsel } from "../felles";

export const dynamic = "force-dynamic";

/** Gruppene telefonen kan velge å følge. Lista er den samme for alle. */
export async function GET() {
  try {
    return apiSvar({ grupper: await hentGrupper() });
  } catch (feil) {
    console.error("[api] Kunne ikke hente grupper", feil);
    return apiSvar({ feil: "Kunne ikke hente gruppene." }, 503);
  }
}

export function OPTIONS() {
  return forhandsvarsel();
}
