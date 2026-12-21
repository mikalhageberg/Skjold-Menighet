import { useCallback, useState } from "react";
import { Linking, Pressable, RefreshControl, ScrollView, StyleSheet, View } from "react-native";
import { useFocusEffect, useRouter, type Href } from "expo-router";
import { dato, klokka, ukedag, VARSEL_DAGER, type MottattVarsel } from "@skjold/delt";
import { erUlest, merkAlleLest, oppdaterInnboks, useInnboks } from "@/lib/innboks";
import { meldInnEnhet, varselrute } from "@/lib/varsler";
import { Knapp, Notis, Tekst } from "@/design/Grunnelementer";
import { farge, radius, rom } from "@/design/tema";

/**
 * Varslingssenteret: alle varsler telefonen har fått de siste 30 dagene,
 * nyeste øverst. Et trykk åpner arrangementet varselet gjelder.
 *
 * Det som er nytt siden sist, har en prikk så lenge man står her. Telleren
 * på fanen går bort med én gang man åpner den.
 */
export default function Varsler() {
  const router = useRouter();
  const innboks = useInnboks();
  // Hva som var lest da man kom inn. Prikkene skal stå til man går
  // herfra, selv om alt regnes som sett med én gang.
  const [lestVedInngang, settLestVedInngang] = useState<string | null | undefined>(undefined);
  const [skrurPa, settSkrurPa] = useState(false);
  const [nektet, settNektet] = useState(false);

  useFocusEffect(
    useCallback(() => {
      settLestVedInngang(innboks.lest);
      oppdaterInnboks().finally(merkAlleLest);
      // Bare ved inngang: «lest» endrer seg jo nettopp her.
    }, []),
  );

  async function skruPa() {
    settSkrurPa(true);
    const token = await meldInnEnhet({ spor: true }).catch(() => null);
    settSkrurPa(false);
    // Har man sagt nei før, viser telefonen ikke spørsmålet igjen. Da er
    // Innstillinger eneste vei.
    if (!token) settNektet(true);
    await oppdaterInnboks();
  }

  const lest = lestVedInngang === undefined ? innboks.lest : lestVedInngang;

  return (
    <ScrollView
      contentContainerStyle={stil.innhold}
      refreshControl={
        <RefreshControl
          refreshing={innboks.laster && innboks.varsler.length > 0}
          onRefresh={oppdaterInnboks}
          tintColor={farge.granMyk}
        />
      }
    >
      {innboks.harVarsler === false ? (
        <Notis>
          <Tekst halvfet>Varsler er ikke skrudd på</Tekst>
          <Tekst farget="myk">
            Skrur du dem på, får du beskjed når det trengs folk, når noen melder avbud, og dagen
            før en vakt. Alt havner også her.
          </Tekst>
          <View style={{ marginTop: rom.s, alignItems: "flex-start" }}>
            {nektet ? (
              <Knapp
                tittel="Åpne Innstillinger"
                variant="stille"
                onPress={() => Linking.openSettings()}
              />
            ) : (
              <Knapp tittel="Skru på varsler" onPress={skruPa} travel={skrurPa} />
            )}
          </View>
        </Notis>
      ) : null}

      {innboks.feil && innboks.varsler.length > 0 ? (
        <Tekst variant="liten" farget="myk" accessibilityLiveRegion="polite">
          Fikk ikke hentet de nyeste varslene. Dra ned for å prøve igjen.
        </Tekst>
      ) : null}

      {innboks.varsler.length === 0 ? (
        innboks.feil ? (
          <Notis tone="fare">
            <Tekst halvfet>Fikk ikke hentet varslene</Tekst>
            <Tekst variant="liten" farget="myk">
              {innboks.feil}
            </Tekst>
            <View style={{ marginTop: rom.s, alignItems: "flex-start" }}>
              <Knapp tittel="Prøv igjen" variant="stille" onPress={oppdaterInnboks} />
            </View>
          </Notis>
        ) : innboks.harVarsler ? (
          <View style={stil.tom}>
            <Tekst variant="mellom" halvfet style={{ textAlign: "center" }}>
              Ingen varsler
            </Tekst>
            <Tekst farget="myk" style={{ textAlign: "center" }}>
              Når menigheten sender deg noe, finner du det her.
            </Tekst>
          </View>
        ) : null
      ) : (
        <View style={stil.liste}>
          {innboks.varsler.map((v) => (
            <Varselrad
              key={v.id}
              varsel={v}
              ny={erUlest(v, lest)}
              onTrykk={
                v.slug
                    ? async () => {
                        const rute = await varselrute(
                          { ...v, arrangement: v.arrangement_id },
                          "Varsler",
                        );
                        if (rute) router.push(rute as Href);
                      }
                    : undefined
              }
            />
          ))}
        </View>
      )}

      <Tekst variant="liten" farget="svak" style={{ textAlign: "center" }}>
        Varsler om et arrangement slettes {VARSEL_DAGER} dager etter arrangementet. Andre
        varsler slettes etter {VARSEL_DAGER} dager.
      </Tekst>
    </ScrollView>
  );
}

