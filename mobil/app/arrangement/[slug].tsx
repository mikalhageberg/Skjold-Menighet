import { useCallback, useRef, useState } from "react";
import { Animated, Image, Linking, StyleSheet, View } from "react-native";
import { StatusBar } from "expo-status-bar";
import { useFocusEffect, useLocalSearchParams, useRouter } from "expo-router";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import {
  dato,
  frivilligtekst,
  klokka,
  nartid,
  pameldingsstatus,
  sesongFor,
  tidsrom,
  ukedag,
  type ArrangementMedAntall,
  type Beskjed,
  type Frivillig,
  type OppgaveValg,
  type Svarmelding,
} from "@skjold/delt";
import { API_BASE, hentArrangement, kjentArrangement } from "@/lib/api";
import { minPameldingId, sistLest } from "@/lib/lager";
import { Tilbakeknapp } from "@/komponenter/Tilbakeknapp";
import { Glassflate, Ruter } from "@/komponenter/Glass";
import { Kalenderknapp } from "@/komponenter/Kalenderknapp";
import { BeskjedInngang } from "@/komponenter/Beskjeder";
import { Inn, mykOvergang, Skimmer, Trykk } from "@/design/Bevegelse";
import { Bunnlinje } from "@/design/Bunnlinje";
import { Knapp, Notis, Tekst } from "@/design/Grunnelementer";
import { useTekstskala } from "@/design/tekstskala";
import { farge, glassFor, MAKS_TITTELSKALA, radius, rom, skygge, TREFF } from "@/design/tema";

/**
 * Ett arrangement. Toppen er farget glass i kirkeårets farge. Kom man hit fra
 * et kort, vises det kortet alt visste med én gang, og resten glir inn når
 * det er hentet. «Meld meg på» står fast nederst hele tiden.
 */
