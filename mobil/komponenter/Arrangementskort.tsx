import { Image, StyleSheet, View } from "react-native";
import { useRouter } from "expo-router";
import {
  dag,
  frivilligtekst,
  klokka,
  maned,
  pameldingsstatus,
  sesongFor,
  tidsrom,
  ukedag,
  type ArrangementMedAntall,
} from "@skjold/delt";
import { Tekst } from "@/design/Grunnelementer";
import { Trykk } from "@/design/Bevegelse";
import { farge, radius, rom, skygge } from "@/design/tema";
import { Datorute, Ruter } from "@/komponenter/Glass";
import { useTekstskala } from "@/design/tekstskala";
import { API_BASE } from "@/lib/api";

/**
 * Én oppgave som trenger folk, som ett kort.
 *
 * Datoen står i ei glassrute med den liturgiske fargen for tiden i kirkeåret
 * arrangementet faller i — grønn i treenighetstiden, fiolett i advent og
 * faste. Nederst er det ei rute for hver plass, i samme farge, og de som er
 * tatt har lys i seg. Ellers er kortet uten farge, så bladingen blir rolig
 * samtidig som året merkes.
 */
export function Arrangementskort({
  arrangement,
  pameldt,
  fra = "Vi trenger deg",
}: {
  arrangement: ArrangementMedAntall;
  /** Om du selv står på lista til denne. */
  pameldt?: boolean;
  /** Fanenavnet man kommer fra, så tilbakeknappen på arrangementssiden viser riktig tekst. */
  fra?: string;
}) {
  const router = useRouter();
  const { stor } = useTekstskala();
  const start = new Date(arrangement.starter);
  const sesong = sesongFor(start);
  const status = pameldingsstatus(arrangement);
  // Rødt bare når noe nært i tid fortsatt mangler folk. Var alt som manglet
  // noen rødt, ville hele lista lyse, og da sier fargen ingenting.
  const haster =
    status.apen &&
    status.mangler !== null &&
    start.getTime() < Date.now() + 7 * 86400000;

  return (
    <Trykk
      dypde={0.98}
      onPress={() =>
        router.push(`/arrangement/${arrangement.slug}?fra=${encodeURIComponent(fra)}`)
      }
      accessibilityRole="button"
      accessibilityLabel={`${arrangement.tittel}, ${ukedag(start)} ${dag(start)}. ${
        maned(start).split(" ")[0]
      } klokka ${klokka(start)}. ${frivilligtekst(arrangement)}${pameldt ? ". Du har sagt ja" : ""}`}
      style={stil.kort}
    >
      {arrangement.bilde_generert ? (
        <Image
          source={{
            uri: `${API_BASE}/api/offentlig/bilde/${arrangement.id}?v=${encodeURIComponent(arrangement.bilde_generert)}`,
          }}
          style={stil.bilde}
          accessibilityIgnoresInvertColors
        />
      ) : null}

      <View style={stil.innhold}>
        {/* Med stor tekst legger datoen seg over tittelen i stedet for ved
            siden av, så tittelen får hele bredden. Ellers brekkes lange
            ord som «Formiddagstreff» midt i. Tittel, tid og sted kuttes
            aldri av — det er nettopp det man trenger for å bestemme seg. */}
        <View style={stor ? stil.toppStor : stil.topp}>
          <Datorute start={start} sesongfarge={sesong.farge} />
          <View style={[stil.tittelfelt, stor && { flex: 0 }]}>
            <Tekst variant="mellom" halvfet>
              {arrangement.tittel}
            </Tekst>
            <Tekst variant="liten" farget="myk">
              {tidsrom(start, arrangement.slutter ? new Date(arrangement.slutter) : null)}
            </Tekst>
            <Tekst variant="liten" farget="myk">
              {arrangement.sted}
            </Tekst>
          </View>
        </View>

        {/* Ingressen er en smakebit; hele står på arrangementssiden. Med
            stor tekst rommer tre linjer bare en håndfull ord, så den får
            litt mer plass. */}
        {arrangement.ingress ? (
          <Tekst variant="liten" farget="myk" numberOfLines={stor ? 5 : 3}>
            {arrangement.ingress}
          </Tekst>
        ) : null}

        <View style={stil.bunn}>
          <View style={stil.dekning}>
            <Ruter arrangement={arrangement} sesongfarge={sesong.farge} />
            <Tekst variant="liten" halvfet={haster} farget={haster ? "rod" : "myk"}>
              {frivilligtekst(arrangement)}
            </Tekst>
          </View>
          {pameldt ? (
            <View style={stil.merke}>
              <Tekst variant="liten" halvfet farget="messing">
                Du har sagt ja
              </Tekst>
            </View>
          ) : null}
        </View>
      </View>
    </Trykk>
  );
}

const stil = StyleSheet.create({
  kort: { backgroundColor: farge.papir, borderRadius: radius.kort, ...skygge.kort },
  innhold: { padding: rom.l, gap: rom.m },
  bilde: {
    width: "100%",
    aspectRatio: 16 / 9,
    borderTopLeftRadius: radius.kort,
    borderTopRightRadius: radius.kort,
    backgroundColor: farge.kalkDyp,
  },
  topp: { flexDirection: "row", gap: rom.l, alignItems: "center" },
  toppStor: { gap: rom.m },
  tittelfelt: { flex: 1, gap: 2 },
  bunn: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: rom.m,
    flexWrap: "wrap",
  },
  dekning: {
    flexShrink: 1,
    flexDirection: "row",
    flexWrap: "wrap",
    alignItems: "center",
    columnGap: rom.m,
    rowGap: rom.s,
  },
  merke: {
    borderRadius: radius.liten,
    backgroundColor: farge.messingLys,
    paddingHorizontal: rom.m,
    paddingVertical: rom.xs,
  },
});
