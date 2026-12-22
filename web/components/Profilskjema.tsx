"use client";

import { useActionState } from "react";
import { lagreProfilAction, type Svar } from "@/app/admin/actions";
import type { Adminprofil, Adminvarsling } from "@skjold/delt";

const START: Svar = { ok: true };

export function Profilskjema({
  profil,
  varsling,
}: {
  profil: Adminprofil;
  varsling: Adminvarsling;
}) {
  const [svar, send, venter] = useActionState(lagreProfilAction, START);
  return (
    <form action={send} className="skjema">
      {svar.melding && (
        <p
          className={`notis ${svar.ok ? "notis--klar" : "notis--fare"}`}
          role={svar.ok ? "status" : "alert"}
        >
          {svar.melding}
        </p>
      )}
      <div className="felt">
        <label className="felt__etikett" htmlFor="navn">
          Navn
        </label>
        <input
          id="navn"
          name="navn"
          className="felt__inn"
          autoComplete="name"
          defaultValue={profil.navn}
          maxLength={120}
          required
        />
      </div>
      <div className="felt">
        <label className="felt__etikett" htmlFor="telefon">
          Telefon
        </label>
        <input
          id="telefon"
          name="telefon"
          type="tel"
          className="felt__inn"
          autoComplete="tel"
          defaultValue={profil.telefon}
          maxLength={40}
          required
        />
      </div>
      <div className="felt">
        <label className="felt__etikett" htmlFor="epost">
          E-post
        </label>
        <input
          id="epost"
          name="epost"
          type="email"
          className="felt__inn"
          autoComplete="email"
          defaultValue={profil.epost}
          maxLength={254}
        />
      </div>
      <div className="valg__post">
        <label className="avkryss">
          <input
            // Ny nøkkel når valget er lagret: skjemaet nullstilles etter
            // lagring, og da må krysset følge det som faktisk ble lagret.
            key={String(varsling.kun_app)}
            type="checkbox"
            className="avkryss__boks"
            name="kun_app"
            value="på"
            defaultChecked={varsling.kun_app}
          />
          <span className="avkryss__tekst">Bare varsel i appen, ikke e-post</span>
        </label>
        <p className="felt__hjelp valg__hjelp">
          Gjelder når en frivillig skriver til deg.{" "}
          {varsling.har_telefon
            ? "Kan ikke varselet sendes til telefonen din, får du e-post likevel."
            : "Du er ikke logget inn i appen med varsler på, så foreløpig får du e-post uansett. Logg inn nederst under Mine vakter i appen."}
        </p>
      </div>
      <button type="submit" className="knapp" disabled={venter}>
        {venter ? "Lagrer …" : "Lagre"}
      </button>
    </form>
  );
}
