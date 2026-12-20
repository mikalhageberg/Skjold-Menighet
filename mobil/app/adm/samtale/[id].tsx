import { useCallback, useRef, useState } from "react";
import {
  ActivityIndicator,
  Linking,
  Pressable,
  ScrollView,
  StyleSheet,
  TextInput,
  View,
} from "react-native";
import { useFocusEffect, useLocalSearchParams } from "expo-router";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import {
  dato,
  klokka,
  MAKS_BESKJED,
  ukedag,
  type AdminArrangement,
  type AdminSvarmelding,
  type Beskjed,
} from "@skjold/delt";
import { Tilbakeknapp } from "@/komponenter/Tilbakeknapp";
import { Knapp, Notis, Tekst } from "@/design/Grunnelementer";
import { bekreft } from "@/design/bekreft";
import { dagnokkel, dagtekst, useTastaturLuft } from "@/design/samtale";
import { farge, radius, rom, skrift, storrelse, TREFF } from "@/design/tema";
import { hentAdminArrangement, sendAdminBeskjed } from "@/lib/admin";

/** Hvor ofte skjermen henter nytt mens den er åpen. */
const OPPDATER_HVERT = 30_000;

type Melding =
  | ({ type: "beskjed" } & Beskjed)
  | ({ type: "svar" } & AdminSvarmelding);

/**
 * Samtalen med de påmeldte, slik admin ser den i appen — satt opp som en
 * vanlig meldingsapp.
 *
 * Det admin har skrevet står til høyre, svarene fra de frivillige til
 * venstre med navnet over. Nyeste nederst, og feltet man skriver i ligger
 * fast i bunnen. Men det er fortsatt ingen gruppechat: det admin skriver,
 * går til alle påmeldte, og hvert svar har bare admin sett. Det står i
 * feltet man skriver i, så ingen er i tvil om hvem som får det.
 *
 * Speilbildet av app/beskjeder/[slug].tsx, som er samtalen de frivillige ser.
 */
