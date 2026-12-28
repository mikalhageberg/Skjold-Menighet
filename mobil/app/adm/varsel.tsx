import { useEffect, useState } from "react";
import { StyleSheet, View } from "react-native";
import type { Gruppe } from "@skjold/delt";
import { Avkryss, Felt, Knapp, Notis, Tekst } from "@/design/Grunnelementer";
import { Topplinje } from "@/komponenter/Tilbakeknapp";
import { TastaturRulle } from "@/design/Tastatur";
import { mykOvergang } from "@/design/Bevegelse";
import { bekreft } from "@/design/bekreft";
import { rom } from "@/design/tema";
import { hentGrupper } from "@/lib/api";
import { sendAdminVarsel } from "@/lib/admin";

const MAKS_TITTEL = 65;
const MAKS_TEKST = 240;

/**
 * Pushvarsel fra admin i appen: til alle med appen, eller til en eller
 * flere grupper. Det samme som varslingssenteret på nettsiden. Varsel til
 * de påmeldte på ett arrangement sendes som beskjed fra arrangementet.
 */
export default function AdminVarsel() {
  const [grupper, settGrupper] = useState<Gruppe[] | null>(null);
  const [mottakere, settMottakere] = useState<"alle" | "grupper">("grupper");
  const [valgt, settValgt] = useState<Set<string>>(new Set());
  const [tittel, settTittel] = useState("");
  const [tekst, settTekst] = useState("");
  const [sender, settSender] = useState(false);
  const [svar, settSvar] = useState<{ ok: boolean; melding?: string } | null>(null);

  useEffect(() => {
    hentGrupper()
      .then(settGrupper)
      .catch(() => settGrupper([]));
  }, []);

  function veksle(id: string, pa: boolean) {
    settValgt((v) => {
      const ny = new Set(v);
      if (pa) ny.add(id);
      else ny.delete(id);
      return ny;
    });
    settSvar(null);
  }

  const valgteNavn = (grupper ?? []).filter((g) => valgt.has(g.id)).map((g) => g.navn);
  const mottakertekst =
    mottakere === "alle" ? "alle med appen" : valgteNavn.join(", ") || "gruppene du velger";

  function spor() {
    if (!tittel.trim() || !tekst.trim()) {
      settSvar({ ok: false, melding: "Både overskrift og tekst må fylles ut." });
      return;
    }
    if (mottakere === "grupper" && valgt.size === 0) {
      settSvar({ ok: false, melding: "Velg minst én gruppe." });
      return;
    }
    bekreft(
      "Sende varselet?",
      `«${tittel.trim()}» går til ${mottakertekst}. Det kan ikke angres.`,
      "Send",
      send,
    );
  }

  async function send() {
    settSender(true);
    settSvar(null);
    const resultat = await sendAdminVarsel({
      tittel: tittel.trim(),
      tekst: tekst.trim(),
      mottakere,
      grupper: [...valgt],
    });
    settSender(false);
    settSvar(resultat);
    if (resultat.ok) {
      settTittel("");
      settTekst("");
    }
  }

  return (
    <View style={{ flex: 1 }}>
      <Topplinje fra="Admin" />
      <TastaturRulle contentContainerStyle={stil.innhold} keyboardShouldPersistTaps="handled">
        <Tekst variant="mega" halvfet accessibilityRole="header">
          Send varsel
        </Tekst>
        <Tekst farget="myk">
          Varselet kommer opp på telefonen som en vanlig melding. Skal det bare til dem som
          har meldt seg på noe, send en beskjed fra arrangementet i stedet.
        </Tekst>

        <View style={{ gap: rom.s }}>
          <Tekst variant="mellom" accessibilityRole="header">
            Hvem skal få det
          </Tekst>
          <Avkryss
            merket={mottakere === "grupper"}
            onEndre={() => {
              mykOvergang();
              settMottakere("grupper");
            }}
            tekst="En eller flere grupper"
            rolle="radio"
            hjelp="De som har valgt gruppa i appen."
          />
          {mottakere === "grupper" ? (
            <View style={stil.grupper}>
              {grupper === null ? (
                <Tekst variant="liten" farget="myk">
                  Henter gruppene …
                </Tekst>
              ) : grupper.length === 0 ? (
                <Tekst variant="liten" farget="myk">
                  Fant ingen grupper.
                </Tekst>
              ) : (
                grupper.map((g) => (
                  <Avkryss
                    key={g.id}
                    merket={valgt.has(g.id)}
                    onEndre={(pa) => veksle(g.id, pa)}
                    tekst={g.navn}
                  />
                ))
              )}
            </View>
          ) : null}
          <Avkryss
            merket={mottakere === "alle"}
            onEndre={() => {
              mykOvergang();
              settMottakere("alle");
            }}
            tekst="Alle med appen"
            rolle="radio"
          />
        </View>

        <Felt
          etikett="Overskrift"
          hjelp={`${tittel.length} av ${MAKS_TITTEL} tegn`}
          value={tittel}
          onChangeText={(t) => {
            settTittel(t);
            settSvar(null);
          }}
          maxLength={MAKS_TITTEL}
          placeholder="F.eks. Kirkekaffen flyttes til kjelleren"
        />
        <Felt
          etikett="Tekst"
          hjelp={`${tekst.length} av ${MAKS_TEKST} tegn`}
          value={tekst}
          onChangeText={(t) => {
            settTekst(t);
            settSvar(null);
          }}
          maxLength={MAKS_TEKST}
          multiline
          style={{ minHeight: 110, textAlignVertical: "top" }}
        />

        {svar?.melding ? (
          <Notis tone={svar.ok ? "klar" : "fare"}>
            <Tekst>{svar.melding}</Tekst>
          </Notis>
        ) : null}

        <Knapp tittel="Send varselet" onPress={spor} travel={sender} fyllBredde />
      </TastaturRulle>
    </View>
  );
}

const stil = StyleSheet.create({
  innhold: { padding: rom.l, paddingBottom: rom.xxxl, gap: rom.l },
  grupper: { paddingLeft: rom.xl, gap: rom.xs },
});