export default function Arrangementsside() {
  const { slug, fra } = useLocalSearchParams<{ slug: string; fra?: string }>();
  // Uten systemets header må vi selv holde innholdet klar av statuslinja.
  const insets = useSafeAreaInsets();
  const [arrangement, settArrangement] = useState<ArrangementMedAntall | null>(() =>
    kjentArrangement(slug),
  );
  // Om det ferske er hentet. Til da vet vi ikke om man alt står på lista.
  const [lastet, settLastet] = useState(false);
  const harLastet = useRef(false);
  const y = useRef(new Animated.Value(0)).current;
  // Hvit klokke bare mens glasset er framme. Skjermen ligger der fortsatt
  // når påmeldingen legger seg oppå, og den er lys.
  const [framme, settFramme] = useState(true);
  const [hodehoyde, settHodehoyde] = useState(130);
  const [frivillige, settFrivillige] = useState<Frivillig[]>([]);
  const [oppgaver, settOppgaver] = useState<OppgaveValg[]>([]);
  const [lastefeil, settLastefeil] = useState<string | null>(null);
  const [minId, settMinId] = useState<string | null>(null);
  const [ansvarligTelefon, settAnsvarligTelefon] = useState<string | null>(null);
  const [beskjeder, settBeskjeder] = useState<Beskjed[]>([]);
  const [mineSvar, settMineSvar] = useState<Svarmelding[]>([]);
  const [lest, settLest] = useState<string | null>(null);
  const router = useRouter();

  const last = useCallback(async () => {
    try {
      // Egen påmeldings-id først: den avgjør om serveren sender med
      // telefonnumrene til de andre på lista.
      const minId = await minPameldingId(slug);
      const svar = await hentArrangement(slug, minId);
      const lestSist = await sistLest(slug);
      // Bare første gang: det som kommer til, skyver resten mykt nedover.
      if (!harLastet.current) mykOvergang();
      harLastet.current = true;
      settLastet(true);
      settArrangement(svar.arrangement);
      settFrivillige(svar.frivillige);
      settOppgaver(svar.oppgaver);
      settMinId(minId);
      settAnsvarligTelefon(svar.ansvarligTelefon);
      settBeskjeder(svar.beskjeder);
      settMineSvar(svar.mineSvar);
      settLest(lestSist);
      settLastefeil(null);
    } catch (f) {
      settLastefeil(f instanceof Error ? f.message : "Noe gikk galt.");
    }
  }, [slug]);

  // Hentes på nytt hver gang skjermen kommer fram igjen, så lista og
  // «du har sagt ja» er riktige når man kommer tilbake fra påmeldingen.
  useFocusEffect(
    useCallback(() => {
      settFramme(true);
      last();
      return () => settFramme(false);
    }, [last]),
  );

  const sesong = sesongFor(arrangement ? new Date(arrangement.starter) : new Date());
  const glass = glassFor(sesong.farge);

  // Hvor langt man har rullet når tittelen er borte. Følger høyden på glasset,
  // som vokser med lange titler og stor tekst.
  const borte = [hodehoyde - 66, hodehoyde - 26];

  // Linja står fast. Når tittelen ruller bort, tar den plassen til teksten
  // ved siden av pila — så man alltid ser hva man leser om.
  const topplinje = (
    <View style={[stil.topplinje, { paddingTop: insets.top, backgroundColor: glass.dyp }]}>
      <Tilbakeknapp
        fra={fra}
        paGlass
        toning={{
          opacity: y.interpolate({
            inputRange: [borte[0] - 30, borte[0]],
            outputRange: [1, 0],
            extrapolate: "clamp",
          }),
        }}
      />
      {arrangement ? (
        <Animated.View
          pointerEvents="none"
          accessibilityElementsHidden
          importantForAccessibility="no-hide-descendants"
          style={[
            stil.linjetittel,
            {
              opacity: y.interpolate({
                inputRange: borte,
                outputRange: [0, 1],
                extrapolate: "clamp",
              }),
              transform: [
                {
                  translateY: y.interpolate({
                    inputRange: borte,
                    outputRange: [10, 0],
                    extrapolate: "clamp",
                  }),
                },
              ],
            },
          ]}
        >
          <Tekst variant="mellom" farget="papir" numberOfLines={1}>
            {arrangement.tittel}
          </Tekst>
        </Animated.View>
      ) : null}
    </View>
  );

  const hentefeil = lastefeil ? (
    <Notis tone="fare">
      <Tekst halvfet>Fikk ikke hentet arrangementet</Tekst>
      <Tekst variant="liten" farget="myk">
        {lastefeil}
      </Tekst>
      <View style={{ marginTop: rom.s }}>
        <Knapp tittel="Prøv igjen" variant="stille" onPress={last} />
      </View>
    </Notis>
  ) : null;

  if (!arrangement) {
    return (
      <View style={stil.side}>
        {framme ? <StatusBar style="light" /> : null}
        {topplinje}
        {hentefeil ? (
          <View style={stil.midt}>{hentefeil}</View>
        ) : (
          <View accessible accessibilityLabel="Henter arrangementet">
            <Glassflate sesongfarge={sesong.farge} style={{ height: 150 }} />
            <View style={[stil.kropp, { gap: rom.l }]}>
              <Skimmer style={{ height: 150, borderRadius: radius.kort }} />
              <Skimmer style={{ height: 90, borderRadius: radius.kort }} />
            </View>
          </View>
        )}
      </View>
    );
  }

  const start = new Date(arrangement.starter);
  const status = pameldingsstatus(arrangement);
  const kanMelde = lastet && !minId && status.apen;

  return (
    <View style={stil.side}>
      {framme ? <StatusBar style="light" /> : null}
      {/* Glasset fortsetter bak, så det ikke blir en lys stripe når man drar
          siden nedover. */}
      <View style={[stil.bak, { backgroundColor: glass.dyp }]} />
      {topplinje}
      <Animated.ScrollView
        scrollEventThrottle={16}
        onScroll={Animated.event([{ nativeEvent: { contentOffset: { y } } }], {
          useNativeDriver: true,
        })}
      >
        <View onLayout={(e) => settHodehoyde(e.nativeEvent.layout.height)}>
        <Glassflate sesongfarge={sesong.farge} style={stil.hode}>
          <Tekst farget="papir" maxFontSizeMultiplier={MAKS_TITTELSKALA}>
            {ukedag(start).replace(/^./, (b) => b.toUpperCase())} {dato(start)} · {nartid(start)}
          </Tekst>
          <Tekst variant="mega" halvfet farget="papir" accessibilityRole="header">
            {arrangement.tittel}
          </Tekst>
        </Glassflate>
        </View>

        <View style={stil.kropp}>
          {hentefeil}

          {/* Det viktigste står først: om man er med, eller hvorfor man ikke
              kan bli det. Er det åpent, står knappen nederst på skjermen. */}
          {minId ? (
            <AlleredeMed />
          ) : lastet && !status.apen ? (
            <Stengt grunn={status.grunn} />
          ) : null}

          {/* Beskjedene står rett under «du har sagt ja»: det er det den
              påmeldte kommer hit for etter at et varsel er sveipet bort. */}
          {minId ? (
            <BeskjedInngang
              slug={arrangement.slug}
              ansvarlig={arrangement.ansvarlig_navn}
              beskjeder={beskjeder}
              mineSvar={mineSvar}
              sistLest={lest}
            />
          ) : null}

          {arrangement.bilde_generert ? (
            <Inn>
              <Image
                source={{
                  uri: `${API_BASE}/api/offentlig/bilde/${arrangement.id}?v=${encodeURIComponent(arrangement.bilde_generert)}`,
                }}
                style={stil.bilde}
                accessibilityIgnoresInvertColors
              />
            </Inn>
          ) : null}

          <Inn nr={1} style={stil.panel}>
            <Fakta navn="Tid">
              {tidsrom(start, arrangement.slutter ? new Date(arrangement.slutter) : null)}
            </Fakta>
            <Fakta navn="Sted">{arrangement.sted}</Fakta>
            {arrangement.pamelding_stenger ? (
              <Fakta navn="Frist">
                {ukedag(new Date(arrangement.pamelding_stenger))}{" "}
                {dato(new Date(arrangement.pamelding_stenger))} kl.{" "}
                {klokka(new Date(arrangement.pamelding_stenger)).replace(":", ".")}
              </Fakta>
            ) : null}
            {arrangement.ansvarlig_navn ? (
              <Fakta navn="Ansvarlig">{arrangement.ansvarlig_navn}</Fakta>
            ) : null}
            {ansvarligTelefon ? (
              <Fakta navn="Telefon">
                <Tekst
                  farget="messing"
                  halvfet
                  style={stil.nummertekst}
                  accessibilityRole="link"
                  accessibilityLabel={`Ring den ansvarlige på ${ansvarligTelefon}`}
                  onPress={() => Linking.openURL(`tel:${ansvarligTelefon.replace(/\s/g, "")}`)}
                >
                  {pentNummer(ansvarligTelefon)}
                </Tekst>
              </Fakta>
            ) : null}
            {arrangement.gruppe_navn ? (
              <Fakta navn={arrangement.gruppe_ider.length > 1 ? "Grupper" : "Gruppe"}>
                {arrangement.gruppe_navn}
              </Fakta>
            ) : null}
            <Fakta navn="Kirkeåret" rute={glass.dyp} siste>
              {sesong.navn}
            </Fakta>
          </Inn>

          {arrangement.ingress || arrangement.beskrivelse ? (
            <Inn nr={2} style={{ gap: rom.m }}>
              {arrangement.ingress ? (
                <Tekst variant="mellom" style={{ lineHeight: 29 }}>
                  {arrangement.ingress}
                </Tekst>
              ) : null}
              {arrangement.beskrivelse
                ? arrangement.beskrivelse
                    .split(/\n{2,}/)
                    .map((avsnitt, i) => <Tekst key={i}>{avsnitt}</Tekst>)
                : null}
            </Inn>
          ) : null}

          <Inn nr={3} style={{ gap: rom.m }}>
            <Tekst variant="mellom" halvfet accessibilityRole="header">
              Hvem har meldt seg
            </Tekst>
            <Ruter arrangement={arrangement} sesongfarge={sesong.farge} stor forsinkelse={450} />
            <Tekst farget="myk">{frivilligtekst(arrangement)}</Tekst>
            {lastet ? (
              <Frivilligliste
                frivillige={frivillige}
                apen={status.apen}
                sesongfarge={sesong.farge}
              />
            ) : lastefeil ? null : (
              <Skimmer style={{ height: 70, borderRadius: radius.kort }} />
            )}
          </Inn>

          <Kalenderknapp arrangement={arrangement} />
        </View>
      </Animated.ScrollView>

      {kanMelde ? (
        <Bunnlinje>
          <Knapp
            tittel="Meld meg på"
            onPress={() => router.push(`/meld-pa/${arrangement.slug}`)}
            fyllBredde
          />
        </Bunnlinje>
      ) : null}
    </View>
  );
}

