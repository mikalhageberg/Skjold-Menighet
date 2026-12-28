import { useEffect, useRef, type ReactNode } from "react";
import { Animated, StyleSheet, View, type StyleProp, type ViewStyle } from "react-native";
import { dag, manedKort, ukedag, type ArrangementMedAntall } from "@skjold/delt";
import { Tekst } from "@/design/Grunnelementer";
import { Skimmer, tempo, UT, useRolig } from "@/design/Bevegelse";
import { farge, glassFor, MAKS_TITTELSKALA, radius, rom, skrift, skygge } from "@/design/tema";
import { useTekstskala } from "@/design/tekstskala";

/**
 * Glasset fra vinduet i Skjold kirke, i tre utgaver: datoruta på kortene,
 * den store flata øverst på et arrangement, og rutene som viser hvor mange
 * som har sagt ja.
 */

/* ── Datoruta ────────────────────────────────────────────────────────── */

/** Datoen, i glass med fargen til tiden i kirkeåret den faller i. */
export function Datorute({ start, sesongfarge }: { start: Date; sesongfarge: string }) {
  const { stor } = useTekstskala();
  return (
    <View
      style={[stil.datorute, stor && { width: 84 }, { backgroundColor: glassFor(sesongfarge).dyp }]}
    >
      <View style={stil.datoLysside} />
      <Tekst
        variant="etikett"
        farget="papir"
        maxFontSizeMultiplier={MAKS_TITTELSKALA}
        style={stil.datoTekst}
      >
        {ukedag(start).slice(0, 3)}
      </Tekst>
      <Tekst
        farget="papir"
        numberOfLines={1}
        maxFontSizeMultiplier={MAKS_TITTELSKALA}
        style={stil.datoTall}
      >
        {dag(start)}
      </Tekst>
      <Tekst
        variant="etikett"
        farget="papir"
        maxFontSizeMultiplier={MAKS_TITTELSKALA}
        style={stil.datoTekst}
      >
        {manedKort(start)}
      </Tekst>
    </View>
  );
}

/* ── Den store flata ─────────────────────────────────────────────────── */

/** Hvor mye lys det er i hver rute, ovenfra og ned, to og to. */
const RUTER = [0.05, 0.09, 0.12, 0.07, 0.08, 0.15];

/** Farget glass med vinduet fra kirka til høyre. Rutene tennes nedenfra. */
export function Glassflate({
  sesongfarge,
  style,
  children,
}: {
  sesongfarge: string;
  style?: StyleProp<ViewStyle>;
  children?: ReactNode;
}) {
  const stille = useRolig();
  const tid = useRef(new Animated.Value(stille ? 1 : 0)).current;
  useEffect(() => {
    if (stille) tid.setValue(1);
    else
      Animated.timing(tid, {
        toValue: 1,
        duration: 900,
        delay: 120,
        easing: UT,
        useNativeDriver: true,
      }).start();
  }, [stille, tid]);

  return (
    <View style={[{ backgroundColor: glassFor(sesongfarge).dyp, overflow: "hidden" }, style]}>
      <View style={stil.vindu} pointerEvents="none">
        {RUTER.map((lys, i) => {
          const start = (2 - Math.floor(i / 2)) * 0.2 + (i % 2) * 0.08;
          return (
            <Animated.View
              key={i}
              style={[
                stil.vindusrute,
                {
                  backgroundColor: `rgba(255,255,255,${lys})`,
                  opacity: tid.interpolate({
                    inputRange: [start, start + 0.5],
                    outputRange: [0, 1],
                    extrapolate: "clamp",
                  }),
                },
              ]}
            />
          );
        })}
      </View>
      {children}
    </View>
  );
}

/* ── Rutene som tennes ───────────────────────────────────────────────── */

/** Flere enn dette blir et mylder, og da sier teksten det bedre alene. */
const MAKS_RUTER = 12;

/**
 * Ei rute for hver plass som trengs. De som er tatt, har lys i seg. Teksten
 * ved siden av sier det samme, så skjermlesere hopper over rutene.
 *
 * `nye` er dem man nettopp tok selv. De tennes til slutt, i gull.
 */
export function Ruter({
  arrangement: a,
  sesongfarge,
  nye = 0,
  stor,
  forsinkelse = 200,
}: {
  arrangement: ArrangementMedAntall;
  sesongfarge: string;
  nye?: number;
  stor?: boolean;
  forsinkelse?: number;
}) {
  // Har arrangementet oppgaver, er det plassene på dem som teller, som i
  // `pameldingsstatus`.
  const totalt = a.oppgaver_totalt > 0 ? a.oppgaver_totalt : a.trengs;
  if (!totalt || totalt > MAKS_RUTER) return null;
  const tatt = Math.min(
    totalt,
    a.oppgaver_totalt > 0 ? a.oppgaver_totalt - a.oppgaver_ledige : a.antall_frivillige,
  );
  const glass = glassFor(sesongfarge);

  return (
    <View
      style={[stil.ruter, stor && { gap: 6 }]}
      accessibilityElementsHidden
      importantForAccessibility="no-hide-descendants"
    >
      {Array.from({ length: totalt }, (_, i) => {
        const ny = i >= tatt && i < tatt + nye;
        return (
          <View
            key={i}
            style={[
              stor ? stil.ruteStor : stil.rute,
              { backgroundColor: glass.svak, borderColor: glass.kant },
            ]}
          >
            <Lys
              tent={i < tatt || ny}
              forsinkelse={ny ? forsinkelse + 500 : forsinkelse + i * 70}
              ny={ny}
              // Rutene står i par, og den høyre får litt mer lys — som i kirka.
              farge={ny ? farge.lys : glass.dyp}
              lysside={!ny && i % 2 === 1}
            />
          </View>
        );
      })}
    </View>
  );
}

