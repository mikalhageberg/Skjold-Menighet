import { useCallback, useEffect, useRef, useState } from "react";
import { ActivityIndicator, Animated, StyleSheet, View } from "react-native";
import { useFocusEffect, useLocalSearchParams, useRouter } from "expo-router";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import {
  dato,
  pameldingsstatus,
  sesongFor,
  ukedag,
  type ArrangementMedAntall,
  type OppgaveValg,
} from "@skjold/delt";
import { hentArrangement, meldPa } from "@/lib/api";
import { husk, minPameldingId } from "@/lib/lager";
import { hentProfil, lagreProfil } from "@/lib/profil";
import { hentPushToken } from "@/lib/varsler";
import { Hake, Kalenderknapp } from "@/komponenter/Kalenderknapp";
import { Ruter } from "@/komponenter/Glass";
import { Inn, mykOvergang, tempo, Trykk, useAvPa, useRolig, UT } from "@/design/Bevegelse";
import { Bunnlinje } from "@/design/Bunnlinje";
import { TastaturRulle } from "@/design/Tastatur";
import { Avkryss, Felt, Hakeboks, Knapp, Notis, Tekst } from "@/design/Grunnelementer";
import { farge, glassFor, radius, rom, skygge, TREFF } from "@/design/tema";

/**
 * Påmeldingen, på en skjerm for seg selv.
 *
 * Inne på arrangementssiden ble det for mye på én gang: bilde, fakta, lista
 * over de andre, beskrivelsen — og midt i det hele et skjema i tre steg.
 * Her er det bare steget man står på, med knappene alltid synlige nederst.
 */
