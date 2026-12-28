import { useCallback, useState } from "react";
import { StyleSheet, View } from "react-native";
import { Redirect, useFocusEffect, useRouter } from "expo-router";
import {
  klokka,
  sesongFor,
  langDato,
  type Adminvarsling,
  type ArrangementMedAntall,
} from "@skjold/delt";
import { Bryter, Knapp, Notis, Tekst } from "@/design/Grunnelementer";
import { Faneside } from "@/komponenter/Faneside";
import { Datorute, Kortskjelett } from "@/komponenter/Glass";
import { Inn, Trykk } from "@/design/Bevegelse";
import { useTekstskala } from "@/design/tekstskala";
import { farge, radius, rom, skygge, TREFF } from "@/design/tema";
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
      <Faneside tittel="Admin">
        <View style={{ gap: rom.m }} accessible accessibilityLabel="Henter arrangementene">
          <Kortskjelett />
          <Kortskjelett />
        </View>
      </Faneside>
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
    <Faneside
      tittel="Admin"
      under={<Tekst farget="myk">Logget inn som {navn ?? "administrator"}</Tekst>}
      oppdaterer={oppdaterer}
      onOppdater={oppdater}
    >
      <View style={{ gap: rom.xs }}>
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
        <Tekst variant="mellom" accessibilityRole="header" style={{ marginTop: rom.s }}>
          Kommer
        </Tekst>
      ) : null}
      {kommende.map((a, i) => (
        <Rad key={a.id} nr={i} a={a} onPress={() => router.push(`/adm/${a.id}`)} />
      ))}

      {tidligere.length > 0 ? (
        <Tekst variant="mellom" accessibilityRole="header" style={{ marginTop: rom.l }}>
          Den siste uka
        </Tekst>
      ) : null}
      {tidligere.map((a, i) => (
        <Rad key={a.id} nr={i} a={a} onPress={() => router.push(`/adm/${a.id}`)} />
      ))}

      {varsling ? (
        <View style={stil.varsling}>
          <Tekst variant="mellom" accessibilityRole="header">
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

      <Trykk
        onPress={sporUtlogging}
        accessibilityRole="button"
        accessibilityLabel="Logg ut av admin"
        style={stil.loggUt}
      >
        <Tekst variant="liten" farget="rod">
          Logg ut av admin
        </Tekst>
      </Trykk>
    </Faneside>
  );
}

/** Ett arrangement i lista: når, hva og hvor mange som har meldt seg. */
function Rad({
  a,
  nr,
  onPress,
}: {
  a: ArrangementMedAntall;
  nr: number;
  onPress: () => void;
}) {
  const { stor } = useTekstskala();
  const start = new Date(a.starter);
  const antall =
    a.antall_frivillige === 0
      ? "Ingen påmeldte ennå"
      : `${a.antall_frivillige} ${a.antall_frivillige === 1 ? "påmeldt" : "påmeldte"}`;
  return (
    <Inn nr={nr}>
      <Trykk
        dypde={0.98}
        onPress={onPress}
        accessibilityRole="button"
        accessibilityLabel={`${a.tittel}, ${langDato(start)}. ${antall}.${a.publisert ? "" : " Kladd, ikke publisert."}`}
        style={[stil.kort, stor && stil.kortStor]}
      >
        <Datorute start={start} sesongfarge={sesongFor(start).farge} />
        <View style={[stil.kropp, !stor && { flex: 1 }]}>
          <Tekst variant="mellom" halvfet>
            {a.tittel}
          </Tekst>
          <Tekst variant="liten" farget="myk">
            kl. {klokka(start).replace(":", ".")}
            {a.gruppe_navn ? ` · ${a.gruppe_navn}` : ""}
          </Tekst>
          <View style={stil.linje}>
            <Tekst variant="liten" halvfet={a.antall_frivillige > 0}>
              {antall}
            </Tekst>
            {!a.publisert ? (
              <View style={stil.kladd}>
                <Tekst variant="liten" halvfet farget="messing">
                  Kladd
                </Tekst>
              </View>
            ) : null}
          </View>
        </View>
      </Trykk>
    </Inn>
  );
}

const stil = StyleSheet.create({
  varsling: {
    marginTop: rom.xl,
    padding: rom.l,
    gap: rom.xs,
    borderRadius: radius.kort,
    backgroundColor: farge.papir,
    ...skygge.kort,
  },
  kort: {
    flexDirection: "row",
    alignItems: "center",
    gap: rom.l,
    padding: rom.l,
    backgroundColor: farge.papir,
    borderRadius: radius.kort,
    ...skygge.kort,
  },
  kortStor: { flexDirection: "column", alignItems: "flex-start" },
  kropp: { gap: 2 },
  linje: { flexDirection: "row", alignItems: "center", gap: rom.s, flexWrap: "wrap" },
  kladd: {
    borderRadius: radius.liten,
    backgroundColor: farge.messingLys,
    paddingHorizontal: rom.s,
  },
  loggUt: { marginTop: rom.xl, minHeight: TREFF, justifyContent: "center", alignSelf: "flex-start" },
});
