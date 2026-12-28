import { useCallback, useState } from "react";
import { Animated, StyleSheet, View } from "react-native";
import { useFocusEffect, useRouter } from "expo-router";
import { maned, sesongFor, type ArrangementMedAntall } from "@skjold/delt";
import { hentArrangementer } from "@/lib/api";
import { hentMine } from "@/lib/lager";
import { hentMineGrupper } from "@/lib/grupper";
import { Arrangementskort } from "@/komponenter/Arrangementskort";
import { Faneside } from "@/komponenter/Faneside";
import { Kortskjelett } from "@/komponenter/Glass";
import { Inn, Trykk, useAvPa } from "@/design/Bevegelse";
import { useTekstskala } from "@/design/tekstskala";
import { Knapp, Notis, Tekst } from "@/design/Grunnelementer";
import { farge, glassFor, MAKS_TITTELSKALA, radius, rom, TREFF } from "@/design/tema";

type Fane = "mine" | "alle";

/**
 * Det som trenger folk, delt i to faner øverst.
 *
 * «Mine grupper» viser arrangementene som hører til minst én gruppe man følger —
 * det man har sagt er noe for seg — og dem som ikke hører til noen gruppe.
 * De er for alle, og varselet om dem går også til alle. «Alle
 * arrangement» viser alt, også det fra gruppene man ikke følger.
 *
 * Fanene ligger øverst på siden og ikke i linja nederst: den har alt tre
 * faner, og med stor tekst får ikke fem plass.
 */
export default function HvaSkjer() {
  const [arrangementer, settArrangementer] = useState<ArrangementMedAntall[] | null>(null);
  const [mineSlugger, settMineSlugger] = useState<Set<string>>(new Set());
  const [feil, settFeil] = useState<string | null>(null);
  const [oppdaterer, settOppdaterer] = useState(false);
  // null = aldri valgt grupper. Har man brukt appen fra før gruppene fantes,
  // har man ikke det.
  const [mineGrupper, settMineGrupper] = useState<string[] | null>(null);
  // Hvilken fane som vises. Velges første gang lista er lastet: Mine grupper
  // når man har valgt grupper, ellers Alle — der er det noe å se.
  const [fane, settFane] = useState<Fane | null>(null);
  const router = useRouter();

  const last = useCallback(async () => {
    const grupper = await hentMineGrupper();
    settMineGrupper(grupper);
    settFane((f) => f ?? (grupper && grupper.length > 0 ? "mine" : "alle"));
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

  // Hvor i kirkeåret vi er i dag. Det er den fargen datoene får nå.
  const sesong = sesongFor(new Date());
  const under = (
    <View style={stil.sesong}>
      <View style={[stil.sesongrute, { backgroundColor: glassFor(sesong.farge).dyp }]} />
      <Tekst farget="myk" maxFontSizeMultiplier={MAKS_TITTELSKALA} style={{ flexShrink: 1 }}>
        Skjold menighet · {sesong.navn}
      </Tekst>
    </View>
  );

  if (arrangementer === null && !feil) {
    return (
      <Faneside tittel="Vi trenger deg" under={under}>
        <View style={{ gap: rom.m }} accessible accessibilityLabel="Henter arrangementene">
          <Kortskjelett />
          <Kortskjelett />
          <Kortskjelett />
        </View>
      </Faneside>
    );
  }

  const harValgtGrupper = mineGrupper !== null;
  const iMineGrupper = (a: ArrangementMedAntall) =>
    a.gruppe_ider.length === 0 || a.gruppe_ider.some((g) => (mineGrupper ?? []).includes(g));
  const synlige =
    fane === "mine" ? (arrangementer ?? []).filter(iMineGrupper) : (arrangementer ?? []);

  return (
    <Faneside
      tittel="Vi trenger deg"
      under={under}
      oppdaterer={oppdaterer}
      onOppdater={oppdater}
    >
      <Fanevelger valgt={fane ?? "alle"} velg={settFane} />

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
            andre. Da får du bare varsel om det som er noe for deg, og ser det samlet
            under Mine grupper.
          </Tekst>
          <View style={{ marginTop: rom.s }}>
            <Knapp tittel="Velg grupper" variant="stille" onPress={() => router.push("/grupper")} />
          </View>
        </Notis>
      ) : null}

      {arrangementer && synlige.length === 0 && fane === "alle" ? (
        <Inn key={fane} style={stil.tomt}>
          <Tekst variant="mellom">Ingenting trenger folk nå</Tekst>
          <Tekst farget="myk">
            Når menigheten trenger frivillige til kirkekaffe, formiddagstreff eller
            middager, dukker det opp her — og du får et varsel.
          </Tekst>
        </Inn>
      ) : null}

      {arrangementer && synlige.length === 0 && fane === "mine" && harValgtGrupper ? (
        <Inn key={fane} style={stil.tomt}>
          <Tekst variant="mellom">Ingenting fra gruppene dine nå</Tekst>
          <Tekst farget="myk">
            {mineGrupper.length === 0
              ? "Du følger ingen grupper ennå. Velg dem du vil høre fra, så samles det her."
              : arrangementer.length > 0
                ? "Gruppene du følger trenger ikke folk akkurat nå. Det kan likevel være noe annet du kan hjelpe til med."
                : "Når gruppene du følger trenger frivillige, dukker det opp her — og du får et varsel."}
          </Tekst>
          <View style={stil.valg}>
            {arrangementer.length > 0 ? (
              <Knapp tittel="Se alle arrangement" onPress={() => settFane("alle")} />
            ) : null}
            <Knapp
              tittel={mineGrupper.length === 0 ? "Velg grupper" : "Endre grupper"}
              variant="stille"
              onPress={() => router.push("/grupper")}
            />
          </View>
        </Inn>
      ) : null}

      {synlige.map((a, i) => {
        const forrige = synlige[i - 1];
        const nyManed = !forrige || maned(new Date(forrige.starter)) !== maned(new Date(a.starter));
        return (
          // Fanen er med i nøkkelen, så lista glir inn på nytt når man bytter.
          <Inn key={`${fane}-${a.id}`} nr={i} style={{ gap: rom.m }}>
            {nyManed ? (
              <Tekst
                variant="mellom"
                accessibilityRole="header"
                style={[stil.maned, i > 0 && { marginTop: rom.l }]}
              >
                {maned(new Date(a.starter))}
              </Tekst>
            ) : null}
            <Arrangementskort arrangement={a} pameldt={mineSlugger.has(a.slug)} />
          </Inn>
        );
      })}
    </Faneside>
  );
}

