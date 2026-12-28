import { useCallback, useEffect, useRef, useState } from "react";
import { AccessibilityInfo, Animated, Image, Pressable, StyleSheet, View } from "react-native";
import * as SplashScreen from "expo-splash-screen";
import { FIOLETT, GRONN, GULL, ROD, sesongFor } from "@skjold/delt";
import { Tekst } from "@/design/Grunnelementer";
import { farge } from "@/design/tema";

/**
 * Åpningen: lyset tennes i kirka.
 *
 * Tar over der splash-bildet slipper, med den samme kirka på samme sted. Det
 * skumrer i rutene, og så tennes de nedenfra og opp gjennom kirkeårets farger
 * til korset i tårnet lyser. Skinnet bak kirka får fargen til den tiden i
 * kirkeåret vi er i nå. Til slutt går vi inn mot vinduet, og appen er der.
 *
 * Appen laster under imens, så ventetiden er stort sett den samme. Et trykk
 * hopper over, og den som har skrudd på «Reduser bevegelse» slipper alt.
 *
 * Lagene lages av verktoy/lag-ikoner.py.
 */

const SLUTT = 2300;
const TENN_MS = 280;
/** Når kirka begynner å tone bort, og appen bak kommer til syne. */
const TONER_UT = 2060;

/** Rekkefølgen lysene tennes i, med tidspunktet i millisekunder. */
const LYS = [
  { bilde: require("@/assets/apning/gronn.png"), fra: 380 },
  { bilde: require("@/assets/apning/rod.png"), fra: 540 },
  { bilde: require("@/assets/apning/gull.png"), fra: 700 },
  { bilde: require("@/assets/apning/fiolett.png"), fra: 860 },
  { bilde: require("@/assets/apning/kors.png"), fra: 1100 },
];
const KIRKE = require("@/assets/apning/kirke.png");
const GLOD = require("@/assets/apning/glod.png");

/** Kirkeårets farger med lys bak, som GLASS i lag-ikoner.py. */
const SKINN: Record<string, string> = {
  [FIOLETT]: "#9A80E6",
  [GULL]: "#E3B64C",
  [ROD]: "#DA6A54",
  [GRONN]: "#64AE8E",
};

/** Samme bredde som `imageWidth` for splash-bildet i app.json. */
const BREDDE = 160;
const GLOD_BREDDE = 460;
/** Hvor langt under midten av bildet korsvinduet har sin midte. */
const VINDU_NED = 20;

