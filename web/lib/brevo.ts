import "server-only";
import { readFile } from "node:fs/promises";
import path from "node:path";
import type { ArrangementMedAntall } from "@skjold/delt";

/**
 * E-post via Brevo (transactional API v3).
 *
 * E-post til de frivillige går bare når den ansvarlige selv sender en
 * beskjed fra admin. Alt som går ut av seg selv til dem — påminnelsen dagen
 * før, nye oppgaver, avbud — er push til appen, som er det de leser.
 *
 * Det eneste som går av seg selv på e-post, går til de ansvarlige: svar fra
 * de frivillige, og hvem som har bedt om Android-appen. Begge samles opp av
 * timesjobben, så det blir høyst én e-post i timen. I tillegg kommer
 * invitasjonen til nye administratorer, som en superadmin sender.
 *
 * Uten BREVO_API_KEY logges meldingene til konsollen i stedet for å sendes,
 * slik at resten av appen fungerer før nøkkelen er på plass.
 */

const API = "https://api.brevo.com/v3/smtp/email";

type Mottaker = { email: string; name?: string };

type Grunn =
  | "ingen mottakere"
  | "ugyldig adresse"
  | "ikke konfigurert"
  | "avvist av brevo"
  | "nettverksfeil";

/** `content` er base64, slik Brevo vil ha det. */
type Vedlegg = { name: string; content: string };

type Utsending = {
  til: Mottaker;
  emne: string;
  html: string;
  svarTil?: Mottaker;
  vedlegg?: Vedlegg[];
};

/**
 * Én utsending til mange: hvor mange kom fram, hvem som ikke fikk den — og
 * `grunn` når ingenting i det hele tatt ble forsøkt sendt.
 */
export type Utsendingssvar = {
  sendt: number;
  feilet: { epost: string; grunn: Grunn }[];
  grunn?: "ingen mottakere" | "ikke konfigurert";
};

export function harBrevo() {
  return Boolean(process.env.BREVO_API_KEY);
}

function avsender() {
  return {
    name: process.env.BREVO_SENDER_NAME || "Skjold menighet",
    email: process.env.BREVO_SENDER_EMAIL || "post@skjold-menighet.no",
  };
}

/** Én e-post til én mottaker. Flere om gangen går gjennom sendTilHver. */
export async function sendEpost({
  til,
  emne,
  html,
  svarTil,
  vedlegg,
}: Utsending): Promise<{ sendt: true } | { sendt: false; grunn: Grunn }> {
  if (!til.email || !til.email.includes("@"))
    return { sendt: false, grunn: "ugyldig adresse" as const };

  if (!harBrevo()) {
    console.info(`[brevo] Ikke konfigurert. Ville sendt «${emne}» til ${til.email}`);
    return { sendt: false, grunn: "ikke konfigurert" as const };
  }

  try {
    const svar = await fetch(API, {
      method: "POST",
      headers: {
        "api-key": process.env.BREVO_API_KEY!,
        "content-type": "application/json",
        accept: "application/json",
      },
      body: JSON.stringify({
        sender: avsender(),
        to: [til],
        subject: emne,
        htmlContent: html,
        ...(svarTil ? { replyTo: svarTil } : {}),
        ...(vedlegg?.length ? { attachment: vedlegg } : {}),
      }),
    });

    if (!svar.ok) {
      const tekst = await svar.text();
      console.error(`[brevo] ${svar.status}: ${tekst}`);
      return { sendt: false, grunn: "avvist av brevo" as const };
    }
    return { sendt: true as const };
  } catch (feil) {
    console.error("[brevo] Nettverksfeil", feil);
    return { sendt: false, grunn: "nettverksfeil" as const };
  }
}

/**
 * Samme melding til flere — som én e-post per mottaker, ikke én e-post med
 * hele lista i `to`. Brevo setter alle adressene i `to` i To-feltet, så en
 * felles utsending ville vist e-postadressen til hver frivillig til alle de
 * andre. Vi lover det motsatte på /personvern.
 *
 * Lista er kort — de som har sagt ja til én oppgave — så det holder å sende
 * dem etter tur. Faller én ut, går resten likevel, og den som ikke fikk
 * meldingen kommer tilbake i svaret så den ansvarlige kan ta den for hånd.
 */
