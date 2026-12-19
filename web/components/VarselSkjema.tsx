"use client";

import { useActionState, useEffect, useRef, useState } from "react";
import { useFormStatus } from "react-dom";
import { sendVarselAction, type VarselSvar } from "@/app/admin/actions";
import { dato, ukedag } from "@skjold/delt";

const START: VarselSvar = { ok: true };
const MAKS_TITTEL = 65;
const MAKS_TEKST = 240;

type Mottakere = "alle" | "grupper" | "arrangement";

/**
 * Skjemaet i varslingssenteret. Mottakerne velges først, fordi det er det
 * som er vanskeligst å angre: et varsel som har gått ut, kan ikke hentes
 * tilbake. Derfor står det også hvor mange telefoner det gjelder, og det
 * spørres én gang til før det sendes.
 */
export function VarselSkjema({
  grupper,
  ikkeValgt,
  kombinasjoner,
  alle,
  arrangementer,
}: {
  grupper: { id: string; navn: string; telefoner: number }[];
  ikkeValgt: number;
  /** Hvor mange telefoner som følger hver kombinasjon av grupper. */
  kombinasjoner: { grupper: string[]; antall: number }[];
  alle: number;
  arrangementer: {
    id: string;
    tittel: string;
    starter: string;
    frivillige: number;
    telefoner: number;
  }[];
}) {
  const [svar, send] = useActionState(sendVarselAction, START);
  const skjema = useRef<HTMLFormElement>(null);
  const [mottakere, settMottakere] = useState<Mottakere>("grupper");
  const [valgteGrupper, settValgteGrupper] = useState<string[]>([]);
  const [arrangementId, settArrangementId] = useState("");
  const [tittel, settTittel] = useState("");
  const [tekst, settTekst] = useState("");

  useEffect(() => {
    if (svar.nullstill) {
      skjema.current?.reset();
      settTittel("");
      settTekst("");
      settValgteGrupper([]);
    }
  }, [svar]);

  const valgtArrangement = arrangementer.find((a) => a.id === arrangementId);

  // Samme regel som utsendingen: en telefon nås om den følger minst én av
  // de valgte gruppene, eller aldri har valgt. Hver telefon telles én gang,
  // også når den følger flere av dem.
  const anslag =
    mottakere === "alle"
      ? alle
      : mottakere === "arrangement"
        ? (valgtArrangement?.telefoner ?? 0)
        : valgteGrupper.length === 0
          ? 0
          : ikkeValgt +
            kombinasjoner
              .filter((k) => k.grupper.some((g) => valgteGrupper.includes(g)))
              .reduce((sum, k) => sum + k.antall, 0);

  const mottakertekst =
    mottakere === "alle"
      ? "alle med appen"
      : mottakere === "arrangement"
        ? valgtArrangement
          ? `dem som står på lista til «${valgtArrangement.tittel}»`
          : "dem som står på lista til et arrangement"
        : valgteGrupper.length === 0
          ? "gruppene du velger"
          : grupper
              .filter((g) => valgteGrupper.includes(g.id))
              .map((g) => g.navn)
              .join(", ");

  return (
    <form
      ref={skjema}
      action={send}
      className="skjema"
      onSubmit={(e) => {
        if (!window.confirm(`Sende «${tittel}» til ${mottakertekst}? Det kan ikke angres.`))
          e.preventDefault();
      }}
    >
      {svar.melding && (
        <p className={`notis${svar.ok ? " notis--klar" : " notis--fare"}`} role="status">
          {svar.melding}
        </p>
      )}

      <section className="bolk" style={{ borderTop: "none", paddingTop: 0 }}>
        <h3 className="bolk__tittel">Hvem skal få det</h3>

        <div className="valg" role="radiogroup" aria-label="Mottakere">
          <Radio
            verdi="grupper"
            valgt={mottakere}
            onVelg={settMottakere}
            tekst="En eller flere grupper"
            hjelp="De som har valgt gruppa i appen."
          />
          {mottakere === "grupper" && (
            <div className="varsel__grupper">
              {grupper.map((g) => (
                <label key={g.id} className="avkryss">
                  <input
                    type="checkbox"
                    className="avkryss__boks"
                    name="grupper"
                    value={g.id}
                    checked={valgteGrupper.includes(g.id)}
                    onChange={(e) =>
                      settValgteGrupper((v) =>
                        e.target.checked ? [...v, g.id] : v.filter((x) => x !== g.id),
                      )
                    }
                  />
                  <span className="avkryss__tekst">
                    {g.navn} <span className="stille">· {g.telefoner}</span>
                  </span>
                </label>
              ))}
              {ikkeValgt > 0 && (
                <p className="felt__hjelp">
                  {ikkeValgt} {ikkeValgt === 1 ? "telefon" : "telefoner"} har ikke valgt
                  grupper ennå (eldre versjon av appen), og får varsler fra alle grupper til de
                  har gjort det.
                </p>
              )}
            </div>
          )}

          <Radio
            verdi="arrangement"
            valgt={mottakere}
            onVelg={settMottakere}
            tekst="Alle som er påmeldt et arrangement"
            hjelp="Bare de som meldte seg i appen, med varsler på."
          />
          {mottakere === "arrangement" && (
            <div className="varsel__grupper">
              <select
                name="arrangement_id"
                className="felt__inn"
                value={arrangementId}
                onChange={(e) => settArrangementId(e.target.value)}
                aria-label="Arrangement"
              >
                <option value="">Velg arrangement …</option>
                {arrangementer.map((a) => {
                  const start = new Date(a.starter);
                  return (
                    <option key={a.id} value={a.id}>
                      {ukedag(start)} {dato(start)} — {a.tittel} ({a.frivillige} påmeldt)
                    </option>
                  );
                })}
              </select>
              {valgtArrangement && valgtArrangement.telefoner < valgtArrangement.frivillige && (
                <p className="felt__hjelp">
                  {valgtArrangement.frivillige - valgtArrangement.telefoner} av de påmeldte
                  meldte seg på nett eller uten varsler, og får ikke dette. Ring dem, eller
                  send e-post fra arrangementssiden.
                </p>
              )}
            </div>
          )}

          <Radio
            verdi="alle"
            valgt={mottakere}
            onVelg={settMottakere}
            tekst="Alle med appen"
            hjelp="Bruk sparsomt. Får folk varsler de ikke bryr seg om, skrur de dem av — og da når vi dem ikke når det trengs."
          />
        </div>
        <input type="hidden" name="mottakere" value={mottakere} />
      </section>

      <section className="bolk">
        <h3 className="bolk__tittel">Varselet</h3>

        <div className="felt">
          <label className="felt__etikett" htmlFor="varsel-tittel">
            Overskrift
          </label>
          <input
            id="varsel-tittel"
            name="tittel"
            className="felt__inn"
            value={tittel}
            onChange={(e) => settTittel(e.target.value)}
            maxLength={MAKS_TITTEL}
            placeholder="F.eks. Kirkekaffen flyttes til kjelleren"
            required
          />
          <p className="felt__hjelp">
            {tittel.length} av {MAKS_TITTEL} tegn
          </p>
        </div>

        <div className="felt">
          <label className="felt__etikett" htmlFor="varsel-tekst">
            Tekst
          </label>
          <textarea
            id="varsel-tekst"
            name="tekst"
            className="felt__inn felt__inn--omrade"
            rows={4}
            value={tekst}
            onChange={(e) => settTekst(e.target.value)}
            maxLength={MAKS_TEKST}
            required
          />
          <p className="felt__hjelp">
            {tekst.length} av {MAKS_TEKST} tegn. Telefonen viser bare de første par linjene
            før man trykker.
          </p>
        </div>

        {(tittel || tekst) && (
          <div className="varsel__forhand" aria-label="Slik ser det ut på telefonen">
            <p className="merke">Skjold menighet · nå</p>
            <p className="varsel__forhand-tittel">{tittel || "Overskrift"}</p>
            <p>{tekst || "Tekst"}</p>
          </div>
        )}
      </section>

      <Send antall={anslag} mulig={mottakere !== "arrangement" || Boolean(valgtArrangement)} />
    </form>
  );
}

function Radio({
  verdi,
  valgt,
  onVelg,
  tekst,
  hjelp,
}: {
  verdi: Mottakere;
  valgt: Mottakere;
  onVelg: (v: Mottakere) => void;
  tekst: string;
  hjelp: string;
}) {
  return (
    <div className="valg__post">
      <label className="avkryss">
        <input
          type="radio"
          className="avkryss__boks avkryss__boks--rund"
          name="mottakere_valg"
          checked={valgt === verdi}
          onChange={() => onVelg(verdi)}
        />
        <span className="avkryss__tekst">{tekst}</span>
      </label>
      <p className="felt__hjelp valg__hjelp">{hjelp}</p>
    </div>
  );
}

function Send({ antall, mulig }: { antall: number; mulig: boolean }) {
  const { pending } = useFormStatus();
  return (
    <div className="skjema__send">
      <button type="submit" className="knapp" disabled={pending || !mulig}>
        {pending
          ? "Sender …"
          : antall > 0
            ? `Send til ${antall} ${antall === 1 ? "telefon" : "telefoner"}`
            : "Send varselet"}
      </button>
    </div>
  );
}
