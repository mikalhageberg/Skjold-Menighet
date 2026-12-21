"use client";

import { useActionState } from "react";
import { lagreProfilAction, type Svar } from "@/app/admin/actions";
import type { Adminprofil } from "@skjold/delt";

const START: Svar = { ok: true };

export function Profilskjema({ profil }: { profil: Adminprofil }) {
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
      <button type="submit" className="knapp" disabled={venter}>
        {venter ? "Lagrer …" : "Lagre"}
      </button>
    </form>
  );
}
