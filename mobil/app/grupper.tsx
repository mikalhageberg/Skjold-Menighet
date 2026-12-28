import { useCallback, useEffect, useState } from "react";
import { StyleSheet, View } from "react-native";
import { Stack, useLocalSearchParams, useRouter } from "expo-router";
import type { Gruppe } from "@skjold/delt";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { Inn, Skimmer, Trykk } from "@/design/Bevegelse";
import { Bunnlinje } from "@/design/Bunnlinje";
import { Avkryss, Knapp, Notis, Tekst } from "@/design/Grunnelementer";
import { TastaturRulle } from "@/design/Tastatur";
import { farge, radius, rom, skygge, TREFF } from "@/design/tema";
import { hentGrupper } from "@/lib/api";
import { hentMineGrupper, lagreMineGrupper } from "@/lib/grupper";
import { Topplinje } from "@/komponenter/Tilbakeknapp";
import { meldInnEnhet } from "@/lib/varsler";

/**
 * «Hva vil du høre om?» — gruppene man vil ha varsler fra.
 *
 * Kommer rett etter navnet i velkomsten (`?forste=1`), og kan endres når
 * som helst fra Mine vakter. Man velger så mange man vil. Det er dette som
 * avgjør hvem som får beskjed når det trengs folk til kirkekaffen: de som
 * har sagt at kirkekaffe er noe for dem.
 *
 * Det er også her, til slutt i velkomsten, vi spør om lov til å varsle.
 * Da vet man hva man sier ja til.
 */
export default function Grupper() {
  const router = useRouter();
  const { forste } = useLocalSearchParams<{ forste?: string }>();
  const erForste = forste === "1";
  const insets = useSafeAreaInsets();

  const [grupper, settGrupper] = useState<Gruppe[] | null>(null);
  const [valgt, settValgt] = useState<Set<string>>(new Set());
  const [feil, settFeil] = useState<string | null>(null);
  const [lagrer, settLagrer] = useState(false);

  const last = useCallback(async () => {
    settFeil(null);
    try {
      const [alle, mine] = await Promise.all([hentGrupper(), hentMineGrupper()]);
      settGrupper(alle);
      if (mine) settValgt(new Set(mine.filter((g) => alle.some((x) => x.id === g))));
    } catch (f) {
      settFeil(f instanceof Error ? f.message : "Fikk ikke hentet gruppene.");
    }
  }, []);

  useEffect(() => {
    last();
  }, [last]);

  function veksle(id: string, pa: boolean) {
    settValgt((v) => {
      const ny = new Set(v);
      if (pa) ny.add(id);
      else ny.delete(id);
      return ny;
    });
  }

  async function lagre() {
    settLagrer(true);
    await lagreMineGrupper([...valgt]);
    // Første gang spør vi om lov til å varsle. Ellers sendes bare det nye
    // valget inn, om telefonen alt har sagt ja.
    await meldInnEnhet({ spor: erForste });
    settLagrer(false);
    if (!erForste && router.canGoBack()) router.back();
    else router.replace("/");
  }

  // Får vi ikke kontakt i velkomsten, skal det ikke stenge noen ute.
  async function hoppOver() {
    await meldInnEnhet({ spor: true });
    router.replace("/");
  }

  const alleValgt = grupper !== null && grupper.length > 0 && valgt.size === grupper.length;

  return (
    <>
      <Stack.Screen
        options={{
          title: "Grupper",
          headerShown: false,
          gestureEnabled: !erForste,
        }}
      />
      {!erForste && <Topplinje />}
      <TastaturRulle
        style={{ backgroundColor: farge.kalk }}
        contentContainerStyle={[stil.innhold, erForste && { paddingTop: insets.top + rom.xl }]}
      >
        <Inn style={{ gap: rom.s }}>
          {erForste && (
            <Tekst variant="liten" farget="myk">
              Steg 2 av 2
            </Tekst>
          )}
          <Tekst variant="mega" halvfet accessibilityRole="header">
            Hva vil du hjelpe til med?
          </Tekst>
          <Tekst farget="myk">
            Velg så mange du vil. Du får bare varsel når det trengs folk i gruppene du har
            valgt — og alltid om det du selv har sagt ja til.
          </Tekst>
        </Inn>

        {feil ? (
          <Notis tone="fare">
            <Tekst halvfet>Fikk ikke hentet gruppene</Tekst>
            <Tekst variant="liten" farget="myk">
              {feil}
            </Tekst>
            <View style={{ marginTop: rom.s, flexDirection: "row", gap: rom.m, flexWrap: "wrap" }}>
              <Knapp tittel="Prøv igjen" variant="stille" onPress={last} />
              {erForste && <Knapp tittel="Gjør det senere" variant="stille" onPress={hoppOver} />}
            </View>
          </Notis>
        ) : grupper === null ? (
          <View style={{ gap: rom.m }} accessible accessibilityLabel="Henter gruppene">
            {[0, 1, 2, 3].map((i) => (
              <Skimmer key={i} style={{ height: 60, borderRadius: radius.kort }} />
            ))}
          </View>
        ) : (
          <Inn nr={2} style={stil.liste}>
            {grupper.map((g, i) => (
              <View key={g.id} style={[stil.rad, i > 0 && stil.skille]}>
                <Avkryss
                  merket={valgt.has(g.id)}
                  onEndre={(pa) => veksle(g.id, pa)}
                  tekst={g.navn}
                />
              </View>
            ))}
          </Inn>
        )}

        {grupper && grupper.length > 1 ? (
          <Trykk
            onPress={() => settValgt(alleValgt ? new Set() : new Set(grupper.map((g) => g.id)))}
            accessibilityRole="button"
            style={stil.alle}
          >
            <Tekst farget="messing" halvfet>
              {alleValgt ? "Fjern alle" : "Velg alle"}
            </Tekst>
          </Trykk>
        ) : null}

          <Tekst variant="liten" farget="svak">
            {erForste
              ? "Etterpå spør telefonen om appen får sende deg varsler. Du kan si nei og likevel bruke appen, og du kan endre gruppene under Mine vakter."
              : valgt.size === 0
                ? "Velger du ingen, får du bare påminnelser om det du selv har sagt ja til."
                : "Du kan endre dette når du vil."}
          </Tekst>
      </TastaturRulle>
      <Bunnlinje>
        <Knapp
          tittel={erForste ? "Kom i gang" : "Lagre"}
          onPress={lagre}
          travel={lagrer}
          deaktivert={grupper === null}
          fyllBredde
        />
      </Bunnlinje>
    </>
  );
}

const stil = StyleSheet.create({
  innhold: {
    padding: rom.xl,
    paddingTop: rom.m,
    paddingBottom: rom.xxl,
    gap: rom.xl,
  },
  liste: {
    backgroundColor: farge.papir,
    borderRadius: radius.kort,
    ...skygge.kort,
  },
  rad: { paddingHorizontal: rom.l, paddingVertical: rom.xs },
  skille: { borderTopWidth: 1, borderTopColor: farge.strekSvak },
  alle: { alignSelf: "flex-start", minHeight: TREFF, justifyContent: "center" },
});
