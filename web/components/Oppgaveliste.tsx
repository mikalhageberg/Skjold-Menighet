"use client";

import { useActionState, useEffect, useRef } from "react";
import { useFormStatus } from "react-dom";
import {
  endreOppgaveAction,
  fjernPlassAction,
  kopierOppgaveAction,
  leggTilOppgaveAction,
  type Svar,
} from "@/app/admin/actions";
import type { Oppgave } from "@skjold/delt";

/** Like plasser slått sammen til én oppgave, slik de frivillige ser dem. */
export type Oppgavegruppe = { tittel: string; beskrivelse: string | null; plasser: Oppgave[] };

/**
 * Oppgavene på et arrangement i admin. Hver oppgave står én gang, med en
 * linje per plass: hvem som har tatt den, eller at den er ledig.
 *
 * «Én plass til» er det samme som å lage en kopi av oppgaven — trengs det
 * to kakebakere, er det to plasser. Plasser noen har tatt kan ikke fjernes
 * herfra; da må den frivillige meldes av først, så hun får vite det.
 */
export function Oppgaveliste({
  arrangementId,
  grupper,
}: {
  arrangementId: string;
  grupper: Oppgavegruppe[];
}) {
  return (
    <div className="oppgaver">
      {grupper.length === 0 ? (
        <p className="stille">
          Ingen oppgaver ennå. Da melder folk seg bare med navn. Legg inn oppgaver under, så
          velger de frivillige hva de vil ta — og det som er tatt, forsvinner for de andre.
        </p>
      ) : (
        <ul className="oppgaver__liste">
          {grupper.map((g) => (
            <Oppgavepost key={g.plasser[0].id} gruppe={g} />
          ))}
        </ul>
      )}

      <LeggTil arrangementId={arrangementId} />
    </div>
  );
}

function Oppgavepost({ gruppe }: { gruppe: Oppgavegruppe }) {
  const forste = gruppe.plasser[0];
  const ledige = gruppe.plasser.filter((p) => !p.pamelding_id);
  const tatt = gruppe.plasser.length - ledige.length;

  return (
    <li className="oppgaver__post">
      <div className="oppgaver__hode">
        <div>
          <p className="oppgaver__tittel">{gruppe.tittel}</p>
          {gruppe.beskrivelse && <p className="stille">{gruppe.beskrivelse}</p>}
        </div>
        <span className={`stempel${ledige.length === 0 ? " stempel--full" : ""}`}>
          {ledige.length === 0
            ? "Alt tatt"
            : `${ledige.length} av ${gruppe.plasser.length} ledig`}
        </span>
      </div>

      <ol className="oppgaver__plasser">
        {gruppe.plasser.map((p, i) => (
          <li key={p.id}>
            <span className="stille">Plass {i + 1}:</span>{" "}
            {p.tatt_av ? <strong>{p.tatt_av}</strong> : <span className="stille">ledig</span>}
          </li>
        ))}
      </ol>

      <div className="oppgaver__handlinger">
        <form action={kopierOppgaveAction}>
          <input type="hidden" name="oppgave_id" value={forste.id} />
          <button type="submit" className="tekstknapp">
            Én plass til
          </button>
        </form>
        {ledige.length > 0 && gruppe.plasser.length > 1 && (
          <form action={fjernPlassAction}>
            <input type="hidden" name="oppgave_id" value={forste.id} />
            <button type="submit" className="tekstknapp">
              Én plass færre
            </button>
          </form>
        )}
        {ledige.length > 0 && (
          <form
            action={fjernPlassAction}
            onSubmit={(e) => {
              const tekst =
                tatt > 0
                  ? `Fjerne de ${ledige.length} ledige plassene på «${gruppe.tittel}»? De ${tatt} som er tatt, blir stående.`
                  : `Fjerne «${gruppe.tittel}»?`;
              if (!window.confirm(tekst)) e.preventDefault();
            }}
          >
            <input type="hidden" name="oppgave_id" value={forste.id} />
            <input type="hidden" name="alle" value="på" />
            <button type="submit" className="tekstknapp tekstknapp--fare">
              {tatt > 0 ? "Fjern de ledige plassene" : "Fjern oppgaven"}
            </button>
          </form>
        )}
      </div>

      <details className="oppgaver__endre">
        <summary className="tekstknapp">Endre tekst</summary>
        <form action={endreOppgaveAction} className="skjema oppgaver__endreskjema">
          <input type="hidden" name="oppgave_id" value={forste.id} />
          <div className="felt">
            <label className="felt__etikett" htmlFor={`endre-${forste.id}-tittel`}>
              Tittel
            </label>
            <input
              id={`endre-${forste.id}-tittel`}
              name="tittel"
              className="felt__inn"
              defaultValue={gruppe.tittel}
              maxLength={120}
              required
            />
          </div>
          <div className="felt">
            <label className="felt__etikett" htmlFor={`endre-${forste.id}-beskrivelse`}>
              Kort beskrivelse
            </label>
            <input
              id={`endre-${forste.id}-beskrivelse`}
              name="beskrivelse"
              className="felt__inn"
              defaultValue={gruppe.beskrivelse ?? ""}
              maxLength={500}
            />
          </div>
          {tatt > 0 && (
            <p className="felt__hjelp">
              {tatt === 1 ? "Én har" : `${tatt} har`} alt tatt denne oppgaven. Endrer du hva
              den går ut på, bør du si fra.
            </p>
          )}
          <div>
            <button type="submit" className="knapp knapp--stille knapp--liten">
              Lagre
            </button>
          </div>
        </form>
      </details>
    </li>
  );
}

