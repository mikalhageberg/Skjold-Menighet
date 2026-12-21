import { useRef, useState } from "react";
import { Pressable, StyleSheet, TextInput, View } from "react-native";
import { dato as datotekst, maned, ukedag } from "@skjold/delt";
import { useTastaturFokus } from "./Tastatur";
import { Tekst } from "./Grunnelementer";
import { farge, radius, rom, skrift, storrelse, TREFF } from "./tema";

/**
 * Valg av dato og klokkeslett i skjemaer.
 *
 * Bare JavaScript, med vilje: systemets datovelger er en native modul, og
 * da måtte appen bygges på nytt og gjennom butikkene for å få den.
 *
 * Datoer er «2026-12-24» hele veien, så ingen tidssone kan flytte dem.
 */

const p2 = (n: number) => String(n).padStart(2, "0");
const lagDato = (aar: number, mnd: number, dag: number) => `${aar}-${p2(mnd)}-${p2(dag)}`;
/** Midt på dagen, så visningen lander på riktig dato i norsk tid. */
const somDate = (d: string) => new Date(`${d}T12:00:00Z`);

function idag() {
  const d = new Date();
  return lagDato(d.getFullYear(), d.getMonth() + 1, d.getDate());
}

/**
 * Gjør det som er skrevet om til «HH:mm»: «18.30», «1830», «930» og «18»
 * går alle an. null når det ikke er et klokkeslett.
 */
export function tolkKlokke(skrevet: string): string | null {
  const m =
    skrevet.trim().match(/^(\d{1,2})(?:[.:, ]?(\d{2}))?$/) ?? skrevet.trim().match(/^(\d)(\d{2})$/);
  if (!m) return null;
  const [time, minutt] = [Number(m[1]), Number(m[2] ?? 0)];
  if (time > 23 || minutt > 59) return null;
  return `${p2(time)}:${p2(minutt)}`;
}

/* ── Dato ────────────────────────────────────────────────────────────── */

const DAGER = ["ma", "ti", "on", "to", "fr", "lø", "sø"];

/** En knapp med datoen på. Et trykk folder ut kalenderen under den. */
export function DatoVelger({
  etikett,
  verdi,
  onEndre,
  apneVed,
  kanFjernes,
}: {
  /** Leses opp av skjermleseren, f.eks. «Starter, dato». */
  etikett: string;
  verdi: string;
  onEndre: (dato: string) => void;
  /** Datoen kalenderen åpner på når ingen er valgt. Ellers i dag. */
  apneVed?: string;
  kanFjernes?: boolean;
}) {
  const [apen, settApen] = useState(false);
  const [vist, settVist] = useState({ aar: 0, mnd: 1 });

  function veksle() {
    const [aar, mnd] = (verdi || apneVed || idag()).split("-").map(Number);
    settVist({ aar, mnd });
    settApen((v) => !v);
  }

  const bla = (retning: number) =>
    settVist(({ aar, mnd }) => {
      const m = mnd + retning;
      if (m < 1) return { aar: aar - 1, mnd: 12 };
      if (m > 12) return { aar: aar + 1, mnd: 1 };
      return { aar, mnd: m };
    });

  const { aar, mnd } = vist;
  // Mandag først. getUTCDay har søndag som 0.
  const tomme = (new Date(Date.UTC(aar, mnd - 1, 1)).getUTCDay() + 6) % 7;
  const antall = new Date(Date.UTC(aar, mnd, 0)).getUTCDate();
  const ruter: (number | null)[] = [
    ...Array<null>(tomme).fill(null),
    ...Array.from({ length: antall }, (_, i) => i + 1),
  ];
  while (ruter.length % 7 !== 0) ruter.push(null);
  const uker = Array.from({ length: ruter.length / 7 }, (_, i) => ruter.slice(i * 7, i * 7 + 7));
  const iDag = idag();
  const lang = verdi ? `${ukedag(somDate(verdi))} ${datotekst(somDate(verdi))} ${verdi.slice(0, 4)}` : "";

  return (
    <View style={{ gap: rom.s }}>
      <Pressable
        onPress={veksle}
        accessibilityRole="button"
        accessibilityLabel={`${etikett}: ${lang || "ikke valgt"}`}
        accessibilityState={{ expanded: apen }}
        style={[stil.boks, apen && { borderColor: farge.gran }]}
      >
        <Tekst farget={verdi ? "gran" : "svak"}>{lang || "Velg dato"}</Tekst>
      </Pressable>

      {apen ? (
        <View style={stil.kalender}>
          <View style={stil.manedrad}>
            <Blaknapp tegn="‹" etikett="Forrige måned" onPress={() => bla(-1)} />
            <Tekst halvfet accessibilityLiveRegion="polite">
              {maned(somDate(lagDato(aar, mnd, 1)))}
            </Tekst>
            <Blaknapp tegn="›" etikett="Neste måned" onPress={() => bla(1)} />
          </View>
          <View style={stil.uke} importantForAccessibility="no-hide-descendants">
            {DAGER.map((d) => (
              <Tekst
                key={d}
                variant="liten"
                farget="myk"
                maxFontSizeMultiplier={1.3}
                style={stil.ukedag}
              >
                {d}
              </Tekst>
            ))}
          </View>
          {uker.map((uke, i) => (
            <View key={i} style={stil.uke}>
              {uke.map((dag, j) => {
                if (!dag) return <View key={j} style={stil.dag} />;
                const d = lagDato(aar, mnd, dag);
                const valgt = d === verdi;
                return (
                  <Pressable
                    key={j}
                    onPress={() => {
                      onEndre(d);
                      settApen(false);
                    }}
                    accessibilityRole="button"
                    accessibilityLabel={`${ukedag(somDate(d))} ${datotekst(somDate(d))}`}
                    accessibilityState={{ selected: valgt }}
                    style={({ pressed }) => [
                      stil.dag,
                      d === iDag && stil.iDag,
                      valgt && stil.valgt,
                      pressed && { opacity: 0.7 },
                    ]}
                  >
                    <Tekst
                      halvfet={valgt || d === iDag}
                      farget={valgt ? "papir" : "gran"}
                      maxFontSizeMultiplier={1.3}
                    >
                      {dag}
                    </Tekst>
                  </Pressable>
                );
              })}
            </View>
          ))}
          {kanFjernes && verdi ? (
            <Pressable
              onPress={() => {
                onEndre("");
                settApen(false);
              }}
              accessibilityRole="button"
              style={stil.fjern}
            >
              <Tekst farget="rod">Fjern datoen</Tekst>
            </Pressable>
          ) : null}
        </View>
      ) : null}
    </View>
  );
}