function Lys({
  tent,
  forsinkelse,
  farge: f,
  lysside,
  ny,
}: {
  tent: boolean;
  forsinkelse: number;
  farge: string;
  lysside: boolean;
  ny: boolean;
}) {
  const stille = useRolig();
  const v = useRef(new Animated.Value(tent && stille ? 1 : 0)).current;
  const vist = useRef(false);
  useEffect(() => {
    const forste = !vist.current;
    vist.current = true;
    if (stille) {
      v.setValue(tent ? 1 : 0);
      return;
    }
    Animated.timing(v, {
      toValue: tent ? 1 : 0,
      duration: ny ? 700 : tempo.rolig,
      delay: forste ? forsinkelse : 0,
      easing: UT,
      useNativeDriver: true,
    }).start();
  }, [tent, stille, v]);

  return (
    <Animated.View
      style={[
        StyleSheet.absoluteFill,
        stil.lys,
        {
          backgroundColor: f,
          opacity: v,
          transform: [
            {
              scale: v.interpolate({
                inputRange: [0, 0.6, 1],
                outputRange: [0.4, ny ? 1.3 : 1, 1],
              }),
            },
          ],
        },
      ]}
    >
      {lysside ? <View style={[StyleSheet.absoluteFill, stil.lysside]} /> : null}
    </Animated.View>
  );
}

/* ── Hele kirkeåret ──────────────────────────────────────────────────── */

const KIRKEAR = ["#59468C", "#A07A1C", "#99332A", "#3D6B55"];

/** Alle fire fargene i par, slik de står i vinduet. Til velkomsten. */
export function Kirkeglass() {
  return (
    <View
      style={stil.ruter}
      accessibilityElementsHidden
      importantForAccessibility="no-hide-descendants"
    >
      {KIRKEAR.flatMap((f, i) =>
        [0, 1].map((side) => (
          <View key={`${f}${side}`} style={[stil.ruteStor, { borderColor: "transparent" }]}>
            <Lys
              tent
              ny={false}
              farge={f}
              lysside={side === 1}
              forsinkelse={150 + (i * 2 + side) * 90}
            />
          </View>
        )),
      )}
    </View>
  );
}

/* ── Mens kortene hentes ─────────────────────────────────────────────── */

export function Kortskjelett() {
  return (
    <View style={stil.skjelett}>
      <Skimmer style={{ width: 64, height: 84, borderRadius: radius.liten }} />
      <View style={{ flex: 1, gap: rom.m, paddingTop: rom.xs }}>
        <Skimmer style={{ width: "75%", height: 22 }} />
        <Skimmer style={{ width: "55%" }} />
        <Skimmer style={{ width: "40%" }} />
      </View>
    </View>
  );
}

const stil = StyleSheet.create({
  datorute: {
    width: 64,
    alignItems: "center",
    paddingVertical: rom.s,
    borderRadius: radius.liten,
    overflow: "hidden",
  },
  datoLysside: {
    position: "absolute",
    top: 0,
    bottom: 0,
    right: 0,
    width: "50%",
    backgroundColor: "rgba(255,255,255,0.05)",
  },
  datoTekst: { letterSpacing: 0.8 },
  datoTall: {
    fontFamily: skrift.displayHalvfet,
    fontSize: 30,
    lineHeight: 34,
    fontVariant: ["tabular-nums"],
  },
  // Går litt ut over kanten og ned bak arket, så det er et utsnitt av noe større.
  vindu: {
    position: "absolute",
    right: -14,
    bottom: 0,
    width: 142,
    flexDirection: "row",
    flexWrap: "wrap",
    gap: 6,
  },
  vindusrute: { width: 68, height: 48, borderRadius: radius.rute },
  ruter: { flexDirection: "row", flexWrap: "wrap", gap: 4 },
  rute: { width: 20, height: 14, borderRadius: radius.rute, borderWidth: 1 },
  ruteStor: { width: 34, height: 24, borderRadius: radius.rute, borderWidth: 1 },
  lys: { margin: -1, borderRadius: radius.rute, overflow: "hidden" },
  lysside: { backgroundColor: "rgba(255,255,255,0.16)" },
  skjelett: {
    flexDirection: "row",
    gap: rom.l,
    padding: rom.l,
    borderRadius: radius.kort,
    backgroundColor: farge.papir,
    ...skygge.kort,
  },
});
