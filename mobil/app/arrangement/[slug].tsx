import { useCallback, useEffect, useRef, useState } from "react";
import {
  ActivityIndicator,
  Animated,
  Image,
  Linking,
  Pressable,
  StyleSheet,
  View,
} from "react-native";
import { useFocusEffect, useLocalSearchParams, useRouter } from "expo-router";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import LottieView from "lottie-react-native";
import {
  dag,
  dato,
  frivilligtekst,
  klokka,
  maned,
  nartid,
  pameldingsstatus,
  sesongFor,
  tidsrom,
  ukedag,
  type ArrangementMedAntall,
  type Frivillig,
  type OppgaveValg,
} from "@skjold/delt";
import { API_BASE, hentArrangement, meldPa } from "@/lib/api";
import { husk, erPameldt, hentMine, minPameldingId } from "@/lib/lager";
import { hentProfil, lagreProfil } from "@/lib/profil";
import { hentPushToken } from "@/lib/varsler";
import { leggIKalender } from "@/lib/kalender";
import { Tilbakeknapp } from "@/komponenter/Tilbakeknapp";
import { TastaturRulle } from "@/design/Tastatur";
import { Avkryss, Felt, Knapp, Notis, Tekst } from "@/design/Grunnelementer";
import { farge, radius, rom, TREFF } from "@/design/tema";

