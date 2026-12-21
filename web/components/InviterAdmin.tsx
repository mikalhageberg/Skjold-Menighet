"use client";

import { useActionState } from "react";
import {
  inviterAdminAction,
  sendInvitasjonPaaNyttAction,
  type InvitasjonSvar,
} from "@/app/admin/actions";

const START: InvitasjonSvar = { ok: true };

export function InviterAdmin() {
  const [svar, send, venter] = useActionState(inviterAdminAction, START);
  return (
    <form action={send} className="skjema">
      <Resultat svar={svar} />
      <div className="felt">
        <label className="felt__etikett" htmlFor="epost">
          E-postadresse
        </label>
        <input
          id="epost"
          name="epost"
          type="email"
          className="felt__inn"
          autoComplete="off"
          autoCapitalize="none"
          maxLength={254}
          required
        />
      </div>
      <div className="valg__post">
        <label className="avkryss">
          <input type="checkbox" className="avkryss__boks" name="superadmin" value="på" />
          <span className="avkryss__tekst">Gjør til superadmin</span>
        </label>
        <p className="felt__hjelp valg__hjelp">
          En superadmin kan også invitere og fjerne administratorer.
        </p>
      </div>
      <button type="submit" className="knapp" disabled={venter}>
        {venter ? "Sender …" : "Send invitasjon"}
      </button>
    </form>
  );
}

export function SendInvitasjonPaaNytt({ id }: { id: string }) {
  const [svar, send, venter] = useActionState(sendInvitasjonPaaNyttAction, START);
  return (
    <form action={send}>
      <input type="hidden" name="id" value={id} />
      <button type="submit" className="tekstknapp" disabled={venter}>
        {venter ? "Sender …" : "Send på nytt"}
      </button>
      <Resultat svar={svar} />
    </form>
  );
}

function Resultat({ svar }: { svar: InvitasjonSvar }) {
  if (!svar.melding) return null;
  return (
    <div
      className={`notis ${svar.ok ? "notis--klar" : "notis--fare"}`}
      role={svar.ok ? "status" : "alert"}
    >
      <p>{svar.melding}</p>
      {svar.lenke && (
        <p style={{ marginTop: "0.5rem", wordBreak: "break-all" }}>
          <code>{svar.lenke}</code>
        </p>
      )}
    </div>
  );
}
