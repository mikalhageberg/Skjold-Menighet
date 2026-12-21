import { Platform } from "react-native";
import Constants from "expo-constants";
import * as Device from "expo-device";
import * as Notifications from "expo-notifications";
import { farge } from "@/design/tema";
import { registrerEnhet } from "@/lib/api";
import { erAdmin, meldInnAdmintelefon } from "@/lib/admin";
import { hentMineGrupper } from "@/lib/grupper";

/**
 * Push-varsler. Appen får disse:
 *
 *  · det trengs frivillige til noe nytt
 *  · noen har meldt avbud, og det er blitt en plass ledig
 *  · påminnelse dagen før en vakt du har sagt ja til
 *  · beskjeder den ansvarlige sender fra varslingssenteret
 *  · til den ansvarlige selv, når hun er logget inn som admin: påmelding,
 *    avbud og meldinger på arrangementene sine
 *
 * De to første går til alle som følger gruppa arrangementet hører til —
 * den som kan steppe inn er som regel ikke den som alt står på lista.
 * Derfor spør vi om lov allerede i velkomsten, og ikke først ved påmelding.
 */

Notifications.setNotificationHandler({
  handleNotification: async () => ({
    shouldShowBanner: true,
    shouldShowList: true,
    shouldPlaySound: true,
    shouldSetBadge: false,
  }),
});

export async function forberedAndroidKanal() {
  if (Platform.OS !== "android") return;
  await Notifications.setNotificationChannelAsync("paaminnelser", {
    name: "Frivillige",
    description:
      "Når det trengs folk til noe nytt, når noen melder avbud, og dagen før en vakt du har sagt ja til.",
    importance: Notifications.AndroidImportance.DEFAULT,
    lightColor: farge.gran,
  });
}

/**
 * Ber om lov og henter tokenet. Returnerer null hvis brukeren sier nei,
 * eller vi kjører i simulator der push ikke finnes — begge deler er greit,
 * resten av appen virker uansett.
 *
 * `spor: false` henter bare tokenet hvis lov alt er gitt, uten å vise
 * spørsmålet. Det er varianten oppstarten bruker.
 */
export async function hentPushToken({ spor = true }: { spor?: boolean } = {}): Promise<
  string | null
> {
  if (!Device.isDevice) return null;

  try {
    await forberedAndroidKanal();

    const { status: eksisterende } = await Notifications.getPermissionsAsync();
    let status = eksisterende;
    if (status !== "granted") {
      if (!spor) return null;
      status = (await Notifications.requestPermissionsAsync()).status;
    }
    if (status !== "granted") return null;

    const prosjektId =
      Constants.expoConfig?.extra?.eas?.projectId ??
      Constants.easConfig?.projectId;

    const { data } = await Notifications.getExpoPushTokenAsync(
      prosjektId ? { projectId: prosjektId } : undefined,
    );
    return data;
  } catch (feil) {
    console.warn("Kunne ikke hente push-token", feil);
    return null;
  }
}

/**
 * Melder telefonen inn hos menigheten, med gruppene den følger. Kalles ved
 * oppstart uten å mase (`spor: false`), med spørsmålet når man er ferdig
 * med velkomsten, og når man endrer gruppene sine.
 */
export async function meldInnEnhet({ spor = false }: { spor?: boolean } = {}) {
  const token = await hentPushToken({ spor });
  if (!token) return null;
  await registrerEnhet(token, await hentMineGrupper());
  await meldInnAdmintelefon(token);
  return token;
}

/**
 * Skjermen et varsel åpner. Varslene til den ansvarlige går til admin, så
 * lenge telefonen fortsatt er logget inn der; ellers til arrangementet.
 */
export async function varselrute(
  v: { type?: unknown; slug?: unknown; arrangement?: unknown },
  fra: string,
): Promise<string | null> {
  const type = typeof v.type === "string" ? v.type : "";
  if (type.startsWith("admin-") && typeof v.arrangement === "string" && (await erAdmin()))
    return type === "admin-svar" ? `/adm/samtale/${v.arrangement}` : `/adm/${v.arrangement}`;
  if (typeof v.slug !== "string" || !v.slug) return null;
  // En beskjed fra den ansvarlige åpner beskjedene, ikke arrangementet.
  return type === "melding" ? `/beskjeder/${v.slug}` : `/arrangement/${v.slug}?fra=${fra}`;
}
