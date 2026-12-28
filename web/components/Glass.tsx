import { dag, manedKort, ukedag, type ArrangementMedAntall } from "@skjold/delt";
import { nr } from "@/lib/glass";

/**
 * Glasset fra vinduet i Skjold kirke. Fargene kommer fra `glassFor` på et
 * element utenfor. Alt er bare CSS, så det virker også uten JavaScript.
 */

/** Datoen, i ei rute med fargen til tiden i kirkeåret den faller i. */
export function Datorute({ start }: { start: Date }) {
  return (
    <p className="datorute">
      <span>{ukedag(start).slice(0, 3)}</span>
      <span className="datorute__dag">{dag(start)}</span>
      <span>{manedKort(start)}</span>
    </p>
  );
}

/** Flere enn dette blir et mylder, og da sier teksten det bedre alene. */
const MAKS_RUTER = 12;

/**
 * Ei rute for hver plass som trengs. De som er tatt, har lys i seg. Teksten
 * ved siden av sier det samme, så skjermlesere hopper over rutene.
 *
 * `mine` er hvor mange av de tatte man nettopp tok selv. De siste tennes i gull.
 */
export function Ruter({
  arrangement: a,
  mine = 0,
  store,
}: {
  arrangement: ArrangementMedAntall;
  mine?: number;
  store?: boolean;
}) {
  // Har arrangementet oppgaver, er det plassene på dem som teller, som i
  // `pameldingsstatus`.
  const totalt = a.oppgaver_totalt > 0 ? a.oppgaver_totalt : a.trengs;
  if (!totalt || totalt > MAKS_RUTER) return null;
  const tatt = a.oppgaver_totalt > 0 ? totalt - a.oppgaver_ledige : a.antall_frivillige;

  return (
    <span className={`ruter${store ? " ruter--store" : ""}`} aria-hidden="true">
      {Array.from({ length: totalt }, (_, i) => (
        <span
          key={i}
          style={nr(i)}
          className={`rute${i >= tatt ? "" : i >= tatt - mine ? " rute--din" : " rute--tent"}`}
        />
      ))}
    </span>
  );
}

/** Vinduet på den store glassflata. Rutene tennes nedenfra. */
export function Vindu() {
  return (
    <span className="vindu" aria-hidden="true">
      {[5, 9, 12, 7, 8, 15].map((lys, i) => (
        <span
          key={i}
          style={{ ...nr((2 - Math.floor(i / 2)) * 2 + (i % 2)), background: `rgb(255 255 255 / ${lys}%)` }}
        />
      ))}
    </span>
  );
}
