import { StyleSheet, View } from "react-native";
import { useRouter } from "expo-router";
import { klokka, ukedag, dato, type Beskjed, type Svarmelding } from "@skjold/delt";
import { Tekst } from "@/design/Grunnelementer";
import { Trykk } from "@/design/Bevegelse";
import { farge, radius, rom, skygge, TREFF } from "@/design/tema";

/**
 * Inngangen til beskjedene, på arrangementssiden.
 *
 * Selve samtalen har sin egen skjerm (app/beskjeder/[slug].tsx). Her står
 * bare den siste meldingen, og et merke når det er kommet noe nytt fra den
 * ansvarlige siden man sist så etter — hele flaten er én knapp.
 */
export function BeskjedInngang({
  slug,
  ansvarlig,
  beskjeder,
  mineSvar,
  sistLest,
}: {
  slug: string;
  ansvarlig: string | null;
  beskjeder: Beskjed[];
  mineSvar: Svarmelding[];
  /** Når beskjedene sist ble åpnet på denne telefonen. */
  sistLest: string | null;
}) {
  const router = useRouter();
  const fornavn = ansvarlig?.split(" ")[0] ?? "den ansvarlige";

  const siste = [
    ...beskjeder.map((b) => ({ egen: false, fra: b.fra, tekst: b.tittel ?? b.tekst, opprettet: b.opprettet })),
    ...mineSvar.map((s) => ({ egen: true, fra: null, tekst: s.tekst, opprettet: s.opprettet })),
  ].sort((a, b) => b.opprettet.localeCompare(a.opprettet))[0];

  const nye = beskjeder.filter((b) => !sistLest || b.opprettet > sistLest).length;

  const merkelapp =
    nye > 0 ? `${nye} ${nye === 1 ? "ny beskjed" : "nye beskjeder"}` : null;

  return (
    <Trykk
      dypde={0.98}
      onPress={() => router.push(`/beskjeder/${slug}`)}
      accessibilityRole="button"
      accessibilityLabel={`Beskjeder${merkelapp ? `, ${merkelapp}` : ""}. Åpner samtalen med ${fornavn}.`}
      style={stil.kort}
    >
      <View style={stil.topp}>
        <Tekst variant="mellom" halvfet>
          Beskjeder
        </Tekst>
        {merkelapp ? (
          <View style={stil.merke}>
            <Tekst variant="liten" halvfet farget="papir">
              {merkelapp}
            </Tekst>
          </View>
        ) : null}
      </View>

      {siste ? (
        <View style={stil.siste}>
          <Tekst variant="liten" farget="myk">
            {siste.egen ? "Du" : (siste.fra ?? "Den ansvarlige")} · {tid(siste.opprettet)}
          </Tekst>
          {/* På én linje, så to avsnitt ikke blir «Første setning …». */}
          <Tekst numberOfLines={2}>{siste.tekst.replace(/\s+/g, " ")}</Tekst>
        </View>
      ) : (
        <Tekst farget="myk">
          Ingen beskjeder ennå. Her kan du også skrive til {fornavn} — bare {fornavn} ser det.
        </Tekst>
      )}

      <View style={stil.handling}>
        <Tekst halvfet farget="messing">
          {siste ? "Åpne beskjedene" : `Skriv til ${fornavn}`}
        </Tekst>
        <Tekst halvfet farget="messing">
          ›
        </Tekst>
      </View>
    </Trykk>
  );
}

function tid(iso: string) {
  const d = new Date(iso);
  return `${ukedag(d)} ${dato(d)} kl. ${klokka(d).replace(":", ".")}`;
}

const stil = StyleSheet.create({
  kort: {
    gap: rom.m,
    padding: rom.l,
    backgroundColor: farge.papir,
    borderRadius: radius.kort,
    ...skygge.kort,
  },
  topp: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", gap: rom.s },
  merke: {
    backgroundColor: farge.messing,
    borderRadius: 12,
    paddingHorizontal: rom.s,
    paddingVertical: 2,
  },
  siste: {
    gap: 2,
    paddingHorizontal: rom.m,
    paddingVertical: rom.s,
    borderRadius: radius.liten,
    backgroundColor: farge.kalk,
  },
  handling: {
    minHeight: TREFF - rom.l,
    flexDirection: "row",
    alignItems: "center",
    gap: rom.s,
  },
});