/* ── Fakta ───────────────────────────────────────────────────────────── */

function Fakta({
  navn,
  children,
  rute,
  siste,
}: {
  navn: string;
  children: React.ReactNode;
  /** Fargen på en liten glassrute foran teksten. */
  rute?: string;
  siste?: boolean;
}) {
  // Med stor tekst får verdien hele bredden, under navnet sitt.
  const { stor } = useTekstskala();
  return (
    <View style={[stil.faktarad, stor && stil.faktaradStor, !siste && stil.faktaskille]}>
      <Tekst farget="myk" style={stor ? null : stil.faktanavn}>
        {navn}
      </Tekst>
      <View style={[stil.faktaverdi, stor && { flex: 0 }]}>
        {rute ? <View style={[stil.faktarute, { backgroundColor: rute }]} /> : null}
        <Tekst halvfet style={{ flex: 1 }}>
          {children}
        </Tekst>
      </View>
    </View>
  );
}

/* ── Hvem har meldt seg ──────────────────────────────────────────────── */

/**
 * Lista over dem som alt har sagt ja. Den står åpent for alle, hele tiden:
 * det er lettere å melde seg når man ser at naboen har gjort det, og man
 * slipper å bli tre om det samme når det står hva hver enkelt tar.
 *
 * Nummeret er ett trykk unna en telefonsamtale. Skal to dele en vakt,
 * skal de kunne avtale seg imellom uten å gå veien om den ansvarlige.
 */
