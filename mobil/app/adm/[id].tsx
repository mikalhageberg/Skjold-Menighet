import { useCallback, useEffect, useState } from "react";
import {
  ActivityIndicator,
  Linking,
  Pressable,
  RefreshControl,
  StyleSheet,
  TextInput,
  View,
} from "react-native";
import { Stack, useLocalSearchParams } from "expo-router";
import {
  dato,
  klokka,
  langDato,
  MAKS_BESKJED,
  ukedag,
  type AdminArrangement,
  type PameldingMedOppgaver,
} from "@skjold/delt";
import { Avkryss, Knapp, Notis, Tekst } from "@/design/Grunnelementer";
import { TastaturRulle } from "@/design/Tastatur";
import { bekreft } from "@/design/bekreft";
import { farge, radius, rom, skrift, storrelse, TREFF } from "@/design/tema";
import { hentAdminArrangement, sendAdminBeskjed } from "@/lib/admin";

/**
 * Ett arrangement, slik admin ser det i appen: alle påmeldte med telefon og
 * e-post — ett trykk for å ringe, sende SMS eller e-post — og samtalen med
 * dem. Nederst skriver man en beskjed til alle påmeldte. Den havner i
 * appen deres og går ut som pushvarsel, og kan i tillegg sendes på e-post.
 */
export default function AdminArrangementSkjerm() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const [data, settData] = useState<AdminArrangement | null>(null);
  const [feil, settFeil] = useState<string | null>(null);
  const [oppdaterer, settOppdaterer] = useState(false);

  const last = useCallback(async () => {
    try {
      settData(await hentAdminArrangement(String(id)));
      settFeil(null);
    } catch (f) {
      settFeil(f instanceof Error ? f.message : "Fikk ikke hentet arrangementet.");
    }
  }, [id]);

  useEffect(() => {
    last();
  }, [last]);

  const oppdater = useCallback(async () => {
    settOppdaterer(true);
    await last();
    settOppdaterer(false);
  }, [last]);

  if (!data) {
    return (
      <>
        <Stack.Screen options={{ title: "Arrangement" }} />
        <View style={stil.midt}>
          {feil ? (
            <Notis tone="fare">
              <Tekst halvfet>Fikk ikke tak i arrangementet</Tekst>
              <Tekst variant="liten" farget="myk">
                {feil}
              </Tekst>
              <View style={{ marginTop: rom.s }}>
                <Knapp tittel="Prøv igjen" variant="stille" onPress={oppdater} />
              </View>
            </Notis>
          ) : (
            <ActivityIndicator color={farge.granMyk} />
          )}
        </View>
      </>
    );
  }

  const { arrangement: a, pameldte, telefoner } = data;
  const start = new Date(a.starter);
  const utenApp = pameldte.length - telefoner;

  const samtale = [
    ...data.beskjeder.map((b) => ({ type: "beskjed" as const, ...b })),
    ...data.svar.map((s) => ({ type: "svar" as const, ...s })),
  ].sort((x, y) => x.opprettet.localeCompare(y.opprettet));

  return (
    <>
      <Stack.Screen options={{ title: a.tittel }} />
      <TastaturRulle
        contentContainerStyle={stil.innhold}
        keyboardShouldPersistTaps="handled"
        refreshControl={
          <RefreshControl refreshing={oppdaterer} onRefresh={oppdater} tintColor={farge.granMyk} />
        }
      >
        <View style={{ gap: rom.xs }}>
          <Tekst variant="liten" farget="myk">
            {langDato(start)} · {a.sted}
          </Tekst>
          <Tekst variant="stor">{a.tittel}</Tekst>
          {!a.publisert ? (
            <Tekst variant="liten" farget="messing">
              Kladd — ikke publisert
            </Tekst>
          ) : null}
        </View>

        {/* ── De påmeldte ── */}
        <View style={{ gap: rom.xs, marginTop: rom.m }}>
          <Tekst variant="mellom" accessibilityRole="header">
            Påmeldte ({pameldte.length})
          </Tekst>
          {pameldte.length > 0 ? (
            <Tekst variant="liten" farget="myk">
              {telefoner === pameldte.length
                ? "Alle har appen med varsler på."
                : telefoner === 0
                  ? "Ingen av dem har appen med varsler på. Ring dem, eller send beskjeden på e-post."
                  : `${telefoner} har appen med varsler på. ${utenApp} meldte seg på nett eller uten varsler — ring dem, eller send beskjeden på e-post.`}
            </Tekst>
          ) : null}
        </View>

        {pameldte.length === 0 ? (
          <Tekst farget="myk">Ingen har meldt seg ennå.</Tekst>
        ) : (
          pameldte.map((p) => <Pameldt key={p.id} p={p} />)
        )}

        {/* ── Beskjedene ── */}
        <View style={{ gap: rom.xs, marginTop: rom.l }}>
          <Tekst variant="mellom" accessibilityRole="header">
            Beskjeder
          </Tekst>
          <Tekst variant="liten" farget="myk">
            Det du skriver, går til alle påmeldte. Svarene deres ser bare du og de andre
            administratorene.
          </Tekst>
        </View>

        {samtale.length === 0 ? (
          <Tekst farget="myk">Ingen beskjeder ennå.</Tekst>
        ) : (
          samtale.map((m) => (
            <View
              key={`${m.type}-${m.id}`}
              style={[stil.melding, m.type === "svar" ? stil.svar : stil.beskjed]}
            >
              <Tekst variant="liten" farget="myk">
                {m.type === "beskjed"
                  ? `${m.fra ?? "Den ansvarlige"} · til alle påmeldte`
                  : `${m.navn} · svar til den ansvarlige`}
                {" · "}
                {ukedag(new Date(m.opprettet))} {dato(new Date(m.opprettet))} kl.{" "}
                {klokka(new Date(m.opprettet)).replace(":", ".")}
              </Tekst>
              {m.type === "beskjed" && m.tittel ? <Tekst halvfet>{m.tittel}</Tekst> : null}
              <Tekst>{m.tekst}</Tekst>
              {m.type === "svar" && m.telefon ? (
                <Pressable
                  onPress={() => Linking.openURL(`tel:${m.telefon}`)}
                  accessibilityRole="button"
                  accessibilityLabel={`Ring ${m.navn}`}
                  style={stil.lenke}
                >
                  <Tekst variant="liten" farget="messing" halvfet>
                    Ring {m.navn.split(" ")[0]}
                  </Tekst>
                </Pressable>
              ) : null}
            </View>
          ))
        )}

        <NyBeskjed data={data} etterSending={last} />
      </TastaturRulle>
    </>
  );
}