function Blaknapp({ tegn, etikett, onPress }: { tegn: string; etikett: string; onPress: () => void }) {
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={etikett}
      style={({ pressed }) => [stil.bla, pressed && { backgroundColor: farge.kalkDyp }]}
    >
      <Tekst variant="stor">{tegn}</Tekst>
    </Pressable>
  );
}

/* ── Dato og klokkeslett sammen ──────────────────────────────────────── */

export function DatoKlokkeFelt({
  etikett,
  hjelp,
  dato,
  klokke,
  onDato,
  onKlokke,
  apneVed,
  kanFjernes,
}: {
  etikett: string;
  hjelp?: string;
  dato: string;
  /** Slik det er skrevet. Tolkes med `tolkKlokke` når skjemaet lagres. */
  klokke: string;
  onDato: (d: string) => void;
  onKlokke: (k: string) => void;
  apneVed?: string;
  kanFjernes?: boolean;
}) {
  const helhet = useRef<View>(null);
  const tastatur = useTastaturFokus();
  const ugyldig = klokke.trim() !== "" && !tolkKlokke(klokke);
  const [forlatt, settForlatt] = useState(false);

  return (
    <View ref={helhet} collapsable={false} style={{ gap: rom.xs }}>
      <Tekst halvfet>{etikett}</Tekst>
      {hjelp ? (
        <Tekst variant="liten" farget="myk">
          {hjelp}
        </Tekst>
      ) : null}
      <DatoVelger
        etikett={`${etikett}, dato`}
        verdi={dato}
        onEndre={onDato}
        apneVed={apneVed}
        kanFjernes={kanFjernes}
      />
      <View style={stil.klokkerad}>
        <Tekst>kl.</Tekst>
        <TextInput
          value={klokke}
          onChangeText={onKlokke}
          onFocus={() => {
            settForlatt(false);
            if (helhet.current) tastatur?.fokus(helhet.current);
          }}
          // «1830» blir til «18.30», så man ser at det er forstått.
          onBlur={() => {
            settForlatt(true);
            const tolket = tolkKlokke(klokke);
            if (tolket) onKlokke(tolket.replace(":", "."));
          }}
          accessibilityLabel={`${etikett}, klokkeslett`}
          placeholder="18.30"
          placeholderTextColor={farge.granSvak}
          keyboardType="number-pad"
          maxLength={5}
          style={[stil.klokke, forlatt && ugyldig && { borderColor: farge.rod }]}
        />
      </View>
      {forlatt && ugyldig ? (
        <Tekst variant="liten" farget="rod">
          Skriv klokkeslettet med fire tall, for eksempel 1830.
        </Tekst>
      ) : null}
    </View>
  );
}

const stil = StyleSheet.create({
  boks: {
    minHeight: TREFF,
    borderWidth: 1,
    borderColor: farge.strek,
    borderRadius: radius.knapp,
    backgroundColor: farge.papir,
    paddingHorizontal: rom.m,
    paddingVertical: rom.m,
    justifyContent: "center",
  },
  kalender: {
    borderWidth: 1,
    borderColor: farge.strek,
    borderRadius: radius.kort,
    backgroundColor: farge.papir,
    padding: rom.s,
  },
  manedrad: { flexDirection: "row", alignItems: "center", justifyContent: "space-between" },
  bla: {
    width: TREFF,
    height: TREFF,
    alignItems: "center",
    justifyContent: "center",
    borderRadius: radius.knapp,
  },
  uke: { flexDirection: "row" },
  ukedag: { flex: 1, textAlign: "center" },
  dag: {
    flex: 1,
    height: 46,
    alignItems: "center",
    justifyContent: "center",
    borderRadius: radius.knapp,
  },
  iDag: { backgroundColor: farge.messingLys },
  valgt: { backgroundColor: farge.gran },
  fjern: { minHeight: TREFF, justifyContent: "center", alignItems: "center" },
  klokkerad: { flexDirection: "row", alignItems: "center", gap: rom.s, marginTop: rom.xs },
  klokke: {
    minHeight: TREFF,
    minWidth: 110,
    borderWidth: 1,
    borderColor: farge.strek,
    borderRadius: radius.knapp,
    backgroundColor: farge.papir,
    paddingHorizontal: rom.m,
    fontFamily: skrift.tekst,
    fontSize: storrelse.brod,
    color: farge.gran,
  },
});
