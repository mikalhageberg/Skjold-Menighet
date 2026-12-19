import { useState } from "react";
import { StyleSheet, View } from "react-native";
import {
  dato,
  klokka,
  MAKS_SVAR,
  ukedag,
  type Beskjed,
  type Svarmelding,
} from "@skjold/delt";
import { sendSvar } from "@/lib/api";
import { Felt, Knapp, Notis, Tekst } from "@/design/Grunnelementer";
import { farge, radius, rom } from "@/design/tema";

/**
 * Beskjeder fra den ansvarlige, for dem som har sagt ja.
 *
 * Dette er med vilje ingen gruppechat. Den ansvarlige skriver til alle, og
 * man kan svare den ansvarlige — men ikke de andre på lista. Det man selv
 * har skrevet står innimellom, så man ser hva man har sagt, med en
 * påminnelse om at bare den ansvarlige ser det.
 */
export function Beskjeder({
  slug,
  pameldingId,
  ansvarlig,
  beskjeder,
  mineSvar,
  kanSkrive,
  onSendt,
}: {
  slug: string;
  pameldingId: string;
  ansvarlig: string | null;
  beskjeder: Beskjed[];
  mineSvar: Svarmelding[];
  /** Av når arrangementet har vært. */
  kanSkrive: boolean;
  onSendt: (svar: Svarmelding) => void;
}) {
  const [tekst, settTekst] = useState("");
  const [sender, settSender] = useState(false);
  const [feil, settFeil] = useState<string | null>(null);
  const [sendt, settSendt] = useState(false);

  const hvem = ansvarlig ?? "den ansvarlige";
  const fornavn = ansvarlig?.split(" ")[0] ?? "den ansvarlige";

  const tidslinje = [
    ...beskjeder.map((b) => ({ type: "beskjed" as const, ...b })),
    ...mineSvar.map((s) => ({ type: "svar" as const, ...s })),
  ].sort((a, b) => a.opprettet.localeCompare(b.opprettet));

  async function send() {
    const renset = tekst.trim();
    if (!renset) {
      settFeil("Skriv noe først.");
      return;
    }
    settSender(true);
    settFeil(null);
    settSendt(false);
    try {
      const svar = await sendSvar(slug, pameldingId, renset);
      if (svar.ok) {
        onSendt(svar.svar);
        settTekst("");
        settSendt(true);
      } else {
        settFeil(svar.feil);
      }
    } catch {
      settFeil("Fikk ikke sendt. Prøv igjen om litt.");
    } finally {
      settSender(false);
    }
  }

  return (
    <View style={{ gap: rom.m }}>
      <Tekst variant="mellom" halvfet>
        Beskjeder
      </Tekst>

      {tidslinje.length === 0 ? (
        <Tekst farget="myk">
          Ingen beskjeder ennå. Skriver {hvem} noe til alle som har meldt seg, står det her, og
          du får et varsel.
        </Tekst>
      ) : (
        <View style={{ gap: rom.m }}>
          {tidslinje.map((h) =>
            h.type === "beskjed" ? (
              <View key={`b-${h.id}`} style={stil.beskjed}>
                <Tekst variant="liten" farget="myk">
                  {h.fra ? `Fra ${h.fra}` : "Fra den ansvarlige"} · {tid(h.opprettet)}
                </Tekst>
                {h.tittel ? <Tekst halvfet>{h.tittel}</Tekst> : null}
                {h.tekst.split(/\n{2,}/).map((avsnitt, i) => (
                  <Tekst key={i}>{avsnitt}</Tekst>
                ))}
              </View>
            ) : (
              <View key={`s-${h.id}`} style={stil.svar}>
                <Tekst variant="liten" farget="myk">
                  Du skrev · {tid(h.opprettet)}
                </Tekst>
                <Tekst>{h.tekst}</Tekst>
                <Tekst variant="liten" farget="myk">
                  Bare {fornavn} ser dette.
                </Tekst>
              </View>
            ),
          )}
        </View>
      )}

      {kanSkrive ? (
        <View style={{ gap: rom.m, marginTop: rom.s }}>
          <Felt
            etikett={`Skriv til ${fornavn}`}
            hjelp={`Bare ${fornavn} ser det du skriver, ikke de andre på lista.`}
            value={tekst}
            onChangeText={(t) => {
              settTekst(t);
              if (sendt) settSendt(false);
            }}
            multiline
            maxLength={MAKS_SVAR}
            style={stil.tekstfelt}
            feil={feil ?? undefined}
          />
          <Knapp
            tittel={`Send til ${fornavn}`}
            onPress={send}
            travel={sender}
            deaktivert={!tekst.trim()}
          />
          {sendt ? (
            <Notis tone="klar">
              <Tekst>Sendt til {fornavn}.</Tekst>
            </Notis>
          ) : null}
        </View>
      ) : null}
    </View>
  );
}

function tid(iso: string) {
  const d = new Date(iso);
  return `${ukedag(d)} ${dato(d)} kl. ${klokka(d).replace(":", ".")}`;
}

const stil = StyleSheet.create({
  beskjed: {
    gap: rom.xs,
    padding: rom.l,
    backgroundColor: farge.papir,
    borderWidth: 1,
    borderColor: farge.strek,
    borderLeftWidth: 3,
    borderLeftColor: farge.gran,
    borderRadius: radius.kort,
  },
  // Ens egne står innrykket og i messing, som i admin: de er til den
  // ansvarlige, ikke til alle.
  svar: {
    gap: rom.xs,
    marginLeft: rom.xl,
    paddingLeft: rom.m,
    paddingVertical: rom.xs,
    borderLeftWidth: 2,
    borderLeftColor: farge.messing,
  },
  tekstfelt: { minHeight: 110, textAlignVertical: "top", paddingTop: rom.m },
});