/* ── Én påmeldt ──────────────────────────────────────────────────────── */

function Pameldt({ p }: { p: PameldingMedOppgaver }) {
  return (
    <View style={stil.kort}>
      <Tekst halvfet>{p.navn}</Tekst>
      {p.oppgaver.length > 0 ? (
        <Tekst variant="liten" farget="myk">
          {p.oppgaver.join(", ")}
        </Tekst>
      ) : null}
      {p.bidrag ? (
        <Tekst variant="liten" farget="myk">
          Bidrar med: {p.bidrag}
        </Tekst>
      ) : null}
      {p.telefon ? <Tekst variant="liten">{p.telefon}</Tekst> : null}
      {p.epost ? <Tekst variant="liten">{p.epost}</Tekst> : null}
      {!p.telefon && !p.epost ? (
        <Tekst variant="liten" farget="svak">
          Har ikke oppgitt telefon eller e-post.
        </Tekst>
      ) : null}

      {p.telefon || p.epost ? (
        <View style={stil.handlinger}>
          {p.telefon ? (
            <Handling tekst="Ring" etikett={`Ring ${p.navn}`} url={`tel:${p.telefon}`} />
          ) : null}
          {p.telefon ? (
            <Handling tekst="SMS" etikett={`Send SMS til ${p.navn}`} url={`sms:${p.telefon}`} />
          ) : null}
          {p.epost ? (
            <Handling
              tekst="E-post"
              etikett={`Send e-post til ${p.navn}`}
              url={`mailto:${p.epost}`}
            />
          ) : null}
        </View>
      ) : null}
    </View>
  );
}

function Handling({ tekst, etikett, url }: { tekst: string; etikett: string; url: string }) {
  return (
    <Pressable
      onPress={() => Linking.openURL(url).catch(() => {})}
      accessibilityRole="button"
      accessibilityLabel={etikett}
      style={({ pressed }) => [stil.handling, pressed && { backgroundColor: farge.kalkDyp }]}
    >
      <Tekst halvfet>{tekst}</Tekst>
    </Pressable>
  );
}

