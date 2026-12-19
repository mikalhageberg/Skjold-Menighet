import AsyncStorage from "@react-native-async-storage/async-storage";

/**
 * Hvilke grupper telefonen følger — kirkekaffe, seniortreff, forsangere.
 * Varselet om at det trengs folk, og om avbud, kommer bare fra dem.
 *
 * Valget bor på telefonen, som profilen, og sendes til menigheten sammen
 * med push-tokenet hver gang appen starter. Uten varsler på er det ingen
 * telefon å knytte det til, og da blir det bare liggende her.
 *
 * null betyr at man aldri har valgt. Det er noe annet enn en tom liste:
 * den som ikke har valgt, får varsler fra alt til hun har gjort det; den
 * som har valgt bort alt, får bare det hun selv står på lista til.
 */

const NOKKEL = "skjold.grupper.v1";

export async function hentMineGrupper(): Promise<string[] | null> {
  try {
    const raa = await AsyncStorage.getItem(NOKKEL);
    if (!raa) return null;
    const liste = JSON.parse(raa) as unknown;
    return Array.isArray(liste) ? liste.filter((g): g is string => typeof g === "string") : null;
  } catch {
    return null;
  }
}

export async function lagreMineGrupper(grupper: string[]) {
  try {
    await AsyncStorage.setItem(NOKKEL, JSON.stringify([...new Set(grupper)]));
  } catch {
    // Fullt lager. Valget går tapt, og man får spørsmålet igjen neste gang.
  }
}
