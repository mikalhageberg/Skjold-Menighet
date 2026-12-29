import { useEffect, useRef, useState } from "react";
import { Animated, Platform, StyleSheet, Text, View } from "react-native";
import type { BottomTabBarProps } from "@react-navigation/bottom-tabs";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { FJAER, Trykk, useAvPa, useRolig } from "@/design/Bevegelse";
import { farge, MAKS_TITTELSKALA, rom, skrift, skygge, storrelse, TREFF } from "@/design/tema";

const PILLE = 60;

/**
 * Fanelinja nederst. En lys flate glir bort til fanen man velger, så øyet
 * følger med på hvor man havnet.
 *
 * Etikettene er navigasjon, og vokser som titlene: med, men bare til
 * MAKS_TITTELSKALA. På iPhone vokser de ikke i det hele tatt — der vises de
 * forstørret når man holder fingeren på fanen, slik Apple gjør det selv.
 */
export function Fanelinje({
  state,
  descriptors,
  navigation,
  skjul,
}: BottomTabBarProps & { /** Navn på faner som ikke skal vises. */ skjul: string[] }) {
  const insets = useSafeAreaInsets();
  // På iPhone er det bare en tynn strek nederst, og etikettene kan gå litt
  // ned mot den. På Android kan det ligge knapper der, og de dekker alt som
  // stikker ned i feltet deres — så der må hele margen være fri.
  const luftNederst =
    Platform.OS === "ios"
      ? Math.max(insets.bottom - rom.s, rom.s)
      : Math.max(insets.bottom + rom.xs, rom.s);
  const stille = useRolig();
  const [bredde, settBredde] = useState(0);
  const ruter = state.routes.filter((r) => !skjul.includes(r.name));
  const valgtNokkel = state.routes[state.index].key;
  const valgt = Math.max(0, ruter.findIndex((r) => r.key === valgtNokkel));
  const fanebredde = bredde / ruter.length;

  const x = useRef(new Animated.Value(0)).current;
  const plassert = useRef(false);
  useEffect(() => {
    if (!bredde) return;
    const til = valgt * fanebredde + (fanebredde - PILLE) / 2;
    if (stille || !plassert.current) x.setValue(til);
    else Animated.spring(x, { toValue: til, ...FJAER }).start();
    plassert.current = true;
  }, [bredde, fanebredde, valgt, stille, x]);

  return (
    <View style={[stil.linje, { paddingBottom: luftNederst }]}>
      <View
        style={stil.faner}
        accessibilityRole="tablist"
        onLayout={(e) => settBredde(e.nativeEvent.layout.width)}
      >
        {bredde ? (
          <Animated.View
            pointerEvents="none"
            style={[stil.pille, { transform: [{ translateX: x }] }]}
          />
        ) : null}
        {ruter.map((r) => {
          const { options } = descriptors[r.key];
          const er = r.key === valgtNokkel;
          const tittel = options.title ?? r.name;
          return (
            <Trykk
              key={r.key}
              dypde={0.93}
              onPress={() => {
                const hendelse = navigation.emit({
                  type: "tabPress",
                  target: r.key,
                  canPreventDefault: true,
                });
                if (!er && !hendelse.defaultPrevented) navigation.navigate(r.name, r.params);
              }}
              onLongPress={() => navigation.emit({ type: "tabLongPress", target: r.key })}
              accessibilityRole={Platform.OS === "ios" ? "button" : "tab"}
              accessibilityState={{ selected: er }}
              accessibilityLabel={options.tabBarAccessibilityLabel ?? tittel}
              accessibilityShowsLargeContentViewer
              accessibilityLargeContentTitle={tittel}
              style={stil.fane}
            >
              <Ikonplass valgt={er}>
                {options.tabBarIcon?.({
                  focused: er,
                  color: er ? farge.gran : farge.granSvak,
                  size: 24,
                })}
                {options.tabBarBadge !== undefined ? (
                  <Teller verdi={String(options.tabBarBadge)} />
                ) : null}
              </Ikonplass>
              <Text
                style={[
                  stil.etikett,
                  er ? stil.etikettValgt : { color: farge.granSvak },
                ]}
                numberOfLines={1}
                allowFontScaling={Platform.OS !== "ios"}
                maxFontSizeMultiplier={MAKS_TITTELSKALA}
              >
                {tittel}
              </Text>
            </Trykk>
          );
        })}
      </View>
    </View>
  );
}

function Ikonplass({ valgt, children }: { valgt: boolean; children: React.ReactNode }) {
  const v = useAvPa(valgt);
  return (
    <Animated.View
      style={[
        stil.ikon,
        {
          transform: [{ scale: v.interpolate({ inputRange: [0, 1], outputRange: [0.92, 1.06] }) }],
        },
      ]}
    >
      {children}
    </Animated.View>
  );
}

/** Spretter fram når noe nytt kommer. */
function Teller({ verdi }: { verdi: string }) {
  const stille = useRolig();
  const v = useRef(new Animated.Value(stille ? 1 : 0)).current;
  useEffect(() => {
    if (stille) return v.setValue(1);
    v.setValue(0.4);
    Animated.spring(v, { toValue: 1, stiffness: 380, damping: 14, useNativeDriver: true }).start();
  }, [verdi, stille, v]);
  return (
    <Animated.View style={[stil.teller, { transform: [{ scale: v }] }]}>
      <Text style={stil.tellertekst} allowFontScaling={false}>
        {verdi}
      </Text>
    </Animated.View>
  );
}

const stil = StyleSheet.create({
  linje: { backgroundColor: farge.papir, paddingTop: rom.s, ...skygge.linje },
  faner: { flexDirection: "row" },
  pille: {
    position: "absolute",
    top: 0,
    left: 0,
    width: PILLE,
    height: 34,
    borderRadius: 17,
    backgroundColor: farge.gronnLys,
  },
  fane: { flex: 1, alignItems: "center", gap: 3, minHeight: TREFF + 4 },
  ikon: { width: PILLE, height: 34, alignItems: "center", justifyContent: "center" },
  etikett: {
    fontFamily: skrift.tekstMedium,
    fontSize: storrelse.etikett + 1,
    textAlign: "center",
  },
  etikettValgt: { fontFamily: skrift.tekstHalvfet, color: farge.gran },
  teller: {
    position: "absolute",
    top: 0,
    right: 8,
    minWidth: 19,
    height: 19,
    paddingHorizontal: 5,
    borderRadius: 10,
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: farge.messing,
  },
  tellertekst: { color: farge.papir, fontFamily: skrift.tekstHalvfet, fontSize: 12 },
});