/* ── Ny beskjed ──────────────────────────────────────────────────────── */

function NyBeskjed({
  data,
  etterSending,
}: {
  data: AdminArrangement;
  etterSending: () => Promise<void>;
}) {
  const [tekst, settTekst] = useState("");
  const [medEpost, settMedEpost] = useState(false);
  const [sender, settSender] = useState(false);
  const [svar, settSvar] = useState<{ ok: boolean; melding?: string } | null>(null);

  const antall = data.pameldte.length;
  const medAdresse = data.pameldte.filter((p) => p.epost).length;

  if (antall === 0) return null;

  function spor() {
    if (!tekst.trim()) {
      settSvar({ ok: false, melding: "Skriv beskjeden først." });
      return;
    }
    bekreft(
      "Sende beskjeden?",
      `Den går til alle ${antall} påmeldte${medEpost ? ", også på e-post" : ""}. Den kan slettes fra appen etterpå på nettsiden, men varselet kan ikke hentes tilbake.`,
      "Send",
      send,
    );
  }

  async function send() {
    settSender(true);
    settSvar(null);
    const resultat = await sendAdminBeskjed(data.arrangement.id, tekst.trim(), medEpost);
    settSender(false);
    settSvar(resultat);
    if (resultat.ok) {
      settTekst("");
      settMedEpost(false);
    }
    await etterSending();
  }

  return (
    <View style={stil.ny}>
      <Tekst halvfet>Ny beskjed til alle påmeldte</Tekst>
      <TextInput
        value={tekst}
        onChangeText={(t) => {
          settTekst(t);
          if (svar) settSvar(null);
        }}
        placeholder="Skriv en beskjed til alle påmeldte …"
        placeholderTextColor={farge.granSvak}
        accessibilityLabel="Ny beskjed til alle påmeldte"
        multiline
        maxLength={MAKS_BESKJED}
        style={stil.inn}
      />
      {medAdresse > 0 ? (
        <Avkryss
          merket={medEpost}
          onEndre={settMedEpost}
          tekst={
            medAdresse === 1
              ? "Send også på e-post til den ene som har oppgitt adresse"
              : `Send også på e-post til de ${medAdresse} som har oppgitt adresse`
          }
          hjelp="For dem som meldte seg på nett og ikke har appen."
        />
      ) : null}
      {svar?.melding ? (
        <Notis tone={svar.ok ? "klar" : "fare"}>
          <Tekst>{svar.melding}</Tekst>
        </Notis>
      ) : null}
      <Knapp tittel="Send beskjed" onPress={spor} travel={sender} fyllBredde />
    </View>
  );
}

const stil = StyleSheet.create({
  innhold: { padding: rom.l, paddingBottom: rom.xxxl, gap: rom.m },
  midt: { flex: 1, alignItems: "center", justifyContent: "center", padding: rom.l },
  kort: {
    backgroundColor: farge.papir,
    borderWidth: 1,
    borderColor: farge.strek,
    borderRadius: radius.kort,
    padding: rom.l,
    gap: 2,
  },
  handlinger: { flexDirection: "row", flexWrap: "wrap", gap: rom.s, marginTop: rom.s },
  handling: {
    minHeight: TREFF - 8,
    minWidth: 72,
    paddingHorizontal: rom.l,
    borderWidth: 1,
    borderColor: farge.strek,
    borderRadius: radius.knapp,
    alignItems: "center",
    justifyContent: "center",
  },
  melding: { padding: rom.m, borderRadius: radius.kort, gap: rom.xs },
  beskjed: { backgroundColor: farge.papir, borderWidth: 1, borderColor: farge.strek },
  svar: { backgroundColor: farge.messingLys },
  lenke: { minHeight: 40, justifyContent: "center", alignSelf: "flex-start" },
  ny: {
    marginTop: rom.l,
    gap: rom.m,
    paddingTop: rom.l,
    borderTopWidth: 1,
    borderTopColor: farge.strek,
  },
  inn: {
    minHeight: 120,
    borderWidth: 1,
    borderColor: farge.strek,
    borderRadius: radius.knapp,
    backgroundColor: farge.papir,
    padding: rom.m,
    fontFamily: skrift.tekst,
    fontSize: storrelse.brod,
    color: farge.gran,
    textAlignVertical: "top",
  },
});
