"use client";

import { useState } from "react";

type Rad = { nokkel: number; tittel: string; beskrivelse: string; plasser: string };

let teller = 0;
const nyRad = (fra?: Partial<Rad>): Rad => ({
  nokkel: ++teller,
  tittel: "",
  beskrivelse: "",
  plasser: "1",
  ...fra,
});

/**
 * Oppgavene på et nytt arrangement, lagt inn i samme skjema. Lista sendes
 * som JSON i ett skjult felt; serveren lager én rad per plass.
 *
 * På et arrangement som alt finnes, styres oppgavene for seg på
 * arrangementssiden i admin — der kan noen ha tatt dem, og da er det
 * noe annet å endre på dem.
 */
export function OppgaveEditor() {
  const [rader, settRader] = useState<Rad[]>([]);

  const endre = (nokkel: number, felt: Partial<Rad>) =>
    settRader((r) => r.map((x) => (x.nokkel === nokkel ? { ...x, ...felt } : x)));

  const json = JSON.stringify(
    rader.map((r) => ({
      tittel: r.tittel,
      beskrivelse: r.beskrivelse,
      plasser: Number(r.plasser || 1),
    })),
  );

  return (
    <div className="oppgaveeditor">
      <input type="hidden" name="oppgaver_json" value={json} />

      {rader.length === 0 ? (
        <p className="felt__hjelp">
          Ingen oppgaver ennå. Uten oppgaver melder folk seg bare med navn, og «Hvor mange
          trengs» bestemmer når lista er full.
        </p>
      ) : (
        <ol className="oppgaveeditor__liste">
          {rader.map((r, i) => (
            <li key={r.nokkel} className="oppgaveeditor__rad">
              <div className="oppgaveeditor__felt">
                <div className="felt">
                  <label className="felt__etikett" htmlFor={`oppgave-${r.nokkel}-tittel`}>
                    Oppgave {i + 1}
                  </label>
                  <input
                    id={`oppgave-${r.nokkel}-tittel`}
                    className="felt__inn"
                    value={r.tittel}
                    placeholder="F.eks. Bake kake"
                    maxLength={120}
                    onChange={(e) => endre(r.nokkel, { tittel: e.target.value })}
                  />
                </div>
                <div className="felt oppgaveeditor__plasser">
                  <label className="felt__etikett" htmlFor={`oppgave-${r.nokkel}-plasser`}>
                    Plasser
                  </label>
                  <input
                    id={`oppgave-${r.nokkel}-plasser`}
                    type="number"
                    min={1}
                    max={50}
                    className="felt__inn"
                    value={r.plasser}
                    onChange={(e) => endre(r.nokkel, { plasser: e.target.value })}
                  />
                </div>
              </div>
              <div className="felt">
                <label className="felt__etikett" htmlFor={`oppgave-${r.nokkel}-beskrivelse`}>
                  Kort beskrivelse <span className="stille">(valgfritt)</span>
                </label>
                <input
                  id={`oppgave-${r.nokkel}-beskrivelse`}
                  className="felt__inn"
                  value={r.beskrivelse}
                  maxLength={500}
                  placeholder="F.eks. Én langpanne holder"
                  onChange={(e) => endre(r.nokkel, { beskrivelse: e.target.value })}
                />
              </div>
              <div className="oppgaveeditor__handlinger">
                <button
                  type="button"
                  className="tekstknapp"
                  onClick={() =>
                    settRader((liste) => {
                      const kopi = nyRad({ tittel: r.tittel, beskrivelse: r.beskrivelse });
                      const ny = [...liste];
                      ny.splice(i + 1, 0, kopi);
                      return ny;
                    })
                  }
                >
                  Lag kopi
                </button>
                <button
                  type="button"
                  className="tekstknapp tekstknapp--fare"
                  onClick={() => settRader((liste) => liste.filter((x) => x.nokkel !== r.nokkel))}
                >
                  Fjern
                </button>
              </div>
            </li>
          ))}
        </ol>
      )}

      <div>
        <button
          type="button"
          className="knapp knapp--stille knapp--liten"
          onClick={() => settRader((r) => [...r, nyRad()])}
        >
          Legg til oppgave
        </button>
      </div>
    </div>
  );
}