async function sendTilHver(
  mottakere: Mottaker[],
  utsending: Omit<Utsending, "til">,
): Promise<Utsendingssvar> {
  if (mottakere.length === 0) return { sendt: 0, feilet: [], grunn: "ingen mottakere" };

  // Er ikke Brevo satt opp, sier vi det én gang i stedet for én gang per navn.
  if (!harBrevo()) {
    console.info(
      `[brevo] Ikke konfigurert. Ville sendt «${utsending.emne}» til ${mottakere
        .map((m) => m.email)
        .join(", ")} — én e-post hver.`,
    );
    return { sendt: 0, feilet: [], grunn: "ikke konfigurert" };
  }

  let sendt = 0;
  const feilet: { epost: string; grunn: Grunn }[] = [];

  for (const til of mottakere) {
    const svar = await sendEpost({ ...utsending, til });
    if (svar.sendt) sendt++;
    else feilet.push({ epost: til.email, grunn: svar.grunn });
  }

  return { sendt, feilet };
}

/* ── Maler ───────────────────────────────────────────────────────────── */

function ramme(innhold: string, fotnote = "Du får denne fordi du står oppført som frivillig.") {
  return `<div style="font-family:Georgia,'Times New Roman',serif;color:#16302A;background:#EFF2EE;padding:32px 16px">
  <div style="max-width:520px;margin:0 auto;background:#FAFBF8;border:1px solid #D2DAD4;padding:32px">
    ${innhold}
    <hr style="border:none;border-top:1px solid #D2DAD4;margin:28px 0 16px">
    <p style="font-size:13px;color:#3E5B53;margin:0;font-family:Helvetica,Arial,sans-serif">
      Skjold menighet · ${fotnote}
    </p>
  </div>
</div>`;
}

function esc(s: string) {
  return s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
}

/** Meldingen den ansvarlige skriver selv og sender til dem som har sagt ja. */
export async function sendTilFrivillige(
  arrangement: ArrangementMedAntall,
  mottakere: Mottaker[],
  emne: string,
  tekst: string,
) {
  const avsnitt = tekst
    .split(/\n{2,}/)
    .map((p) => `<p style="margin:0 0 14px;line-height:1.6">${esc(p).replace(/\n/g, "<br>")}</p>`)
    .join("");

  return sendTilHver(mottakere, {
    emne,
    svarTil: arrangement.ansvarlig_epost
      ? { email: arrangement.ansvarlig_epost, name: arrangement.ansvarlig_navn ?? undefined }
      : undefined,
    html: ramme(`
      <p style="font-size:13px;letter-spacing:.08em;text-transform:uppercase;color:#3E5B53;margin:0 0 8px;font-family:Helvetica,Arial,sans-serif">${esc(
        arrangement.tittel,
      )}</p>
      <h1 style="font-size:24px;margin:0 0 20px;font-weight:600">${esc(emne)}</h1>
      ${avsnitt}
    `),
  });
}

const VEILEDNING = "skjold-veiledning-administratorer.pdf";

/**
 * Veiledningen til nye administratorer. Lages av verktoy/lag-adminveiledning.py.
 *
 * Railway starter serveren fra roten av repoet, `npm run dev` fra web/, så
 * begge steder prøves. Mangler fila, går invitasjonen uten: lenken er
 * viktigere enn vedlegget.
 */
async function lesVeiledning(): Promise<Vedlegg[]> {
  for (const mappe of ["vedlegg", "web/vedlegg"]) {
    try {
      const fil = await readFile(path.join(process.cwd(), mappe, VEILEDNING));
      return [{ name: VEILEDNING, content: fil.toString("base64") }];
    } catch {
      // Prøv neste sted.
    }
  }
  console.error(`[brevo] Fant ikke ${VEILEDNING}. Invitasjonen går uten vedlegg.`);
  return [];
}

/**
 * Invitasjonen til en ny administrator, med lenken der hun lager brukeren,
 * og veiledningen vedlagt.
 */
