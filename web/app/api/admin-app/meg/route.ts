import { hentAdminprofil } from "@/lib/administratorer";
import { apiSvar, forhandsvarsel } from "../../offentlig/felles";
import { hvemSporr, ikkeInnlogget } from "../felles";

export const dynamic = "force-dynamic";

/** Om nøkkelen fortsatt virker, hvem den hører til, og hva nye arrangementer fylles ut med. */
export async function GET(foresporsel: Request) {
  const admin = hvemSporr(foresporsel);
  if (!admin) return ikkeInnlogget();
  return apiSvar({ ok: true, navn: admin.navn, profil: hentAdminprofil(admin.id) });
}

export function OPTIONS() {
  return forhandsvarsel();
}
