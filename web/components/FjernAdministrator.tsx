"use client";

import { useActionState, useState } from "react";
import { fjernAdministratorAction, type Svar } from "@/app/admin/actions";

const START: Svar = { ok: true };

/** Spør én gang først: tilgangen er borte med en gang, og må inviteres på nytt. */
export function FjernAdministrator({ id, navn }: { id: string; navn: string }) {
  const [sporr, settSporr] = useState(false);
  const [svar, send, venter] = useActionState(fjernAdministratorAction, START);

  if (!sporr) {
    return (
      <button
        type="button"
        className="tekstknapp tekstknapp--fare"
        aria-label={`Fjern ${navn}`}
        onClick={() => settSporr(true)}
      >
        Fjern
      </button>
    );
  }

  return (
    <form action={send} className="bekreft">
      <input type="hidden" name="id" value={id} />
      <p className="bekreft__sporsmal">
        Fjerne {navn}? Tilgangen til admin forsvinner med en gang, både her og i appen.
        Ubrukte invitasjoner fra {navn} trekkes tilbake. Arrangementene blir stående.
      </p>
      {!svar.ok && svar.melding && (
        <p className="notis notis--fare" role="alert">
          {svar.melding}
        </p>
      )}
      <div className="bekreft__valg">
        <button type="submit" className="knapp knapp--fare knapp--liten" disabled={venter}>
          {venter ? "Fjerner …" : "Fjern"}
        </button>
        <button
          type="button"
          className="knapp knapp--stille knapp--liten"
          onClick={() => settSporr(false)}
        >
          Avbryt
        </button>
      </div>
    </form>
  );
}
