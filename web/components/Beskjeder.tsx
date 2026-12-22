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
 * Beskjedene ser alle påmeldte i appen. Svarene ser bare den ansvarlige:
 * de står her, og går på e-post til den ansvarlige én gang i timen, om hun
 * ikke har valgt å bare få varsel i appen.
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
    <div className="samtaleboks">
      {hendelser.length > 0 ? (
        <ol ref={liste} className="samtale" aria-label="Beskjeder og svar">
          {hendelser.map((h) => (
            <li key={`${h.type}-${h.id}`} className={`samtale__post samtale__post--${h.type}`}>
              <p className="samtale__avsender">
                {h.type === "beskjed"
                  ? `${h.fra ?? "Den ansvarlige"} · til alle påmeldte`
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
      ) : (
        <p className="samtale__tom">
          {antallFrivillige === 0
            ? "Ingen har meldt seg ennå. Så snart noen har gjort det, kan du skrive til alle påmeldte her."
            : `Ingen beskjeder ennå. Det du skriver her, står i appen hos alle som har meldt seg, under navnet ${
                ansvarlig ? `«${ansvarlig}»` : "ditt"
              }. De kan svare deg, men ikke hverandre.`}
        </p>
      )}

      {antallFrivillige > 0 && (
        <Skrivefelt
          arrangementId={arrangementId}
          antallTelefoner={antallTelefoner}
          antallEpost={antallEpost}
          antallFrivillige={antallFrivillige}
        />
      )}
    </div>
  );
}

/**
 * Skrivefeltet nederst i samtalen, som i en meldingsapp. Det vokser med
 * teksten. Enter gir ny linje, siden en beskjed ofte har flere avsnitt;
 * ⌘/Ctrl + Enter sender. Siden beskjeden går til alle og varselet ikke kan
 * hentes tilbake, spørres det én gang før det sendes.
 */
function Skrivefelt({
  arrangementId,
  antallTelefoner,
  antallEpost,
  antallFrivillige,
}: {
  arrangementId: string;
  antallTelefoner: number;
  antallEpost: number;
  antallFrivillige: number;
}) {
  const [svar, send] = useActionState(sendBeskjedAction, START);
  const skjema = useRef<HTMLFormElement>(null);
  const felt = useRef<HTMLTextAreaElement>(null);
  const [tekst, settTekst] = useState("");

  useEffect(() => {
    if (svar.nullstill) {
      skjema.current?.reset();
      settTekst("");
    }
  }, [svar]);

  // Feltet vokser med teksten, opp til et tak, og ruller derfra.
  useEffect(() => {
    const f = felt.current;
    if (!f) return;
    f.style.height = "auto";
    f.style.height = `${Math.min(f.scrollHeight + 2, 240)}px`;
  }, [tekst]);

  const utenApp = antallFrivillige - antallTelefoner;
  const tom = !tekst.trim();

  return (
    <form
      ref={skjema}
      action={send}
      className="skriv"
      onSubmit={(e) => {
        if (
          tom ||
          !window.confirm(
            "Sende beskjeden til alle påmeldte? Den kan slettes fra appen etterpå, men varselet kan ikke hentes tilbake.",
          )
        )
          e.preventDefault();
      }}
    >
      <input type="hidden" name="arrangement_id" value={arrangementId} />

      {svar.melding && (
        <p className={`notis${svar.ok ? " notis--klar" : " notis--fare"}`} role="status">
          {svar.melding}
        </p>
      )}

      <div className="skriv__rad">
        <label htmlFor="beskjed-tekst" className="skjult">
          Ny beskjed til alle påmeldte
        </label>
        <textarea
          ref={felt}
          id="beskjed-tekst"
          name="tekst"
          className="skriv__felt"
          rows={1}
          value={tekst}
          onChange={(e) => settTekst(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === "Enter" && (e.metaKey || e.ctrlKey)) {
              e.preventDefault();
              skjema.current?.requestSubmit();
            }
          }}
          maxLength={MAKS_BESKJED}
          placeholder="Skriv en beskjed til alle påmeldte …"
        />
        <Send tom={tom} />
      </div>

      <div className="skriv__under">
        <span>
          {antallTelefoner > 0
            ? `${antallTelefoner} ${antallTelefoner === 1 ? "telefon" : "telefoner"} får et varsel.`
            : "Ingen av de påmeldte har appen med varsler på."}
          {utenApp > 0 &&
            ` ${utenApp} meldte seg på nett eller uten varsler, og ser den bare på e-post — eller om du ringer.`}
        </span>
        {antallEpost > 0 && (
          <label className="skriv__valg">
            <input type="checkbox" name="epost" value="ja" defaultChecked={utenApp > 0} />
            Send også på e-post til {antallEpost}
          </label>
        )}
        <span>
          {tekst.length > MAKS_BESKJED * 0.8 ? `${tekst.length} av ${MAKS_BESKJED} tegn · ` : ""}
          ⌘/Ctrl + Enter sender
        </span>
      </div>
    </form>
  );
}

function Send({ tom }: { tom: boolean }) {
  const { pending } = useFormStatus();
  return (
    <button type="submit" className="knapp skriv__send" disabled={pending || tom}>
      {pending ? "Sender …" : "Send"}
    </button>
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
