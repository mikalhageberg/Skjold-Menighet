import { demomodus } from "@/lib/auth";
import { adresseFra, lagAppNokkel, sjekkPassord } from "@/lib/admininnlogging";
import { apiSvar, forhandsvarsel } from "../../offentlig/felles";
import { lesKropp } from "../felles";

export const dynamic = "force-dynamic";

/**
 * Innlogging for admin i appen, med de samme brukerne som /admin.
 *
 * Gir en nøkkel appen sender med etterpå. Den gis ut bare her, og bare én
 * gang — serveren tar vare på en hash av den, ikke selve nøkkelen.
 */
export async function POST(foresporsel: Request) {
  const kropp = await lesKropp<{ brukernavn: string; passord: string; enhet: string }>(
    foresporsel,
  );
  const brukernavn = String(kropp?.brukernavn ?? "").trim();
  const passord = String(kropp?.passord ?? "");
  if (!brukernavn || !passord) {
    return apiSvar({ ok: false, feil: "Fyll inn brukernavn og passord." }, 400);
  }

  if (demomodus()) {
    return apiSvar({ ok: true, nokkel: "demo", navn: "Demovisning" });
  }

  const svar = await sjekkPassord(brukernavn, passord, adresseFra(foresporsel.headers));
  if (!svar.ok) {
    return svar.grunn === "for mange"
      ? apiSvar({ ok: false, feil: "For mange forsøk. Vent et kvarter og prøv igjen." }, 429)
      : apiSvar({ ok: false, feil: "Feil brukernavn eller passord." }, 401);
  }
  const { admin } = svar;

  const enhet = typeof kropp?.enhet === "string" ? kropp.enhet : null;
  const nokkel = lagAppNokkel(admin.id, enhet);
  return apiSvar({ ok: true, nokkel, navn: admin.navn });
}

export function OPTIONS() {
  return forhandsvarsel();
}