function Frivilligliste({
  frivillige,
  apen,
  sesongfarge,
}: {
  frivillige: Frivillig[];
  apen: boolean;
  sesongfarge: string;
}) {
  const glass = glassFor(sesongfarge);
  if (frivillige.length === 0)
    return apen ? <Tekst>Du kan bli den første.</Tekst> : null;

  return (
    <View style={stil.panel}>
      {frivillige.map((f, i) => (
        <Inn
          key={i}
          nr={i}
          style={[stil.frivillig, i < frivillige.length - 1 && stil.faktaskille]}
        >
          <View
            style={[stil.forbokstav, { backgroundColor: glass.svak }]}
            accessibilityElementsHidden
            importantForAccessibility="no-hide-descendants"
          >
            <Tekst halvfet allowFontScaling={false} style={{ color: glass.dyp }}>
              {f.navn.trim().charAt(0).toUpperCase()}
            </Tekst>
          </View>
          <View style={{ flex: 1, gap: 2 }}>
            <Tekst halvfet>{f.navn}</Tekst>
            {f.oppgaver.length > 0 ? (
              <Tekst variant="liten" farget="myk">
                {f.oppgaver.join(", ")}
              </Tekst>
            ) : null}
            {f.bidrag ? (
              <Tekst variant="liten" farget="myk">
                {f.bidrag}
              </Tekst>
            ) : null}
            {f.telefon ? (
              <Trykk
                onPress={() => Linking.openURL(`tel:${f.telefon!.replace(/\s/g, "")}`)}
                accessibilityRole="link"
                accessibilityLabel={`Ring ${f.navn} på ${f.telefon}`}
                style={stil.nummer}
              >
                {/* «Tlf.» foran, og understrek: et nummer alene så ut som
                    en hvilken som helst linje tekst, og det var ikke
                    opplagt at det gikk an å trykke på det. */}
                <Tekst farget="messing" halvfet style={stil.nummertekst}>
                  Tlf. {pentNummer(f.telefon)}
                </Tekst>
              </Trykk>
            ) : null}
          </View>
        </Inn>
      ))}
    </View>
  );
}

/** 91780801 → 917 80 801, slik norske nummer skrives. Andre lar vi være. */
function pentNummer(telefon: string) {
  const siffer = telefon.replace(/\s/g, "");
  const m = /^(\+47)?(\d{3})(\d{2})(\d{3})$/.exec(siffer);
  return m ? `${m[1] ? "+47 " : ""}${m[2]} ${m[3]} ${m[4]}` : telefon;
}

