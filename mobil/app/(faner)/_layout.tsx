import { Tabs } from "expo-router";
import { StyleSheet, View, type ColorValue } from "react-native";
import { Fanelinje } from "@/komponenter/Fanelinje";
import { useRolig } from "@/design/Bevegelse";
import { farge } from "@/design/tema";
import { useInnboks } from "@/lib/innboks";
import { useAdmin } from "@/lib/admin";

/**
 * Tre faner: det som trenger folk, det du har sagt ja til, og varslene du
 * har fått. Ikonene er enkle former i stedet for et ikonbibliotek — et
 * vindu med fire ruter, en hake og en bjelle. Er telefonen logget inn
 * som admin, kommer en fjerde: Admin, med tre streker som en liste.
 */
export default function Faner() {
  // Telleren på varselfanen: det som har kommet siden man sist så etter.
  const { uleste } = useInnboks();

  // Admin-fanen finnes bare på telefoner som er logget inn som admin.
  const { innlogget: erAdmin } = useAdmin();
  const rolig = useRolig();

  return (
    <Tabs
      tabBar={(props) => <Fanelinje {...props} skjul={erAdmin ? [] : ["admin"]} />}
      screenOptions={{
        // Hver fane tegner tittelen sin selv, se Faneside.
        headerShown: false,
        animation: rolig ? "none" : "shift",
        sceneStyle: { backgroundColor: farge.kalk },
      }}
    >
      <Tabs.Screen
        name="index"
        options={{
          title: "Vi trenger deg",
          tabBarIcon: ({ color }) => <Vindu farge={color} />,
        }}
      />
      <Tabs.Screen
        name="mine"
        options={{
          title: "Mine vakter",
          tabBarIcon: ({ color }) => <Hake farge={color} />,
        }}
      />
      <Tabs.Screen
        name="varsler"
        options={{
          title: "Varsler",
          tabBarIcon: ({ color }) => <Bjelle farge={color} />,
          tabBarBadge: uleste > 0 ? (uleste > 9 ? "9+" : uleste) : undefined,
          tabBarAccessibilityLabel:
            uleste > 0 ? `Varsler, ${uleste} ${uleste === 1 ? "nytt" : "nye"}` : "Varsler",
        }}
      />
      <Tabs.Screen
        name="admin"
        options={{
          title: "Admin",
          tabBarIcon: ({ color }) => <Liste farge={color} />,
          // null skjuler fanen helt for alle som ikke er logget inn.
          href: erAdmin ? undefined : null,
        }}
      />
    </Tabs>
  );
}

/** Fire ruter i et kors, som øverst i vinduet i kirka. */
function Vindu({ farge: f }: { farge: ColorValue }) {
  return (
    <View style={stil.vindu}>
      {[0, 1, 2, 3].map((i) => (
        <View key={i} style={[stil.rute, { backgroundColor: f }]} />
      ))}
    </View>
  );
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
  vindu: { width: 21, height: 21, flexDirection: "row", flexWrap: "wrap", gap: 3 },
  rute: { width: 9, height: 9, borderRadius: 2 },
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
