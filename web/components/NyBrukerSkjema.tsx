"use client";

import { useActionState, useState } from "react";
import { opprettBrukerAction, type Svar } from "@/app/admin/actions";

const START: Svar = { ok: true };

export function NyBrukerSkjema({
  nokkel,
  epost,
  minPassord,
}: {
  nokkel: string;
  epost: string;
  minPassord: number;
}) {
  const [svar, send, venter] = useActionState(opprettBrukerAction, START);
  // Styrte felt: React tømmer skjemaet etter hvert forsøk, og navn og
  // telefon skal ikke måtte skrives på nytt fordi passordene var ulike.
  const [navn, settNavn] = useState("");
  const [telefon, settTelefon] = useState("");

  return (
    <form action={send} className="skjema">
      {!svar.ok && svar.melding && (
        <p className="notis notis--fare" role="alert">
          {svar.melding}
        </p>
      )}
      <input type="hidden" name="nokkel" value={nokkel} />

      <div className="felt">
        <label className="felt__etikett" htmlFor="brukernavn">
          Brukernavn
        </label>
        <input
          id="brukernavn"
          type="email"
          className="felt__inn"
          value={epost}
          autoComplete="username"
          readOnly
        />
      </div>
      <div className="felt">
        <label className="felt__etikett" htmlFor="navn">
          Navn
        </label>
        <input
          id="navn"
          name="navn"
          className="felt__inn"
          autoComplete="name"
          value={navn}
          onChange={(e) => settNavn(e.target.value)}
          maxLength={120}
          required
        />
      </div>
      <div className="felt">
        <label className="felt__etikett" htmlFor="telefon">
          Telefonnummer
        </label>
        <input
          id="telefon"
          name="telefon"
          type="tel"
          className="felt__inn"
          autoComplete="tel"
          value={telefon}
          onChange={(e) => settTelefon(e.target.value)}
          maxLength={40}
          required
        />
      </div>
      <div className="felt">
        <label className="felt__etikett" htmlFor="passord">
          Passord
        </label>
        <p className="felt__hjelp">Minst {minPassord} tegn.</p>
        <input
          id="passord"
          name="passord"
          type="password"
          className="felt__inn"
          autoComplete="new-password"
          minLength={minPassord}
          maxLength={200}
          required
        />
      </div>
      <div className="felt">
        <label className="felt__etikett" htmlFor="gjentatt">
          Gjenta passordet
        </label>
        <input
          id="gjentatt"
          name="gjentatt"
          type="password"
          className="felt__inn"
          autoComplete="new-password"
          maxLength={200}
          required
        />
      </div>
      <button type="submit" className="knapp" disabled={venter}>
        {venter ? "Oppretter …" : "Opprett bruker"}
      </button>
    </form>
  );
}