export default function Arrangementsside() {
  const { slug, fra } = useLocalSearchParams<{ slug: string; fra?: string }>();
  // Uten systemets header må vi selv holde innholdet klar av statuslinja.
  const insets = useSafeAreaInsets();
  const [arrangement, settArrangement] = useState<ArrangementMedAntall | null>(null);
  const [frivillige, settFrivillige] = useState<Frivillig[]>([]);
  const [oppgaver, settOppgaver] = useState<OppgaveValg[]>([]);
  const [lastefeil, settLastefeil] = useState<string | null>(null);
  const [alleredePameldt, settAlleredePameldt] = useState(false);
  // Kvitteringen bor her, ikke i skjemaet. Så snart påmeldingen er lagret
  // vet vi jo at man står på lista, og hadde skjemaet eid kvitteringen,
  // ville den blitt byttet ut med «du har sagt ja» i samme øyeblikk — før
  // noen rakk å se den.
  const [kvittert, settKvittert] = useState<{ varsler: boolean; oppgaver: string[] } | null>(
    null,
  );

  const last = useCallback(async () => {
    try {
      // Egen påmeldings-id først: den avgjør om serveren sender med
      // telefonnumrene til de andre på lista.
      const minId = await minPameldingId(slug);
      const svar = await hentArrangement(slug, minId);
      const pameldt = Boolean(minId);
      settArrangement(svar.arrangement);
      settFrivillige(svar.frivillige);
      settOppgaver(svar.oppgaver);
      settAlleredePameldt(pameldt);
      settLastefeil(null);
    } catch (f) {
      settLastefeil(f instanceof Error ? f.message : "Noe gikk galt.");
    }
  }, [slug]);

  useEffect(() => {
    last();
  }, [last]);

  const topplinje = (
    <View style={[stil.topplinje, { paddingTop: insets.top }]}>
      <Tilbakeknapp fra={fra} />
    </View>
  );

  if (lastefeil) {
    return (
      <View style={{ flex: 1 }}>
        {topplinje}
        <View style={stil.midt}>
          <Notis tone="fare">
            <Tekst halvfet>Fikk ikke hentet arrangementet</Tekst>
            <Tekst variant="liten" farget="myk">
              {lastefeil}
            </Tekst>
            <View style={{ marginTop: rom.s }}>
              <Knapp tittel="Prøv igjen" variant="stille" onPress={last} />
            </View>
          </Notis>
        </View>
      </View>
    );
  }

  if (!arrangement) {
    return (
      <View style={{ flex: 1 }}>
        {topplinje}
        <View style={stil.midt}>
          <ActivityIndicator color={farge.granMyk} />
        </View>
      </View>
    );
  }

  const start = new Date(arrangement.starter);
  const sesong = sesongFor(start);
  const status = pameldingsstatus(arrangement);

  return (
    <>
      {topplinje}
      <TastaturRulle contentContainerStyle={stil.innhold}>
        {arrangement.bilde_generert ? (
          <Image
            source={{
              uri: `${API_BASE}/api/offentlig/bilde/${arrangement.id}?v=${encodeURIComponent(arrangement.bilde_generert)}`,
            }}
            style={stil.bilde}
            accessibilityIgnoresInvertColors
          />
        ) : null}

        <View style={stil.hode}>
          <View style={[stil.hodekant, { backgroundColor: sesong.farge }]} />
          <View style={{ flex: 1, gap: rom.s }}>
            <Tekst variant="etikett" farget="myk">
              {ukedag(start)} {dato(start)} · {nartid(start)}
            </Tekst>
            <Tekst variant="stor" halvfet>
              {arrangement.tittel}
            </Tekst>
            {arrangement.ingress ? <Tekst farget="myk">{arrangement.ingress}</Tekst> : null}
          </View>
        </View>

        <View style={stil.fakta}>
          <Fakta navn="Når">
            {ukedag(start)} {dag(start)}. {maned(start).split(" ")[0]},{" "}
            {tidsrom(start, arrangement.slutter ? new Date(arrangement.slutter) : null)}
          </Fakta>
          <Fakta navn="Hvor">{arrangement.sted}</Fakta>
          {arrangement.pamelding_stenger ? (
            <Fakta navn="Frist">
              {ukedag(new Date(arrangement.pamelding_stenger))}{" "}
              {dato(new Date(arrangement.pamelding_stenger))} kl.{" "}
              {klokka(new Date(arrangement.pamelding_stenger)).replace(":", ".")}
            </Fakta>
          ) : null}
          {arrangement.gruppe_navn ? (
            <Fakta navn="Gruppe">{arrangement.gruppe_navn}</Fakta>
          ) : null}
          <Fakta navn="Frivillige">{frivilligtekst(arrangement)}</Fakta>
          {arrangement.ansvarlig_navn ? (
            <Fakta navn="Ansvarlig">{arrangement.ansvarlig_navn}</Fakta>
          ) : null}
          <Fakta navn="I kirkeåret" prikk={sesong.farge}>
            {sesong.navn} — {sesong.fargenavn} parament
          </Fakta>
        </View>

        {/* Påmeldingen står over beskrivelsen. Den som bare skal si ja,
              skal slippe å bla gjennom hele teksten for å finne knappen. */}
        {kvittert ? (
          <Bekreftelse varsler={kvittert.varsler} oppgaver={kvittert.oppgaver}>
            <Kalenderknapp arrangement={arrangement} ramme={false} />
          </Bekreftelse>
        ) : alleredePameldt ? (
          <AlleredeMed arrangement={arrangement} />
        ) : status.apen ? (
          <Skjema
            arrangement={arrangement}
            oppgaver={oppgaver}
            onOppdater={last}
            onPameldt={(kvittering) => {
              settKvittert(kvittering);
              last();
            }}
          />
        ) : (
          <Stengt grunn={status.grunn} />
        )}

        <Frivilligliste frivillige={frivillige} />

        {arrangement.beskrivelse ? (
          <>
            <View style={stil.skille} />
            {arrangement.beskrivelse.split(/\n{2,}/).map((avsnitt, i) => (
              <Tekst key={i}>{avsnitt}</Tekst>
            ))}
          </>
        ) : null}

        <Kalenderknapp arrangement={arrangement} />
      </TastaturRulle>
    </>
  );
}

/* ── Fakta ───────────────────────────────────────────────────────────── */

