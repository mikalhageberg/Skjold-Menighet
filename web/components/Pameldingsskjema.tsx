"use client";

import { useActionState, type ReactNode } from "react";
import { useFormStatus } from "react-dom";
import { meldPa, type Skjemastatus } from "@/app/arrangement/[slug]/actions";
import { Ruter } from "@/components/Glass";
import type { ArrangementMedAntall, OppgaveValg } from "@skjold/delt";

const START: Skjemastatus = { steg: "skjema" };

/**
 * Å si ja til en vakt. Man melder bare på seg selv — ingen skal kunne
 * sette naboen opp til å bake kaker — så skjemaet er ett navn, eventuelt
 * et nummer, og hva man tar med seg.
 */
export function Pameldingsskjema({
  arrangement,
  oppgaver,
  stengt,
}: {
  arrangement: ArrangementMedAntall;
  oppgaver: OppgaveValg[];
  /** Vises i stedet for skjemaet når man ikke kan melde seg. */
  stengt: ReactNode;
}) {
  const [status, send] = useActionState(meldPa, START);

  if (status.steg === "kvittert") {
    return <Kvittering arrangement={arrangement} plasser={status.plasser} />;
  }

  if (stengt) return stengt;

  const feltfeil = status.feltfeil ?? {};

  return (
    <form action={send} className="skjema" noValidate>
      <input type="hidden" name="slug" value={arrangement.slug} />
      <h2 className="bolk__tittel">Jeg kan hjelpe</h2>

      {status.feil && (
        <p className="notis notis--fare" role="alert">
          {status.feil}{" "}
          {status.oppgaverEndret && (
            <a href={`/arrangement/${arrangement.slug}#meld-pa`}>Se hva som er ledig nå</a>
          )}
        </p>
      )}

      <section className="bolk">
        <p className="felt__hjelp">
          {arrangement.krev_telefon || arrangement.krev_epost
            ? "Til denne oppgaven trenger den ansvarlige å kunne nå deg."
            : "Navnet ditt er alt vi trenger."}
        </p>

        <div className={`felt${feltfeil.navn ? " felt--feil" : ""}`}>
          <label className="felt__etikett" htmlFor="navn">
            Navn
          </label>
          <input
            id="navn"
            name="navn"
            className="felt__inn"
            autoComplete="name"
            required
          />
          {feltfeil.navn && <p className="felt__feil">{feltfeil.navn}</p>}
        </div>

        {(arrangement.krev_telefon || arrangement.krev_epost) && (
          <div className="rad2">
            {arrangement.krev_telefon && (
              <div className={`felt${feltfeil.telefon ? " felt--feil" : ""}`}>
                <label className="felt__etikett" htmlFor="telefon">
                  Telefon
                </label>
                <input
                  id="telefon"
                  name="telefon"
                  type="tel"
                  inputMode="tel"
                  className="felt__inn"
                  autoComplete="tel"
                  required
                />
                {feltfeil.telefon && <p className="felt__feil">{feltfeil.telefon}</p>}
              </div>
            )}

            {arrangement.krev_epost && (
              <div className={`felt${feltfeil.epost ? " felt--feil" : ""}`}>
                <label className="felt__etikett" htmlFor="epost">
                  E-post
                </label>
                <input
                  id="epost"
                  name="epost"
                  type="email"
                  inputMode="email"
                  className="felt__inn"
                  autoComplete="email"
                  required
                />
                <p className="felt__hjelp">Brukes hvis den ansvarlige må sende ut noe.</p>
                {feltfeil.epost && <p className="felt__feil">{feltfeil.epost}</p>}
              </div>
            )}
          </div>
        )}

        {/* Nummeret er gitt for at den ansvarlige skal kunne ringe. Skal de
            andre frivillige få se det også, må man si ja til det selv. */}
        {arrangement.krev_telefon && (
          <div className="valg__post">
            <label className="avkryss">
              <input
                type="checkbox"
                className="avkryss__boks"
                name="del_nummer"
                value="på"
              />
              <span className="avkryss__tekst">
                Vis nummeret mitt til de andre frivillige
              </span>
            </label>
            <p className="felt__hjelp valg__hjelp">
              Da kan dere avtale dere imellom hvem som tar med hva. Lar du den stå tom, er
              det bare den ansvarlige som ser nummeret ditt.
            </p>
          </div>
        )}
      </section>

      {oppgaver.length > 0 && (
        <fieldset className={`felt oppgavevalg${feltfeil.oppgaver ? " felt--feil" : ""}`}>
          <legend className="felt__etikett">Hva vil du ta?</legend>
          <p className="felt__hjelp">Velg så mange du vil. Det som er tatt, er grået ut.</p>
          {oppgaver.map((o) => {
            const tatt = o.ledige === 0;
            return (
              <label
                key={o.id}
                className={`oppgavevalg__post${tatt ? " oppgavevalg__post--tatt" : ""}`}
              >
                <input
                  type="checkbox"
                  className="avkryss__boks"
                  name="oppgaver"
                  value={o.id}
                  disabled={tatt}
                />
                <span className="oppgavevalg__tekst">
                  <strong>{o.tittel}</strong>
                  {o.beskrivelse && <span className="stille">{o.beskrivelse}</span>}
                  <span className="stille">
                    {tatt
                      ? "Tatt"
                      : o.plasser > 1
                        ? `${o.ledige} av ${o.plasser} plasser ledig`
                        : "Ledig"}
                  </span>
                </span>
              </label>
            );
          })}
          {feltfeil.oppgaver && <p className="felt__feil">{feltfeil.oppgaver}</p>}
        </fieldset>
      )}

      <Send />
    </form>
  );
}

function Send() {
  const { pending } = useFormStatus();
  return (
    <div className="skjema__send">
      <button type="submit" className="knapp" disabled={pending}>
        {pending ? "Sender …" : "Jeg kan hjelpe"}
      </button>
    </div>
  );
}

function Kvittering({
  arrangement,
  plasser,
}: {
  arrangement: ArrangementMedAntall;
  plasser: number;
}) {
  return (
    <div className="kvittert inn" role="status">
      <Ruter arrangement={arrangement} mine={plasser} store />
      <p className="merke">Du står på lista</p>
      <h2 className="kvittering__tittel">Takk for at du stiller.</h2>
      <p>
        {arrangement.ansvarlig_navn
          ? `${arrangement.ansvarlig_navn} tar kontakt hvis noe endrer seg.`
          : "Den ansvarlige tar kontakt hvis noe endrer seg."}{" "}
        Har du appen, får du en påminnelse dagen før.
      </p>
    </div>
  );
}
