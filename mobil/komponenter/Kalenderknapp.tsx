import { useState } from "react";
import { StyleSheet, View } from "react-native";
import LottieView from "lottie-react-native";
import type { ArrangementMedAntall } from "@skjold/delt";
import { hentMine } from "@/lib/lager";
import { leggIKalender } from "@/lib/kalender";
import { Knapp, Notis, Tekst } from "@/design/Grunnelementer";
import { rom } from "@/design/tema";

/* Felles for arrangementssiden og påmeldingsskjermen. */

export function Kalenderknapp({
  arrangement,
  ramme = true,
}: {
  arrangement: ArrangementMedAntall;
  /** Uten ramme når knappen står inne i kvitteringen, som alt har én. */
  ramme?: boolean;
}) {
  const [lagtTil, settLagtTil] = useState(false);
  const [feil, settFeil] = useState<string | null>(null);

  async function leggTil() {
    settFeil(null);
    // Bidraget hentes fra det telefonen husket ved påmeldingen, så det
    // kommer med også når man legger det i kalenderen senere.
    const mine = await hentMine();
    const min = mine.find((p) => p.slug === arrangement.slug);

    const resultat = await leggIKalender({
      ...arrangement,
      bidrag: min?.bidrag ?? null,
      oppgaver: min?.oppgaver,
    });
    if (resultat.ok) {
      settLagtTil(true);
      return;
    }
    settFeil(
      resultat.grunn === "nektet"
        ? "Appen har ikke tilgang til kalenderen. Du kan gi tilgang under Innstillinger."
        : resultat.grunn === "ingen-kalender"
          ? "Fant ingen kalender å skrive til på denne telefonen."
          : "Fikk ikke lagt det i kalenderen. Prøv igjen.",
    );
  }

  if (lagtTil) {
    const kvittering = (
      <View style={{ alignSelf: "stretch" }}>
        <Hake />
        <Tekst farget="myk" style={{ textAlign: "center" }} accessibilityLiveRegion="polite">
          Lagt til i telefonens kalender, med varsel én dag før.
        </Tekst>
      </View>
    );
    return ramme ? <Notis tone="klar">{kvittering}</Notis> : kvittering;
  }

  return (
    <View style={{ gap: rom.s, alignItems: ramme ? "flex-start" : "center" }}>
      <Knapp tittel="Legg i kalenderen" variant="stille" onPress={leggTil} />
      {feil ? (
        <Tekst variant="liten" farget="myk" accessibilityLiveRegion="polite">
          {feil}
        </Tekst>
      ) : null}
    </View>
  );
}

/**
 * Haken med konfetti, felles for påmeldingen og kalenderen.
 *
 * Animasjonen bærer ingen informasjon som ikke også står i teksten ved
 * siden av, så skjermlesere skal hoppe rett forbi den.
 */
export function Hake() {
  return (
    <View
      style={stil.hake}
      accessibilityElementsHidden
      importantForAccessibility="no-hide-descendants"
    >
      <LottieView
        source={require("@/assets/bekreftelse.json")}
        autoPlay
        loop={false}
        style={{ flex: 1 }}
      />
    </View>
  );
}

const stil = StyleSheet.create({
  // Lerretet er kvadratisk, og selve sirkelen dekker bare drøyt en tredel
  // av det — resten er plassen konfettien flyr ut i. Derfor er boksen mye
  // større enn haken ser ut til å være, og trekkes inn igjen med margin.
  hake: {
    width: 200,
    height: 200,
    alignSelf: "center",
    marginTop: -rom.l,
    marginBottom: -rom.l,
  },
});
