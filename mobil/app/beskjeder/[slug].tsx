import { useCallback, useEffect, useRef, useState } from "react";
import {
  ActivityIndicator,
  Dimensions,
  Keyboard,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  TextInput,
  View,
  type KeyboardEvent,
} from "react-native";
import { useFocusEffect, useLocalSearchParams, useRouter } from "expo-router";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import {
  dato,
  klokka,
  MAKS_SVAR,
  ukedag,
  type ArrangementMedAntall,
  type Beskjed,
  type Svarmelding,
} from "@skjold/delt";
import { hentArrangement, sendSvar } from "@/lib/api";
import { merkLest, minPameldingId } from "@/lib/lager";
import { Tilbakeknapp } from "@/komponenter/Tilbakeknapp";
import { Knapp, Notis, Tekst } from "@/design/Grunnelementer";
import { farge, radius, rom, skrift, storrelse, TREFF } from "@/design/tema";

/** Hvor ofte skjermen henter nytt mens den er åpen. */
const OPPDATER_HVERT = 30_000;

type Melding =
  | ({ type: "beskjed" } & Beskjed)
  | ({ type: "svar"; tittel?: undefined; fra?: undefined } & Svarmelding);

/**
 * Beskjedene på ett arrangement, satt opp som en samtale.
 *
 * Den ansvarlige står til venstre, det man selv har skrevet til høyre —
 * slik alle meldingsapper gjør, så ingen trenger å lære noe nytt. Men det
 * er ingen gruppechat: det den ansvarlige skriver, går til alle på lista,
 * og det man skriver selv, ser bare den ansvarlige. Det står øverst, og
 * i feltet man skriver i.
 */
