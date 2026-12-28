import type { ReactNode } from "react";
import { Animated, StyleSheet, View, type StyleProp, type ViewStyle } from "react-native";
import { useRouter } from "expo-router";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { Tekst } from "@/design/Grunnelementer";
import { Trykk } from "@/design/Bevegelse";
import { farge, MAKS_TITTELSKALA, rom, skygge, TREFF } from "@/design/tema";

/**
 * Vår egen tilbakeknapp, i stedet for den iOS lager selv.
 *
 * Systemets knapp henter teksten sin fra tittelen på forrige skjerm, og
 * fanene våre har ingen header å hente den fra. Verre: kommer man hit fra
 * et pushvarsel, finnes det ingen skjerm å gå tilbake til — og da sitter
 * man fast. Derfor sjekker vi om det er noe å gå tilbake til, og går til
 * forsiden hvis ikke.
 *
 * Trykkflaten er hele raden og minst 52 punkter høy. En stor del av dem
 * som skal bruke dette er godt voksne, og en pil på 20 punkter er ikke nok.
 */
export function Tilbakeknapp({
  fra = "Tilbake",
  forTilbake,
  paGlass,
  toning,
}: {
  fra?: string;
  /** Får gå tilbake når den kaller `ga` — til å spørre først i et skjema. */
  forTilbake?: (ga: () => void) => void;
  /** Hvit pil og tekst, når den står på farget glass. */
  paGlass?: boolean;
  /** Stil på teksten, så den kan tones bort når tittelen tar plassen. */
  toning?: Animated.WithAnimatedValue<StyleProp<ViewStyle>>;
}) {
  const router = useRouter();

  function tilbake() {
    if (router.canGoBack()) router.back();
    else router.replace("/");
  }

  return (
    <Trykk
      onPress={() => (forTilbake ? forTilbake(tilbake) : tilbake())}
      accessibilityRole="button"
      accessibilityLabel={fra === "Tilbake" ? fra : `Tilbake til ${fra}`}
      hitSlop={8}
      style={stil.knapp}
    >
      <View style={[stil.pil, paGlass && stil.pilGlass]}>
        <View style={[stil.pilspiss, paGlass && { borderColor: farge.papir }]} />
      </View>
      <Animated.View style={[{ flexShrink: 1 }, toning]}>
        <Tekst
          farget={paGlass ? "papir" : "gran"}
          halvfet
          numberOfLines={1}
          maxFontSizeMultiplier={MAKS_TITTELSKALA}
        >
          {fra}
        </Tekst>
      </Animated.View>
    </Trykk>
  );
}

/**
 * En topplinje med bare tilbakeknappen, for skjermer som har tittelen sin
 * i innholdet. Den brukes i stedet for systemets topplinje, som på iOS 26
 * tegner tilbakeknappen som en glassknapp. Fra fanene virket den ikke.
 */
export function Topplinje({
  children,
  ...props
}: Parameters<typeof Tilbakeknapp>[0] & {
  /** Tittel som skal stå fast under knappen, som i samtalene. */
  children?: ReactNode;
}) {
  const insets = useSafeAreaInsets();
  return (
    <View style={[stil.topplinje, { paddingTop: insets.top }]}>
      <Tilbakeknapp {...props} />
      {children}
    </View>
  );
}

const stil = StyleSheet.create({
  topplinje: {
    backgroundColor: farge.kalk,
    paddingHorizontal: rom.m,
    paddingBottom: rom.xs,
  },
  knapp: {
    flexDirection: "row",
    alignItems: "center",
    gap: rom.s,
    minHeight: TREFF,
    paddingRight: rom.l,
    paddingLeft: rom.xs,
    alignSelf: "flex-start",
  },
  // Pila tegnes for hånd. Et ikonbibliotek for én strek ville vært å dra
  // inn et helt lass med SVG for ingenting.
  pil: {
    width: 38,
    height: 38,
    borderRadius: 19,
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: farge.papir,
    ...skygge.kort,
  },
  pilGlass: { backgroundColor: "rgba(255,255,255,0.18)", boxShadow: undefined },
  pilspiss: {
    width: 11,
    height: 11,
    borderLeftWidth: 2.5,
    borderBottomWidth: 2.5,
    borderColor: farge.gran,
    transform: [{ rotate: "45deg" }],
    marginLeft: 4,
  },
});