export function Apning({
  ferdig,
  paVeiUt,
}: {
  ferdig: () => void;
  /** Kalles når appen bak begynner å vises, så innholdet kan gli inn da. */
  paVeiUt: () => void;
}) {
  // Én klokke styrer alt. Da går hele animasjonen på den native tråden, og
  // hakker ikke selv om appen er opptatt med å starte.
  const tid = useRef(new Animated.Value(0)).current;
  const synlig = useRef(new Animated.Value(1)).current;
  const [glodfarge] = useState(() => {
    const { farge: liturgisk } = sesongFor(new Date());
    return SKINN[liturgisk] ?? liturgisk;
  });

  const startet = useRef(false);
  const lastet = useRef(0);
  const ferdigRef = useRef(ferdig);
  ferdigRef.current = ferdig;
  const paVeiUtRef = useRef(paVeiUt);
  paVeiUtRef.current = paVeiUt;
  const slipp = useRef<ReturnType<typeof setTimeout> | null>(null);
  useEffect(() => () => {
    if (slipp.current) clearTimeout(slipp.current);
  }, []);

  const tonBort = useCallback(() => {
    paVeiUtRef.current();
    Animated.timing(synlig, { toValue: 0, duration: 220, useNativeDriver: true }).start(() =>
      ferdigRef.current(),
    );
  }, [synlig]);

  const start = useCallback(async () => {
    if (startet.current) return;
    startet.current = true;
    const rolig = await AccessibilityInfo.isReduceMotionEnabled().catch(() => false);
    SplashScreen.hideAsync().catch(() => {});
    if (rolig) {
      tonBort();
      return;
    }
    slipp.current = setTimeout(() => paVeiUtRef.current(), TONER_UT);
    Animated.timing(tid, {
      toValue: SLUTT,
      duration: SLUTT,
      easing: (t) => t,
      useNativeDriver: true,
    }).start(() => ferdigRef.current());
  }, [tid, tonBort]);

  // Splash-bildet skal ikke bli stående om et bilde ikke lar seg laste.
  useEffect(() => {
    const vakt = setTimeout(start, 800);
    return () => clearTimeout(vakt);
  }, [start]);

  const bildeKlart = () => {
    lastet.current += 1;
    if (lastet.current === LYS.length + 1) start();
  };

  const mellom = (inn: number[], ut: number[]) =>
    tid.interpolate({ inputRange: inn, outputRange: ut, extrapolate: "clamp" });

  // Innflygingen begynner sakte og tar fart.
  const zoom = mellom([1700, 1820, 1940, 2060, 2180, SLUTT], [1, 1.07, 1.35, 2.1, 3.6, 6]);

  return (
    <Animated.View
      style={[StyleSheet.absoluteFill, { opacity: synlig }]}
      accessibilityElementsHidden
      importantForAccessibility="no-hide-descendants"
      aria-hidden
    >
      <Pressable style={StyleSheet.absoluteFill} onPress={tonBort} accessible={false}>
        <Animated.View style={[stil.flate, { opacity: mellom([TONER_UT, SLUTT], [1, 0]) }]}>
          <Animated.View style={[stil.kirke, { transform: [{ scale: zoom }] }]}>
            <Animated.Image
              source={GLOD}
              style={[
                stil.glod,
                {
                  tintColor: glodfarge,
                  opacity: mellom([380, 1150, 1500], [0, 0.6, 0.8]),
                  transform: [{ scale: mellom([380, 1150, 1750], [0.5, 0.95, 1.05]) }],
                },
              ]}
            />
            <Image source={KIRKE} style={stil.lag} onLoad={bildeKlart} fadeDuration={0} resizeMethod="scale" />
            {LYS.map(({ bilde, fra }) => (
              <Animated.Image
                key={fra}
                source={bilde}
                onLoad={bildeKlart}
                fadeDuration={0}
                resizeMethod="scale"
                style={[stil.lag, { opacity: mellom([0, 260, fra, fra + TENN_MS], [1, 0, 0, 1]) }]}
              />
            ))}
          </Animated.View>
          <View style={stil.navneplass}>
            <Animated.View
              style={{
                opacity: mellom([1000, 1350, 1700, 1850], [0, 1, 1, 0]),
                transform: [{ translateY: mellom([1000, 1200, 1350], [10, 2, 0]) }],
              }}
            >
              <Tekst variant="stor" style={stil.navn}>
                Skjold menighet
              </Tekst>
            </Animated.View>
          </View>
        </Animated.View>
      </Pressable>
    </Animated.View>
  );
}

const stil = StyleSheet.create({
  flate: {
    ...StyleSheet.absoluteFillObject,
    backgroundColor: farge.kalk,
    alignItems: "center",
    justifyContent: "center",
    overflow: "hidden",
  },
  kirke: {
    width: BREDDE,
    height: BREDDE,
    // Vi går inn mot vinduet, ikke mot midten av bildet.
    transformOrigin: [BREDDE / 2, BREDDE / 2 + VINDU_NED, 0],
  },
  lag: { position: "absolute", width: BREDDE, height: BREDDE },
  glod: {
    position: "absolute",
    width: GLOD_BREDDE,
    height: GLOD_BREDDE,
    left: (BREDDE - GLOD_BREDDE) / 2,
    top: (BREDDE - GLOD_BREDDE) / 2 + VINDU_NED,
  },
  navneplass: { position: "absolute", top: "50%", left: 24, right: 24, paddingTop: 92 },
  navn: { textAlign: "center" },
});
