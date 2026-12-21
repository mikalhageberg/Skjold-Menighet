import { useCallback, useState } from "react";
import {
  ActivityIndicator,
  Linking,
  Pressable,
  RefreshControl,
  ScrollView,
  StyleSheet,
  View,
} from "react-native";
import { useFocusEffect, useLocalSearchParams, useRouter } from "expo-router";
import {
  klokka,
  langDato,
  type AdminArrangement,
  type PameldingMedOppgaver,
} from "@skjold/delt";
import { Knapp, Notis, Tekst } from "@/design/Grunnelementer";
import { Topplinje } from "@/komponenter/Tilbakeknapp";
import { bekreft } from "@/design/bekreft";
import { dagtekst } from "@/design/samtale";
import { farge, radius, rom, TREFF } from "@/design/tema";
import { hentAdminArrangement, slettAdminArrangement } from "@/lib/admin";

/**
 * Ett arrangement, slik admin ser det i appen: alle påmeldte med telefon og
 * e-post — ett trykk for å ringe, sende SMS eller e-post. Øverst ligger
 * inngangen til samtalen med dem (app/adm/samtale/[id].tsx), satt opp som
 * en vanlig meldingsapp.
 */
export default function AdminArrangementSkjerm() {
  const router = useRouter();
  // `opprettet` er antallet som nettopp ble laget, når man kommer fra skjemaet.
  const { id, opprettet } = useLocalSearchParams<{ id: string; opprettet?: string }>();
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

  // Hentes på nytt når man kommer tilbake fra samtalen, så den siste
  // beskjeden og svarene stemmer.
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

  if (!data) {
    return (
      <View style={{ flex: 1 }}>
        <Topplinje fra="Admin" />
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
      </View>
    );
  }

  const { arrangement: a, pameldte, telefoner, oppgaver } = data;
  const start = new Date(a.starter);
  const utenApp = pameldte.length - telefoner;

  return (
    <View style={{ flex: 1 }}>
      <Topplinje fra="Admin" />
      <ScrollView
        contentContainerStyle={stil.innhold}
        refreshControl={
          <RefreshControl refreshing={oppdaterer} onRefresh={oppdater} tintColor={farge.granMyk} />
        }
      >
        {opprettet ? (
          <Notis tone="klar">
            <Tekst halvfet>
              {Number(opprettet) > 1
                ? `${opprettet} arrangementer er opprettet`
                : "Arrangementet er opprettet"}
            </Tekst>
            <Tekst variant="liten" farget="myk">
              {Number(opprettet) > 1
                ? "Dette er det første. Hvert av dem kan endres for seg."
                : a.publisert
                  ? "Det ligger nå i appen og på nettsiden."
                  : "Det er en kladd. Bare administratorer ser den til du publiserer."}
            </Tekst>
          </Notis>
        ) : null}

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

        <Knapp
          tittel={a.publisert ? "Rediger arrangementet" : "Rediger eller publiser"}
          variant="stille"
          onPress={() => router.push(`/adm/rediger/${a.id}`)}
          fyllBredde
        />

        <BeskjedInngang data={data} />

        {oppgaver.length > 0 ? (
          <View style={{ gap: rom.xs, marginTop: rom.m }}>
            <Tekst variant="mellom" accessibilityRole="header">
              Oppgaver
            </Tekst>
            {oppgaver.map((o) => (
              <Tekst key={o.id}>
                {o.tittel}
                <Tekst farget="myk">
                  {" "}
                  — {o.plasser - o.ledige} av {o.plasser} tatt
                </Tekst>
              </Tekst>
            ))}
          </View>
        ) : null}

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

        <Sletting data={data} />
      </ScrollView>
    </View>
  );
}

/* ── Avlysning og sletting ───────────────────────────────────────────── */

/**
 * Nederst, så man ikke kommer borti den. Noe som ligger framover blir
 * avlyst, og de påmeldte med appen får varsel. Noe som er over, blir bare
 * slettet. De samme reglene som på nettsiden.
 */
