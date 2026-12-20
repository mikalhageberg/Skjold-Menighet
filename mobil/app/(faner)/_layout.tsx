import { Tabs } from "expo-router";
import { Platform, StyleSheet, Text, View, type ColorValue } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { farge, MAKS_TITTELSKALA, skrift, storrelse } from "@/design/tema";
import { Tekst } from "@/design/Grunnelementer";
import { useTekstskala } from "@/design/tekstskala";
import { useInnboks } from "@/lib/innboks";
import { useAdmin } from "@/lib/admin";

/** Høyden fanelinja trenger til ikon og etikett, uten systemlinja. */
const FANEHOYDE = 72;

/** Linjehøyden til faneetiketten ved normal tekststørrelse. */
const ETIKETTLINJE = 17;

/**
 * Tre faner: det som trenger folk, det du har sagt ja til, og varslene du
 * har fått. Ikonene er enkle former i stedet for et ikonbibliotek — en
 * ring (kirkeårets knute), en hake og en bjelle. Er telefonen logget inn
 * som admin, kommer en fjerde: Admin, med tre streker som en liste.
 */
export default function Faner() {
  // Android tegner kant-til-kant, så navigasjonslinja nederst ligger oppå
  // appen. Den plassen må legges til høyden, ikke tas fra den: React
  // Navigation regner den inn selv, men bare når «height» ikke er satt —
  // en fast høyde kortslutter hele utregningen (se BottomTabBar).
  const insets = useSafeAreaInsets();

  // Faneetikettene er navigasjon, og vokser som titlene: med, men bare
  // til MAKS_TITTELSKALA. «Vi trenger deg» får ellers ikke plass på en
  // vanlig Android-telefon med største tekst. På iPhone vokser de ikke i
  // det hele tatt — der vises de forstørret når man holder fingeren på
  // fanen, slik Apple gjør det selv. Linja må vokse like mye som
  // etiketten, ellers klippes den i bunnen av den faste høyden.
  const { skala } = useTekstskala();
  const etikettskala = Platform.OS === "ios" ? 1 : Math.min(skala, MAKS_TITTELSKALA);
  const ekstra = Math.ceil(ETIKETTLINJE * (etikettskala - 1));

  // Telleren på varselfanen: det som har kommet siden man sist så etter.
  const { uleste } = useInnboks();

  // Admin-fanen finnes bare på telefoner som er logget inn som admin.
  const { innlogget: erAdmin } = useAdmin();

  return (
    <Tabs
      screenOptions={{
        headerStyle: { backgroundColor: farge.kalk },
        headerShadowVisible: false,
        headerTitleAlign: "left",
        tabBarActiveTintColor: farge.gran,
        tabBarInactiveTintColor: farge.granSvak,
        tabBarStyle: {
          backgroundColor: farge.kalk,
          borderTopColor: farge.strek,
          height: FANEHOYDE + ekstra + insets.bottom,
          paddingTop: 10,
          paddingBottom: insets.bottom,
        },
        // Egen etikett i stedet for React Navigation sin, fordi den ikke tar
        // imot noe tak på tekststørrelsen. Forstørrelsen ved langt trykk på
        // iPhone settes på selve fanen, og virker like fullt.
        tabBarLabel: ({ color, children }) => (
          <Text
            style={[stil.etikett, { color }]}
            numberOfLines={1}
            allowFontScaling={Platform.OS !== "ios"}
            maxFontSizeMultiplier={MAKS_TITTELSKALA}
          >
            {children}
          </Text>
        ),
        sceneStyle: { backgroundColor: farge.kalk },
      }}
    >
      <Tabs.Screen
        name="index"
        options={{
          title: "Vi trenger deg",
          headerTitle: overskrift("Skjold menighet"),
          tabBarIcon: ({ color }) => <Ring farge={color} />,
        }}
      />
      <Tabs.Screen
        name="mine"
        options={{
          title: "Mine vakter",
          headerTitle: overskrift("Mine vakter"),
          tabBarIcon: ({ color }) => <Hake farge={color} />,
        }}
      />
      <Tabs.Screen
        name="varsler"
        options={{
          title: "Varsler",
          headerTitle: overskrift("Varsler"),
          tabBarIcon: ({ color }) => <Bjelle farge={color} />,
          tabBarBadge: uleste > 0 ? (uleste > 9 ? "9+" : uleste) : undefined,
          tabBarBadgeStyle: stil.teller,
          tabBarAccessibilityLabel:
            uleste > 0 ? `Varsler, ${uleste} ${uleste === 1 ? "nytt" : "nye"}` : "Varsler",
        }}
      />
      <Tabs.Screen
        name="admin"
        options={{
          title: "Admin",
          headerTitle: overskrift("Admin"),
          tabBarIcon: ({ color }) => <Liste farge={color} />,
          // null skjuler fanen helt for alle som ikke er logget inn.
          href: erAdmin ? undefined : null,
        }}
      />
    </Tabs>
  );
}

