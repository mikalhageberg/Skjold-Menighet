import { krevAdmin } from "@/lib/auth";
import {
  hentGrupper,
  hentKommende,
  hentTokensFor,
  hentUtsendinger,
  tellEnheterPerGruppe,
} from "@/lib/data";
import { dato, klokka, ukedag } from "@skjold/delt";
import { VarselSkjema } from "@/components/VarselSkjema";

export const dynamic = "force-dynamic";

/**
 * Varslingssenteret: pushvarsler den ansvarlige skriver selv. De som går
 * av seg selv — ny oppgave, avbud, påminnelse, avlysning — sendes som før;
 * dette er for alt det andre.
 */
export default async function Varslingssenter() {
  await krevAdmin();

  const [grupper, kommende, tall, utsendinger] = await Promise.all([
    hentGrupper(),
    hentKommende(),
    tellEnheterPerGruppe(),
    hentUtsendinger(),
  ]);

  const arrangementer = await Promise.all(
    kommende.map(async (a) => ({
      id: a.id,
      tittel: a.tittel,
      starter: a.starter,
      frivillige: a.antall_frivillige,
      telefoner: (await hentTokensFor(a.id)).length,
    })),
  );

  return (
    <section className="adm">
      <header className="adm__hode">
        <div>
          <p className="merke">Pushvarsler til appen</p>
          <h1 className="adm__tittel">Varslingssenter</h1>
        </div>
      </header>

      <div className="adm__tall">
        <p className="adm__tall-post">
          <span className="adm__verdi">{tall.alle}</span>
          <span className="merke">Telefoner med varsler på</span>
        </p>
        {tall.ikkeValgt > 0 && (
          <p className="adm__tall-post">
            <span className="adm__verdi">{tall.ikkeValgt}</span>
            <span className="merke">Har ikke valgt grupper ennå</span>
          </p>
        )}
      </div>

      <div className="kort" style={{ marginTop: "2rem", maxWidth: "48rem" }}>
        <VarselSkjema
          grupper={grupper.map((g) => ({ ...g, telefoner: tall.perGruppe[g.id] ?? 0 }))}
          ikkeValgt={tall.ikkeValgt}
          kombinasjoner={tall.kombinasjoner}
          alle={tall.alle}
          arrangementer={arrangementer}
        />
      </div>

      <h2 className="adm__bolk">Sendt tidligere</h2>
      {utsendinger.length === 0 ? (
        <p className="stille">Ingenting er sendt herfra ennå.</p>
      ) : (
        <div className="rull">
          <table className="tabell">
            <thead>
              <tr>
                <th scope="col">Sendt</th>
                <th scope="col">Varsel</th>
                <th scope="col">Til</th>
                <th scope="col">Telefoner</th>
              </tr>
            </thead>
            <tbody>
              {utsendinger.map((u) => {
                const tid = new Date(u.opprettet);
                return (
                  <tr key={u.id}>
                    <td>
                      {ukedag(tid)} {dato(tid)}
                      <br />
                      <span className="stille">
                        kl. {klokka(tid).replace(":", ".")}
                        {u.sendt_av ? ` · ${u.sendt_av}` : ""}
                      </span>
                    </td>
                    <td className="tabell__merknad">
                      <strong>{u.tittel}</strong>
                      <br />
                      {u.tekst}
                    </td>
                    <td>{u.beskrivelse}</td>
                    <td>{u.antall}</td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}
    </section>
  );
}