export default function Pameldingsskjerm() {
  const { slug } = useLocalSearchParams<{ slug: string }>();
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const [arrangement, settArrangement] = useState<ArrangementMedAntall | null>(null);
  const [oppgaver, settOppgaver] = useState<OppgaveValg[]>([]);
  const [alleredePameldt, settAlleredePameldt] = useState(false);
  const [lastefeil, settLastefeil] = useState<string | null>(null);
  const [kvittert, settKvittert] = useState<{ varsler: boolean; oppgaver: string[] } | null>(
    null,
  );

  const last = useCallback(async () => {
    try {
      const minId = await minPameldingId(slug);
      const svar = await hentArrangement(slug, minId);
      settArrangement(svar.arrangement);
      settOppgaver(svar.oppgaver);
      settAlleredePameldt(Boolean(minId));
      settLastefeil(null);
    } catch (f) {
      settLastefeil(f instanceof Error ? f.message : "Noe gikk galt.");
    }
  }, [slug]);

  useEffect(() => {
    last();
  }, [last]);

  /** Tilbake til arrangementet — også når man kom hit uten å gå via det. */
  function lukk() {
    if (router.canGoBack()) router.back();
    else router.replace(`/arrangement/${slug}`);
  }

  const topplinje = (
    <View style={[stil.topplinje, { paddingTop: insets.top }]}>
      <Trykk
        onPress={lukk}
        accessibilityRole="button"
        accessibilityLabel="Avbryt påmeldingen"
        hitSlop={8}
        style={stil.avbryt}
      >
        <Tekst farget="messing" halvfet>
          Avbryt
        </Tekst>
      </Trykk>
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

  // Kvitteringen først: så snart påmeldingen er lagret, står man jo på
  // lista, og da ville den ellers blitt byttet ut med «du har sagt ja».
  // Ingen «Avbryt» her: det er ingenting igjen å avbryte, og «Ferdig»
  // står nederst.
  if (kvittert) {
    return (
      <View style={{ flex: 1, paddingTop: insets.top }}>
        <TastaturRulle contentContainerStyle={stil.innhold}>
          <Bekreftelse
            arrangement={arrangement}
            varsler={kvittert.varsler}
            oppgaver={kvittert.oppgaver}
          >
            <Kalenderknapp arrangement={arrangement} ramme={false} />
          </Bekreftelse>
        </TastaturRulle>
        <Bunnlinje>
          <Knapp tittel="Ferdig" onPress={lukk} fyllBredde />
        </Bunnlinje>
      </View>
    );
  }

  const status = pameldingsstatus(arrangement);
  if (alleredePameldt || !status.apen) {
    return (
      <View style={{ flex: 1 }}>
        {topplinje}
        <View style={stil.midt}>
          <Notis>
            <Tekst variant="mellom" halvfet>
              {alleredePameldt ? "Du har alt sagt ja til dette" : "Påmeldingen er stengt"}
            </Tekst>
            <View style={{ marginTop: rom.s }}>
              <Knapp tittel="Tilbake til arrangementet" variant="stille" onPress={lukk} />
            </View>
          </Notis>
        </View>
      </View>
    );
  }

  return (
    <View style={{ flex: 1 }}>
      {topplinje}
      <Skjema
        arrangement={arrangement}
        oppgaver={oppgaver}
        onOppdater={last}
        onPameldt={settKvittert}
      />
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
  arrangement,
  varsler,
  oppgaver,
  children,
}: {
  /** Slik det var før man meldte seg, så ens egne ruter kan tennes. */
  arrangement: ArrangementMedAntall;
  varsler: boolean;
  oppgaver: string[];
  children: React.ReactNode;
}) {
  return (
    <View style={stil.kvittering} accessibilityLiveRegion="polite">
      <Hake />

      <Inn forsinkelse={HAKE_MS} style={{ gap: rom.m, alignItems: "center" }}>
        <Tekst variant="mega" halvfet accessibilityRole="header" style={{ textAlign: "center" }}>
          Du står på lista
        </Tekst>
        {/* Ens egen rute i vinduet tennes, i gull. */}
        <Ruter
          arrangement={arrangement}
          sesongfarge={sesongFor(new Date(arrangement.starter)).farge}
          nye={Math.max(1, oppgaver.length)}
          stor
          forsinkelse={HAKE_MS + 200}
        />
        <Tekst style={{ textAlign: "center" }}>Takk for at du stiller.</Tekst>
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
      </Inn>
    </View>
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
  const stille = useRolig();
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
    if (!stille) glid.setValue(retning);
    settSteg(til);
  }

  // Glir inn først når det nye steget er tegnet. Hvert steg får en ny
  // rulleliste (for å begynne øverst), og en animasjon som var startet før
  // den kom, ville stoppet sammen med den gamle og latt steget stå usynlig.
  useEffect(() => {
    Animated.timing(glid, {
      toValue: 0,
      duration: tempo.myk + 60,
      easing: UT,
      useNativeDriver: true,
    }).start();
  }, [steg, glid]);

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
  const start = new Date(arrangement.starter);

  return (
    <>
      {/* Står utenfor steget, så streken får vokse fra det ene til det neste. */}
      <View style={stil.steghode}>
        <Stegviser steg={stegliste} na={nr} sesongfarge={sesongFor(start).farge} />
        <Tekst variant="liten" farget="myk" numberOfLines={2}>
          {arrangement.tittel} · {ukedag(start)} {dato(start)}
        </Tekst>
      </View>
      {/* Ny nøkkel per steg, så hvert steg begynner øverst. */}
      <TastaturRulle key={steg} contentContainerStyle={stil.innhold}>
        <View style={{ gap: rom.m }}>
          <Tekst variant="stor" halvfet accessibilityRole="header">
            {STEGNAVN[steg]}
          </Tekst>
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
                  <Tekst variant="liten" farget="myk">
                    Du melder deg som
                  </Tekst>
                  <Tekst variant="mellom" halvfet>
                    {navn || "…"}
                  </Tekst>
                </View>
                <Trykk
                  onPress={() => router.push("/velkommen?rediger=1")}
                  accessibilityRole="button"
                  accessibilityLabel="Endre hvem du er"
                  style={stil.endre}
                >
                  <Tekst farget="messing" halvfet>
                    Endre
                  </Tekst>
                </Trykk>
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
                onEndre={(v) => {
                  mykOvergang();
                  settDelTelefon(v);
                }}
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
                onEndre={(v) => {
                  mykOvergang();
                  settDelEpost(v);
                }}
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
              <Oversiktsrad navn="E-post" siste={oppgaver.length === 0}>
                {delEpost ? epost : "Deles ikke"}
              </Oversiktsrad>
              {oppgaver.length > 0 ? (
                <Oversiktsrad navn={valgteOppgaver.length === 1 ? "Oppgave" : "Oppgaver"} siste>
                  {valgteOppgaver.map((o) => o.tittel).join("\n")}
                </Oversiktsrad>
              ) : null}
            </View>
          )}
        </Animated.View>
      </TastaturRulle>

      <Bunnlinje>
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
      </Bunnlinje>
    </>
  );
}

