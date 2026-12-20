import { slettAppNokkel } from "@/lib/admininnlogging";
import { apiSvar, forhandsvarsel } from "../../offentlig/felles";

export const dynamic = "force-dynamic";

/** Sletter nøkkelen telefonen logget inn med. Den virker aldri igjen. */
export async function POST(foresporsel: Request) {
  slettAppNokkel(foresporsel);
  return apiSvar({ ok: true });
}

export function OPTIONS() {
  return forhandsvarsel();
}