export default function AdminSamtale() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const insets = useSafeAreaInsets();

  const [data, settData] = useState<AdminArrangement | null>(null);
  const [lastefeil, settLastefeil] = useState<string | null>(null);

  const [tekst, settTekst] = useState("");
  const [medEpost, settMedEpost] = useState(false);
  const [sender, settSender] = useState(false);
  const [sendesvar, settSendesvar] = useState<{ ok: boolean; melding?: string } | null>(null);

  const rulle = useRef<ScrollView>(null);
  const tastaturLuft = useTastaturLuft();

  const last = useCallback(async () => {
    try {
      settData(await hentAdminArrangement(String(id)));
      settLastefeil(null);
    } catch (f) {
      settLastefeil(f instanceof Error ? f.message : "Noe gikk galt.");
    }
  }, [id]);

  // Hentes når skjermen kommer fram, og jevnlig mens den er åpen, så et
  // svar fra en frivillig dukker opp uten at man må gå ut og inn.
  useFocusEffect(
    useCallback(() => {
      last();
      const tidtaker = setInterval(last, OPPDATER_HVERT);
      return () => clearInterval(tidtaker);
    }, [last]),
  );

  const antall = data?.pameldte.length ?? 0;
  const medAdresse = data?.pameldte.filter((p) => p.epost).length ?? 0;

  function spor() {
    const renset = tekst.trim();
    if (!renset || sender || !data) return;
    bekreft(
      "Sende beskjeden?",
      `Den går til alle ${antall} påmeldte${medEpost ? ", også på e-post" : ""}, og kommer som varsel på telefonen deres. Varselet kan ikke hentes tilbake.`,
      "Send",
      () => send(renset),
    );
  }

  async function send(renset: string) {
    if (!data) return;
    settSender(true);
    settSendesvar(null);
    const resultat = await sendAdminBeskjed(data.arrangement.id, renset, medEpost);
    settSender(false);
    // Gikk det greit, er boblen i samtalen nok. Står det noe å si fra om
    // (e-post som ikke gikk, telefoner som ikke tok imot), vises det.
    settSendesvar(resultat.ok ? null : resultat);
    if (resultat.ok) {
      settTekst("");
      settMedEpost(false);
    }
    await last();
  }

  const topplinje = (
    <View style={[stil.topplinje, { paddingTop: insets.top }]}>
      <Tilbakeknapp fra="Påmeldte" />
      {data ? (
        <View style={stil.tittel}>
          <Tekst variant="mellom" halvfet numberOfLines={1}>
            Beskjeder
          </Tekst>
          <Tekst variant="liten" farget="myk" numberOfLines={1}>
            {data.arrangement.tittel} · {ukedag(new Date(data.arrangement.starter))}{" "}
            {dato(new Date(data.arrangement.starter))}
          </Tekst>
        </View>
      ) : null}
    </View>
  );

  if (!data) {
    return (
      <View style={{ flex: 1 }}>
        {topplinje}
        <View style={stil.midt}>
          {lastefeil ? (
            <Notis tone="fare">
              <Tekst halvfet>Fikk ikke hentet beskjedene</Tekst>
              <Tekst variant="liten" farget="myk">
                {lastefeil}
              </Tekst>
              <View style={{ marginTop: rom.s }}>
                <Knapp tittel="Prøv igjen" variant="stille" onPress={last} />
              </View>
            </Notis>
          ) : (
            <ActivityIndicator color={farge.granMyk} />
          )}
        </View>
      </View>
    );
  }

  const meldinger: Melding[] = [
    ...data.beskjeder.map((b) => ({ type: "beskjed" as const, ...b })),
    ...data.svar.map((s) => ({ type: "svar" as const, ...s })),
  ].sort((a, b) => a.opprettet.localeCompare(b.opprettet));

  return (
    <View style={{ flex: 1, paddingBottom: tastaturLuft }}>
      {topplinje}

      <ScrollView
        ref={rulle}
        style={{ flex: 1 }}
        contentContainerStyle={stil.samtale}
        keyboardShouldPersistTaps="handled"
        // Nyeste nederst, som i en meldingsapp: rull dit når noe kommer til.
        onContentSizeChange={() => rulle.current?.scrollToEnd({ animated: false })}
      >
        <View style={stil.forklaring}>
          <Tekst variant="liten" farget="myk" style={{ textAlign: "center" }}>
            Det du skriver, går til alle påmeldte.
          </Tekst>
          <Tekst variant="liten" halvfet style={{ textAlign: "center" }}>
            Svarene deres ser bare du og de andre administratorene.
          </Tekst>
        </View>

        {meldinger.length === 0 ? (
          <Tekst farget="myk" style={{ textAlign: "center", marginTop: rom.xl }}>
            Ingen beskjeder ennå.
          </Tekst>
        ) : (
          meldinger.map((m, i) => {
            const forrige = meldinger[i - 1];
            const nyDag = !forrige || dagnokkel(forrige.opprettet) !== dagnokkel(m.opprettet);
            return (
              <View key={`${m.type}-${m.id}`}>
                {nyDag ? (
                  <Tekst variant="etikett" farget="svak" style={stil.dag}>
                    {dagtekst(m.opprettet)}
                  </Tekst>
                ) : null}
                <Boble melding={m} />
              </View>
            );
          })
        )}
      </ScrollView>

      {antall === 0 ? (
        <View style={[stil.skrivefelt, { paddingBottom: insets.bottom + rom.m }]}>
          <Tekst variant="liten" farget="myk" style={{ textAlign: "center", flex: 1 }}>
            Ingen har meldt seg ennå. Så snart noen har gjort det, kan du skrive til dem her.
          </Tekst>
        </View>
      ) : (
        <View
          style={[
            stil.skrivefelt,
            { paddingBottom: (tastaturLuft > 0 ? 0 : insets.bottom) + rom.m },
          ]}
        >
          {/* Mottakerne står rett over feltet, der man ser når man skriver. */}
          <View style={stil.valgrad}>
            <View
              style={stil.mottaker}
              accessible
              accessibilityLabel={`Til alle ${antall} påmeldte`}
            >
              <Tekst variant="liten" halvfet>
                Til alle {antall} påmeldte
              </Tekst>
            </View>
            {medAdresse > 0 ? (
              <Pressable
                onPress={() => settMedEpost((v) => !v)}
                accessibilityRole="switch"
                accessibilityState={{ checked: medEpost }}
                accessibilityLabel={`Send også på e-post til ${medAdresse === 1 ? "den ene" : `de ${medAdresse}`} som har oppgitt adresse`}
                hitSlop={8}
                style={[stil.epost, medEpost && stil.epostPa]}
              >
                <Tekst variant="liten" halvfet farget={medEpost ? "papir" : "gran"}>
                  {medEpost ? "✓ " : ""}Også på e-post ({medAdresse})
                </Tekst>
              </Pressable>
            ) : null}
          </View>

          {sendesvar?.melding ? (
            <Tekst variant="liten" farget={sendesvar.ok ? "myk" : "rod"}>
              {sendesvar.melding}
            </Tekst>
          ) : null}

          <View style={stil.skriverad}>
            <TextInput
              value={tekst}
              onChangeText={(t) => {
                settTekst(t);
                if (sendesvar) settSendesvar(null);
              }}
              onFocus={() => setTimeout(() => rulle.current?.scrollToEnd({ animated: true }), 250)}
              placeholder="Skriv til alle påmeldte …"
              placeholderTextColor={farge.granSvak}
              accessibilityLabel={`Skriv en beskjed til alle ${antall} påmeldte`}
              multiline
              maxLength={MAKS_BESKJED}
              style={stil.inn}
            />
            <Pressable
              onPress={spor}
              disabled={!tekst.trim() || sender}
              accessibilityRole="button"
              accessibilityLabel="Send til alle påmeldte"
              accessibilityState={{ disabled: !tekst.trim() || sender, busy: sender }}
              style={({ pressed }) => [
                stil.send,
                (!tekst.trim() || sender) && stil.sendAv,
                pressed && { opacity: 0.82 },
              ]}
            >
              {sender ? (
                <ActivityIndicator color={farge.papir} />
              ) : (
                <Tekst halvfet farget="papir">
                  Send
                </Tekst>
              )}
            </Pressable>
          </View>
        </View>
      )}
    </View>
  );
}

