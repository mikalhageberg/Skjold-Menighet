import { useEffect, useState } from "react";
import { AppState } from "react-native";
import { Redirect, Stack, router } from "expo-router";
import * as Notifications from "expo-notifications";
import { StatusBar } from "expo-status-bar";
import * as SplashScreen from "expo-splash-screen";
import { useFonts } from "expo-font";
import {
  Fraunces_500Medium,
  Fraunces_600SemiBold,
} from "@expo-google-fonts/fraunces";
import {
  SchibstedGrotesk_400Regular,
  SchibstedGrotesk_500Medium,
  SchibstedGrotesk_600SemiBold,
} from "@expo-google-fonts/schibsted-grotesk";
import { Apning } from "@/komponenter/Apning";
import { farge, skrift, storrelse } from "@/design/tema";
import { meldInnEnhet } from "@/lib/varsler";
import { oppdaterInnboks } from "@/lib/innboks";
import { hentProfil } from "@/lib/profil";

SplashScreen.preventAutoHideAsync().catch(() => {});

export default function Rot() {
  // Har telefonen ingen profil, er dette første gang appen åpnes.
  const [harProfil, settHarProfil] = useState<boolean | null>(null);
  // Åpningsanimasjonen ligger oppå appen én gang per oppstart.
  const [apner, settApner] = useState(true);
  useEffect(() => {
    hentProfil().then((p) => settHarProfil(Boolean(p)));
  }, []);

  const [klar, feil] = useFonts({
    Fraunces_500Medium,
    Fraunces_600SemiBold,
    SchibstedGrotesk_400Regular,
    SchibstedGrotesk_500Medium,
    SchibstedGrotesk_600SemiBold,
  });

  // Telefonen melder seg inn ved hver oppstart, uten å spørre om noe.
  // Har man alt sagt ja til varsler, holder det tokenet ferskt; har man
  // ikke det, skjer det ingenting her.
  useEffect(() => {
    meldInnEnhet().catch(() => {});
  }, []);

  // Varslingssenteret hentes på nytt når et varsel kommer mens appen er
  // oppe, og når appen kommer fram igjen — så telleren på fanen stemmer.
  useEffect(() => {
    const oppdater = () => oppdaterInnboks().catch(() => {});
    const mottatt = Notifications.addNotificationReceivedListener(oppdater);
    const tilstand = AppState.addEventListener("change", (s) => {
      if (s === "active") oppdater();
    });
    return () => {
      mottatt.remove();
      tilstand.remove();
    };
  }, []);

  // Trykker man på et varsel, skal man havne på det arrangementet varselet
  // handlet om — ikke på forsiden, der man må lete seg fram igjen.
  useEffect(() => {
    const abonnement = Notifications.addNotificationResponseReceivedListener((svar) => {
      const data = svar.notification.request.content.data;
      const slug = data?.slug;
      if (typeof slug === "string" && slug) {
        // En beskjed fra den ansvarlige åpner beskjedene, ikke arrangementet.
        router.push(
          data?.type === "melding" ? `/beskjeder/${slug}` : `/arrangement/${slug}?fra=Varsel`,
        );
      }
    });
    return () => abonnement.remove();
  }, []);

  // Vis appen selv om skriftene ikke lastet — systemfonten er bedre enn et
  // splash-bilde som aldri går bort. Selve splash-bildet tas bort av
  // Apning, når den har tegnet den samme kirka og kan overta.
  if ((!klar && !feil) || harProfil === null) return null;

  return (
    <>
      <StatusBar style="dark" />
      <Stack
        screenOptions={{
          contentStyle: { backgroundColor: farge.kalk },
          headerStyle: { backgroundColor: farge.kalk },
          headerShadowVisible: false,
          headerTintColor: farge.gran,
          headerTitleStyle: {
            fontFamily: skrift.display,
            fontSize: storrelse.brod,
            color: farge.gran,
          },
          headerBackTitle: "Tilbake",
        }}
      >
        <Stack.Screen name="(faner)" options={{ headerShown: false }} />
        <Stack.Screen name="velkommen" options={{ headerShown: false }} />
        <Stack.Screen name="grupper" options={{ title: "Grupper" }} />
        {/* Arrangementssiden har sin egen tilbakeknapp. Systemets henter
            teksten fra forrige skjerm, og fanene har ingen header å hente
            den fra — og kommer man hit fra et varsel, er det ingen skjerm
            bak i det hele tatt. */}
        <Stack.Screen name="arrangement/[slug]" options={{ headerShown: false }} />
        <Stack.Screen name="meld-pa/[slug]" options={{ headerShown: false }} />
        <Stack.Screen name="beskjeder/[slug]" options={{ headerShown: false }} />
        {/* Admin-skjermene har også sin egen tilbakeknapp. Systemets, som
            på iOS 26 er en glassknapp, virket ikke fra admin-fanen. */}
        <Stack.Screen name="adm/logg-inn" options={{ headerShown: false }} />
        <Stack.Screen name="adm/[id]" options={{ headerShown: false }} />
        {/* Uten sveip tilbake: det ville kastet et halvferdig skjema uten å spørre. */}
        <Stack.Screen name="adm/nytt" options={{ headerShown: false, gestureEnabled: false }} />
        <Stack.Screen
          name="adm/rediger/[id]"
          options={{ headerShown: false, gestureEnabled: false }}
        />
        <Stack.Screen name="adm/varsel" options={{ headerShown: false }} />
        <Stack.Screen name="adm/samtale/[id]" options={{ headerShown: false }} />
      </Stack>
      {!harProfil && <Redirect href="/velkommen" />}
      {apner && <Apning ferdig={() => settApner(false)} />}
    </>
  );
}