/** Prikkene øverst, og hvilket steg av hvor mange man står på. */
function Stegviser({
  steg,
  na,
  sesongfarge,
}: {
  steg: Steg[];
  na: number;
  sesongfarge: string;
}) {
  return (
    <View style={{ gap: rom.xs }}>
      <View style={stil.prikker} accessibilityElementsHidden importantForAccessibility="no">
        {steg.map((s, i) => (
          <Stegstrek key={s} fylt={i <= na} farge={glassFor(sesongfarge).dyp} />
        ))}
      </View>
      <Tekst variant="liten" halvfet accessibilityLiveRegion="polite">
        Steg {na + 1} av {steg.length}
      </Tekst>
    </View>
  );
}

/** Fylles fra venstre når man kommer til steget, og tømmes når man går tilbake. */
function Stegstrek({ fylt, farge: f }: { fylt: boolean; farge: string }) {
  const v = useAvPa(fylt);
  return (
    <View style={stil.stegstrek}>
      <Animated.View
        style={[
          StyleSheet.absoluteFill,
          { backgroundColor: f, transformOrigin: "left", transform: [{ scaleX: v }] },
        ]}
      />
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
      {merket ? (
        <Inn fra={-8} style={{ gap: rom.m }}>
          {children}
        </Inn>
      ) : null}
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
    <Trykk
      dypde={0.98}
      onPress={onTrykk}
      disabled={tatt}
      accessibilityRole="checkbox"
      accessibilityState={{ checked: valgt, disabled: tatt }}
      accessibilityLabel={`${oppgave.tittel}. ${oppgave.beskrivelse ?? ""} ${plasstekst}`}
      style={[stil.oppgave, valgt && stil.oppgaveValgt, tatt && stil.oppgaveTatt]}
    >
      {tatt ? <View style={stil.tattrute} /> : <Hakeboks merket={valgt} />}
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
    </Trykk>
  );
}

function Oversiktsrad({
  navn,
  siste,
  children,
}: {
  navn: string;
  siste?: boolean;
  children: React.ReactNode;
}) {
  return (
    <View style={[stil.faktarad, siste && { borderBottomWidth: 0 }]}>
      <Tekst variant="liten" farget="myk">
        {navn}
      </Tekst>
      <Tekst>{children}</Tekst>
    </View>
  );
}

const stil = StyleSheet.create({
  innhold: { padding: rom.l, paddingBottom: rom.xxxl, gap: rom.xl },
  kvittering: { gap: rom.s, paddingTop: rom.xl },
  steghode: { gap: rom.xs, paddingHorizontal: rom.l, paddingBottom: rom.s },
  topplinje: {
    backgroundColor: farge.kalk,
    paddingHorizontal: rom.m,
    paddingBottom: rom.xs,
  },
  avbryt: {
    alignSelf: "flex-start",
    minHeight: TREFF,
    justifyContent: "center",
    paddingHorizontal: rom.s,
  },
  midt: { flex: 1, alignItems: "center", justifyContent: "center", padding: rom.l },
  faktarad: {
    paddingVertical: rom.m,
    borderBottomWidth: 1,
    borderBottomColor: farge.strekSvak,
    gap: 2,
  },
  megrad: {
    flexDirection: "row",
    alignItems: "center",
    gap: rom.m,
    backgroundColor: farge.papir,
    borderRadius: radius.kort,
    ...skygge.kort,
    paddingVertical: rom.m,
    paddingHorizontal: rom.l,
  },
  endre: { minHeight: TREFF, justifyContent: "center", paddingHorizontal: rom.s },
  prikker: { flexDirection: "row", gap: rom.xs },
  stegstrek: {
    height: 8,
    flex: 1,
    borderRadius: radius.rute,
    overflow: "hidden",
    backgroundColor: farge.strek,
  },
  delevalg: {
    gap: rom.s,
    paddingHorizontal: rom.l,
    paddingVertical: rom.s,
    borderRadius: radius.kort,
    backgroundColor: farge.papir,
    ...skygge.kort,
  },
  delevalgPa: { paddingBottom: rom.l },
  oppgave: {
    flexDirection: "row",
    alignItems: "flex-start",
    gap: rom.m,
    minHeight: TREFF,
    padding: rom.l,
    borderWidth: 2,
    borderColor: farge.papir,
    borderRadius: radius.kort,
    backgroundColor: farge.papir,
    ...skygge.kort,
  },
  oppgaveValgt: { borderColor: farge.gran },
  oppgaveTatt: { backgroundColor: farge.kalkDyp, borderColor: farge.kalkDyp, boxShadow: undefined },
  tattrute: { width: 28 },
  oversikt: {
    paddingHorizontal: rom.l,
    paddingVertical: rom.xs,
    borderRadius: radius.kort,
    backgroundColor: farge.papir,
    ...skygge.kort,
  },
});
