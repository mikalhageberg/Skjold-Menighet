import Link from "next/link";
import { notFound } from "next/navigation";
import {
  grupperOppgaver,
  hentAnsvarligTelefon,
  hentArrangementMedId,
  hentArrangementerISerie,
  hentBeskjeder,
  hentGrupper,
  hentOppgaver,
  hentPameldinger,
  hentSvar,
  hentTokensFor,
} from "@/lib/data";
import { glassFor } from "@/lib/glass";
import { krevAdmin } from "@/lib/auth";
import { harBrevo } from "@/lib/brevo";
import { pameldingsstatus, sesongFor } from "@skjold/delt";
import { dato, klokka, langDato, ukedag } from "@skjold/delt";
import { ArrangementSkjema } from "@/components/ArrangementSkjema";
import { Beskjeder, type Hendelse } from "@/components/Beskjeder";
import { SlettArrangement } from "@/components/SlettArrangement";
import { SlettSerie } from "@/components/SlettSerie";
import { MeldAv } from "@/components/MeldAv";
import { Oppgaveliste } from "@/components/Oppgaveliste";

export const dynamic = "force-dynamic";

type Props = {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ lagret?: string; antall?: string }>;
};

export default async function AdminArrangement({ params, searchParams }: Props) {
  await krevAdmin();
  const { id } = await params;
  const { lagret, antall: antallParam } = await searchParams;
  const antallForekomster = Number(antallParam ?? "1");

  const a = await hentArrangementMedId(id);
  if (!a) notFound();

  const soskenISerien = a.serie_id ? await hentArrangementerISerie(a.serie_id, a.id) : [];
  const [frivillige, oppgaver, grupper, beskjeder, svar, tokens] = await Promise.all([
    hentPameldinger(id),
    hentOppgaver(id),
    hentGrupper(),
    hentBeskjeder(id),
    hentSvar(id),
    hentTokensFor(id),
  ]);
  const hendelser: Hendelse[] = [
    ...beskjeder.map((b) => ({ type: "beskjed" as const, ...b })),
    ...svar.map((s) => ({ type: "svar" as const, ...s })),
  ].sort((x, y) => x.opprettet.localeCompare(y.opprettet));
  const harOppgaver = oppgaver.length > 0;
  const ledigeOppgaver = oppgaver.filter((o) => !o.pamelding_id).length;
  const medBidrag = frivillige.filter((p) => p.bidrag).length;
  const medEpost = frivillige.filter((p) => p.epost).length;
  const start = new Date(a.starter);
  const s = sesongFor(start);
  const status = pameldingsstatus(a);
  const kommer = start.getTime() > Date.now();

  return (
    <section className="adm">
      <header className="adm__hode">
        <div>
          <p className="merke">
            <span className="prikk" style={glassFor(s.farge)} aria-hidden="true" />
            {langDato(start)} · {s.navn}
            {a.gruppe_navn ? ` · ${a.gruppe_navn}` : ""}
          </p>
          <h1 className="adm__tittel">{a.tittel}</h1>
        </div>
        <div className="adm__handlinger">
          {a.publisert ? (
            <Link href={`/arrangement/${a.slug}`} className="knapp knapp--stille knapp--liten">
              Se siden
            </Link>
          ) : (
            <span className="stempel stempel--kladd">Kladd — ikke publisert</span>
          )}
          <a href={`/api/eksport/${a.id}`} className="knapp knapp--stille knapp--liten">
            Last ned liste
          </a>
        </div>
      </header>

      {lagret === "ny" && (
        <div className="bekreftelse" role="status">
          <span className="bekreftelse__hake" aria-hidden="true">
            <svg viewBox="0 0 24 24" width="20" height="20" fill="none">
              <path
                d="M5 13l4 4L19 7"
                stroke="currentColor"
                strokeWidth="3"
                strokeLinecap="round"
                strokeLinejoin="round"
              />
            </svg>
          </span>
          <div>
            <p className="bekreftelse__tittel">
              {antallForekomster > 1
                ? `${antallForekomster} arrangementer er opprettet`
                : "Arrangementet er opprettet"}
            </p>
            <p className="bekreftelse__tekst">
              {antallForekomster > 1
                ? a.publisert
                  ? "Dette er det første — du ser de andre i serien lenger ned."
                  : "Dette er det første, lagret som kladd — kryss av for publisering nedenfor når de er klare."
                : a.publisert
                  ? "Det ligger nå på forsiden."
                  : "Det er lagret som kladd — kryss av for publisering nedenfor når det er klart."}
            </p>
          </div>
        </div>
      )}

      {lagret === "endret" && (
        <p className="notis notis--klar" role="status" style={{ marginTop: "1.5rem" }}>
          Endringene er lagret.
        </p>
      )}

      {a.serie_id && (
        <div className="serie-boks">
          <p className="serie-boks__tittel">
            Del av en serie på {soskenISerien.length + 1} arrangementer
          </p>
          {soskenISerien.length > 0 && (
            <ul className="serie-boks__liste">
              {soskenISerien.map((s) => (
                <li key={s.id}>
                  <Link href={`/admin/arrangement/${s.id}`}>
                    {ukedag(new Date(s.starter))} {dato(new Date(s.starter))}
                  </Link>
                </li>
              ))}
            </ul>
          )}
          <SlettSerie
            serieId={a.serie_id}
            antall={soskenISerien.length + 1}
            tittel={a.tittel}
            harKommende={
              kommer || soskenISerien.some((x) => new Date(x.starter).getTime() > Date.now())
            }
          />
        </div>
      )}

      <div className="adm__tall">
        <p className="adm__tall-post">
          <span className="adm__verdi">{frivillige.length}</span>
          <span className="merke">
            Frivillige{!harOppgaver && a.trengs ? ` av ${a.trengs}` : ""}
          </span>
        </p>
        {harOppgaver ? (
          <p className="adm__tall-post">
            <span
              className="adm__verdi"
              style={{ color: ledigeOppgaver > 0 && kommer ? "var(--rod)" : undefined }}
            >
              {ledigeOppgaver}
            </span>
            <span className="merke">Ledige oppgaveplasser av {oppgaver.length}</span>
          </p>
        ) : a.trengs ? (
          <p className="adm__tall-post">
            <span className="adm__verdi" style={{ color: status.apen ? "var(--rod)" : undefined }}>
              {Math.max(0, a.trengs - frivillige.length)}
            </span>
            <span className="merke">Mangler ennå</span>
          </p>
        ) : null}
        {!harOppgaver && medBidrag > 0 && (
          <p className="adm__tall-post">
            <span className="adm__verdi">{medBidrag}</span>
            <span className="merke">Har skrevet hva de bidrar med</span>
          </p>
        )}
      </div>

      <h2 className="adm__bolk">Oppgaver</h2>
      <div className="kort">
        <Oppgaveliste
          arrangementId={a.id}
          grupper={grupperOppgaver(oppgaver).map((plasser) => ({
            tittel: plasser[0].tittel,
            beskrivelse: plasser[0].beskrivelse,
            plasser,
          }))}
        />
      </div>

      <h2 className="adm__bolk">Frivillige</h2>

      {frivillige.length === 0 ? (
        <div className="tom">
          <p className="tom__tittel">Ingen har meldt seg ennå</p>
          <p>
            {a.publisert
              ? "Alle med appen har fått beskjed om at det trengs folk. De som melder seg dukker opp her."
              : "Arrangementet er ikke publisert ennå, så ingen har fått beskjed om det."}
          </p>
        </div>
      ) : (
        <div className="rull">
          <table className="tabell">
            <thead>
              <tr>
                <th scope="col">Navn</th>
                <th scope="col">Oppgaver</th>
                <th scope="col">Kontakt</th>
                <th scope="col">Meldte seg</th>
                <th scope="col">
                  <span className="skjult">Handling</span>
                </th>
              </tr>
            </thead>
            <tbody>
              {frivillige.map((p) => (
                <tr key={p.id}>
                  <td className="tabell__navn">{p.navn}</td>
                  <td className="tabell__merknad">
                    {p.oppgaver.length > 0 ? p.oppgaver.join(", ") : (p.bidrag ?? "—")}
                    {p.oppgaver.length > 0 && p.bidrag && (
                      <>
                        <br />
                        <span className="stille">{p.bidrag}</span>
                      </>
                    )}
                  </td>
                  <td>
                    {p.telefon && (
                      <a href={`tel:${p.telefon.replace(/\s/g, "")}`}>{p.telefon}</a>
                    )}
                    {p.telefon && p.epost && <br />}
                    {p.epost && <a href={`mailto:${p.epost}`}>{p.epost}</a>}
                    {!p.telefon && !p.epost && <span className="stille">—</span>}
                  </td>
                  <td>
                    <span className="stille">
                      {ukedag(new Date(p.opprettet))} {dato(new Date(p.opprettet))}
                    </span>
                  </td>
                  <td>
                    <MeldAv pameldingId={p.id} arrangementId={a.id} navn={p.navn} />
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      <h2 className="adm__bolk" id="beskjeder">
        Beskjeder til de påmeldte
        {svar.length > 0 && (
          <span className="stille"> · {svar.length} {svar.length === 1 ? "svar" : "svar"}</span>
        )}
      </h2>
      <div className="kort">
        {!harBrevo() && medEpost > 0 && (
          <p className="notis" style={{ marginBottom: "1.5rem" }}>
            Brevo er ikke koblet til ennå, så beskjeder går bare til appen. Legg inn{" "}
            <code>BREVO_API_KEY</code> i miljøvariablene for å sende på e-post også.
          </p>
        )}
        <Beskjeder
          arrangementId={a.id}
          hendelser={hendelser}
          antallFrivillige={frivillige.length}
          antallTelefoner={tokens.length}
          antallEpost={medEpost}
          ansvarlig={a.ansvarlig_navn}
        />
      </div>

      <h2 className="adm__bolk">Rediger arrangementet</h2>
      <div className="kort">
        <ArrangementSkjema
              arrangement={a}
              grupper={grupper}
              ansvarlig={{
                navn: a.ansvarlig_navn ?? "",
                epost: a.ansvarlig_epost ?? "",
                telefon: (await hentAnsvarligTelefon(a.id)) ?? "",
              }}
            />
      </div>

      <div className="fareombraade">
        <div>
          <h2 className="fareombraade__tittel">
            {kommer ? "Avlys arrangementet" : "Slett arrangementet"}
          </h2>
          <p className="stille">
            {kommer && frivillige.length > 0
              ? `${frivillige.length} frivillige har meldt seg. De som gjorde det i appen, får et varsel om at det dessverre er avlyst — de andre må få beskjed på annen måte. Last ned lista først, så har du numrene.`
              : frivillige.length > 0
                ? `Lista over ${frivillige.length} frivillige forsvinner. Last ned lista først hvis du vil beholde den.`
                : "Arrangementet fjernes for godt."}
          </p>
        </div>
        <SlettArrangement
          id={a.id}
          tittel={a.tittel}
          starter={a.starter}
          antallFrivillige={frivillige.length}
        />
      </div>

      <p className="stille" style={{ padding: "2rem 0" }}>
        Opprettet {dato(new Date(a.opprettet))} · starter kl.{" "}
        {klokka(start).replace(":", ".")}
      </p>
    </section>
  );
}