function Fakta({
  navn,
  children,
  prikk,
}: {
  navn: string;
  children: React.ReactNode;
  prikk?: string;
}) {
  return (
    <View style={stil.faktarad}>
      <Tekst variant="liten" farget="myk">
        {navn}
      </Tekst>
      <View style={stil.faktaverdi}>
        {prikk ? <View style={[stil.prikk, { backgroundColor: prikk }]} /> : null}
        <Tekst variant="liten" style={{ flex: 1 }}>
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
function Frivilligliste({ frivillige }: { frivillige: Frivillig[] }) {
  return (
    <View style={{ gap: rom.m }}>
      <Tekst variant="mellom" halvfet>
        Hvem har meldt seg
      </Tekst>

      {frivillige.length === 0 ? (
        <Tekst farget="myk">Ingen ennå. Du kan bli den første.</Tekst>
      ) : (
        <View style={{ gap: rom.m }}>
          {frivillige.map((f, i) => (
            <View key={i} style={stil.frivillig}>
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
                <Pressable
                  onPress={() => Linking.openURL(`tel:${f.telefon!.replace(/\s/g, "")}`)}
                  accessibilityRole="link"
                  accessibilityLabel={`Ring ${f.navn} på ${f.telefon}`}
                  style={stil.nummer}
                >
                  {/* «Tlf.» foran, og understrek: et nummer alene så ut som
                      en hvilken som helst linje tekst, og det var ikke
                      opplagt at det gikk an å trykke på det. */}
                  <Tekst variant="liten" farget="messing" halvfet style={stil.nummertekst}>
                    Tlf. {pentNummer(f.telefon)}
                  </Tekst>
                </Pressable>
              ) : null}
            </View>
          ))}
        </View>
      )}
    </View>
  );
}

/** 91780801 → 917 80 801, slik norske nummer skrives. Andre lar vi være. */
function pentNummer(telefon: string) {
  const siffer = telefon.replace(/\s/g, "");
  const m = /^(\+47)?(\d{3})(\d{2})(\d{3})$/.exec(siffer);
  return m ? `${m[1] ? "+47 " : ""}${m[2]} ${m[3]} ${m[4]}` : telefon;
}

/* ── Legg i kalenderen ───────────────────────────────────────────────── */

