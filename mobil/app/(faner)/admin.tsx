import { useCallback, useState } from "react";
import {
  ActivityIndicator,
  Pressable,
  RefreshControl,
  ScrollView,
  StyleSheet,
  View,
} from "react-native";
import { Redirect, useFocusEffect, useRouter } from "expo-router";
import {
  dag,
  klokka,
  maned,
  sesongFor,
  ukedag,
  type Adminvarsling,
  type ArrangementMedAntall,
} from "@skjold/delt";
import { Bryter, Knapp, Notis, Tekst } from "@/design/Grunnelementer";
import { farge, radius, rom, TREFF } from "@/design/tema";
import { bekreft } from "@/design/bekreft";
import { useInnboks } from "@/lib/innboks";
import { hentAdminArrangementer, hentAdminvarsling, lagreKunApp, loggUt, useAdmin } from "@/lib/admin";

/**
 * Admin-fanen. Vises bare når telefonen er logget inn som administrator.
 *
 * Alle arrangementene som kommer, kladder også, og den siste uka. Et trykk
 * åpner de påmeldte og beskjedene. Øverst: nytt arrangement, og varsel til
 * alle eller til grupper. Nederst: logg ut.
 */
export default function Admin() {
  const router = useRouter();
  const { innlogget, navn } = useAdmin();
  const { harVarsler } = useInnboks();
  const [arrangementer, settArrangementer] = useState<ArrangementMedAntall[] | null>(null);
  const [feil, settFeil] = useState<string | null>(null);
  const [oppdaterer, settOppdaterer] = useState(false);
  const [varsling, settVarsling] = useState<Adminvarsling | null>(null);
  const [varselfeil, settVarselfeil] = useState<string | null>(null);

  const last = useCallback(async () => {
    // Feiler dette, vises bare ikke valget. Lista er viktigst.
    hentAdminvarsling().then(settVarsling, () => {});
    try {
      settArrangementer(await hentAdminArrangementer());
      settFeil(null);
    } catch (f) {
      settFeil(f instanceof Error ? f.message : "Fikk ikke hentet arrangementene.");
    }
  }, []);

  useFocusEffect(
    useCallback(() => {
      if (innlogget) last();
    }, [innlogget, last]),
  );

  const oppdater = useCallback(async () => {
    settOppdaterer(true);
    await last();
    settOppdaterer(false);
  }, [last]);

  // Bryteren flyttes med en gang, og tilbake igjen om det ikke ble lagret.
  async function velgKunApp(kunApp: boolean) {
    if (!varsling) return;
    settVarselfeil(null);
    settVarsling({ ...varsling, kun_app: kunApp });
    try {
      settVarsling(await lagreKunApp(kunApp));
    } catch (f) {
      settVarsling(varsling);
      settVarselfeil(f instanceof Error ? f.message : "Valget ble ikke lagret.");
    }
  }

  function sporUtlogging() {
    bekreft(
      "Logge ut?",
      "Admin-fanen forsvinner fra denne telefonen. Du kan logge inn igjen når du vil.",
      "Logg ut",
      async () => {
        await loggUt();
        router.replace("/mine");
      },
      true,
    );
  }

  // Logget ut, her eller fordi nøkkelen gikk ut: tilbake til det vanlige.
  if (innlogget === false) return <Redirect href="/mine" />;

  if (arrangementer === null && !feil) {
    return (
      <View style={stil.midt}>
        <ActivityIndicator color={farge.granMyk} />
      </View>
    );
  }

  const na = Date.now();
  const kommende = (arrangementer ?? []).filter(
    (a) => new Date(a.slutter ?? a.starter).getTime() >= na,
  );
  const tidligere = (arrangementer ?? []).filter(
    (a) => new Date(a.slutter ?? a.starter).getTime() < na,
  );

  return (
    <ScrollView
      contentContainerStyle={stil.innhold}
      refreshControl={
        <RefreshControl refreshing={oppdaterer} onRefresh={oppdater} tintColor={farge.granMyk} />
      }
    >
      <View style={{ gap: rom.xs }}>
        <Tekst variant="liten" farget="myk">
          Logget inn som {navn ?? "administrator"}
        </Tekst>
        <Tekst farget="myk">
          Trykk på et arrangement for å se alle påmeldte og sende beskjed til dem.
        </Tekst>
        <Tekst variant="liten" farget="myk">
          {harVarsler === false
            ? "Varsler er ikke skrudd på. Skru dem på under Varsler for å få beskjed når noen melder seg på, melder avbud eller skriver til deg."
            : "Du får varsel når noen melder seg på, melder avbud eller skriver til deg, på arrangementene der du står som ansvarlig."}
        </Tekst>
      </View>

      <Knapp
        tittel="Nytt arrangement"
        onPress={() => router.push("/adm/nytt")}
        fyllBredde
      />
      <Knapp
        tittel="Send varsel til alle eller grupper"
        variant="stille"
        onPress={() => router.push("/adm/varsel")}
        fyllBredde
      />

      {feil ? (
        <Notis tone="fare">
          <Tekst halvfet>Fikk ikke tak i arrangementene</Tekst>
          <Tekst variant="liten" farget="myk">
            {feil}
          </Tekst>
          <View style={{ marginTop: rom.s }}>
            <Knapp tittel="Prøv igjen" variant="stille" onPress={oppdater} />
          </View>
        </Notis>
      ) : null}

      {arrangementer && arrangementer.length === 0 ? (
        <Tekst farget="myk">Det er ingen arrangementer som kommer.</Tekst>
      ) : null}

      {kommende.length > 0 ? (
        <Tekst variant="etikett" farget="myk" style={{ marginTop: rom.s }}>
          Kommer
        </Tekst>
      ) : null}
      {kommende.map((a) => (
        <Rad key={a.id} a={a} onPress={() => router.push(`/adm/${a.id}`)} />
      ))}

      {tidligere.length > 0 ? (
        <Tekst variant="etikett" farget="myk" style={{ marginTop: rom.l }}>
          Den siste uka
        </Tekst>
      ) : null}
      {tidligere.map((a) => (
        <Rad key={a.id} a={a} onPress={() => router.push(`/adm/${a.id}`)} />
      ))}

      {varsling ? (
        <View style={stil.varsling}>
          <Tekst variant="etikett" farget="myk">
            Når noen skriver til deg
          </Tekst>
          <Bryter
            pa={varsling.kun_app}
            onEndre={velgKunApp}
            tekst="Bare varsel i appen"
            hjelp={
              harVarsler === false
                ? "Varsler er ikke skrudd på for denne telefonen. Skru dem på under Varsler før du velger bort e-post, ellers kan du gå glipp av meldinger."
                : !varsling.har_telefon
                  ? "Telefonen er ikke koblet til varslene ennå, så foreløpig får du e-post uansett."
                  : varsling.kun_app
                    ? "Når en frivillig skriver til deg, får du et varsel på telefonen, men ingen e-post. Kan ikke varselet sendes, får du e-post likevel, så du ikke går glipp av noe."
                    : "Når en frivillig skriver til deg, får du både et varsel på telefonen og en e-post. Skru på bryteren hvis du bare vil ha varselet."
            }
          />
          {varselfeil ? (
            <Tekst variant="liten" farget="rod">
              {varselfeil}
            </Tekst>
          ) : null}
        </View>
      ) : null}

      <Pressable
        onPress={sporUtlogging}
        accessibilityRole="button"
        accessibilityLabel="Logg ut av admin"
        style={stil.loggUt}
      >
        <Tekst variant="liten" farget="rod">
          Logg ut av admin
        </Tekst>
      </Pressable>
    </ScrollView>
  );
}