/** «I dag kl. 14.05», «I går kl. 09.30» eller «tirsdag 2. desember kl. 18.00». */
function nar(sendt: string) {
  const d = new Date(sendt);
  const kl = `kl. ${klokka(d).replace(":", ".")}`;
  const idag = new Date();
  const igar = new Date(idag.getTime() - 24 * 60 * 60 * 1000);
  if (dato(d) === dato(idag)) return `I dag ${kl}`;
  if (dato(d) === dato(igar)) return `I går ${kl}`;
  return `${ukedag(d)} ${dato(d)} ${kl}`;
}

function Varselrad({
  varsel,
  ny,
  onTrykk,
}: {
  varsel: MottattVarsel;
  ny: boolean;
  onTrykk?: () => void;
}) {
  const tid = nar(varsel.sendt);
  return (
    <Pressable
      onPress={onTrykk}
      disabled={!onTrykk}
      accessibilityRole={onTrykk ? "button" : "text"}
      accessibilityLabel={`${ny ? "Nytt. " : ""}${varsel.tittel}. ${varsel.tekst} ${tid}.`}
      accessibilityHint={onTrykk ? "Åpner arrangementet" : undefined}
      style={({ pressed }) => [stil.rad, ny && stil.radNy, pressed && { opacity: 0.8 }]}
    >
      <View style={stil.prikkfelt}>{ny ? <View style={stil.prikk} /> : null}</View>
      <View style={{ flex: 1, gap: 2 }}>
        <Tekst variant="etikett" farget="myk">
          {tid}
        </Tekst>
        <Tekst halvfet>{varsel.tittel}</Tekst>
        <Tekst variant="liten" farget="myk">
          {varsel.tekst}
        </Tekst>
        {onTrykk ? (
          <Tekst variant="liten" farget="messing" halvfet style={{ marginTop: rom.xs }}>
            Se arrangementet
          </Tekst>
        ) : null}
      </View>
    </Pressable>
  );
}

const stil = StyleSheet.create({
  innhold: { padding: rom.l, paddingBottom: rom.xxxl, gap: rom.l },
  liste: { gap: rom.m },
  tom: { gap: rom.s, paddingVertical: rom.xxl, paddingHorizontal: rom.l },
  rad: {
    flexDirection: "row",
    gap: rom.s,
    padding: rom.m,
    paddingLeft: rom.s,
    backgroundColor: farge.papir,
    borderWidth: 1,
    borderColor: farge.strek,
    borderRadius: radius.kort,
  },
  radNy: { borderColor: farge.messing },
  prikkfelt: { width: 12, alignItems: "center", paddingTop: 6 },
  prikk: { width: 9, height: 9, borderRadius: 5, backgroundColor: farge.messing },
});
