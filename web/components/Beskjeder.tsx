"use client";

import { useActionState, useEffect, useRef, useState } from "react";
import { useFormStatus } from "react-dom";
import { MAKS_BESKJED, dato, klokka, ukedag } from "@skjold/delt";
import {
  sendBeskjedAction,
  slettBeskjedAction,
  type BeskjedSvar,
} from "@/app/admin/actions";

const START: BeskjedSvar = { ok: true };

export type Hendelse =
  | { type: "beskjed"; id: string; tittel: string | null; tekst: string; fra: string | null; opprettet: string }
  | { type: "svar"; id: string; navn: string; tekst: string; telefon: string | null; opprettet: string };

/**
 * Beskjeder til de påmeldte, og det de har svart, i én tidslinje.
 *
 * Beskjedene ser alle på lista i appen. Svarene ser bare den ansvarlige:
 * de står her, og går på e-post til den ansvarlige én gang i timen.
 */
export function Beskjeder({
  arrangementId,
  hendelser,
  antallFrivillige,
  antallTelefoner,
  antallEpost,
  ansvarlig,
}: {
  arrangementId: string;
  hendelser: Hendelse[];
  antallFrivillige: number;
  antallTelefoner: number;
  antallEpost: number;
  ansvarlig: string | null;
}) {
  // Nyeste nederst, som i en meldingsapp: start der.
  const liste = useRef<HTMLOListElement>(null);
  useEffect(() => {
    if (liste.current) liste.current.scrollTop = liste.current.scrollHeight;
  }, [hendelser.length]);

  return (
    <div style={{ display: "grid", gap: "2rem" }}>
      {hendelser.length > 0 && (
        <ol ref={liste} className="samtale" aria-label="Beskjeder og svar">
          {hendelser.map((h) => (
            <li key={`${h.type}-${h.id}`} className={`samtale__post samtale__post--${h.type}`}>
              <p className="samtale__avsender">
                {h.type === "beskjed"
                  ? `${h.fra ?? "Den ansvarlige"} · til alle på lista`
                  : `${h.navn} · bare til den ansvarlige`}
              </p>
              <div className="samtale__boble">
                {h.type === "beskjed" && h.tittel && (
                  <p className="samtale__tittel">{h.tittel}</p>
                )}
                {h.tekst.split(/\n{2,}/).map((avsnitt, i) => (
                  <p key={i} className="samtale__tekst">
                    {avsnitt}
                  </p>
                ))}
              </div>
              <div className="samtale__under">
                <span>{tid(h.opprettet)}</span>
                {h.type === "svar" && h.telefon && (
                  <a href={`tel:${h.telefon.replace(/\s/g, "")}`}>Ring {h.telefon}</a>
                )}
                {h.type === "beskjed" && <SlettBeskjed id={h.id} arrangementId={arrangementId} />}
              </div>
            </li>
          ))}
        </ol>
      )}

      {antallFrivillige === 0 ? (
        <p className="stille">
          Så snart noen har meldt seg, kan du skrive en beskjed til alle på lista herfra.
        </p>
      ) : (
        <BeskjedSkjema
          arrangementId={arrangementId}
          antallTelefoner={antallTelefoner}
          antallEpost={antallEpost}
          antallFrivillige={antallFrivillige}
          ansvarlig={ansvarlig}
        />
      )}
    </div>
  );
}

function BeskjedSkjema({
  arrangementId,
  antallTelefoner,
  antallEpost,
  antallFrivillige,
  ansvarlig,
}: {
  arrangementId: string;
  antallTelefoner: number;
  antallEpost: number;
  antallFrivillige: number;
  ansvarlig: string | null;
}) {
  const [svar, send] = useActionState(sendBeskjedAction, START);
  const skjema = useRef<HTMLFormElement>(null);
  const [tekst, settTekst] = useState("");

  useEffect(() => {
    if (svar.nullstill) {
      skjema.current?.reset();
      settTekst("");
    }
  }, [svar]);

  const utenApp = antallFrivillige - antallTelefoner;

  return (
    <form
      ref={skjema}
      action={send}
      className="skjema"
      onSubmit={(e) => {
        if (!window.confirm("Sende beskjeden til alle på lista? Den kan slettes fra appen etterpå, men varselet kan ikke hentes tilbake."))
          e.preventDefault();
      }}
    >
      <input type="hidden" name="arrangement_id" value={arrangementId} />

      {svar.melding && (
        <p className={`notis${svar.ok ? " notis--klar" : " notis--fare"}`} role="status">
          {svar.melding}
        </p>
      )}

      <div className="felt">
        <label className="felt__etikett" htmlFor="beskjed-tekst">
          Ny beskjed
        </label>
        <p className="felt__hjelp">
          Står på arrangementet i appen hos alle som har meldt seg, under navnet{" "}
          {ansvarlig ? `«${ansvarlig}»` : "ditt"}. De kan svare deg, men ikke hverandre.
        </p>
        <textarea
          id="beskjed-tekst"
          name="tekst"
          className="felt__inn felt__inn--omrade"
          rows={5}
          value={tekst}
          onChange={(e) => settTekst(e.target.value)}
          maxLength={MAKS_BESKJED}
          placeholder="F.eks. Vi møtes ved kjøkkeninngangen kl. 10. Kan noen ta med en ekstra kaffetrakter?"
          required
        />
        <p className="felt__hjelp">
          {tekst.length} av {MAKS_BESKJED} tegn. Blank linje mellom avsnitt.
        </p>
      </div>

      {antallEpost > 0 && (
        <label className="avkryss">
          <input type="checkbox" className="avkryss__boks" name="epost" value="ja" defaultChecked={utenApp > 0} />
          <span className="avkryss__tekst">
            Send også på e-post til {antallEpost} som har oppgitt e-postadresse
          </span>
        </label>
      )}

      <p className="felt__hjelp">
        {antallTelefoner > 0
          ? `${antallTelefoner} ${antallTelefoner === 1 ? "telefon" : "telefoner"} får et varsel.`
          : "Ingen av de påmeldte har appen med varsler på."}
        {utenApp > 0 &&
          ` ${utenApp} meldte seg på nett eller uten varsler, og ser den bare om de får den på e-post — eller om du ringer dem.`}
      </p>

      <Send />
    </form>
  );
}

function Send() {
  const { pending } = useFormStatus();
  return (
    <div>
      <button type="submit" className="knapp" disabled={pending}>
        {pending ? "Sender …" : "Send beskjeden"}
      </button>
    </div>
  );
}

function SlettBeskjed({ id, arrangementId }: { id: string; arrangementId: string }) {
  return (
    <form
      action={slettBeskjedAction}
      onSubmit={(e) => {
        if (!window.confirm("Slette beskjeden fra appen? Varselet som alt er sendt, kan ikke hentes tilbake."))
          e.preventDefault();
      }}
    >
      <input type="hidden" name="id" value={id} />
      <input type="hidden" name="arrangement_id" value={arrangementId} />
      <button type="submit" className="tekstknapp tekstknapp--fare">
        Slett fra appen
      </button>
    </form>
  );
}

function tid(iso: string) {
  const d = new Date(iso);
  return `${ukedag(d)} ${dato(d)} kl. ${klokka(d).replace(":", ".")}`;
}