/* ── Én melding ──────────────────────────────────────────────────────── */

function Boble({ melding }: { melding: Melding }) {
  const egen = melding.type === "beskjed";
  const tid = `kl. ${klokka(new Date(melding.opprettet)).replace(":", ".")}`;

  if (egen) {
    return (
      <View
        style={[stil.rad, stil.radEgen]}
        accessible
        accessibilityLabel={`${melding.fra ?? "Den ansvarlige"} skrev til alle påmeldte ${tid}: ${melding.tittel ?? ""} ${melding.tekst}`}
      >
        <View style={[stil.boble, stil.bobleEgen]}>
          {melding.tittel ? (
            <Tekst halvfet farget="papir">
              {melding.tittel}
            </Tekst>
          ) : null}
          {melding.tekst.split(/\n{2,}/).map((avsnitt, i) => (
            <Tekst key={i} farget="papir">
              {avsnitt}
            </Tekst>
          ))}
        </View>
        <Tekst variant="liten" farget="svak" style={{ textAlign: "right" }}>
          {tid} · {melding.fra ?? "Den ansvarlige"} · til alle
        </Tekst>
      </View>
    );
  }

  const fornavn = melding.navn.split(" ")[0];
  return (
    <View
      style={stil.rad}
      accessible={!melding.telefon}
      accessibilityLabel={`${melding.navn} svarte ${tid}: ${melding.tekst}`}
    >
      <Tekst variant="liten" farget="myk" style={stil.avsender}>
        {melding.navn}
      </Tekst>
      <View style={[stil.boble, stil.bobleAndre]}>
        {melding.tekst.split(/\n{2,}/).map((avsnitt, i) => (
          <Tekst key={i}>{avsnitt}</Tekst>
        ))}
      </View>
      <View style={stil.under}>
        <Tekst variant="liten" farget="svak">
          {tid} · de andre påmeldte ser det ikke
        </Tekst>
        {melding.telefon ? (
          <Pressable
            onPress={() => Linking.openURL(`tel:${melding.telefon}`).catch(() => {})}
            accessibilityRole="button"
            accessibilityLabel={`Ring ${melding.navn}`}
            hitSlop={8}
            style={stil.ring}
          >
            <Tekst variant="liten" farget="messing" halvfet>
              Ring {fornavn}
            </Tekst>
          </Pressable>
        ) : null}
      </View>
    </View>
  );
}

