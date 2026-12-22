import "server-only";
import { after } from "next/server";
import { frivilligtekst, type ArrangementMedAntall } from "@skjold/delt";
import { hentAdmintelefoner, type Admintelefon } from "./admininnlogging";
import { hentArrangementMedId, merkSvarVarslet } from "./data";
import { varsleAnsvarlig, type AnsvarligHendelse } from "./push";

/**
 * Pushvarsler til den som er ansvarlig for et arrangement: når noen melder
 * seg på, når noen melder avbud, og når en frivillig skriver til henne.
 *
 * Et arrangement er ikke knyttet til en bruker, det har bare navnet og
 * e-postadressen som står i skjemaet. Den ansvarlige er derfor den
 * administratoren som har den samme adressen. Mangler adressen, er det
 * navnet som må stemme. Varselet går til telefonene der hun er logget inn
 * som admin i appen.
 *
 * Varslene sier hva som har skjedd, men ikke hvem det gjelder. De går
 * gjennom Expo, Apple og Google, og personvernsiden lover at navnene til
 * de frivillige ikke gjør det. Navnet ser hun når hun åpner arrangementet.
 */

type Unntatt = {
  /** Telefonen som selv gjorde det — hun trenger ikke beskjed om det. */
  token?: string | null;
  /** Administratoren som gjorde det på nettsiden. */
  adminId?: string | null;
};

const lik = (a: string | null | undefined, b: string | null | undefined) =>
  Boolean(a?.trim()) && a?.trim().toLowerCase() === b?.trim().toLowerCase();

type Ansvarlig = Pick<ArrangementMedAntall, "ansvarlig_navn" | "ansvarlig_epost">;

/** Telefonene der den ansvarlige er logget inn som admin. */
function hentAnsvarligesTelefoner(arrangement: Ansvarlig, unntatt: Unntatt = {}): Admintelefon[] {
  const { ansvarlig_epost: epost, ansvarlig_navn: navn } = arrangement;
  return hentAdmintelefoner()
    .filter((t) =>
      epost?.trim() ? lik(t.epost, epost) || lik(t.brukernavn, epost) : lik(t.navn, navn),
    )
    .filter((t) => t.expo_token !== unntatt.token && t.id !== unntatt.adminId);
}

/** Push-kodene til de samme telefonene. */
export function hentAnsvarligesTokens(arrangement: Ansvarlig, unntatt: Unntatt = {}): string[] {
  return [...new Set(hentAnsvarligesTelefoner(arrangement, unntatt).map((t) => t.expo_token))];
}

// Påmeldingen er åpen for alle. Uten et tak kunne noen fylt telefonen til
// den ansvarlige med varsler ved å melde på og av i en løkke. Ligger i
// minnet, og det holder: det kjører bare én server. På globalThis, for Next
// kan laste denne modulen én gang per rute, og da hadde hver fått sitt tak.
const MAKS_I_TIMEN = 20;
const globalt = globalThis as unknown as { __ansvarligvarsler?: Map<string, number[]> };
const sendte = (globalt.__ansvarligvarsler ??= new Map<string, number[]>());

function harPlass(arrangementId: string) {
  const grense = Date.now() - 3600_000;
  for (const [id, tider] of sendte) if (tider.every((t) => t < grense)) sendte.delete(id);
  const nylige = (sendte.get(arrangementId) ?? []).filter((t) => t >= grense);
  if (nylige.length >= MAKS_I_TIMEN) return false;
  sendte.set(arrangementId, [...nylige, Date.now()]);
  return true;
}

/**
 * Sier fra til den ansvarlige. Sendes etter at svaret er gitt, så den som
 * melder seg på, ikke må vente på Expo — og en feil her velter ingenting.
 *
 * `svarId` er svaret en frivillig har skrevet. Har den ansvarlige valgt å
 * bare få varsel i appen, merkes svaret som varslet her, så timesjobben
 * ikke sender det på e-post også. Det skjer først når Expo har tatt imot
 * varselet: er ingen telefon logget inn, eller går det galt, kommer
 * e-posten likevel. Et svar skal ikke forsvinne uten at noen fikk vite det.
 */
export function siFraTilAnsvarlig(
  hendelse: AnsvarligHendelse,
  arrangementId: string,
  { svarId, ...unntatt }: Unntatt & { svarId?: string } = {},
) {
  after(async () => {
    try {
      // Hentes på nytt, så antallet i varselet er det som gjelder nå.
      const a = await hentArrangementMedId(arrangementId);
      if (!a || new Date(a.slutter ?? a.starter).getTime() < Date.now()) return;
      const telefoner = hentAnsvarligesTelefoner(a, unntatt);
      if (telefoner.length === 0 || !harPlass(a.id)) return;
      const tokens = telefoner.map((t) => t.expo_token);
      const { sendt } = await varsleAnsvarlig(hendelse, a, tokens, frivilligtekst(a));
      if (svarId && sendt > 0 && telefoner.every((t) => t.kun_app)) await merkSvarVarslet([svarId]);
    } catch (feil) {
      console.error("[varsel] Varselet til den ansvarlige feilet", feil);
    }
  });
}