/**
 * Overskriften øverst på fanen. Tegnes med Tekst, så den får samme skrift og
 * samme tak på tekststørrelsen som de andre titlene — overskriften har fast
 * høyde, og uten taket kuttes den både i bunnen og i enden.
 *
 * Settes per fane fordi overskriften og fanenavnet er forskjellige («Skjold
 * menighet» over, «Vi trenger deg» under), og en tekst per fane ville
 * overstyrt en felles funksjon.
 */
function overskrift(tekst: string) {
  return function Overskrift() {
    return (
      <Tekst variant="mellom" accessibilityRole="header" numberOfLines={1}>
        {tekst}
      </Tekst>
    );
  };
}

function Ring({ farge: f }: { farge: ColorValue }) {
  return <View style={[stil.ring, { borderColor: f }]} />;
}

function Hake({ farge: f }: { farge: ColorValue }) {
  return (
    <View style={stil.hakefelt}>
      <View style={[stil.hake, { borderColor: f }]} />
    </View>
  );
}

/** Bjella tegnes av en kuppel, en kant under og en kolv. */
function Bjelle({ farge: f }: { farge: ColorValue }) {
  return (
    <View style={stil.bjellefelt}>
      <View style={[stil.kuppel, { borderColor: f }]} />
      <View style={[stil.kant, { backgroundColor: f }]} />
      <View style={[stil.kolv, { backgroundColor: f }]} />
    </View>
  );
}

/** Admin: tre streker, som en liste over påmeldte. */
function Liste({ farge: f }: { farge: ColorValue }) {
  return (
    <View style={stil.listefelt}>
      {[0, 1, 2].map((i) => (
        <View key={i} style={[stil.strek, { backgroundColor: f }]} />
      ))}
    </View>
  );
}

const stil = StyleSheet.create({
  listefelt: { width: 24, height: 24, justifyContent: "center", gap: 4, paddingHorizontal: 2 },
  strek: { height: 2.5, borderRadius: 1.5 },
  etikett: {
    fontFamily: skrift.tekstMedium,
    fontSize: storrelse.etikett + 1,
    lineHeight: ETIKETTLINJE,
    textAlign: "center",
  },
  ring: { width: 20, height: 20, borderRadius: 10, borderWidth: 2.5 },
  bjellefelt: { width: 24, height: 24, alignItems: "center", paddingTop: 2 },
  kuppel: {
    width: 15,
    height: 14,
    borderWidth: 2.5,
    borderBottomWidth: 0,
    borderTopLeftRadius: 8,
    borderTopRightRadius: 8,
  },
  kant: { width: 20, height: 2.5, borderRadius: 1.5 },
  kolv: { width: 5, height: 3, borderBottomLeftRadius: 3, borderBottomRightRadius: 3, marginTop: 1 },
  teller: {
    backgroundColor: farge.messing,
    color: farge.papir,
    fontFamily: skrift.tekstHalvfet,
    fontSize: 12,
  },
  hakefelt: { width: 24, height: 24, alignItems: "center", justifyContent: "center" },
  hake: {
    width: 10,
    height: 17,
    borderRightWidth: 2.5,
    borderBottomWidth: 2.5,
    transform: [{ rotate: "45deg" }],
    marginTop: -4,
  },
});