const stil = StyleSheet.create({
  topplinje: {
    backgroundColor: farge.kalk,
    borderBottomWidth: 1,
    borderBottomColor: farge.strekSvak,
    paddingHorizontal: rom.m,
    paddingBottom: rom.s,
  },
  tittel: { paddingHorizontal: rom.xs, gap: 2 },
  midt: { flex: 1, alignItems: "center", justifyContent: "center", padding: rom.l },
  samtale: { padding: rom.l, gap: rom.m, paddingBottom: rom.xl },
  forklaring: {
    gap: 2,
    alignSelf: "center",
    maxWidth: 320,
    paddingVertical: rom.s,
    paddingHorizontal: rom.m,
    borderRadius: radius.kort,
    backgroundColor: farge.kalkDyp,
  },
  dag: { textAlign: "center", marginTop: rom.l, marginBottom: rom.xs },
  rad: { alignItems: "flex-start", gap: 2, maxWidth: "88%" },
  radEgen: { alignSelf: "flex-end", alignItems: "flex-end" },
  avsender: { marginLeft: rom.xs },
  boble: {
    paddingVertical: rom.m,
    paddingHorizontal: rom.l,
    borderRadius: 18,
    gap: rom.s,
  },
  bobleAndre: {
    backgroundColor: farge.papir,
    borderWidth: 1,
    borderColor: farge.strek,
    borderBottomLeftRadius: radius.liten,
  },
  bobleEgen: {
    backgroundColor: farge.gran,
    borderBottomRightRadius: radius.liten,
  },
  under: { flexDirection: "row", alignItems: "center", gap: rom.m, flexWrap: "wrap" },
  ring: { minHeight: 32, justifyContent: "center" },
  skrivefelt: {
    gap: rom.s,
    paddingHorizontal: rom.m,
    paddingTop: rom.m,
    borderTopWidth: 1,
    borderTopColor: farge.strek,
    backgroundColor: farge.kalk,
  },
  valgrad: { flexDirection: "row", flexWrap: "wrap", alignItems: "center", gap: rom.s },
  mottaker: {
    paddingVertical: rom.xs,
    paddingHorizontal: rom.m,
    borderRadius: 14,
    backgroundColor: farge.messingLys,
  },
  epost: {
    paddingVertical: rom.xs,
    paddingHorizontal: rom.m,
    borderRadius: 14,
    borderWidth: 1,
    borderColor: farge.strek,
    backgroundColor: farge.papir,
    minHeight: 32,
    justifyContent: "center",
  },
  epostPa: { backgroundColor: farge.gran, borderColor: farge.gran },
  skriverad: { flexDirection: "row", alignItems: "flex-end", gap: rom.s },
  inn: {
    flex: 1,
    minHeight: TREFF,
    maxHeight: 140,
    borderWidth: 1,
    borderColor: farge.strek,
    borderRadius: 22,
    backgroundColor: farge.papir,
    paddingHorizontal: rom.l,
    paddingTop: 14,
    paddingBottom: 14,
    fontFamily: skrift.tekst,
    fontSize: storrelse.brod,
    color: farge.gran,
    textAlignVertical: "top",
  },
  send: {
    minHeight: TREFF,
    minWidth: 76,
    paddingHorizontal: rom.l,
    borderRadius: 26,
    backgroundColor: farge.gran,
    alignItems: "center",
    justifyContent: "center",
  },
  sendAv: { backgroundColor: farge.granSvak },
});