function Kalenderknapp({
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

/* ── Bekreftelse ─────────────────────────────────────────────────────── */

/** Hvor lenge Lottie-haken bruker på å tegne seg ferdig. */
const HAKE_MS = 640;

/**
 * Kvitteringen etter at man har sagt ja. Haken er en Lottie-animasjon som
 * spretter opp og strør konfetti, så det er tydelig at trykket faktisk ble
 * til noe — viktig når man ikke får en e-post å lene seg på.
 *
 * Teksten kommer først når haken er ferdig tegnet. Kom den samtidig, ville
 * de to kjempet om oppmerksomheten.
 */
function Bekreftelse({
  varsler,
  oppgaver,
  children,
}: {
  varsler: boolean;
  oppgaver: string[];
  children: React.ReactNode;
}) {
  const innhold = useRef(new Animated.Value(0)).current;

  useEffect(() => {
    Animated.timing(innhold, {
      toValue: 1,
      duration: 260,
      delay: HAKE_MS,
      useNativeDriver: true,
    }).start();
  }, [innhold]);

  return (
    <Notis tone="klar">
      <Hake />

      <Animated.View
        style={{
          gap: rom.s,
          opacity: innhold,
          transform: [
            { translateY: innhold.interpolate({ inputRange: [0, 1], outputRange: [8, 0] }) },
          ],
        }}
      >
        <Tekst variant="etikett" farget="myk" style={{ textAlign: "center" }}>
          Du står på lista
        </Tekst>
        <Tekst variant="mellom" halvfet style={{ textAlign: "center" }}>
          Takk for at du stiller.
        </Tekst>
        {oppgaver.length > 0 ? (
          <Tekst style={{ textAlign: "center" }}>
            {oppgaver.length === 1 ? "Din oppgave: " : "Dine oppgaver: "}
            <Tekst halvfet>{oppgaver.join(", ")}</Tekst>
          </Tekst>
        ) : null}
        <Tekst farget="myk" style={{ textAlign: "center" }}>
          {varsler
            ? "Du finner vakta under Mine vakter, og får en påminnelse dagen før."
            : "Du finner vakta under Mine vakter. Skru på varsler om du vil ha påminnelse dagen før."}
        </Tekst>
        <View style={{ marginTop: rom.s, alignItems: "center" }}>{children}</View>
      </Animated.View>
    </Notis>
  );
}

/**
 * Haken med konfetti, felles for påmeldingen og kalenderen.
 *
 * Animasjonen bærer ingen informasjon som ikke også står i teksten ved
 * siden av, så skjermlesere skal hoppe rett forbi den.
 */
function Hake() {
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

/* ── Står allerede på lista ──────────────────────────────────────────── */

function AlleredeMed({ arrangement }: { arrangement: ArrangementMedAntall }) {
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
          onPress={() => router.push("/mine")}
        />
      </View>
    </Notis>
  );
}

/* ── Å si ja ─────────────────────────────────────────────────────────── */

type Steg = "deling" | "oppgaver" | "oversikt";

const STEGNAVN: Record<Steg, string> = {
  deling: "Dette deler du",
  oppgaver: "Velg oppgaver",
  oversikt: "Se over",
};

const EPOST = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

/**
 * Påmeldingen som en karusell i to eller tre steg: først hva man vil dele
 * om seg selv, så hvilke oppgaver man tar, og til slutt en oversikt før
 * man sier ja. Har arrangementet ingen oppgaver, hopper vi over det steget.
 *
 * Man blar med knapper, ikke med sveip. Et sveip er usynlig til man vet om
 * det, og den som synes mobil er vanskelig, skal se hva neste trykk gjør.
 */
function Skjema({
  arrangement,
  oppgaver,
  onOppdater,
  onPameldt,
}: {
  arrangement: ArrangementMedAntall;
  oppgaver: OppgaveValg[];
  /** Henter arrangementet og oppgavene på nytt. */
  onOppdater: () => Promise<void>;
  /** Kalles når påmeldingen er lagret. */
  onPameldt: (kvittering: { varsler: boolean; oppgaver: string[] }) => void;
}) {
  const router = useRouter();
  const [navn, settNavn] = useState("");
  const [telefon, settTelefon] = useState("");
  const [epost, settEpost] = useState("");
  // Det man ikke må dele, er av til man selv slår det på.
  const [delTelefon, settDelTelefon] = useState(arrangement.krev_telefon);
  const [delEpost, settDelEpost] = useState(arrangement.krev_epost);
  const [delNummer, settDelNummer] = useState(false);
  const [valgte, settValgte] = useState<Set<string>>(new Set());
  const [steg, settSteg] = useState<Steg>("deling");
  const [sender, settSender] = useState(false);
  const [feil, settFeil] = useState<string | null>(null);
  const [feltfeil, settFeltfeil] = useState<Record<string, string>>({});
  const glid = useRef(new Animated.Value(0)).current;

  const stegliste: Steg[] =
    oppgaver.length > 0 ? ["deling", "oppgaver", "oversikt"] : ["deling", "oversikt"];
  const nr = stegliste.indexOf(steg);

  // Profilen fyller ut skjemaet. useFocusEffect og ikke useEffect, slik at
  // navnet oppdaterer seg med én gang man kommer tilbake fra «Endre».
  useFocusEffect(
    useCallback(() => {
      hentProfil().then((p) => {
        if (!p) return;
        settNavn(p.navn);
        settTelefon((t) => t || p.telefon);
        settEpost((e) => e || p.epost);
      });
    }, []),
  );

  // En oppgave som er blitt tatt av noen andre mens man valgte, skal ikke
  // bli liggende som valgt.
  useEffect(() => {
    settValgte((v) => {
      const ledige = new Set(oppgaver.filter((o) => o.ledige > 0).map((o) => o.id));
      const ny = new Set([...v].filter((id) => ledige.has(id)));
      return ny.size === v.size ? v : ny;
    });
  }, [oppgaver]);

  function ga(til: Steg) {
    const retning = stegliste.indexOf(til) > nr ? 1 : -1;
    settFeil(null);
    glid.setValue(retning);
    settSteg(til);
    Animated.timing(glid, { toValue: 0, duration: 240, useNativeDriver: true }).start();
  }

  /** Sjekker steget man står på, og gir false om noe mangler. */
  function sjekk(s: Steg): boolean {
    const ff: Record<string, string> = {};
    if (s === "deling") {
      if (!navn.trim()) ff.navn = "Vi trenger navnet ditt. Trykk Endre for å skrive det inn.";
      if (delTelefon && !telefon.trim())
        ff.telefon = arrangement.krev_telefon
          ? "Til denne oppgaven trenger vi et telefonnummer."
          : "Skriv inn nummeret, eller ta bort haken.";
      if (delEpost && !epost.trim())
        ff.epost = arrangement.krev_epost
          ? "Til denne oppgaven trenger vi en e-postadresse."
          : "Skriv inn adressen, eller ta bort haken.";
      else if (delEpost && !EPOST.test(epost.trim()))
        ff.epost = "Sjekk e-postadressen — den mangler noe.";
    }
    if (s === "oppgaver" && valgte.size === 0) ff.oppgaver = "Velg minst én oppgave du vil ta.";
    settFeltfeil(ff);
    return Object.keys(ff).length === 0;
  }

  function neste() {
    if (!sjekk(steg)) return;
    ga(stegliste[nr + 1]);
  }

  async function send() {
    if (!sjekk("deling")) return ga("deling");
    if (oppgaver.length > 0 && !sjekk("oppgaver")) return ga("oppgaver");

    settSender(true);
    settFeil(null);

    // Har man alt sagt ja til varsler, følger tokenet med så påminnelsen
    // dagen før finner riktig telefon. Har man ikke det, spør vi ikke her —
    // det spørsmålet ble stilt i velkomsten.
    const pushToken = await hentPushToken({ spor: false });

    const svar = await meldPa({
      slug: arrangement.slug,
      navn,
      telefon: delTelefon ? telefon : "",
      epost: delEpost ? epost : "",
      oppgaver: [...valgte],
      delNummer: delTelefon && delNummer,
      pushToken,
    });

    settSender(false);

    if (!svar.ok) {
      if (svar.oppgaverEndret) {
        await onOppdater();
        settFeil(svar.feil);
        settSteg("oppgaver");
        return;
      }
      if (svar.feltfeil) {
        settFeltfeil(svar.feltfeil);
        settSteg(svar.feltfeil.oppgaver ? "oppgaver" : "deling");
      } else settFeil(svar.feil);
      return;
    }

    await Promise.all([
      // Det man skrev inn her, ligger klart neste gang.
      lagreProfil({ navn, telefon, epost }),
      husk({
        pameldingId: svar.pameldingId,
        slug: arrangement.slug,
        tittel: arrangement.tittel,
        starter: arrangement.starter,
        sted: arrangement.sted,
        bidrag: null,
        oppgaver: svar.oppgaver ?? [],
        meldtPa: new Date().toISOString(),
      }),
    ]);

    onPameldt({ varsler: Boolean(pushToken), oppgaver: svar.oppgaver ?? [] });
  }

  const valgteOppgaver = oppgaver.filter((o) => valgte.has(o.id));

  return (
    <View style={stil.karusell}>
      <View style={{ gap: rom.s }}>
        <Tekst variant="mellom" halvfet>
          Jeg kan hjelpe
        </Tekst>
        <Stegviser steg={stegliste} na={nr} />
      </View>

      {feil ? (
        <Notis tone="fare">
          <Tekst variant="liten" farget="rod">
            {feil}
          </Tekst>
        </Notis>
      ) : null}

      <Animated.View
        style={{
          gap: rom.l,
          opacity: glid.interpolate({ inputRange: [-1, 0, 1], outputRange: [0, 1, 0] }),
          transform: [
            { translateX: glid.interpolate({ inputRange: [-1, 1], outputRange: [-48, 48] }) },
          ],
        }}
      >
        {steg === "deling" ? (
          <>
            <Tekst farget="myk">
              Navnet ditt står på lista. Velg hva mer den ansvarlige får vite om deg.
            </Tekst>

            <View style={stil.megrad}>
              <View style={{ flex: 1, gap: 2 }}>
                <Tekst variant="etikett" farget="myk">
                  Du melder deg som
                </Tekst>
                <Tekst variant="mellom" halvfet>
                  {navn || "…"}
                </Tekst>
              </View>
              <Pressable
                onPress={() => router.push("/velkommen?rediger=1")}
                accessibilityRole="button"
                accessibilityLabel="Endre hvem du er"
                style={stil.endre}
              >
                <Tekst farget="messing" halvfet>
                  Endre
                </Tekst>
              </Pressable>
            </View>
            {feltfeil.navn ? (
              <Tekst variant="liten" farget="rod">
                {feltfeil.navn}
              </Tekst>
            ) : null}

            <Delevalg
              tekst="Telefonnummeret mitt"
              hjelp={
                arrangement.krev_telefon
                  ? "Den ansvarlige trenger et nummer å ringe til denne oppgaven."
                  : "Så den ansvarlige kan ringe deg om noe endrer seg."
              }
              pakrevd={arrangement.krev_telefon}
              merket={delTelefon}
              onEndre={settDelTelefon}
            >
              <Felt
                etikett="Telefon"
                value={telefon}
                onChangeText={settTelefon}
                keyboardType="phone-pad"
                autoComplete="tel"
                textContentType="telephoneNumber"
                feil={feltfeil.telefon}
              />
              {/* Nummeret er gitt for at den ansvarlige skal kunne ringe. Skal
                  de andre frivillige se det også, må man si ja til det selv. */}
              <Avkryss
                merket={delNummer}
                onEndre={settDelNummer}
                tekst="Vis nummeret til de andre frivillige også"
                hjelp="Da kan dere avtale dere imellom. Lar du den stå, er det bare den ansvarlige som ser det."
              />
            </Delevalg>

            <Delevalg
              tekst="E-postadressen min"
              hjelp={
                arrangement.krev_epost
                  ? "Den ansvarlige trenger en adresse å sende informasjon til."
                  : "Så den ansvarlige kan sende deg informasjon i forkant."
              }
              pakrevd={arrangement.krev_epost}
              merket={delEpost}
              onEndre={settDelEpost}
            >
              <Felt
                etikett="E-post"
                value={epost}
                onChangeText={settEpost}
                keyboardType="email-address"
                autoCapitalize="none"
                autoComplete="email"
                textContentType="emailAddress"
                feil={feltfeil.epost}
              />
            </Delevalg>
          </>
        ) : steg === "oppgaver" ? (
          <>
            <Tekst farget="myk">
              Trykk på det du vil ta. Du kan velge så mange du vil. Det andre har tatt, kan
              ikke velges.
            </Tekst>
            <View style={{ gap: rom.m }}>
              {oppgaver.map((o) => (
                <Oppgavekort
                  key={o.id}
                  oppgave={o}
                  valgt={valgte.has(o.id)}
                  onTrykk={() =>
                    settValgte((v) => {
                      const ny = new Set(v);
                      if (ny.has(o.id)) ny.delete(o.id);
                      else ny.add(o.id);
                      return ny;
                    })
                  }
                />
              ))}
            </View>
            {feltfeil.oppgaver ? (
              <Tekst variant="liten" farget="rod" accessibilityLiveRegion="polite">
                {feltfeil.oppgaver}
              </Tekst>
            ) : null}
          </>
        ) : (
          <View style={stil.oversikt}>
            <Oversiktsrad navn="Navn">{navn}</Oversiktsrad>
            <Oversiktsrad navn="Telefon">
              {delTelefon
                ? `${telefon}${delNummer ? " — vises til de andre frivillige" : " — bare til den ansvarlige"}`
                : "Deles ikke"}
            </Oversiktsrad>
            <Oversiktsrad navn="E-post">{delEpost ? epost : "Deles ikke"}</Oversiktsrad>
            {oppgaver.length > 0 ? (
              <Oversiktsrad navn={valgteOppgaver.length === 1 ? "Oppgave" : "Oppgaver"}>
                {valgteOppgaver.map((o) => o.tittel).join("\n")}
              </Oversiktsrad>
            ) : null}
          </View>
        )}
      </Animated.View>

      <View style={stil.stegknapper}>
        {steg === "oversikt" ? (
          <Knapp tittel="Jeg kan hjelpe" onPress={send} travel={sender} fyllBredde />
        ) : (
          <Knapp tittel={`Neste: ${STEGNAVN[stegliste[nr + 1]]}`} onPress={neste} fyllBredde />
        )}
        {nr > 0 ? (
          <Knapp
            tittel="Tilbake"
            variant="stille"
            onPress={() => ga(stegliste[nr - 1])}
            deaktivert={sender}
            fyllBredde
          />
        ) : null}
      </View>
    </View>
  );
}

/** Prikkene øverst i karusellen, med navnet på steget man står på. */
function Stegviser({ steg, na }: { steg: Steg[]; na: number }) {
  return (
    <View style={{ gap: rom.xs }}>
      <View style={stil.prikker} accessibilityElementsHidden importantForAccessibility="no">
        {steg.map((s, i) => (
          <View
            key={s}
            style={[
              stil.stegprikk,
              i === na && stil.stegprikkNa,
              i < na && { backgroundColor: farge.granMyk },
            ]}
          />
        ))}
      </View>
      <Tekst variant="etikett" farget="myk" accessibilityLiveRegion="polite">
        Steg {na + 1} av {steg.length} · {STEGNAVN[steg[na]]}
      </Tekst>
    </View>
  );
}

/**
 * Én opplysning man kan velge å dele. Kreves den, står haken fast og det
 * står hvorfor; ellers er den av til man slår den på.
 */
function Delevalg({
  tekst,
  hjelp,
  pakrevd,
  merket,
  onEndre,
  children,
}: {
  tekst: string;
  hjelp: string;
  pakrevd: boolean;
  merket: boolean;
  onEndre: (v: boolean) => void;
  children: React.ReactNode;
}) {
  return (
    <View style={[stil.delevalg, merket && stil.delevalgPa]}>
      {pakrevd ? (
        <View style={{ gap: 2, paddingVertical: rom.s }}>
          <Tekst halvfet>{tekst}</Tekst>
          <Tekst variant="liten" farget="myk">
            {hjelp} Dette må være med.
          </Tekst>
        </View>
      ) : (
        <Avkryss merket={merket} onEndre={onEndre} tekst={`Del ${tekst.toLowerCase()}`} hjelp={hjelp} />
      )}
      {merket ? <View style={{ gap: rom.m }}>{children}</View> : null}
    </View>
  );
}

/** Én oppgave i karusellen. Hele kortet er trykkflaten. */
function Oppgavekort({
  oppgave,
  valgt,
  onTrykk,
}: {
  oppgave: OppgaveValg;
  valgt: boolean;
  onTrykk: () => void;
}) {
  const tatt = oppgave.ledige === 0;
  const plasstekst = tatt
    ? "Tatt"
    : oppgave.plasser > 1
      ? `${oppgave.ledige} av ${oppgave.plasser} plasser ledig`
      : "Ledig";

  return (
    <Pressable
      onPress={onTrykk}
      disabled={tatt}
      accessibilityRole="checkbox"
      accessibilityState={{ checked: valgt, disabled: tatt }}
      accessibilityLabel={`${oppgave.tittel}. ${oppgave.beskrivelse ?? ""} ${plasstekst}`}
      style={({ pressed }) => [
        stil.oppgave,
        valgt && stil.oppgaveValgt,
        tatt && stil.oppgaveTatt,
        pressed && !tatt && { opacity: 0.8 },
      ]}
    >
      <View style={[stil.boks, valgt && stil.boksValgt]}>
        {valgt ? <View style={stil.boksHake} /> : null}
      </View>
      <View style={{ flex: 1, gap: 2 }}>
        <Tekst halvfet style={tatt ? { textDecorationLine: "line-through" } : null}>
          {oppgave.tittel}
        </Tekst>
        {oppgave.beskrivelse ? (
          <Tekst variant="liten" farget="myk">
            {oppgave.beskrivelse}
          </Tekst>
        ) : null}
        <Tekst variant="liten" farget={tatt ? "svak" : "messing"} halvfet>
          {plasstekst}
        </Tekst>
      </View>
    </Pressable>
  );
}

function Oversiktsrad({ navn, children }: { navn: string; children: React.ReactNode }) {
  return (
    <View style={stil.faktarad}>
      <Tekst variant="liten" farget="myk">
        {navn}
      </Tekst>
      <Tekst>{children}</Tekst>
    </View>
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
  innhold: { padding: rom.l, paddingBottom: rom.xxxl * 2, gap: rom.xl },
  // Står fast øverst, slik systemets header gjorde — en tilbakeknapp som
  // ruller bort er ubrukelig akkurat når man leter etter den.
  topplinje: {
    backgroundColor: farge.kalk,
    borderBottomWidth: 1,
    borderBottomColor: farge.strekSvak,
    paddingHorizontal: rom.m,
    paddingBottom: rom.xs,
  },
  midt: { flex: 1, alignItems: "center", justifyContent: "center", padding: rom.l },
  bilde: {
    width: "100%",
    aspectRatio: 16 / 9,
    borderRadius: radius.kort,
    backgroundColor: farge.kalkDyp,
  },
  hode: { flexDirection: "row", gap: rom.l },
  hodekant: { width: 3, borderRadius: 2 },
  fakta: { borderTopWidth: 1, borderTopColor: farge.strek },
  faktarad: {
    paddingVertical: rom.m,
    borderBottomWidth: 1,
    borderBottomColor: farge.strekSvak,
    gap: 2,
  },
  faktaverdi: { flexDirection: "row", alignItems: "center", gap: rom.s },
  prikk: { width: 8, height: 8, borderRadius: 4 },
  nummer: { alignSelf: "flex-start", minHeight: TREFF, justifyContent: "center" },
  nummertekst: { textDecorationLine: "underline" },
  frivillig: {
    gap: 2,
    paddingLeft: rom.m,
    borderLeftWidth: 2,
    borderLeftColor: farge.strek,
  },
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
  skille: { height: 1, backgroundColor: farge.strek },
  megrad: {
    flexDirection: "row",
    alignItems: "center",
    gap: rom.m,
    backgroundColor: farge.papir,
    borderWidth: 1,
    borderColor: farge.strek,
    borderRadius: 4,
    paddingVertical: rom.m,
    paddingHorizontal: rom.l,
  },
  endre: { minHeight: TREFF, justifyContent: "center", paddingHorizontal: rom.s },
  karusell: {
    gap: rom.xl,
    padding: rom.l,
    backgroundColor: farge.papir,
    borderWidth: 1,
    borderColor: farge.strek,
    borderRadius: radius.kort,
    overflow: "hidden",
  },
  prikker: { flexDirection: "row", gap: rom.xs },
  stegprikk: { height: 5, flex: 1, borderRadius: 3, backgroundColor: farge.strek },
  stegprikkNa: { backgroundColor: farge.gran },
  stegknapper: { gap: rom.m },
  delevalg: {
    gap: rom.s,
    paddingHorizontal: rom.m,
    paddingVertical: rom.xs,
    borderWidth: 1,
    borderColor: farge.strekSvak,
    borderRadius: radius.kort,
    backgroundColor: farge.kalk,
  },
  delevalgPa: { borderColor: farge.strek, paddingBottom: rom.m },
  oppgave: {
    flexDirection: "row",
    alignItems: "flex-start",
    gap: rom.m,
    minHeight: TREFF,
    padding: rom.m,
    borderWidth: 1,
    borderColor: farge.strek,
    borderRadius: radius.kort,
    backgroundColor: farge.kalk,
  },
  oppgaveValgt: { borderColor: farge.gran, borderWidth: 2, padding: rom.m - 1, backgroundColor: farge.papir },
  oppgaveTatt: { opacity: 0.55 },
  boks: {
    width: 26,
    height: 26,
    marginTop: 1,
    borderRadius: radius.liten,
    borderWidth: 1,
    borderColor: farge.granMyk,
    backgroundColor: farge.papir,
    alignItems: "center",
    justifyContent: "center",
  },
  boksValgt: { backgroundColor: farge.gran, borderColor: farge.gran },
  boksHake: {
    width: 8,
    height: 14,
    borderColor: farge.papir,
    borderRightWidth: 2.5,
    borderBottomWidth: 2.5,
    transform: [{ rotate: "45deg" }],
    marginTop: -3,
  },
  oversikt: { borderTopWidth: 1, borderTopColor: farge.strek },
});
