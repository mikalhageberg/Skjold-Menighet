import type { Metadata } from "next";

export const metadata: Metadata = {
  title: "Personvern",
  description:
    "Hva Skjold menighet lagrer om deg når du melder deg som frivillig, hvem som ser det, og hvordan du får det slettet.",
};

/** Datoen teksten sist ble endret. Oppdater den når innholdet endres. */
const SIST_ENDRET = "20. desember 2026";

/**
 * Personvernerklæringen. Både App Store og Google Play krever at den ligger
 * på en offentlig adresse, og appen lenker hit fra velkomsten og fra Mine
 * vakter — Apple krever at den er tilgjengelig inne i appen også.
 *
 * Teksten beskriver det koden faktisk gjør. Endrer dere hva som lagres eller
 * deles, må den endres i samme slengen.
 */
export default function Personvern() {
  return (
    <div className="side">
      <article className="brodtekst">
        <p className="merke">Sist endret {SIST_ENDRET}</p>
        <h1 className="brodtekst__tittel">Personvern</h1>

        <p className="brodtekst__ingress">
          Denne appen er en vaktliste for frivillige i Skjold menighet. Vi lagrer så lite som
          mulig, og her står det nøyaktig hva det er.
        </p>

        <h2>Hvem er ansvarlig</h2>
        <p>
          Behandlingsansvarlig er Skjold menighet. Spørsmål om personvern, innsyn eller
          sletting rettes til Mikal Hageberg på{" "}
          <a href="mailto:mikal.hageberg@gmail.com">mikal.hageberg@gmail.com</a>.
        </p>

        <h2>Det som bare ligger på telefonen din</h2>
        <p>
          Første gang du åpner appen, skriver du navnet ditt. Telefonnummer og e-postadresse
          er frivillig. Dette blir liggende <em>på telefonen din</em> — vi får det ikke, og
          det sendes ingen steder før du selv sier ja til en oppgave. Det samme gjelder lista
          over vaktene dine. Når du melder deg, velger du selv om telefonnummer og
          e-postadresse skal være med.
        </p>
        <p>
          Sletter du appen, er alt dette borte. Lista over vakter rydder seg dessuten selv en
          uke etter at en oppgave har vært.
        </p>

        <h2>Det vi lagrer når du sier ja til en oppgave</h2>
        <table className="tabell tabell--tekst">
          <tbody>
            <tr>
              <th scope="row">Navn</th>
              <td>Alltid. Uten navn er en vaktliste ubrukelig.</td>
            </tr>
            <tr>
              <th scope="row">Telefonnummer</th>
              <td>
                Når oppgaven krever det, eller når du selv velger å dele det i påmeldingen.
                Det er for at den ansvarlige skal kunne nå deg — for eksempel hvis noe
                flyttes på kort varsel.
              </td>
            </tr>
            <tr>
              <th scope="row">E-postadresse</th>
              <td>
                Når oppgaven krever det, eller når du selv velger å dele den. Den brukes til
                beskjeder i forkant.
              </td>
            </tr>
            <tr>
              <th scope="row">Oppgaver</th>
              <td>
                Hvilke oppgaver du har tatt, for eksempel «Bake kake». Påmeldinger fra før
                oppgavene fantes, kan i stedet ha det du skrev i feltet «Jeg bidrar med».
              </td>
            </tr>
            <tr>
              <th scope="row">Tidspunkt</th>
              <td>Når du meldte deg, og eventuelt når du meldte avbud.</td>
            </tr>
          </tbody>
        </table>
        <p>
          Behandlingsgrunnlaget er samtykket ditt: du velger selv å si ja til en oppgave, og
          kan trekke det tilbake ved å melde avbud i appen eller ta kontakt med oss.
        </p>

        <h2>Beskjeder og svar</h2>
        <p>
          Den ansvarlige for et arrangement kan skrive beskjeder til alle som har sagt ja,
          for eksempel om hvor dere møtes. Beskjedene står på arrangementet i appen, og bare de
          som har meldt seg, ser dem.
        </p>
        <p>
          Du kan svare den ansvarlige fra appen. Da lagrer vi det du skriver, navnet fra
          påmeldingen din og når du skrev det. <strong>Svaret ser bare den ansvarlige og
          administratorene i menigheten</strong>, ikke de andre frivillige. Den ansvarlige
          får det også på e-post, om hun ikke har valgt å bare få varsel i appen. Det er ingen
          gruppechat: de frivillige kan ikke skrive til hverandre gjennom appen.
        </p>
        <p>
          Skriv ikke mer om deg selv eller andre enn det som trengs for oppgaven. Det gjelder
          særlig helse. Trenger den ansvarlige å vite noe slikt, er det bedre å ringe.
        </p>

        <h2>Hvis du ber om Android-appen</h2>
        <p>
          Android-appen er ennå på test hos Google Play, og Google slipper bare inn
          adresser som er meldt inn på forhånd. Ber du om den på nedlastingssiden, lagrer
          vi e-postadressen din, og tidspunktet du oppga den.
        </p>
        <p>
          Adressen brukes til to ting og ikke noe annet: å gi deg tilgang til testen, og å
          sende deg lenken til appen. Den lastes opp i Play Console, som er Googles verktøy
          for utviklere. Vil du ut av lista igjen, ta kontakt, så sletter vi adressen.
          Behandlingsgrunnlaget er samtykket ditt — du oppgir adressen selv, for å få
          appen.
        </p>

        <h2>Varsler</h2>
        <p>
          Sier du ja til varsler, lagrer vi en kode som identifiserer akkurat den
          app-installasjonen, hvilken type telefon det er, og hvilke grupper du har valgt å
          følge (for eksempel kirkekaffe eller seniortreff). Er du ikke administrator, er
          koden ikke knyttet til navnet ditt. Vi bruker den til dette, og ikke noe annet:
        </p>
        <ul>
          <li>når det legges ut en ny oppgave som trenger folk, i en gruppe du følger</li>
          <li>når noen melder avbud i en gruppe du følger, så det trengs en avløser</li>
          <li>dagen før en vakt du selv har sagt ja til</li>
          <li>
            beskjeder de ansvarlige i menigheten sender selv — til alle, til gruppene du
            følger, eller til alle påmeldte til noe du har sagt ja til
          </li>
        </ul>
        <p>
          Den som er ansvarlig for et arrangement, får varsel når noen melder seg på, melder
          avbud eller skriver til henne. Varselet sier hva som har skjedd, men ikke hvem det
          gjelder. For at det skal nå fram, er koden til telefonen knyttet til brukeren så
          lenge man er logget inn som administrator i appen. Det gjelder bare administratorer.
        </p>
        <p>
          Hvilke grupper du følger, endrer du under Mine vakter. Velger du ingen, får du bare
          varsler om det du selv har sagt ja til.
        </p>
        <p>
          Varslene du har fått, samles under Varsler i appen. For å kunne vise dem der, tar vi
          vare på hvert varsel — tittel, tekst og når det ble sendt — sammen med koden til
          telefonene det gikk til. Varsler om et arrangement slettes automatisk 30 dager etter
          arrangementet, og andre varsler 30 dager etter at de ble sendt — både hos oss og på
          telefonen.
        </p>
        <p>
          Du kan når som helst skru av varsler i innstillingene på telefonen, og fortsatt
          bruke appen som før.
        </p>

        <h2>Hvem ser hva</h2>
        <p>
          <strong>Navnet ditt og oppgavene du har tatt</strong> står på arrangementet, synlig for alle
          som har adressen til den — også utenfor appen. Det er gjort med vilje: det er
          lettere å melde seg når man ser hvem andre som stiller, og lettere å se at det
          fortsatt trengs noen. Sidene er merket slik at søkemotorer ikke skal indeksere dem.
        </p>
        <p>
          <strong>Telefonnummeret ditt</strong> vises bare når alle tre stemmer samtidig:
        </p>
        <ol>
          <li>du har delt nummeret ditt i påmeldingen,</li>
          <li>du har krysset av for å dele det — det er avslått med mindre du gjør det,</li>
          <li>og den som ser lista står selv oppført på den samme oppgaven.</li>
        </ol>
        <p>
          <strong>E-postadressen din</strong> deles aldri med andre frivillige. Den er bare
          synlig for de ansvarlige i menigheten.
        </p>
        <p>
          <strong>Administratorene i menigheten</strong> ser alle påmeldingene med telefon og
          e-post, slik at de kan nå deg. Det gjør de på nettsiden, og i appen når de har logget
          inn med brukernavn og passord. Opplysningene hentes fra oss hver gang og lagres ikke
          på telefonen deres. Logger en administrator ut, eller står innloggingen ubrukt i 60
          dager, slutter den å virke.
        </p>
        <p>
          Om administratorene selv lagrer vi navn, e-post og telefonnummer, som de oppgir når
          de oppretter brukeren sin, når de sist logget inn, og om de vil ha svar fra de
          frivillige på e-post eller bare som varsel. Navnet og e-postadressen til
          den ansvarlige står åpent på arrangementet. Telefonnummeret vises bare i appen, for
          dem som har meldt seg på. En invitasjon som ikke blir brukt, slettes senest 30 dager
          etter at den har gått ut.
        </p>
        <p>
          Vi selger ingenting videre, viser ingen reklame, og har verken sporing eller
          analyseverktøy i appen eller på nettsidene.
        </p>

        <h2>Andre som behandler opplysninger for oss</h2>
        <table className="tabell tabell--tekst">
          <tbody>
            <tr>
              <th scope="row">Railway</th>
              <td>Driver serveren og databasen. Serverne står i Amsterdam.</td>
            </tr>
            <tr>
              <th scope="row">Expo</th>
              <td>
                Sender varslene videre til Apple og Google. Får bare koden som identifiserer
                telefonen, og teksten i varselet. Amerikansk tjeneste.
              </td>
            </tr>
            <tr>
              <th scope="row">Brevo</th>
              <td>
                Sender e-post: beskjeder en ansvarlig selv skriver, lenken til
                Android-appen til dem som har bedt om den, invitasjoner til nye
                administratorer, og svarene du skriver til den
                ansvarlige i appen. Svarene samles opp og sendes til den ansvarlige
                høyst én gang i timen.
              </td>
            </tr>
            <tr>
              <th scope="row">Google</th>
              <td>
                Lager illustrasjonsbildet til en oppgave ut fra navnet på den — dit sendes
                ingen personopplysninger. Har du bedt om Android-appen, lastes e-postadressen din i
                tillegg opp i Google Play Console, som er der testgruppen administreres.
              </td>
            </tr>
          </tbody>
        </table>

        <h2>Hvor opplysningene ligger</h2>
        <p>
          Serveren og databasen står i Amsterdam, altså innenfor EØS. Navnet ditt, og
          eventuelt nummeret eller adressen din, forlater ikke Europa.
        </p>
        <p>
          Ett unntak: selve varslene går gjennom Expo og videre til Apple og Google, som er
          amerikanske. Det som sendes den veien er koden som identifiserer telefonen din og
          teksten i varselet — ikke navnet ditt. Vil du unngå det, kan du la være å si ja til
          varsler, og bruke appen som før.
        </p>
        <p>
          Det samme gjelder e-postadressen din hvis du har bedt om Android-appen: den
          lastes opp i Google Play Console for at Google skal slippe deg inn i testen.
        </p>

        <h2>Hvor lenge vi lagrer det</h2>
        <p>
          Påmeldingen din blir stående til 30 dager etter arrangementet, slik at menigheten
          vet hvem som stilte. Da slettes arrangementet automatisk, og lista over frivillige
          med navn, telefonnummer og e-postadresse forsvinner sammen med det. En ansvarlig
          kan også slette det før.
        </p>
        <p>
          Varslene som vises under Varsler i appen, slettes automatisk 30 dager etter
          arrangementet de gjelder. Varsler som ikke gjelder et arrangement, slettes når de
          er 30 dager gamle.
        </p>
        <p>
          Beskjeder fra den ansvarlige, og svarene på dem, slettes automatisk 30 dager etter
          arrangementet. Det som er sendt på e-post, ligger i innboksen til den ansvarlige til
          hun eller han sletter det.
        </p>
        <p>
          Har du bedt om Android-appen, blir e-postadressen din stående så lenge appen er
          på lukket test — Google må ha lista for at du skal beholde tilgangen. Går appen
          ut i vanlig utgivelse, trengs den ikke lenger, og den slettes.
        </p>

        <h2>Rettighetene dine</h2>
        <p>
          Du har rett til å få vite hva vi har lagret om deg, få det rettet, få det slettet,
          og til å protestere mot behandlingen. Ta kontakt med oss, så ordner vi det.
        </p>
        <p>
          Vil du bare av en vakt, er det raskest å melde avbud i appen — da får de andre
          samtidig beskjed om at det trengs en avløser.
        </p>
        <p>
          Mener du at vi behandler opplysninger om deg på en måte som ikke er i orden, kan du
          klage til Datatilsynet.
        </p>

        <h2>Barn</h2>
        <p>
          Appen er laget for voksne frivillige. Er den frivillige under 15 år, bør en
          foresatt være med på avgjørelsen om å melde seg.
        </p>

        <h2>Endringer</h2>
        <p>
          Endrer vi hva som lagres eller deles, endrer vi denne teksten samtidig, og setter ny
          dato øverst.
        </p>
      </article>
    </div>
  );
}