/** Ett arrangement i lista: når, hva og hvor mange som har meldt seg. */
function Rad({ a, onPress }: { a: ArrangementMedAntall; onPress: () => void }) {
  const start = new Date(a.starter);
  const s = sesongFor(start);
  const nar = `${ukedag(start)} ${dag(start)}. ${maned(start).split(" ")[0]} kl. ${klokka(start).replace(":", ".")}`;
  const antall =
    a.antall_frivillige === 0
      ? "Ingen påmeldte ennå"
      : `${a.antall_frivillige} ${a.antall_frivillige === 1 ? "påmeldt" : "påmeldte"}`;
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={`${a.tittel}, ${nar}. ${antall}.${a.publisert ? "" : " Kladd, ikke publisert."}`}
      style={({ pressed }) => [stil.kort, pressed && { opacity: 0.85 }]}
    >
      <View style={[stil.kant, { backgroundColor: s.farge }]} />
      <View style={stil.kropp}>
        <Tekst variant="liten" farget="myk">
          {nar}
          {a.gruppe_navn ? ` · ${a.gruppe_navn}` : ""}
        </Tekst>
        <Tekst variant="mellom" halvfet>
          {a.tittel}
        </Tekst>
        <View style={stil.linje}>
          <Tekst variant="liten" halvfet={a.antall_frivillige > 0}>
            {antall}
          </Tekst>
          {!a.publisert ? (
            <View style={stil.kladd}>
              <Tekst variant="etikett" farget="messing">
                Kladd
              </Tekst>
            </View>
          ) : null}
        </View>
      </View>
    </Pressable>
  );
}

const stil = StyleSheet.create({
  varsling: { marginTop: rom.xl, gap: rom.xs },
  innhold: { padding: rom.l, paddingBottom: rom.xxxl, gap: rom.m },
  midt: { flex: 1, alignItems: "center", justifyContent: "center" },
  kort: {
    flexDirection: "row",
    backgroundColor: farge.papir,
    borderWidth: 1,
    borderColor: farge.strek,
    borderRadius: radius.kort,
    overflow: "hidden",
    minHeight: TREFF,
  },
  kant: { width: 4 },
  kropp: { flex: 1, padding: rom.l, gap: rom.xs },
  linje: { flexDirection: "row", alignItems: "center", gap: rom.s, flexWrap: "wrap" },
  kladd: {
    borderWidth: 1,
    borderColor: farge.messing,
    borderRadius: radius.liten,
    paddingHorizontal: rom.xs,
  },
  loggUt: { marginTop: rom.xl, minHeight: TREFF, justifyContent: "center", alignSelf: "flex-start" },
});
