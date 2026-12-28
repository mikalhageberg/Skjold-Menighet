import { useEffect, useState } from "react";
import { StyleSheet, View } from "react-native";
import { Stack, useLocalSearchParams, useRouter } from "expo-router";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { Inn } from "@/design/Bevegelse";
import { Felt, Knapp, Tekst } from "@/design/Grunnelementer";
import { Kirkeglass } from "@/komponenter/Glass";
import { TastaturRulle } from "@/design/Tastatur";
import { farge, rom } from "@/design/tema";
import { hentProfil, lagreProfil } from "@/lib/profil";
import { Topplinje } from "@/komponenter/Tilbakeknapp";
import { Personvernlenke } from "@/komponenter/Personvernlenke";

/**
 * Det første man møter. Ett spørsmål — hva heter du — og så er man i gang.
 *
 * Ingen konto, ingen kode, ingen passord. Hensikten er ikke å vite hvem folk
 * er, men å slippe å spørre om det samme hver eneste gang de sier ja til en
 * oppgave. Telefon og e-post er frivillig her; vi maser bare hvis en oppgave
 * faktisk trenger det.
 *
 * Etter navnet kommer gruppene (grupper.tsx), og der, til slutt, spør vi om
 * lov til å sende varsler. Det er det eneste stedet det gir mening: det
 * viktigste varselet — «kan noen steppe inn?» — går jo til dem som ennå
 * ikke har sagt ja til noe.
 */
export default function Velkommen() {
  const router = useRouter();
  const { rediger } = useLocalSearchParams<{ rediger?: string }>();
  const redigerer = rediger === "1";
  const insets = useSafeAreaInsets();

  const [navn, settNavn] = useState("");
  const [telefon, settTelefon] = useState("");
  const [epost, settEpost] = useState("");
  const [feil, settFeil] = useState<string | null>(null);
  const [lagrer, settLagrer] = useState(false);

  useEffect(() => {
    hentProfil().then((p) => {
      if (!p) return;
      settNavn(p.navn);
      settTelefon(p.telefon);
      settEpost(p.epost);
    });
  }, []);

  async function lagre() {
    if (!navn.trim()) {
      settFeil("Skriv inn navnet ditt, så er vi i gang.");
      return;
    }
    settLagrer(true);
    await lagreProfil({ navn, telefon, epost });
    settLagrer(false);
    // Første gang går vi videre til gruppene, og spør om varsler der. Den
    // som bare retter navnet sitt, skal rett tilbake dit hun kom fra.
    if (redigerer && router.canGoBack()) router.back();
    else if (redigerer) router.replace("/");
    else router.replace("/grupper?forste=1");
  }

  return (
    <>
      <Stack.Screen
        options={{
          title: redigerer ? "Om deg" : "",
          headerShown: false,
          gestureEnabled: redigerer,
        }}
      />
      {redigerer && <Topplinje />}
      <TastaturRulle
        style={{ backgroundColor: farge.kalk }}
        contentContainerStyle={[
          stil.innhold,
          { paddingTop: redigerer ? rom.m : insets.top + rom.xl },
        ]}
      >
        {redigerer ? (
          <Tekst variant="mega" halvfet accessibilityRole="header">
            Om deg
          </Tekst>
        ) : (
          <Inn style={stil.hode}>
            <View style={{ marginBottom: rom.m }}>
              <Kirkeglass />
            </View>
            <Tekst variant="liten" farget="myk">
              Velkommen · steg 1 av 2
            </Tekst>
            <Tekst variant="mega" halvfet accessibilityRole="header">
              Skjold menighet
            </Tekst>
            <Tekst farget="myk">
              Her ser du hva menigheten trenger hjelp til, og sier ja til det som passer
              for deg. Skriv navnet ditt én gang, så slipper du å fylle ut det samme hver
              gang.
            </Tekst>
          </Inn>
        )}

        <Inn nr={2} style={{ gap: rom.l }}>
          <Felt
            etikett="Hva heter du?"
            value={navn}
            onChangeText={(t) => {
              settNavn(t);
              settFeil(null);
            }}
            placeholder="Fornavn og etternavn"
            autoComplete="name"
            textContentType="name"
            autoFocus={!redigerer}
            feil={feil ?? undefined}
          />

          <Felt
            etikett="Telefon (valgfritt)"
            hjelp="Noen oppgaver trenger et nummer den ansvarlige kan ringe. Da er det allerede utfylt."
            value={telefon}
            onChangeText={settTelefon}
            placeholder="900 00 000"
            keyboardType="phone-pad"
            autoComplete="tel"
            textContentType="telephoneNumber"
          />

          <Felt
            etikett="E-post (valgfritt)"
            hjelp="Brukes bare hvis den ansvarlige må sende ut noe i forkant."
            value={epost}
            onChangeText={settEpost}
            placeholder="navn@eksempel.no"
            keyboardType="email-address"
            autoCapitalize="none"
            autoComplete="email"
            textContentType="emailAddress"
          />
        </Inn>

        <Inn nr={4} style={{ gap: rom.m, alignItems: "stretch" }}>
          <Knapp
            tittel={redigerer ? "Lagre" : "Neste"}
            onPress={lagre}
            travel={lagrer}
            fyllBredde
          />
          {!redigerer && (
            <Tekst variant="liten" farget="svak">
              Alt du skriver her blir liggende på telefonen din. Vi sender ingenting til
              menigheten før du sier ja til noe. Etterpå velger du hva du vil hjelpe til
              med.
            </Tekst>
          )}

          <Personvernlenke />
        </Inn>
      </TastaturRulle>
    </>
  );
}

const stil = StyleSheet.create({
  innhold: {
    padding: rom.xl,
    paddingTop: rom.xl,
    paddingBottom: rom.xxxl * 2,
    gap: rom.xxl,
  },
  hode: { gap: rom.s },
});
