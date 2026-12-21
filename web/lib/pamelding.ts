import "server-only";
import { revalidatePath } from "next/cache";
import {
  pameldingsstatus,
  type AvmeldingSvar,
  type PameldingInn,
  type PameldingSvar,
} from "@skjold/delt";
import {
  avmeldPamelding,
  reserverAvbudsvarsel,
  harMeldtSeg,
  hentAlleTokens,
  hentArrangementMedId,
  hentArrangement,
  hentPameldingMedId,
  hentTokenForEnhet,
  lagreEnhet,
  OppgaveTattFeil,
  opprettPamelding,
} from "./data";
import { hentAnsvarligesTokens, siFraTilAnsvarlig } from "./ansvarligvarsel";
import { gyldigToken, varsleAvbud } from "./push";

const EPOST = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

/**
 * Registrerer én frivillig. Både skjemaet på nett og appen går gjennom
 * denne, slik at reglene og varslene er de samme uansett hvor man sier ja.
 */
export async function registrerPamelding(input: PameldingInn): Promise<PameldingSvar> {
  const arrangement = await hentArrangement(input.slug);
  if (!arrangement || !arrangement.publisert) {
    return { ok: false, feil: "Fant ikke arrangementet." };
  }

  const navn = input.navn.trim();
  // Telefon og e-post er med når arrangementet krever det, eller når den
  // frivillige selv har valgt å dele det i første steg av påmeldingen.
  // Appen sender bare det hun har krysset av for.
  const telefon = (input.telefon ?? "").trim().slice(0, 40);
  const epost = (input.epost ?? "").trim().slice(0, 200);
  const bidrag = (input.bidrag ?? "").trim().slice(0, 500);
  // Uten nummer er det ingenting å dele, uansett hva klienten sender.
  const delNummer = Boolean(input.delNummer) && Boolean(telefon);
  const oppgaver = Array.isArray(input.oppgaver)
    ? input.oppgaver.filter((o): o is string => typeof o === "string").slice(0, 50)
    : [];

  // Navn er alltid nok. Trenger oppgaven telefon eller e-post, har den
  // ansvarlige krysset av for det, og da spør vi om akkurat det.
  const feltfeil: Record<string, string> = {};
  if (!navn) feltfeil.navn = "Vi trenger et navn.";
  if (arrangement.krev_telefon && !telefon)
    feltfeil.telefon = "Til denne oppgaven trenger vi et telefonnummer.";
  if (arrangement.krev_epost && !epost)
    feltfeil.epost = "Til denne oppgaven trenger vi en e-postadresse.";
  if (epost && !EPOST.test(epost)) feltfeil.epost = "Sjekk e-postadressen — den mangler noe.";
  // Har den ansvarlige delt arrangementet opp i oppgaver, er det de man
  // sier ja til. Å stå på lista uten noen oppgave ville ikke sagt noe om
  // hva man skal gjøre.
  if (arrangement.oppgaver_totalt > 0 && oppgaver.length === 0)
    feltfeil.oppgaver = "Velg minst én oppgave du vil ta.";

  if (Object.keys(feltfeil).length > 0)
    return { ok: false, feil: "Noe mangler i skjemaet.", feltfeil };

  const status = pameldingsstatus(arrangement);
  if (!status.apen) {
    return {
      ok: false,
      feil:
        status.grunn === "nok"
          ? "Det ble nok frivillige mens du fylte ut. Takk for at du ville!"
          : "Fristen for å melde seg har gått ut.",
    };
  }

  // Telefonen kobles til påmeldingen, så den kan få påminnelsen dagen før
  // og holdes utenfor varselet når den selv melder avbud.
  let enhetId: string | null = null;
  if (input.pushToken && gyldigToken(input.pushToken)) {
    try {
      enhetId = await lagreEnhet(input.pushToken, null);
    } catch (feil) {
      console.error("Kunne ikke lagre enhet", feil);
    }
  }

  if (enhetId && (await harMeldtSeg(arrangement.id, enhetId))) {
    return { ok: false, feil: "Du står allerede på lista til dette." };
  }

  let lagret: { id: string; oppgaver: string[] };
  try {
    lagret = await opprettPamelding({
      arrangementId: arrangement.id,
      enhetId,
      navn,
      telefon: telefon || null,
      epost: epost || null,
      bidrag: bidrag || null,
      delNummer,
      oppgaver,
    });
  } catch (feil) {
    if (feil instanceof OppgaveTattFeil) {
      return {
        ok: false,
        oppgaverEndret: true,
        feil: `Noen kom deg i forkjøpet — «${feil.tittel}» ble tatt mens du valgte. Velg på nytt blant det som er ledig.`,
      };
    }
    console.error("Kunne ikke lagre påmelding", feil);
    return { ok: false, feil: "Påmeldingen ble ikke lagret. Prøv igjen." };
  }

  // Bare den ansvarlige får beskjed. Den som sier ja ser lista si med én
  // gang, og de andre trenger ikke en melding hver gang noen melder seg —
  // bare når det oppstår et hull.
  siFraTilAnsvarlig("pamelding", arrangement.id, { token: input.pushToken });

  revalidatePath("/");
  revalidatePath(`/arrangement/${arrangement.slug}`);
  revalidatePath("/admin");
  revalidatePath("/admin/arrangementer");

  return { ok: true, pameldingId: lagret.id, oppgaver: lagret.oppgaver };
}