const FANER: { id: Fane; tittel: string }[] = [
  { id: "mine", tittel: "Mine grupper" },
  { id: "alle", tittel: "Alle arrangement" },
];

/**
 * To store knapper side om side. En fylt flate glir over til den valgte, så
 * det ikke er tvil om hvilken lista man ser på. Med stor tekst legger de seg
 * under hverandre, så «arrangement» ikke brekkes midt i.
 */
function Fanevelger({ valgt, velg }: { valgt: Fane; velg: (f: Fane) => void }) {
  const { stor } = useTekstskala();
  const [mal, settMal] = useState({ width: 0, height: 0 });
  const v = useAvPa(valgt === "alle");
  return (
    <View style={stil.fanevelger} accessibilityRole="tablist">
      <View
        style={[stil.faner, stor && { flexDirection: "column" }]}
        onLayout={(e) => settMal(e.nativeEvent.layout)}
      >
        <Animated.View
          pointerEvents="none"
          style={[
            stil.valgtflate,
            stor ? { width: "100%", height: "50%" } : { width: "50%", height: "100%" },
            {
              transform: [
                stor
                  ? {
                      translateY: v.interpolate({
                        inputRange: [0, 1],
                        outputRange: [0, mal.height / 2],
                      }),
                    }
                  : {
                      translateX: v.interpolate({
                        inputRange: [0, 1],
                        outputRange: [0, mal.width / 2],
                      }),
                    },
              ],
            },
          ]}
        />
        {FANER.map((f) => {
          const er = f.id === valgt;
          return (
            <Trykk
              key={f.id}
              onPress={() => velg(f.id)}
              accessibilityRole="tab"
              accessibilityState={{ selected: er }}
              accessibilityLabel={f.tittel}
              style={[stil.fane, !stor && { flex: 1 }]}
            >
              <Tekst
                halvfet
                farget={er ? "papir" : "myk"}
                maxFontSizeMultiplier={MAKS_TITTELSKALA}
                style={{ textAlign: "center" }}
              >
                {f.tittel}
              </Tekst>
            </Trykk>
          );
        })}
      </View>
    </View>
  );
}

const stil = StyleSheet.create({
  sesong: { flexDirection: "row", alignItems: "center", gap: rom.s },
  sesongrute: { width: 18, height: 13, borderRadius: radius.rute },
  maned: { textTransform: "capitalize", marginTop: rom.xs },
  tomt: { paddingVertical: rom.xl, gap: rom.s },
  valg: { marginTop: rom.m, gap: rom.m },
  fanevelger: {
    borderRadius: radius.knapp + 4,
    padding: 4,
    backgroundColor: farge.kalkDyp,
    marginBottom: rom.s,
  },
  faner: { flexDirection: "row" },
  valgtflate: {
    position: "absolute",
    top: 0,
    left: 0,
    borderRadius: radius.knapp,
    backgroundColor: farge.gran,
  },
  fane: {
    minHeight: TREFF - 4,
    paddingHorizontal: rom.s,
    paddingVertical: rom.s,
    alignItems: "center",
    justifyContent: "center",
  },
});
