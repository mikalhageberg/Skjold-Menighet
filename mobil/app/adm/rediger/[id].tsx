import { useCallback, useEffect, useState } from "react";
import { ActivityIndicator, View } from "react-native";
import { useLocalSearchParams, useRouter } from "expo-router";
import type { AdminArrangement } from "@skjold/delt";
import { Knapp, Notis, Tekst } from "@/design/Grunnelementer";
import { ArrangementSkjema } from "@/komponenter/ArrangementSkjema";
import { Topplinje } from "@/komponenter/Tilbakeknapp";
import { farge, rom } from "@/design/tema";
import { hentAdminArrangement } from "@/lib/admin";

/** Endre et arrangement som finnes, eller publisere en kladd. */
export default function RedigerArrangement() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const router = useRouter();
  const [data, settData] = useState<AdminArrangement | null>(null);
  const [feil, settFeil] = useState<string | null>(null);

  const last = useCallback(async () => {
    settFeil(null);
    try {
      settData(await hentAdminArrangement(String(id)));
    } catch (f) {
      settFeil(f instanceof Error ? f.message : "Fikk ikke hentet arrangementet.");
    }
  }, [id]);

  useEffect(() => {
    last();
  }, [last]);

  if (!data) {
    return (
      <View style={{ flex: 1 }}>
        <Topplinje />
        <View style={{ flex: 1, justifyContent: "center", padding: rom.l }}>
          {feil ? (
            <Notis tone="fare">
              <Tekst>{feil}</Tekst>
              <Knapp tittel="Prøv igjen" variant="stille" onPress={last} />
            </Notis>
          ) : (
            <ActivityIndicator color={farge.granMyk} />
          )}
        </View>
      </View>
    );
  }

  return (
    <ArrangementSkjema
      arrangement={data.arrangement}
      ansvarligTelefon={data.ansvarlig_telefon}
      fra="Arrangementet"
      vedLagret={() => {
        if (router.canGoBack()) router.back();
        else router.replace(`/adm/${data.arrangement.id}`);
      }}
    />
  );
}
