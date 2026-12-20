import { demomodus, type Innlogget } from "@/lib/auth";
import { adminFraNokkel } from "@/lib/admininnlogging";
import { apiSvar } from "../offentlig/felles";

/**
 * Felles for admin i appen. Hver rute her krever nøkkelen appen fikk ved
 * innlogging, i `authorization: Bearer …`.
 *
 * I demomodus (uten database) er admin åpen, som på nettsiden, så hele
 * flyten kan prøves med `npm run dev`.
 */
export function hvemSporr(foresporsel: Request): Innlogget | null {
  if (demomodus()) return { id: "demo", navn: "Demovisning" };
  return adminFraNokkel(foresporsel);
}

/** 401 gjør at appen logger ut og ber om innlogging på nytt. */
export function ikkeInnlogget() {
  return apiSvar(
    { ok: false, feil: "Du er ikke logget inn lenger. Logg inn på nytt." },
    401,
  );
}

/** Leser JSON-kroppen. null når den ikke er gyldig JSON. */
export async function lesKropp<T>(foresporsel: Request): Promise<Partial<T> | null> {
  try {
    const kropp = (await foresporsel.json()) as unknown;
    return kropp && typeof kropp === "object" ? (kropp as Partial<T>) : null;
  } catch {
    return null;
  }
}
