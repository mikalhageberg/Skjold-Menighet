import type { Metadata } from "next";
import { trekkInvitasjonAction } from "@/app/admin/actions";
import { FjernAdministrator } from "@/components/FjernAdministrator";
import { InviterAdmin, SendInvitasjonPaaNytt } from "@/components/InviterAdmin";
import {
  hentAdministratorer,
  hentInvitasjoner,
  INVITASJON_DAGER,
} from "@/lib/administratorer";
import { krevSuperadmin } from "@/lib/auth";
import { dato } from "@skjold/delt";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "Administratorer" };

/** Hvem som har tilgang til admin, og invitasjon av nye. Bare for superadmin. */
export default async function Administratorer() {
  const meg = await krevSuperadmin();
  const administratorer = hentAdministratorer();
  const invitasjoner = hentInvitasjoner();
  const na = new Date().toISOString();

  return (
    <section className="adm">
      <header className="adm__hode">
        <div>
          <p className="merke">Tilgang til admin</p>
          <h1 className="adm__tittel">Administratorer</h1>
        </div>
      </header>

      <div className="kort" style={{ marginTop: "2rem", maxWidth: "48rem" }}>
        <h2 className="kort__tittel">Legg til en administrator</h2>
        <p className="stille" style={{ margin: "0.5rem 0 1.5rem" }}>
          Den nye får en e-post med en lenke for å oppgi navn og telefonnummer og velge
          passord. E-postadressen blir brukernavnet. Lenken virker i {INVITASJON_DAGER} dager.
        </p>
        <InviterAdmin />
      </div>

      {invitasjoner.length > 0 && (
        <>
          <h2 className="adm__bolk">Venter på svar</h2>
          <div className="rull">
            <table className="tabell">
              <thead>
                <tr>
                  <th scope="col">E-post</th>
                  <th scope="col">Sendt</th>
                  <th scope="col">Lenken</th>
                  <th scope="col">
                    <span className="skjult">Handlinger</span>
                  </th>
                </tr>
              </thead>
              <tbody>
                {invitasjoner.map((i) => (
                  <tr key={i.id}>
                    <td>
                      {i.epost}
                      {i.superadmin && (
                        <>
                          <br />
                          <span className="stille">Superadmin</span>
                        </>
                      )}
                    </td>
                    <td>{dato(new Date(i.opprettet))}</td>
                    <td>
                      {i.utloper > na ? `Virker til ${dato(new Date(i.utloper))}` : "Har gått ut"}
                    </td>
                    <td>
                      <div className="tabell__handlinger">
                        <SendInvitasjonPaaNytt id={i.id} />
                        <form action={trekkInvitasjonAction}>
                          <input type="hidden" name="id" value={i.id} />
                          <button type="submit" className="tekstknapp tekstknapp--fare">
                            Trekk tilbake
                          </button>
                        </form>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </>
      )}

      <h2 className="adm__bolk">Har tilgang</h2>
      <div className="rull">
        <table className="tabell">
          <thead>
            <tr>
              <th scope="col">Navn</th>
              <th scope="col">Brukernavn</th>
              <th scope="col">Telefon</th>
              <th scope="col">Sist innlogget</th>
              <th scope="col">
                <span className="skjult">Handlinger</span>
              </th>
            </tr>
          </thead>
          <tbody>
            {administratorer.map((a) => (
              <tr key={a.id}>
                <td>
                  {a.navn ?? "—"}
                  {a.superadmin && (
                    <>
                      <br />
                      <span className="stille">Superadmin</span>
                    </>
                  )}
                </td>
                <td>{a.brukernavn}</td>
                <td>{a.telefon ?? "—"}</td>
                <td>{a.sist_innlogget ? dato(new Date(a.sist_innlogget)) : "Aldri"}</td>
                <td>
                  {a.id === meg.id ? (
                    <span className="stille">Deg</span>
                  ) : (
                    <FjernAdministrator id={a.id} navn={a.navn ?? a.brukernavn} />
                  )}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </section>
  );
}
