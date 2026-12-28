import { useRef, useState } from "react";
import { StyleSheet, TextInput, View } from "react-native";
import { useRouter } from "expo-router";
import { Felt, Knapp, Notis, Tekst } from "@/design/Grunnelementer";
import { Topplinje } from "@/komponenter/Tilbakeknapp";
import { TastaturRulle } from "@/design/Tastatur";
import { rom } from "@/design/tema";
import { loggInn } from "@/lib/admin";
import { oppdaterInnboks } from "@/lib/innboks";
import { meldInnEnhet } from "@/lib/varsler";

/**
 * Innlogging for administratorer, med det samme brukernavnet og passordet
 * som på nettsiden. Etterpå får appen en Admin-fane.
 */
export default function AdminInnlogging() {
  const router = useRouter();
  const [brukernavn, settBrukernavn] = useState("");
  const [passord, settPassord] = useState("");
  const [feil, settFeil] = useState<string | null>(null);
  const [sender, settSender] = useState(false);
  const passordfelt = useRef<TextInput>(null);

  async function send() {
    if (!brukernavn.trim() || !passord) {
      settFeil("Fyll inn brukernavn og passord.");
      return;
    }
    settSender(true);
    settFeil(null);
    const melding = await loggInn(brukernavn.trim(), passord);
    settSender(false);
    if (melding) {
      settFeil(melding);
      return;
    }
    settPassord("");
    // Så den ansvarlige får varsel om sine egne arrangementer. Spør om lov
    // hvis telefonen ikke alt har varsler på.
    meldInnEnhet({ spor: true })
      .then(oppdaterInnboks)
      .catch(() => {});
    router.replace("/admin");
  }

  return (
    <View style={{ flex: 1 }}>
      <Topplinje fra="Mine vakter" />
      <TastaturRulle contentContainerStyle={stil.innhold} keyboardShouldPersistTaps="handled">
        <View style={{ gap: rom.s }}>
          <Tekst variant="mega" halvfet accessibilityRole="header">Logg inn som admin</Tekst>
          <Tekst farget="myk">
            Bruk det samme brukernavnet og passordet som på nettsiden. Da får du en egen
            fane med alle påmeldte, og kan sende beskjeder og varsler.
          </Tekst>
        </View>

        {feil ? (
          <Notis tone="fare">
            <Tekst>{feil}</Tekst>
          </Notis>
        ) : null}

        <Felt
          etikett="Brukernavn"
          value={brukernavn}
          onChangeText={settBrukernavn}
          autoCapitalize="none"
          autoCorrect={false}
          autoComplete="username"
          textContentType="username"
          returnKeyType="next"
          onSubmitEditing={() => passordfelt.current?.focus()}
        />
        <Felt
          ref={passordfelt}
          etikett="Passord"
          value={passord}
          onChangeText={settPassord}
          secureTextEntry
          autoCapitalize="none"
          autoCorrect={false}
          autoComplete="current-password"
          textContentType="password"
          returnKeyType="go"
          onSubmitEditing={send}
        />

        <Knapp tittel="Logg inn" onPress={send} travel={sender} fyllBredde />

        <Tekst variant="liten" farget="svak">
          Er du ikke administrator, trenger du ikke dette. Alt annet i appen virker som
          før.
        </Tekst>
      </TastaturRulle>
    </View>
  );
}

const stil = StyleSheet.create({
  innhold: { padding: rom.l, paddingBottom: rom.xxxl, gap: rom.l },
});