const START: Svar = { ok: true };

function LeggTil({ arrangementId }: { arrangementId: string }) {
  const [svar, send] = useActionState(leggTilOppgaveAction, START);
  const skjema = useRef<HTMLFormElement>(null);

  // Tøm feltene når oppgaven er lagt inn, så neste kan skrives rett inn.
  useEffect(() => {
    if (svar.ok && svar.melding) skjema.current?.reset();
  }, [svar]);

  return (
    <form ref={skjema} action={send} className="skjema oppgaver__ny">
      <h3 className="bolk__tittel">Ny oppgave</h3>
      <input type="hidden" name="arrangement_id" value={arrangementId} />

      {svar.melding && (
        <p className={`notis${svar.ok ? " notis--klar" : " notis--fare"}`} role="status">
          {svar.melding}
        </p>
      )}

      <div className="oppgaveeditor__felt">
        <div className="felt">
          <label className="felt__etikett" htmlFor="ny-oppgave-tittel">
            Tittel
          </label>
          <input
            id="ny-oppgave-tittel"
            name="tittel"
            className="felt__inn"
            placeholder="F.eks. Bake kake"
            maxLength={120}
            required
          />
        </div>
        <div className="felt oppgaveeditor__plasser">
          <label className="felt__etikett" htmlFor="ny-oppgave-plasser">
            Plasser
          </label>
          <input
            id="ny-oppgave-plasser"
            name="plasser"
            type="number"
            min={1}
            max={50}
            defaultValue={1}
            className="felt__inn"
          />
        </div>
      </div>
      <div className="felt">
        <label className="felt__etikett" htmlFor="ny-oppgave-beskrivelse">
          Kort beskrivelse <span className="stille">(valgfritt)</span>
        </label>
        <input
          id="ny-oppgave-beskrivelse"
          name="beskrivelse"
          className="felt__inn"
          maxLength={500}
        />
      </div>
      <LeggTilKnapp />
    </form>
  );
}

function LeggTilKnapp() {
  const { pending } = useFormStatus();
  return (
    <div>
      <button type="submit" className="knapp knapp--stille knapp--liten" disabled={pending}>
        {pending ? "Legger til …" : "Legg til oppgave"}
      </button>
    </div>
  );
}
