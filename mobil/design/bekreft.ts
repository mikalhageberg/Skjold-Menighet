import { Alert, Platform } from "react-native";

/**
 * Spør før noe som ikke kan angres. På telefonen er det systemets dialog.
 * I nettleseren under utvikling gjør Alert ingenting med knappene, så der
 * brukes nettleserens egen.
 */
export function bekreft(
  tittel: string,
  tekst: string,
  ja: string,
  vedJa: () => void,
  farlig = false,
) {
  if (Platform.OS === "web") {
    if (window.confirm(`${tittel}\n\n${tekst}`)) vedJa();
    return;
  }
  Alert.alert(tittel, tekst, [
    { text: "Avbryt", style: "cancel" },
    { text: ja, style: farlig ? "destructive" : "default", onPress: vedJa },
  ]);
}