export async function sendAdmininvitasjon(
  epost: string,
  lenke: string,
  invitertAv: string,
  dager: number,
  superadmin: boolean,
) {
  const trygg = esc(lenke);
  const vedlegg = await lesVeiledning();

  return sendEpost({
    til: { email: epost },
    vedlegg,
    emne: "Du er invitert som administrator i Skjold menighet",
    html: ramme(
      `
      <p style="font-size:13px;letter-spacing:.08em;text-transform:uppercase;color:#3E5B53;margin:0 0 8px;font-family:Helvetica,Arial,sans-serif">Skjold menighet</p>
      <h1 style="font-size:24px;margin:0 0 20px;font-weight:600">Opprett brukeren din</h1>
      <p style="margin:0 0 14px;line-height:1.6">${esc(
        invitertAv,
      )} har invitert deg som ${superadmin ? "superadmin" : "administrator"}. Da kan du legge inn arrangementer, se hvem som har meldt seg, og sende beskjeder til dem.${
        superadmin ? " Du kan også invitere og fjerne andre administratorer." : ""
      }</p>
      <p style="margin:0 0 20px">
        <a href="${trygg}" style="display:inline-block;background:#16302A;color:#FAFBF8;text-decoration:none;padding:14px 24px;font-family:Helvetica,Arial,sans-serif;font-size:16px">Velg passord</a>
      </p>
      <p style="margin:0 0 14px;line-height:1.6">Brukernavnet ditt blir <strong>${esc(
        epost,
      )}</strong>. Lenken virker i ${dager} dager og kan brukes én gang. Ikke send den videre.</p>
      ${
        vedlegg.length > 0
          ? `<p style="margin:0 0 14px;line-height:1.6">Veiledningen som ligger ved, viser hvordan du lager arrangementer, sender beskjeder og bruker appen som administrator.</p>`
          : ""
      }
      <p style="margin:0;line-height:1.6;font-size:14px;color:#3E5B53">Virker ikke knappen, kan du kopiere denne adressen inn i nettleseren:<br><span style="word-break:break-all">${trygg}</span></p>
    `,
      "Kjenner du ikke til dette, kan du se bort fra e-posten.",
    ),
  });
}

/** Lenken til Android-appen, til én som er lagt inn i den lukkede testen. */
export async function sendTestlenke(epost: string, lenke: string) {
  const trygg = esc(lenke);

  return sendEpost({
    til: { email: epost },
    emne: "Her er lenken til Skjold menighet-appen",
    html: ramme(
      `
      <p style="font-size:13px;letter-spacing:.08em;text-transform:uppercase;color:#3E5B53;margin:0 0 8px;font-family:Helvetica,Arial,sans-serif">Skjold menighet</p>
      <h1 style="font-size:24px;margin:0 0 20px;font-weight:600">Appen er klar til deg</h1>
      <p style="margin:0 0 14px;line-height:1.6">Du er lagt inn som tester, og kan nå hente appen i Google Play.</p>
      <p style="margin:0 0 20px">
        <a href="${trygg}" style="display:inline-block;background:#16302A;color:#FAFBF8;text-decoration:none;padding:14px 24px;font-family:Helvetica,Arial,sans-serif;font-size:16px">Hent appen i Google Play</a>
      </p>
      <p style="margin:0 0 14px;line-height:1.6">Åpne lenken på telefonen din, og pass på at Google Play er logget inn med <strong>${esc(
        epost,
      )}</strong> — det er den adressen som er lagt inn i testen. Med en annen adresse finner ikke Play appen.</p>
      <p style="margin:0;line-height:1.6;font-size:14px;color:#3E5B53">Virker ikke knappen, kan du kopiere denne adressen inn i nettleseren:<br>${trygg}</p>
    `,
      "Du får denne fordi du ba om lenken til appen på nettsidene våre.",
    ),
  });
}

/**
 * «Noen har bedt om Android-appen» — beskjeden til den ansvarlige.
 *
 * Går fra timesjobben, ikke fra selve påmeldingen, og samler alle som har
 * meldt seg siden sist i én e-post. Adressene står i den, så man ser om
 * det er folk fra menigheten eller søppel uten å måtte logge inn først.
 */