function Sletting({ data }: { data: AdminArrangement }) {
  const router = useRouter();
  const [holderPa, settHolderPa] = useState<"en" | "serie" | null>(null);
  const [feil, settFeil] = useState<string | null>(null);

  const { arrangement: a, pameldte, telefoner, serie } = data;
  // En kladd ingen har meldt seg på, er det ingenting å avlyse ved.
  const kjent = a.publisert || pameldte.length > 0;
  const avlys = kjent && new Date(a.starter).getTime() > Date.now();
  const avlysSerien = kjent && Boolean(serie?.harKommende);
  const utenApp = pameldte.length - telefoner;

  async function slett(heleSerien: boolean) {
    settFeil(null);
    settHolderPa(heleSerien ? "serie" : "en");
    const melding = await slettAdminArrangement(a.id, heleSerien);
    settHolderPa(null);
    if (melding) return settFeil(melding);
    if (router.canGoBack()) router.back();
    else router.replace("/admin");
  }

  function sporOmEtt() {
    const folger = !avlys
      ? pameldte.length > 0
        ? "Lista over de påmeldte slettes også. "
        : ""
      : [
          telefoner > 0 ? `${telefoner} av de påmeldte får et varsel i appen. ` : "",
          utenApp > 0
            ? `${utenApp} av de påmeldte får ikke varsel, og må få beskjed på en annen måte. Gjør det først, for lista forsvinner. `
            : "",
        ].join("");
    bekreft(
      `${avlys ? "Avlyse" : "Slette"} «${a.tittel}»?`,
      `${folger}Dette kan ikke angres.`,
      avlys ? "Avlys" : "Slett",
      () => slett(false),
      true,
    );
  }

  function sporOmSerien() {
    if (!serie) return;
    bekreft(
      `${avlysSerien ? "Avlyse" : "Slette"} alle ${serie.antall} i serien?`,
      `Dette gjelder alle datoene med «${a.tittel}», og listene over de påmeldte. ${
        serie.harKommende
          ? "De som meldte seg i appen til noe som kommer, får ett varsel. De andre må få beskjed på en annen måte. "
          : ""
      }Dette kan ikke angres.`,
      avlysSerien ? "Avlys alle" : "Slett alle",
      () => slett(true),
      true,
    );
  }

  return (
    <View style={stil.sletting}>
      {feil ? (
        <Notis tone="fare">
          <Tekst>{feil}</Tekst>
        </Notis>
      ) : null}
      <Knapp
        tittel={avlys ? "Avlys arrangementet" : "Slett arrangementet"}
        variant="fare"
        onPress={sporOmEtt}
        travel={holderPa === "en"}
        deaktivert={holderPa !== null}
        fyllBredde
      />
      {serie ? (
        <Knapp
          tittel={`${avlysSerien ? "Avlys" : "Slett"} hele serien (${serie.antall})`}
          variant="fare"
          onPress={sporOmSerien}
          travel={holderPa === "serie"}
          deaktivert={holderPa !== null}
          fyllBredde
        />
      ) : null}
    </View>
  );
}

/* ── Inngangen til samtalen ─────────────────────────────────────────── */

/**
 * Hele flaten er én knapp. Den viser den siste meldingen, så man ser om
 * noen har svart uten å åpne samtalen.
 */
function BeskjedInngang({ data }: { data: AdminArrangement }) {
  const router = useRouter();
  const siste = [
    ...data.beskjeder.map((b) => ({ fra: "Du", tekst: b.tittel ?? b.tekst, opprettet: b.opprettet })),
    ...data.svar.map((s) => ({ fra: s.navn.split(" ")[0], tekst: s.tekst, opprettet: s.opprettet })),
  ].sort((x, y) => y.opprettet.localeCompare(x.opprettet))[0];
  const svar = data.svar.length;
  const undertekst = siste
    ? `${siste.fra}: ${siste.tekst.replace(/\s+/g, " ")}`
    : data.pameldte.length > 0
      ? `Skriv til alle ${data.pameldte.length} påmeldte`
      : "Ingen har meldt seg ennå";

  return (
    <Pressable
      onPress={() => router.push(`/adm/samtale/${data.arrangement.id}`)}
      accessibilityRole="button"
      accessibilityLabel={`Beskjeder${svar > 0 ? `, ${svar} svar` : ""}. ${undertekst}. Åpner samtalen.`}
      style={({ pressed }) => [stil.inngang, pressed && { opacity: 0.85 }]}
    >
      <View style={stil.inngangTopp}>
        <Tekst variant="mellom" halvfet>
          Beskjeder
        </Tekst>
        {svar > 0 ? (
          <View style={stil.merke}>
            <Tekst variant="liten" halvfet farget="papir">
              {svar} svar
            </Tekst>
          </View>
        ) : null}
      </View>
      <Tekst variant="liten" farget="myk" numberOfLines={2}>
        {undertekst}
      </Tekst>
      {siste ? (
        <Tekst variant="liten" farget="svak">
          {dagtekst(siste.opprettet)} kl. {klokka(new Date(siste.opprettet)).replace(":", ".")}
        </Tekst>
      ) : null}
      <Tekst variant="liten" farget="messing" halvfet style={{ marginTop: rom.xs }}>
        Åpne samtalen
      </Tekst>
    </Pressable>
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
  sletting: {
    gap: rom.m,
    marginTop: rom.xl,
    paddingTop: rom.l,
    borderTopWidth: 1,
    borderTopColor: farge.strek,
  },
  inngang: {
    backgroundColor: farge.papir,
    borderWidth: 1,
    borderColor: farge.strek,
    borderRadius: radius.kort,
    padding: rom.l,
    gap: rom.xs,
    marginTop: rom.s,
  },
  inngangTopp: { flexDirection: "row", alignItems: "center", gap: rom.s, flexWrap: "wrap" },
  merke: {
    backgroundColor: farge.messing,
    borderRadius: 12,
    paddingHorizontal: rom.s,
    paddingVertical: 2,
  },
});
