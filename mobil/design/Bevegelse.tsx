import { useEffect, useRef, useState, type ReactNode } from "react";
import {
  AccessibilityInfo,
  Animated,
  Easing,
  LayoutAnimation,
  Platform,
  Pressable,
  StyleSheet,
  type PressableProps,
  type StyleProp,
  type ViewProps,
  type ViewStyle,
} from "react-native";
import { farge, radius } from "./tema";

/**
 * Bevegelsene i appen, samlet på ett sted så alt beveger seg likt.
 *
 * Alt bruker React Natives egen Animated på den native tråden. Det er med
 * vilje: et bibliotek som Reanimated er native kode, og da kunne ikke
 * endringer lenger sendes over lufta.
 *
 * Den som har skrudd på «Reduser bevegelse» på telefonen, får alt på plass
 * med én gang. Ingen bevegelse bærer informasjon som ikke også står i teksten.
 */

export const tempo = { kvikk: 160, myk: 260, rolig: 420 } as const;

export const UT = Easing.out(Easing.cubic);

/** Fjæra i alt man trykker på eller flytter: rask, med knapt synlig ettersleng. */
export const FJAER = { stiffness: 320, damping: 26, mass: 0.9, useNativeDriver: true } as const;

/* ── Reduser bevegelse ───────────────────────────────────────────────── */

let rolig = false;
const roligLyttere = new Set<(v: boolean) => void>();

function settRolig(v: boolean) {
  rolig = v;
  roligLyttere.forEach((l) => l(v));
}
AccessibilityInfo.isReduceMotionEnabled().then(settRolig, () => {});
AccessibilityInfo.addEventListener("reduceMotionChanged", settRolig);

export function useRolig() {
  const [v, sett] = useState(rolig);
  useEffect(() => {
    roligLyttere.add(sett);
    sett(rolig);
    return () => {
      roligLyttere.delete(sett);
    };
  }, []);
  return v;
}

/* ── Åpningen ────────────────────────────────────────────────────────── */

// Åpningsanimasjonen ligger oppå appen de første sekundene. Det som skal gli
// inn, venter til den slipper — ellers er det over før noen får sett det.
let apen = false;
const venter = new Set<() => void>();

export function slippFram() {
  if (apen) return;
  apen = true;
  venter.forEach((v) => v());
  venter.clear();
}
// Skulle åpningen aldri melde fra, skal ikke appen bli stående tom.
setTimeout(slippFram, 6000);

function narApen(gjor: () => void) {
  if (apen) {
    gjor();
    return () => {};
  }
  venter.add(gjor);
  return () => {
    venter.delete(gjor);
  };
}

/* ── Inn ─────────────────────────────────────────────────────────────── */

/**
 * Glir på plass første gang den tegnes. `nr` er plassen i rekka, så lister
 * kommer etter hverandre. Etter de første kommer resten samlet: ingen skal
 * vente på en liste.
 */
export function Inn({
  nr = 0,
  fra = 16,
  forsinkelse = 0,
  style,
  children,
  ...resten
}: Omit<ViewProps, "style"> & {
  nr?: number;
  /** Hvor langt den stiger. Negativt tall lar den komme ovenfra. */
  fra?: number;
  forsinkelse?: number;
  style?: StyleProp<ViewStyle>;
  children?: ReactNode;
}) {
  const stille = useRolig();
  const v = useRef(new Animated.Value(stille ? 1 : 0)).current;

  useEffect(() => {
    if (stille) {
      v.setValue(1);
      return;
    }
    const slutt = narApen(() => {
      Animated.timing(v, {
        toValue: 1,
        duration: tempo.rolig,
        delay: forsinkelse + Math.min(nr, 6) * 55,
        easing: UT,
        useNativeDriver: true,
      }).start();
    });
    return slutt;
    // Bare første gang. Får lista nytt innhold, skal ikke alt danse på nytt.
  }, [stille, v]);

  return (
    <Animated.View
      {...resten}
      style={[
        style,
        {
          opacity: v,
          transform: [
            { translateY: v.interpolate({ inputRange: [0, 1], outputRange: [fra, 0] }) },
          ],
        },
      ]}
    >
      {children}
    </Animated.View>
  );
}

