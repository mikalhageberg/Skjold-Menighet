import { apiSvar, forhandsvarsel } from "../../offentlig/felles";
import { hvemSporr, ikkeInnlogget } from "../felles";

export const dynamic = "force-dynamic";

/** Om nøkkelen fortsatt virker, og hvem den hører til. */
export async function GET(foresporsel: Request) {
  const admin = hvemSporr(foresporsel);
  if (!admin) return ikkeInnlogget();
  return apiSvar({ ok: true, navn: admin.navn });
}

export function OPTIONS() {
  return forhandsvarsel();
}
