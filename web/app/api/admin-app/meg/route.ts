import { hentAdminprofil, hentAdminvarsling, settKunApp } from "@/lib/administratorer";
import { apiSvar, forhandsvarsel } from "../../offentlig/felles";
import { hvemSporr, ikkeInnlogget, lesKropp } from "../felles";

export const dynamic = "force-dynamic";

/** Om nøkkelen fortsatt virker, hvem den hører til, og hva nye arrangementer fylles ut med. */
export async function GET(foresporsel: Request) {
  const admin = hvemSporr(foresporsel);
  if (!admin) return ikkeInnlogget();
  return apiSvar({
    ok: true,
    navn: admin.navn,
    profil: hentAdminprofil(admin.id),
    varsling: hentAdminvarsling(admin.id),
  });
}

/** Velger om svar fra de frivillige bare skal komme som varsel, uten e-post. */
export async function POST(foresporsel: Request) {
  const admin = hvemSporr(foresporsel);
  if (!admin) return ikkeInnlogget();
  const kropp = await lesKropp<{ kun_app: boolean }>(foresporsel);
  if (typeof kropp?.kun_app !== "boolean")
    return apiSvar({ ok: false, feil: "Ugyldig forespørsel." }, 400);
  settKunApp(admin.id, kropp.kun_app);
  return apiSvar({ ok: true, varsling: hentAdminvarsling(admin.id) });
}

export function OPTIONS() {
  return forhandsvarsel();
}