/* ── Trykk ───────────────────────────────────────────────────────────── */

const AnimertPressable = Animated.createAnimatedComponent(Pressable);

/** En flate som gir etter under fingeren og fjærer tilbake. */
export function Trykk({
  dypde = 0.97,
  style,
  onPressIn,
  onPressOut,
  ...resten
}: Omit<PressableProps, "style"> & {
  /** Hvor mye den krymper. Store flater trenger mindre enn små. */
  dypde?: number;
  style?: StyleProp<ViewStyle>;
}) {
  const stille = useRolig();
  const v = useRef(new Animated.Value(0)).current;
  const til = (toValue: number) => Animated.spring(v, { toValue, ...FJAER }).start();

  return (
    <AnimertPressable
      {...resten}
      onPressIn={(e) => {
        til(1);
        onPressIn?.(e);
      }}
      onPressOut={(e) => {
        til(0);
        onPressOut?.(e);
      }}
      style={[
        style,
        {
          opacity: v.interpolate({ inputRange: [0, 1], outputRange: [1, 0.86] }),
          transform: [
            {
              scale: v.interpolate({ inputRange: [0, 1], outputRange: [1, stille ? 1 : dypde] }),
            },
          ],
        },
      ]}
    />
  );
}

/* ── Av og på ────────────────────────────────────────────────────────── */

/** En verdi som fjærer mellom 0 og 1 når `pa` endrer seg. */
export function useAvPa(pa: boolean) {
  const stille = useRolig();
  const v = useRef(new Animated.Value(pa ? 1 : 0)).current;
  useEffect(() => {
    if (stille) v.setValue(pa ? 1 : 0);
    else Animated.spring(v, { toValue: pa ? 1 : 0, ...FJAER }).start();
  }, [pa, stille, v]);
  return v;
}

/* ── Når innholdet endrer høyde ──────────────────────────────────────── */

/**
 * Kall rett før en endring som legger til, fjerner eller flytter noe, så
 * glir resten av siden på plass i stedet for å hoppe.
 *
 * Bare på iPhone. LayoutAnimation er ustabil på Android, der den kan
 * krasje når noe fjernes midt i bevegelsen — og en app som hopper litt, er
 * bedre enn en som lukker seg.
 */
export function mykOvergang() {
  if (rolig || Platform.OS !== "ios") return;
  const { easeInEaseOut } = LayoutAnimation.Types;
  const { opacity } = LayoutAnimation.Properties;
  LayoutAnimation.configureNext({
    duration: tempo.myk,
    create: { type: easeInEaseOut, property: opacity },
    update: { type: easeInEaseOut },
    delete: { type: easeInEaseOut, property: opacity },
  });
}

/* ── Mens vi venter ──────────────────────────────────────────────────── */

/** En blokk som puster rolig der innholdet kommer. */
export function Skimmer({ style }: { style?: StyleProp<ViewStyle> }) {
  const stille = useRolig();
  const v = useRef(new Animated.Value(1)).current;
  useEffect(() => {
    if (stille) return;
    const runde = Animated.loop(
      Animated.sequence([
        Animated.timing(v, { toValue: 0.45, duration: 750, useNativeDriver: true }),
        Animated.timing(v, { toValue: 1, duration: 750, useNativeDriver: true }),
      ]),
    );
    runde.start();
    return () => runde.stop();
  }, [stille, v]);
  return (
    <Animated.View
      accessibilityElementsHidden
      importantForAccessibility="no-hide-descendants"
      style={[stil.skimmer, style, { opacity: v }]}
    />
  );
}

const stil = StyleSheet.create({
  skimmer: { height: 16, borderRadius: radius.liten, backgroundColor: farge.kalkDyp },
});
