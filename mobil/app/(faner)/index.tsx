import { useCallback, useState } from "react";
import { ActivityIndicator, RefreshControl, ScrollView, StyleSheet, View } from "react-native";
import { useFocusEffect, useRouter } from "expo-router";
import { maned, type ArrangementMedAntall } from "@skjold/delt";
import { hentArrangementer } from "@/lib/api";
import { hentMine } from "@/lib/lager";
import { hentMineGrupper } from "@/lib/grupper";
import { Arrangementskort } from "@/komponenter/Arrangementskort";
import { Knapp, Notis, Tekst } from "@/design/Grunnelementer";
import { farge, rom } from "@/design/tema";

export default function HvaSkjer() {
  const [arrangementer, settArrangementer] = useState<ArrangementMedAntall[] | null>(null);
  const [mineSlugger, settMineSlugger] = useState<Set<string>>(new Set());
  const [feil, settFeil] = useState<string | null>(null);
  const [oppdaterer, settOppdaterer] = useState(false);
  // Har man brukt appen fra før gruppene fantes, har man aldri valgt noen.
  const [harValgtGrupper, settHarValgtGrupper] = useState(true);
  const router = useRouter();

  const last = useCallback(async () => {
    hentMineGrupper().then((g) => settHarValgtGrupper(g !== null));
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

  return (
    <ScrollView
      contentContainerStyle={stil.innhold}
      refreshControl={
        <RefreshControl refreshing={oppdaterer} onRefresh={oppdater} tintColor={farge.granMyk} />
      }
    >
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
            andre. Da får du bare varsel om det som er noe for deg.
          </Tekst>
          <View style={{ marginTop: rom.s }}>
            <Knapp tittel="Velg grupper" variant="stille" onPress={() => router.push("/grupper")} />
          </View>
        </Notis>
      ) : null}

      {arrangementer && arrangementer.length === 0 ? (
        <View style={stil.tomt}>
          <Tekst variant="mellom">Ingenting trenger folk nå</Tekst>
          <Tekst farget="myk">
            Når menigheten trenger frivillige til kirkekaffe, formiddagstreff eller
            middager, dukker det opp her — og du får et varsel.
          </Tekst>
        </View>
      ) : null}

      {arrangementer?.map((a, i) => {
        const forrige = arrangementer[i - 1];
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

const stil = StyleSheet.create({
  innhold: { padding: rom.l, paddingBottom: rom.xxxl, gap: rom.m },
  midt: { flex: 1, alignItems: "center", justifyContent: "center" },
  tomt: { paddingVertical: rom.xxxl, gap: rom.s },
});