/**
 * Avbud fra appen. Samme vei tilbake er ikke mulig via nettskjemaet — det
 * er bare telefonen som husker påmeldings-IDen.
 *
 * Her ligger hele poenget med avbudsknappen: i stedet for at den som ikke
 * kan må ringe rundt for å finne en avløser, går det ut et varsel til alle
 * andre med appen om at det er blitt en ledig plass.
 */
export async function meldAv(
  pameldingId: string,
  /** Administratoren som strøk påmeldingen, når det ble gjort i admin. */
  { adminId }: { adminId?: string } = {},
): Promise<AvmeldingSvar> {
  const pamelding = await hentPameldingMedId(pameldingId);
  if (!pamelding) return { ok: false, feil: "Fant ikke påmeldingen." };
  if (pamelding.avmeldt) return { ok: true };

  // Tapte vi kappløpet mot en samtidig avmelding, har den andre alt varslet.
  const meldteAv = await avmeldPamelding(pameldingId);
  if (!meldteAv) return { ok: true };

  const egenTelefon = pamelding.enhet_id ? await hentTokenForEnhet(pamelding.enhet_id) : null;
  siFraTilAnsvarlig("avbud", pamelding.arrangement_id, { token: egenTelefon, adminId });

  // Hentes etter avmeldingen, så tallet i varselet er det som faktisk mangler.
  const arrangement = await hentArrangementMedId(pamelding.arrangement_id);

  if (
    arrangement &&
    arrangement.publisert &&
    new Date(arrangement.starter).getTime() > Date.now() &&
    (await reserverAvbudsvarsel(arrangement.id))
  ) {
    try {
      // Bare de som følger minst én av gruppene arrangementet hører til.
      // Den ansvarlige har fått sitt eget varsel, og skal ikke ha to.
      const ansvarlige = new Set(hentAnsvarligesTokens(arrangement));
      const alle = await hentAlleTokens({
        unntattEnhetId: pamelding.enhet_id,
        unntattArrangementId: arrangement.id,
        grupper: arrangement.gruppe_ider.length > 0 ? arrangement.gruppe_ider : null,
      });
      const tokens = alle.filter((t) => !ansvarlige.has(t));
      if (tokens.length > 0) {
        const status = pameldingsstatus(arrangement);
        await varsleAvbud(arrangement, tokens, {
          mangler: status.apen ? status.mangler : null,
          oppgaver: arrangement.oppgaver_totalt > 0,
        });
      }
    } catch (feil) {
      console.error("Kunne ikke sende avbudsvarsel", feil);
    }
  }

  if (arrangement) {
    revalidatePath("/");
    revalidatePath(`/arrangement/${arrangement.slug}`);
    revalidatePath("/admin");
    revalidatePath("/admin/arrangementer");
  }

  return { ok: true };
}