/* ── Står allerede på lista ──────────────────────────────────────────── */

function AlleredeMed() {
  const router = useRouter();

  return (
    <Notis tone="klar">
      <Tekst variant="mellom" halvfet>
        Du har sagt ja til dette
      </Tekst>
      <Tekst farget="myk">
        Blir du forhindret, melder du avbud under Mine vakter. Da får de andre med appen
        beskjed om at det trengs en avløser — du slipper å ringe rundt selv.
      </Tekst>
      <View style={{ marginTop: rom.s, alignItems: "flex-start", gap: rom.m }}>
        <Knapp
          tittel="Gå til Mine vakter"
          variant="stille"
          onPress={() => router.navigate("/mine")}
        />
      </View>
    </Notis>
  );
}

/* ── Stengt ──────────────────────────────────────────────────────────── */

function Stengt({ grunn }: { grunn: "stengt" | "nok" | "over" }) {
  const tekst = {
    nok: {
      tittel: "Vi har folk nok",
      brod: "Alle plassene er tatt. Sjekk gjerne igjen senere — det hender noen melder avbud, og da får du beskjed.",
    },
    stengt: {
      tittel: "Fristen har gått ut",
      brod: "Vil du hjelpe likevel, ta kontakt med den ansvarlige.",
    },
    over: {
      tittel: "Dette har vært",
      brod: "Se hva som trenger folk framover under Vi trenger deg.",
    },
  }[grunn];

  return (
    <Notis>
      <Tekst variant="mellom" halvfet>
        {tekst.tittel}
      </Tekst>
      <Tekst farget="myk">{tekst.brod}</Tekst>
    </Notis>
  );
}

const stil = StyleSheet.create({
  side: { flex: 1, backgroundColor: farge.kalk },
  bak: { position: "absolute", top: 0, left: 0, right: 0, height: "50%" },
  // Står fast øverst — en tilbakeknapp som ruller bort er ubrukelig akkurat
  // når man leter etter den.
  topplinje: { paddingHorizontal: rom.m, paddingBottom: rom.xs, zIndex: 1 },
  linjetittel: {
    position: "absolute",
    left: rom.m + 50,
    right: rom.l,
    bottom: rom.xs,
    height: TREFF,
    justifyContent: "center",
  },
  midt: { flex: 1, justifyContent: "center", padding: rom.l },
  hode: {
    paddingHorizontal: rom.l,
    paddingTop: rom.m,
    paddingBottom: rom.xl + 22,
    gap: rom.xs,
  },
  // Innholdet ligger som et ark oppå glasset.
  kropp: {
    marginTop: -22,
    padding: rom.l,
    paddingTop: rom.xl,
    paddingBottom: rom.xxxl,
    gap: rom.xl,
    borderTopLeftRadius: 22,
    borderTopRightRadius: 22,
    backgroundColor: farge.kalk,
  },
  bilde: {
    width: "100%",
    aspectRatio: 16 / 9,
    borderRadius: radius.kort,
    backgroundColor: farge.kalkDyp,
  },
  panel: {
    paddingHorizontal: rom.l,
    borderRadius: radius.kort,
    backgroundColor: farge.papir,
    ...skygge.kort,
  },
  faktarad: { flexDirection: "row", gap: rom.m, paddingVertical: rom.m },
  faktaradStor: { flexDirection: "column", gap: 2 },
  faktaskille: { borderBottomWidth: 1, borderBottomColor: farge.strekSvak },
  faktanavn: { width: 92 },
  faktaverdi: { flex: 1, flexDirection: "row", alignItems: "center", gap: rom.s },
  faktarute: { width: 18, height: 13, borderRadius: radius.rute },
  nummer: { alignSelf: "flex-start", minHeight: TREFF, justifyContent: "center" },
  nummertekst: { textDecorationLine: "underline" },
  frivillig: { flexDirection: "row", gap: rom.m, paddingVertical: rom.m, alignItems: "center" },
  forbokstav: {
    width: 40,
    height: 40,
    borderRadius: radius.liten,
    alignItems: "center",
    justifyContent: "center",
  },
});