export default function Beskjedskjerm() {
  const { slug } = useLocalSearchParams<{ slug: string }>();
  const insets = useSafeAreaInsets();
  const router = useRouter();

  const [arrangement, settArrangement] = useState<ArrangementMedAntall | null>(null);
  const [minId, settMinId] = useState<string | null | undefined>(undefined);
  const [beskjeder, settBeskjeder] = useState<Beskjed[]>([]);
  const [mineSvar, settMineSvar] = useState<Svarmelding[]>([]);
  const [lastefeil, settLastefeil] = useState<string | null>(null);

  const [tekst, settTekst] = useState("");
  const [sender, settSender] = useState(false);
  const [sendefeil, settSendefeil] = useState<string | null>(null);

  const rulle = useRef<ScrollView>(null);
  const tastaturLuft = useTastaturLuft();

  const last = useCallback(async () => {
    try {
      const id = await minPameldingId(slug);
      const svar = await hentArrangement(slug, id);
      settArrangement(svar.arrangement);
      settMinId(id);
      settBeskjeder(svar.beskjeder);
      settMineSvar(svar.mineSvar);
      settLastefeil(null);
      if (id) await merkLest(slug);
    } catch (f) {
      settLastefeil(f instanceof Error ? f.message : "Noe gikk galt.");
    }
  }, [slug]);

  // Hentes når skjermen kommer fram, og jevnlig mens den er åpen, så et
  // svar fra den ansvarlige dukker opp uten at man må gå ut og inn.
  useFocusEffect(
    useCallback(() => {
      last();
      const tidtaker = setInterval(last, OPPDATER_HVERT);
      return () => clearInterval(tidtaker);
    }, [last]),
  );

  const meldinger: Melding[] = [
    ...beskjeder.map((b) => ({ type: "beskjed" as const, ...b })),
    ...mineSvar.map((s) => ({ type: "svar" as const, ...s })),
  ].sort((a, b) => a.opprettet.localeCompare(b.opprettet));

  async function send() {
    const renset = tekst.trim();
    if (!renset || !minId || sender) return;
    settSender(true);
    settSendefeil(null);
    try {
      const svar = await sendSvar(slug, minId, renset);
      if (svar.ok) {
        settMineSvar((v) => [...v, svar.svar]);
        settTekst("");
      } else {
        settSendefeil(svar.feil);
      }
    } catch {
      settSendefeil("Fikk ikke sendt. Prøv igjen om litt.");
    } finally {
      settSender(false);
    }
  }

  const ansvarlig = arrangement?.ansvarlig_navn ?? null;
  const fornavn = ansvarlig?.split(" ")[0] ?? "den ansvarlige";
  const erOver = arrangement
    ? new Date(arrangement.slutter ?? arrangement.starter).getTime() < Date.now()
    : false;

  const topplinje = (
    <View style={[stil.topplinje, { paddingTop: insets.top }]}>
      <Tilbakeknapp />
      {arrangement ? (
        <View style={stil.tittel}>
          <Tekst variant="mellom" halvfet numberOfLines={1}>
            Beskjeder
          </Tekst>
          <Tekst variant="liten" farget="myk" numberOfLines={1}>
            {arrangement.tittel} · {ukedag(new Date(arrangement.starter))}{" "}
            {dato(new Date(arrangement.starter))}
          </Tekst>
        </View>
      ) : null}
    </View>
  );

  if (lastefeil && !arrangement) {
    return (
      <View style={{ flex: 1 }}>
        {topplinje}
        <View style={stil.midt}>
          <Notis tone="fare">
            <Tekst halvfet>Fikk ikke hentet beskjedene</Tekst>
            <Tekst variant="liten" farget="myk">
              {lastefeil}
            </Tekst>
            <View style={{ marginTop: rom.s }}>
              <Knapp tittel="Prøv igjen" variant="stille" onPress={last} />
            </View>
          </Notis>
        </View>
      </View>
    );
  }

  if (!arrangement || minId === undefined) {
    return (
      <View style={{ flex: 1 }}>
        {topplinje}
        <View style={stil.midt}>
          <ActivityIndicator color={farge.granMyk} />
        </View>
      </View>
    );
  }

  // Kom man hit fra et varsel på en telefon som ikke står på lista (eller
  // har meldt avbud), er det ingenting å vise.
  if (!minId) {
    return (
      <View style={{ flex: 1 }}>
        {topplinje}
        <View style={stil.midt}>
          <Notis>
            <Tekst halvfet>Bare for dem som har meldt seg</Tekst>
            <Tekst farget="myk">
              Beskjedene fra {ansvarlig ?? "den ansvarlige"} vises bare til dem som står på
              lista til {arrangement.tittel.toLowerCase()}.
            </Tekst>
            <View style={{ marginTop: rom.s }}>
              <Knapp
                tittel="Se arrangementet"
                variant="stille"
                onPress={() => router.replace(`/arrangement/${arrangement.slug}`)}
              />
            </View>
          </Notis>
        </View>
      </View>
    );
  }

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
        {/* Hvem som ser hva, sagt rett ut. Det er ingen gruppechat, og det
              skal ingen tro at det er. */}
        <View style={stil.forklaring}>
          <Tekst variant="liten" farget="myk" style={{ textAlign: "center" }}>
            {fornavn} skriver til alle som har meldt seg.
          </Tekst>
          <Tekst variant="liten" halvfet style={{ textAlign: "center" }}>
            Det du skriver, går bare til {ansvarlig ?? "den ansvarlige"}. De andre på lista
            ser det ikke.
          </Tekst>
        </View>

        {meldinger.length === 0 ? (
          <Tekst farget="myk" style={{ textAlign: "center", marginTop: rom.xl }}>
            Ingen beskjeder ennå. Skriver {fornavn} noe, får du et varsel.
          </Tekst>
        ) : (
          meldinger.map((m, i) => {
            const forrige = meldinger[i - 1];
            const nyDag =
              !forrige || dagnokkel(forrige.opprettet) !== dagnokkel(m.opprettet);
            return (
              <View key={`${m.type}-${m.id}`}>
                {nyDag ? (
                  <Tekst variant="etikett" farget="svak" style={stil.dag}>
                    {dagtekst(m.opprettet)}
                  </Tekst>
                ) : null}
                <Boble melding={m} mottaker={fornavn} />
              </View>
            );
          })
        )}
      </ScrollView>

      {erOver ? (
        <View style={[stil.skrivefelt, { paddingBottom: insets.bottom + rom.m }]}>
          <Tekst variant="liten" farget="myk" style={{ textAlign: "center", flex: 1 }}>
            Arrangementet har vært, så det går ikke an å skrive her lenger.
          </Tekst>
        </View>
      ) : (
        <View
          style={[
            stil.skrivefelt,
            stil.skrivefeltKolonne,
            { paddingBottom: (tastaturLuft > 0 ? 0 : insets.bottom) + rom.m },
          ]}
        >
          {/* Mottakeren står rett over feltet, der man ser når man skriver. */}
          <View style={stil.mottaker} accessible accessibilityLabel={`Til ${ansvarlig ?? "den ansvarlige"}, ansvarlig for arrangementet. De andre på lista ser det ikke.`}>
            <View style={stil.laas}>
              <View style={stil.laasBoyle} />
              <View style={stil.laasKropp} />
            </View>
            <Tekst variant="liten" style={{ flexShrink: 1 }}>
              <Tekst variant="liten" halvfet>
                Til {ansvarlig ?? "den ansvarlige"}
              </Tekst>
              {ansvarlig ? " (ansvarlig)" : ""} · de andre på lista ser det ikke
            </Tekst>
          </View>
          <View style={stil.skriverad}>
          <View style={{ flex: 1, gap: rom.xs }}>
            {sendefeil ? (
              <Tekst variant="liten" farget="rod">
                {sendefeil}
              </Tekst>
            ) : null}
            <TextInput
              value={tekst}
              onChangeText={(t) => {
                settTekst(t);
                if (sendefeil) settSendefeil(null);
              }}
              onFocus={() => setTimeout(() => rulle.current?.scrollToEnd({ animated: true }), 250)}
              placeholder={`Bare til ${fornavn} …`}
              placeholderTextColor={farge.granSvak}
              accessibilityLabel={`Skriv til ${fornavn}. Bare ${fornavn} ser det.`}
              multiline
              maxLength={MAKS_SVAR}
              style={stil.inn}
            />
          </View>
          <Pressable
            onPress={send}
            disabled={!tekst.trim() || sender}
            accessibilityRole="button"
            accessibilityLabel={`Send til ${fornavn}`}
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

function Boble({ melding, mottaker }: { melding: Melding; mottaker: string }) {
  const egen = melding.type === "svar";
  return (
    <View
      style={[stil.rad, egen ? stil.radEgen : null]}
      accessible
      accessibilityLabel={`${egen ? `Du skrev, bare til ${mottaker},` : `${melding.fra ?? "Den ansvarlige"} skrev til alle`} klokka ${klokka(
        new Date(melding.opprettet),
      )}: ${melding.tittel ?? ""} ${melding.tekst}`}
    >
      {!egen ? (
        <Tekst variant="liten" farget="myk" style={stil.avsender}>
          {melding.fra ?? "Den ansvarlige"} · til alle
        </Tekst>
      ) : null}
      <View style={[stil.boble, egen ? stil.bobleEgen : stil.bobleAnsvarlig]}>
        {melding.tittel ? (
          <Tekst halvfet farget={egen ? "papir" : "gran"}>
            {melding.tittel}
          </Tekst>
        ) : null}
        {melding.tekst.split(/\n{2,}/).map((avsnitt, i) => (
          <Tekst key={i} farget={egen ? "papir" : "gran"}>
            {avsnitt}
          </Tekst>
        ))}
      </View>
      <Tekst variant="liten" farget="svak" style={egen ? { textAlign: "right" } : null}>
        kl. {klokka(new Date(melding.opprettet)).replace(":", ".")}
        {egen ? ` · bare til ${mottaker}` : ""}
      </Tekst>
    </View>
  );
}

/* ── Tastaturet ──────────────────────────────────────────────────────── */

const VIS = Platform.OS === "ios" ? "keyboardWillShow" : "keyboardDidShow";
const SKJUL = Platform.OS === "ios" ? "keyboardWillHide" : "keyboardDidHide";

/**
 * Hvor mye av skjermen tastaturet dekker, så skrivefeltet kan løftes over
 * det. Regnet ut fra hvor tastaturet begynner i forhold til bunnen av
 * vinduet, ikke fra hvor høyt det er: krymper Android vinduet selv, dekker
 * tastaturet ingenting av det vi tegner, og da skal det ikke løftes to ganger.
 */
function useTastaturLuft() {
  const [luft, settLuft] = useState(0);
  useEffect(() => {
    const vis = Keyboard.addListener(VIS, (e: KeyboardEvent) => {
      const bunn = Dimensions.get("window").height;
      settLuft(Math.max(0, bunn - e.endCoordinates.screenY));
    });
    const skjul = Keyboard.addListener(SKJUL, () => settLuft(0));
    return () => {
      vis.remove();
      skjul.remove();
    };
  }, []);
  return luft;
}

/* ── Datoer ──────────────────────────────────────────────────────────── */

function dagnokkel(iso: string) {
  const d = new Date(iso);
  return `${d.getFullYear()}-${d.getMonth()}-${d.getDate()}`;
}

function dagtekst(iso: string) {
  const d = new Date(iso);
  const idag = new Date();
  const igar = new Date(Date.now() - 86400_000);
  if (dagnokkel(iso) === dagnokkel(idag.toISOString())) return "I dag";
  if (dagnokkel(iso) === dagnokkel(igar.toISOString())) return "I går";
  return `${ukedag(d)} ${dato(d)}`;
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
  bobleAnsvarlig: {
    backgroundColor: farge.papir,
    borderWidth: 1,
    borderColor: farge.strek,
    borderBottomLeftRadius: radius.liten,
  },
  bobleEgen: {
    backgroundColor: farge.gran,
    borderBottomRightRadius: radius.liten,
  },
  skrivefeltKolonne: { flexDirection: "column", alignItems: "stretch", gap: rom.s },
  skriverad: { flexDirection: "row", alignItems: "flex-end", gap: rom.s },
  mottaker: {
    flexDirection: "row",
    alignItems: "center",
    gap: rom.s,
    alignSelf: "flex-start",
    paddingVertical: rom.xs,
    paddingHorizontal: rom.m,
    borderRadius: 14,
    backgroundColor: farge.messingLys,
  },
  // En liten hengelås, tegnet med to bokser: bøylen og låsekroppen.
  laas: { alignItems: "center" },
  laasBoyle: {
    width: 7,
    height: 5,
    borderWidth: 1.5,
    borderBottomWidth: 0,
    borderColor: farge.messing,
    borderTopLeftRadius: 4,
    borderTopRightRadius: 4,
  },
  laasKropp: { width: 11, height: 8, borderRadius: 2, backgroundColor: farge.messing },
  skrivefelt: {
    flexDirection: "row",
    alignItems: "flex-end",
    gap: rom.s,
    paddingHorizontal: rom.m,
    paddingTop: rom.m,
    borderTopWidth: 1,
    borderTopColor: farge.strek,
    backgroundColor: farge.kalk,
  },
  inn: {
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