export async function sendNyeTestere(
  mottaker: string,
  adresser: string[],
  adminLenke: string | null,
) {
  const antall = adresser.length;
  const emne =
    antall === 1
      ? "Én har bedt om Android-appen"
      : `${antall} har bedt om Android-appen`;

  const liste = adresser
    .map(
      (e) =>
        `<li style="margin-bottom:6px;font-family:Helvetica,Arial,sans-serif;font-size:15px">${esc(
          e,
        )}</li>`,
    )
    .join("");

  const knapp = adminLenke
    ? `<p style="margin:0 0 14px">
         <a href="${esc(adminLenke)}" style="display:inline-block;background:#16302A;color:#FAFBF8;text-decoration:none;padding:14px 24px;font-family:Helvetica,Arial,sans-serif;font-size:16px">Åpne lista</a>
       </p>`
    : `<p style="margin:0 0 14px;line-height:1.6">Lista ligger på <strong>/android</strong>.</p>`;

  return sendEpost({
    til: { email: mottaker },
    emne,
    html: ramme(
      `
      <p style="font-size:13px;letter-spacing:.08em;text-transform:uppercase;color:#3E5B53;margin:0 0 8px;font-family:Helvetica,Arial,sans-serif">Lukket test i Google Play</p>
      <h1 style="font-size:24px;margin:0 0 20px;font-weight:600">${esc(emne)}</h1>
      <ul style="margin:0 0 20px;padding-left:20px">${liste}</ul>
      ${knapp}
      <p style="margin:0;line-height:1.6;font-size:14px;color:#3E5B53">Last ned CSV-fila, last den opp i Play Console, og trykk «Lagt til alle foreløpige e-poster». Da får de lenken til appen.</p>
    `,
      "Du får denne fordi du står som ansvarlig for appen.",
    ),
  });
}

/**
 * Svar de frivillige har skrevet til den ansvarlige i appen, samlet i én
 * e-post per arrangement. Timesjobben sender den, så det blir høyst én
 * e-post i timen uansett hvor mange som svarer.
 *
 * Svarene står i e-posten, ikke bare en lenke: den ansvarlige er ofte en
 * frivillig uten innlogging i admin.
 */
export async function sendNyeSvar(
  mottaker: Mottaker,
  arrangement: ArrangementMedAntall,
  svar: { navn: string; tekst: string; telefon: string | null }[],
  adminLenke: string | null,
) {
  const emne =
    svar.length === 1
      ? `${svar[0].navn} har svart om ${arrangement.tittel.toLowerCase()}`
      : `${svar.length} svar om ${arrangement.tittel.toLowerCase()}`;

  const poster = svar
    .map(
      (s) => `
      <div style="border-left:3px solid #8F6716;padding:4px 0 4px 14px;margin:0 0 18px">
        <p style="margin:0 0 6px;font-family:Helvetica,Arial,sans-serif;font-size:14px;font-weight:600">${esc(
          s.navn,
        )}${
          s.telefon
            ? ` · <a href="tel:${esc(s.telefon.replace(/\s/g, ""))}" style="color:#8F6716">${esc(s.telefon)}</a>`
            : ""
        }</p>
        <p style="margin:0;line-height:1.6">${esc(s.tekst).replace(/\n/g, "<br>")}</p>
      </div>`,
    )
    .join("");

  const knapp = adminLenke
    ? `<p style="margin:0 0 14px">
         <a href="${esc(adminLenke)}" style="display:inline-block;background:#16302A;color:#FAFBF8;text-decoration:none;padding:14px 24px;font-family:Helvetica,Arial,sans-serif;font-size:16px">Åpne arrangementet</a>
       </p>`
    : "";

  return sendEpost({
    til: mottaker,
    emne,
    html: ramme(
      `
      <p style="font-size:13px;letter-spacing:.08em;text-transform:uppercase;color:#3E5B53;margin:0 0 8px;font-family:Helvetica,Arial,sans-serif">${esc(
        arrangement.tittel,
      )}</p>
      <h1 style="font-size:24px;margin:0 0 20px;font-weight:600">${esc(emne)}</h1>
      ${poster}
      ${knapp}
      <p style="margin:0;line-height:1.6;font-size:14px;color:#3E5B53">Bare du ser disse svarene — de andre på lista gjør ikke det. Vil du svare alle, skriv en ny beskjed fra arrangementet i admin. Vil du svare én, ring eller ta det når dere møtes.</p>
    `,
      "Du får denne fordi du står som ansvarlig for arrangementet.",
    ),
  });
}
