import { useCallback, useState } from "react";
import {
  ActivityIndicator,
  Image,
  Linking,
  Pressable,
  StyleSheet,
  View,
} from "react-native";
import { useFocusEffect, useLocalSearchParams, useRouter } from "expo-router";
import { useSafeAreaInsets } from "react-native-safe-area-context";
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
  type Beskjed,
  type Frivillig,
  type OppgaveValg,
  type Svarmelding,
} from "@skjold/delt";
import { API_BASE, hentArrangement } from "@/lib/api";
import { minPameldingId, sistLest } from "@/lib/lager";
import { Tilbakeknapp } from "@/komponenter/Tilbakeknapp";
import { Kalenderknapp } from "@/komponenter/Kalenderknapp";
import { BeskjedInngang } from "@/komponenter/Beskjeder";
import { TastaturRulle } from "@/design/Tastatur";
import { Knapp, Notis, Tekst } from "@/design/Grunnelementer";
import { farge, radius, rom, TREFF } from "@/design/tema";

export default function Arrangementsside() {
  const { slug, fra } = useLocalSearchParams<{ slug: string; fra?: string }>();
  // Uten systemets header må vi selv holde innholdet klar av statuslinja.
  const insets = useSafeAreaInsets();
  const [arrangement, settArrangement] = useState<ArrangementMedAntall | null>(null);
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
      settArrangement(svar.arrangement);
      settFrivillige(svar.frivillige);
      settOppgaver(svar.oppgaver);
      settMinId(minId);
      settAnsvarligTelefon(svar.ansvarligTelefon);
      settBeskjeder(svar.beskjeder);
      settMineSvar(svar.mineSvar);
      settLest(await sistLest(slug));
      settLastefeil(null);
    } catch (f) {
      settLastefeil(f instanceof Error ? f.message : "Noe gikk galt.");
    }
  }, [slug]);

  // Hentes på nytt hver gang skjermen kommer fram igjen, så lista og
  // «du har sagt ja» er riktige når man kommer tilbake fra påmeldingen.
  useFocusEffect(
    useCallback(() => {
      last();
    }, [last]),
  );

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
            <Fakta navn={arrangement.gruppe_ider.length > 1 ? "Grupper" : "Gruppe"}>
              {arrangement.gruppe_navn}
            </Fakta>
          ) : null}
          <Fakta navn="Frivillige">{frivilligtekst(arrangement)}</Fakta>
          {arrangement.ansvarlig_navn ? (
            <Fakta navn="Ansvarlig">{arrangement.ansvarlig_navn}</Fakta>
          ) : null}
          {ansvarligTelefon ? (
            <Fakta navn="Telefon">
              <Tekst
                variant="liten"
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
          <Fakta navn="I kirkeåret" prikk={sesong.farge}>
            {sesong.navn} — {sesong.fargenavn} parament
          </Fakta>
        </View>

        {/* Påmeldingen står over beskrivelsen. Den som bare skal si ja,
              skal slippe å bla gjennom hele teksten for å finne knappen. */}
        {minId ? (
          <AlleredeMed arrangement={arrangement} />
        ) : status.apen ? (
          <View style={stil.inngang}>
            <Tekst variant="mellom" halvfet>
              Kan du hjelpe?
            </Tekst>
            <Tekst farget="myk">
              {oppgaver.length > 0
                ? "Du velger hva du vil dele og hvilke oppgaver du tar, og ser over før du sender."
                : "Du velger hva du vil dele, og ser over før du sender."}
            </Tekst>
            <View style={{ marginTop: rom.s }}>
              <Knapp
                tittel="Meld meg på"
                onPress={() => router.push(`/meld-pa/${arrangement.slug}`)}
                fyllBredde
              />
            </View>
          </View>
        ) : (
          <Stengt grunn={status.grunn} />
        )}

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
  skille: { height: 1, backgroundColor: farge.strek },
  inngang: {
    gap: rom.s,
    padding: rom.l,
    backgroundColor: farge.papir,
    borderWidth: 1,
    borderColor: farge.strek,
    borderRadius: radius.kort,
  },
});
