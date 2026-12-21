import { useCallback, useState } from "react";
import {
  ActivityIndicator,
  Pressable,
  RefreshControl,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from "react-native";
import { useFocusEffect, useRouter } from "expo-router";
import { maned, type ArrangementMedAntall } from "@skjold/delt";
import { hentArrangementer } from "@/lib/api";
import { hentMine } from "@/lib/lager";
import { hentMineGrupper } from "@/lib/grupper";
import { Arrangementskort } from "@/komponenter/Arrangementskort";
import { Knapp, Notis, Tekst } from "@/design/Grunnelementer";
import { farge, radius, rom, skrift, storrelse, TREFF } from "@/design/tema";

type Fane = "mine" | "alle";

/**
 * Det som trenger folk, delt i to faner øverst.
 *
 * «Mine grupper» viser arrangementene som hører til minst én gruppe man følger —
 * det man har sagt er noe for seg — og dem som ikke hører til noen gruppe.
 * De er for alle, og varselet om dem går også til alle. «Alle
 * arrangement» viser alt, også det fra gruppene man ikke følger.
 *
 * Fanene ligger øverst på siden og ikke i linja nederst: den har alt tre
 * faner, og med stor tekst får ikke fem plass.
 */
export default function HvaSkjer() {
  const [arrangementer, settArrangementer] = useState<ArrangementMedAntall[] | null>(null);
  const [mineSlugger, settMineSlugger] = useState<Set<string>>(new Set());
  const [feil, settFeil] = useState<string | null>(null);
  const [oppdaterer, settOppdaterer] = useState(false);
  // null = aldri valgt grupper. Har man brukt appen fra før gruppene fantes,
  // har man ikke det.
  const [mineGrupper, settMineGrupper] = useState<string[] | null>(null);
  // Hvilken fane som vises. Velges første gang lista er lastet: Mine grupper
  // når man har valgt grupper, ellers Alle — der er det noe å se.
  const [fane, settFane] = useState<Fane | null>(null);
  const router = useRouter();

  const last = useCallback(async () => {
    const grupper = await hentMineGrupper();
    settMineGrupper(grupper);
    settFane((f) => f ?? (grupper && grupper.length > 0 ? "mine" : "alle"));
    try {
      const [liste, mine] = await Promise.all([hentArrangementer(), hentMine()]);
      settArrangementer(liste);
      settMineSlugger(new Set(mine.map((m) => m.slug)));
      settFeil(null);
    } catch (f) {
      settFeil(f instanceof Error ? f.message : "Noe gikk galt.");
    }
  }, []);

  useFocusEffect(
    useCallback(() => {
      last();
    }, [last]),
  );

  const oppdater = useCallback(async () => {
    settOppdaterer(true);
    await last();
    settOppdaterer(false);
  }, [last]);

  if (arrangementer === null && !feil) {
    return (
      <View style={stil.midt}>
        <ActivityIndicator color={farge.granMyk} />
      </View>
    );
  }

  const harValgtGrupper = mineGrupper !== null;
  const iMineGrupper = (a: ArrangementMedAntall) =>
    a.gruppe_ider.length === 0 || a.gruppe_ider.some((g) => (mineGrupper ?? []).includes(g));
  const synlige =
    fane === "mine" ? (arrangementer ?? []).filter(iMineGrupper) : (arrangementer ?? []);

  return (
    <ScrollView
      contentContainerStyle={stil.innhold}
      refreshControl={
        <RefreshControl refreshing={oppdaterer} onRefresh={oppdater} tintColor={farge.granMyk} />
      }
    >
      <Fanevelger valgt={fane ?? "alle"} velg={settFane} />

      {feil ? (
        <Notis tone="fare">
          <Tekst halvfet>Fikk ikke tak i lista</Tekst>
          <Tekst variant="liten" farget="myk">
            {feil}
          </Tekst>
          <View style={{ marginTop: rom.s }}>
            <Knapp tittel="Prøv igjen" variant="stille" onPress={oppdater} />
          </View>
        </Notis>
      ) : null}

      {!harValgtGrupper ? (
        <Notis>
          <Tekst halvfet>Hva vil du hjelpe til med?</Tekst>
          <Tekst variant="liten" farget="myk">
            Velg gruppene du vil høre fra — kirkekaffe, seniortreff, forsangere og de
            andre. Da får du bare varsel om det som er noe for deg, og ser det samlet
            under Mine grupper.
          </Tekst>
          <View style={{ marginTop: rom.s }}>
            <Knapp tittel="Velg grupper" variant="stille" onPress={() => router.push("/grupper")} />
          </View>
        </Notis>
      ) : null}

      {arrangementer && synlige.length === 0 && fane === "alle" ? (
        <View style={stil.tomt}>
          <Tekst variant="mellom">Ingenting trenger folk nå</Tekst>
          <Tekst farget="myk">
            Når menigheten trenger frivillige til kirkekaffe, formiddagstreff eller
            middager, dukker det opp her — og du får et varsel.
          </Tekst>
        </View>
      ) : null}

      {arrangementer && synlige.length === 0 && fane === "mine" && harValgtGrupper ? (
        <View style={stil.tomt}>
          <Tekst variant="mellom">Ingenting fra gruppene dine nå</Tekst>
          <Tekst farget="myk">
            {mineGrupper.length === 0
              ? "Du følger ingen grupper ennå. Velg dem du vil høre fra, så samles det her."
              : arrangementer.length > 0
                ? "Gruppene du følger trenger ikke folk akkurat nå. Det kan likevel være noe annet du kan hjelpe til med."
                : "Når gruppene du følger trenger frivillige, dukker det opp her — og du får et varsel."}
          </Tekst>
          <View style={stil.valg}>
            {arrangementer.length > 0 ? (
              <Knapp tittel="Se alle arrangement" onPress={() => settFane("alle")} />
            ) : null}
            <Knapp
              tittel={mineGrupper.length === 0 ? "Velg grupper" : "Endre grupper"}
              variant="stille"
              onPress={() => router.push("/grupper")}
            />
          </View>
        </View>
      ) : null}

      {synlige.map((a, i) => {
        const forrige = synlige[i - 1];
        const nyManed = !forrige || maned(new Date(forrige.starter)) !== maned(new Date(a.starter));
        return (
          <View key={a.id} style={{ gap: rom.m }}>
            {nyManed ? (
              <Tekst variant="etikett" farget="myk" style={i > 0 ? { marginTop: rom.l } : null}>
                {maned(new Date(a.starter))}
              </Tekst>
            ) : null}
            <Arrangementskort arrangement={a} pameldt={mineSlugger.has(a.slug)} />
          </View>
        );
      })}
    </ScrollView>
  );
}

/**
 * To store knapper side om side. Den valgte er fylt, så det ikke er tvil
 * om hvilken lista man ser på. Teksten får gå over to linjer med stor
 * tekst i stedet for å bli kuttet.
 */
function Fanevelger({ valgt, velg }: { valgt: Fane; velg: (f: Fane) => void }) {
  const faner: { id: Fane; tittel: string }[] = [
    { id: "mine", tittel: "Mine grupper" },
    { id: "alle", tittel: "Alle arrangement" },
  ];
  return (
    <View style={stil.fanevelger} accessibilityRole="tablist">
      {faner.map((f) => {
        const er = f.id === valgt;
        return (
          <Pressable
            key={f.id}
            onPress={() => velg(f.id)}
            accessibilityRole="tab"
            accessibilityState={{ selected: er }}
            accessibilityLabel={f.tittel}
            style={({ pressed }) => [
              stil.fane,
              er && stil.faneValgt,
              pressed && !er && { backgroundColor: farge.kalkDyp },
            ]}
          >
            <Text style={[stil.faneTekst, { color: er ? farge.papir : farge.gran }]}>
              {f.tittel}
            </Text>
          </Pressable>
        );
      })}
    </View>
  );
}

const stil = StyleSheet.create({
  innhold: { padding: rom.l, paddingBottom: rom.xxxl, gap: rom.m },
  midt: { flex: 1, alignItems: "center", justifyContent: "center" },
  tomt: { paddingVertical: rom.xxl, gap: rom.s },
  valg: { marginTop: rom.m, gap: rom.m },
  fanevelger: {
    flexDirection: "row",
    borderWidth: 1,
    borderColor: farge.strek,
    borderRadius: radius.knapp,
    padding: 3,
    gap: 3,
    backgroundColor: farge.papir,
    marginBottom: rom.s,
  },
  fane: {
    flex: 1,
    minHeight: TREFF - 6,
    paddingHorizontal: rom.s,
    paddingVertical: rom.s,
    borderRadius: radius.liten,
    alignItems: "center",
    justifyContent: "center",
  },
  faneValgt: { backgroundColor: farge.gran },
  faneTekst: {
    fontFamily: skrift.tekstMedium,
    fontSize: storrelse.brod,
    textAlign: "center",
  },
});
