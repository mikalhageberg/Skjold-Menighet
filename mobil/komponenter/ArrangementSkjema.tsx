import { useCallback, useEffect, useRef, useState, type ReactNode } from "react";
import {
  ActivityIndicator,
  BackHandler,
  Image,
  StyleSheet,
  View,
} from "react-native";
import { useRouter } from "expo-router";
import {
  gjentakelseDager,
  MAKS_PLASSER,
  tilInputVerdi,
  type Arrangement,
  type ArrangementSkjemaInn,
  type Gruppe,
} from "@skjold/delt";
import { Topplinje } from "@/komponenter/Tilbakeknapp";
import { Avkryss, Felt, Knapp, Notis, Tekst } from "@/design/Grunnelementer";
import { DatoKlokkeFelt, DatoVelger, tolkKlokke } from "@/design/DatoKlokke";
import { TastaturRulle } from "@/design/Tastatur";
import { bekreft } from "@/design/bekreft";
import { mykOvergang, Trykk } from "@/design/Bevegelse";
import { farge, radius, rom, skygge, TREFF } from "@/design/tema";
import { API_BASE, hentGrupper } from "@/lib/api";
import { hentAdminprofil, hentBildeforslag, lagreAdminArrangement } from "@/lib/admin";

/**
 * Skjemaet for et arrangement i admin i appen: de samme feltene som på
 * nettsiden, og den samme lagringen (web/lib/arrangementer.ts).
 *
 * Uten `arrangement` lages et nytt, og da kan man også legge inn oppgaver
 * og gjenta det. På et som finnes, styres oppgavene på nettsiden.
 */

type Tid = { dato: string; klokke: string };
type Oppgaverad = { nokkel: number; tittel: string; beskrivelse: string; plasser: string };

/** Leser tallene, ikke skilletegnene: de kan variere mellom telefoner. */
function delTid(iso: string | null | undefined): Tid {
  const m = tilInputVerdi(iso ?? null).match(/\d+/g);
  if (!m || m.length < 5) return { dato: "", klokke: "" };
  return { dato: `${m[0]}-${m[1]}-${m[2]}`, klokke: `${m[3]}.${m[4]}` };
}

export function ArrangementSkjema({
  arrangement,
  ansvarligTelefon,
  fra,
  vedLagret,
}: {
  arrangement?: Arrangement;
  ansvarligTelefon?: string | null;
  /** Teksten på tilbakeknappen. */
  fra: string;
  vedLagret: (id: string, antall: number) => void;
}) {
  const router = useRouter();
  const nytt = !arrangement;

  const [felt, settFelt] = useState({
    tittel: arrangement?.tittel ?? "",
    ingress: arrangement?.ingress ?? "",
    beskrivelse: arrangement?.beskrivelse ?? "",
    sted: arrangement?.sted ?? "Skjold kirke",
    trengs: arrangement?.trengs ? String(arrangement.trengs) : "",
    krev_telefon: arrangement?.krev_telefon ?? false,
    krev_epost: arrangement?.krev_epost ?? false,
    ansvarlig_navn: arrangement?.ansvarlig_navn ?? "",
    ansvarlig_epost: arrangement?.ansvarlig_epost ?? "",
    ansvarlig_telefon: ansvarligTelefon ?? "",
    publisert: arrangement?.publisert ?? true,
    gruppe_ider: arrangement?.gruppe_ider ?? [],
  });
  const [starter, settStarter] = useState(() => delTid(arrangement?.starter));
  // Uten sluttid ligger startdatoen klar, så det holder å skrive klokkeslettet.
  const [slutter, settSlutter] = useState<Tid>(() =>
    arrangement?.slutter
      ? delTid(arrangement.slutter)
      : { dato: delTid(arrangement?.starter).dato, klokke: "" },
  );
  const [frist, settFrist] = useState(() => delTid(arrangement?.pamelding_stenger));
  const [oppgaver, settOppgaver] = useState<Oppgaverad[]>([]);
  const nesteNokkel = useRef(0);
  const [gjenta, settGjenta] = useState(false);
  const [hverUker, settHverUker] = useState("1");
  const [gjentaTil, settGjentaTil] = useState("");
  const [bilde, settBilde] = useState<string | null | undefined>(undefined);

  const [grupper, settGrupper] = useState<Gruppe[] | null>(null);
  const [gruppefeil, settGruppefeil] = useState(false);
  const [feil, settFeil] = useState<string | null>(null);
  const [lagrer, settLagrer] = useState(false);

  const hentGruppene = useCallback(() => {
    settGruppefeil(false);
    hentGrupper()
      .then(settGrupper)
      .catch(() => settGruppefeil(true));
  }, []);
  useEffect(hentGruppene, [hentGruppene]);

  type Felter = typeof felt;
  const sett = <K extends keyof typeof felt>(navn: K, verdi: (typeof felt)[K]) =>
    settFelt((f) => ({ ...f, [navn]: verdi }));

  // Alt man kan ha endret, som én tekst. Er den ulik den første, spør vi
  // før skjemaet forlates.
  const alt = JSON.stringify([
    felt, starter, slutter, frist, oppgaver, gjenta, hverUker, gjentaTil, bilde?.length ?? bilde,
  ]);
  const forst = useRef(alt);
  const endret = alt !== forst.current;

  // Et nytt arrangement får den innloggede som ansvarlig. Det regnes ikke
  // som en endring, og skriver ikke over noe man alt har rukket å skrive.
  // Får vi ikke svar, står feltene tomme og kan fylles ut for hånd.
  useEffect(() => {
    if (!nytt) return;
    let aktiv = true;
    hentAdminprofil()
      .then((p) => {
        if (!p || !aktiv) return;
        const fyll = (f: Felter): Felter =>
          f.ansvarlig_navn || f.ansvarlig_epost || f.ansvarlig_telefon
            ? f
            : {
                ...f,
                ansvarlig_navn: p.navn,
                ansvarlig_epost: p.epost,
                ansvarlig_telefon: p.telefon,
              };
        const [startfelt, ...resten] = JSON.parse(forst.current) as [Felter, ...unknown[]];
        forst.current = JSON.stringify([fyll(startfelt), ...resten]);
        settFelt(fyll);
      })
      .catch(() => {});
    return () => {
      aktiv = false;
    };
  }, [nytt]);

  const forTilbake = useCallback(
    (ga: () => void) => {
      if (lagrer) return;
      if (!endret) return ga();
      bekreft(
        "Forlate skjemaet?",
        "Det du har skrevet, blir ikke lagret.",
        "Forlat",
        ga,
        true,
      );
    },
    [endret, lagrer],
  );

  // Tilbakeknappen på Android går utenom vår egen.
  useEffect(() => {
    const lytter = BackHandler.addEventListener("hardwareBackPress", () => {
      forTilbake(() => (router.canGoBack() ? router.back() : router.replace("/")));
      return true;
    });
    return () => lytter.remove();
  }, [forTilbake, router]);

  // Sluttdatoen følger startdatoen til man har valgt en annen selv — de
  // aller fleste arrangementer varer noen timer.
  function endreStartdato(dato: string) {
    if (!slutter.dato || slutter.dato === starter.dato) settSlutter((s) => ({ ...s, dato }));
    settStarter((s) => ({ ...s, dato }));
  }

  /** Skjemaet slik serveren vil ha det, eller hva som må rettes først. */
  function les(): ArrangementSkjemaInn | string {
    if (!felt.tittel.trim()) return "Arrangementet trenger et navn.";
    const start = tolkKlokke(starter.klokke);
    if (!starter.dato || !start) return "Velg dato og klokkeslett for når det starter.";

    const slutt = tolkKlokke(slutter.klokke);
    if (slutter.klokke.trim() && !slutt) return "Klokkeslettet for når det slutter, er ikke gyldig.";
    if (slutt && !slutter.dato) return "Velg datoen det slutter.";
    const stenger = tolkKlokke(frist.klokke);
    if ((frist.dato || frist.klokke.trim()) && !(frist.dato && stenger))
      return "Fristen trenger både dato og klokkeslett. Skal det ikke være noen frist, må begge stå tomme.";

    const fraTid = `${starter.dato}T${start}`;
    const tilTid = slutt ? `${slutter.dato}T${slutt}` : "";
    if (tilTid && tilTid <= fraTid) return "Arrangementet må slutte etter at det har startet.";

    const trengs = felt.trengs.trim() ? Number(felt.trengs) : null;
    if (trengs !== null && (!Number.isInteger(trengs) || trengs < 1))
      return "Hvor mange som trengs, må være et helt tall, eller stå tomt.";
    for (const o of oppgaver) {
      const plasser = Number(o.plasser);
      if (!o.tittel.trim() && o.beskrivelse.trim())
        return "En av oppgavene har beskrivelse, men mangler navn.";
      if (o.tittel.trim() && (!Number.isInteger(plasser) || plasser < 1 || plasser > MAKS_PLASSER))
        return `«${o.tittel.trim()}»: antall plasser må være mellom 1 og ${MAKS_PLASSER}.`;
    }
    if (gjenta && !gjentaTil) return "Velg hvor lenge arrangementet skal gjentas.";
    if (gjenta && antallGanger === 0)
      return "Gjentakelsen gir ingen datoer. Se på antall uker og sluttdatoen.";

    return {
      ...felt,
      trengs,
      starter: fraTid,
      slutter: tilTid,
      pamelding_stenger: frist.dato && stenger ? `${frist.dato}T${stenger}` : "",
      bilde,
      ...(nytt
        ? {
            oppgaver: oppgaver.map((o) => ({
              tittel: o.tittel,
              beskrivelse: o.beskrivelse,
              plasser: Number(o.plasser),
            })),
            gjenta: gjenta ? { hverUker: Number(hverUker), til: gjentaTil } : null,
          }
        : {}),
    };
  }

  function trykkLagre() {
    const inn = les();
    if (typeof inn === "string") return settFeil(inn);
    settFeil(null);
    // Første publisering sender et pushvarsel som ikke kan hentes tilbake.
    if (!inn.publisert || arrangement?.publisert) return void lagre(inn);
    const antall = inn.gruppe_ider.length;
    const navn = (grupper ?? [])
      .filter((g) => inn.gruppe_ider.includes(g.id))
      .map((g) => `«${g.navn}»`);
    const mottakere =
      antall === 0
        ? "Alle med appen"
        : navn.length === 0
          ? "De som følger gruppene i appen,"
          : `De som følger ${navn.length > 1 ? `${navn.slice(0, -1).join(", ")} eller ` : ""}${navn[navn.length - 1]} i appen,`;
    bekreft(
      gjenta && antallGanger > 1 ? `Publisere ${antallGanger} arrangementer?` : "Publisere?",
      `${mottakere} får et varsel om at det trengs frivillige. Varselet kan ikke hentes tilbake.`,
      "Publiser",
      () => lagre(inn),
    );
  }

  async function lagre(inn: ArrangementSkjemaInn) {
    settLagrer(true);
    const svar = await lagreAdminArrangement(arrangement?.id ?? null, inn);
    settLagrer(false);
    if (svar.ok) vedLagret(svar.id, svar.antall);
    else settFeil(svar.melding);
  }

  const antallGanger = gjentakelseDager(starter.dato, Number(hverUker), gjentaTil).length;

  const endreOppgave = (nokkel: number, ny: Partial<Oppgaverad>) =>
    settOppgaver((r) => r.map((o) => (o.nokkel === nokkel ? { ...o, ...ny } : o)));

  return (
    <View style={{ flex: 1 }}>
      <Topplinje fra={fra} forTilbake={forTilbake} />
      <TastaturRulle contentContainerStyle={stil.innhold}>
        <Tekst variant="mega" halvfet accessibilityRole="header">
          {nytt ? "Nytt arrangement" : "Rediger arrangementet"}
        </Tekst>

        <Bolk tittel="Hva skjer">
          <Felt
            etikett="Navn på arrangementet"
            value={felt.tittel}
            onChangeText={(v) => sett("tittel", v)}
          />
          <Bildevelger
            tittel={felt.tittel}
            eksisterende={
              arrangement?.bilde_generert
                ? `${API_BASE}/api/offentlig/bilde/${arrangement.id}?v=${encodeURIComponent(arrangement.bilde_generert)}`
                : null
            }
            bilde={bilde}
            onEndre={settBilde}
          />
          <Felt
            etikett="Kort beskrivelse"
            hjelp="Én eller to setninger om hva de frivillige skal gjøre. Dette står i lista, og er ofte alt folk leser før de bestemmer seg."
            value={felt.ingress}
            onChangeText={(v) => sett("ingress", v)}
            maxLength={180}
            multiline
          />
          <Felt
            etikett="Full tekst"
            hjelp="Hva oppgaven går ut på, når man må møte, og hvor lenge man må regne med å bli. Blank linje mellom avsnitt."
            value={felt.beskrivelse}
            onChangeText={(v) => sett("beskrivelse", v)}
            multiline
            style={{ minHeight: 140, textAlignVertical: "top" }}
          />
        </Bolk>

        <Bolk tittel="Når og hvor">
          <DatoKlokkeFelt
            etikett="Starter"
            dato={starter.dato}
            klokke={starter.klokke}
            onDato={endreStartdato}
            onKlokke={(klokke) => settStarter((s) => ({ ...s, klokke }))}
          />
          <DatoKlokkeFelt
            etikett="Slutter"
            hjelp="La klokkeslettet stå tomt hvis det ikke er bestemt."
            dato={slutter.dato}
            klokke={slutter.klokke}
            onDato={(dato) => settSlutter((s) => ({ ...s, dato }))}
            onKlokke={(klokke) => settSlutter((s) => ({ ...s, klokke }))}
          />
          <Felt etikett="Sted" value={felt.sted} onChangeText={(v) => sett("sted", v)} />
        </Bolk>

        {nytt ? (
          <Bolk tittel="Gjentakelse">
            <Avkryss
              merket={gjenta}
              onEndre={(v) => {
                mykOvergang();
                settGjenta(v);
              }}
              tekst="Gjenta dette arrangementet"
              hjelp="Lager flere like arrangementer på rad. Hvert av dem kan endres for seg etterpå."
            />
            {gjenta ? (
              <>
                <Felt
                  etikett="Antall uker mellom hver gang"
                  value={hverUker}
                  onChangeText={settHverUker}
                  keyboardType="number-pad"
                  maxLength={2}
                />
                <View style={{ gap: rom.xs }}>
                  <Tekst halvfet>Til og med</Tekst>
                  <DatoVelger
                    etikett="Gjentas til og med"
                    verdi={gjentaTil}
                    onEndre={settGjentaTil}
                    apneVed={starter.dato}
                  />
                </View>
                {starter.dato && gjentaTil ? (
                  <Tekst variant="liten" farget="myk" accessibilityLiveRegion="polite">
                    {antallGanger === 0
                      ? "Ingen datoer å lage. Se på antall uker og sluttdatoen."
                      : antallGanger === 1
                        ? "Dette lager bare det ene arrangementet. Sluttdatoen er før neste gang."
                        : `Dette lager ${antallGanger} arrangementer.`}
                  </Tekst>
                ) : null}
              </>
            ) : null}
          </Bolk>
        ) : null}

        <Bolk tittel="Grupper">
          <Tekst variant="liten" farget="myk">
            Velg så mange du vil. Varselet om at det trengs folk, går bare til dem som har valgt
            minst én av gruppene i appen. Velger du ingen, går det til alle med appen.
          </Tekst>
          {gruppefeil ? (
            <Notis tone="fare">
              <Tekst>Fikk ikke hentet gruppene.</Tekst>
              <Knapp tittel="Prøv igjen" variant="stille" onPress={hentGruppene} />
            </Notis>
          ) : !grupper ? (
            <ActivityIndicator color={farge.granMyk} />
          ) : (
            <View>
              {grupper.map((g) => (
                <Avkryss
                  key={g.id}
                  merket={felt.gruppe_ider.includes(g.id)}
                  // Alltid i samme rekkefølge, så av og på igjen ikke regnes
                  // som en endring.
                  onEndre={(pa) =>
                    sett(
                      "gruppe_ider",
                      grupper
                        .map((x) => x.id)
                        .filter((x) => (x === g.id ? pa : felt.gruppe_ider.includes(x))),
                    )
                  }
                  tekst={g.navn}
                />
              ))}
            </View>
          )}
        </Bolk>

        <Bolk tittel="Frivillige">
          {nytt ? (
            <View style={{ gap: rom.m }}>
              <View style={{ gap: rom.xs }}>
                <Tekst halvfet>Oppgaver</Tekst>
                <Tekst variant="liten" farget="myk">
                  Det de frivillige kan velge mellom, for eksempel «Bake kake». Trengs det to
                  kakebakere, sett antall til 2.
                  {gjenta ? " Hver gang i serien får sine egne plasser." : ""}
                </Tekst>
              </View>
              {oppgaver.map((o, i) => (
                <View key={o.nokkel} style={stil.oppgave}>
                  <Felt
                    etikett={`Oppgave ${i + 1}`}
                    value={o.tittel}
                    onChangeText={(tittel) => endreOppgave(o.nokkel, { tittel })}
                    placeholder="F.eks. Bake kake"
                    maxLength={120}
                  />
                  <Felt
                    etikett="Antall som trengs"
                    value={o.plasser}
                    onChangeText={(plasser) => endreOppgave(o.nokkel, { plasser })}
                    keyboardType="number-pad"
                    maxLength={2}
                  />
                  <Felt
                    etikett="Kort beskrivelse (valgfritt)"
                    value={o.beskrivelse}
                    onChangeText={(beskrivelse) => endreOppgave(o.nokkel, { beskrivelse })}
                    placeholder="F.eks. Én langpanne holder"
                    maxLength={500}
                  />
                  <Trykk
                    onPress={() => {
                      mykOvergang();
                      settOppgaver((r) => r.filter((x) => x.nokkel !== o.nokkel));
                    }}
                    accessibilityRole="button"
                    accessibilityLabel={`Fjern oppgave ${i + 1}${o.tittel ? `, ${o.tittel}` : ""}`}
                    style={stil.fjern}
                  >
                    <Tekst farget="rod">Fjern oppgaven</Tekst>
                  </Trykk>
                </View>
              ))}
              <Knapp
                tittel="Legg til oppgave"
                variant="stille"
                onPress={() => {
                  mykOvergang();
                  settOppgaver((r) => [
                    ...r,
                    { nokkel: nesteNokkel.current++, tittel: "", beskrivelse: "", plasser: "1" },
                  ]);
                }}
              />
            </View>
          ) : (
            <Tekst variant="liten" farget="myk">
              Oppgavene på et arrangement som alt er opprettet, endres i admin på nettsiden.
            </Tekst>
          )}

          <Felt
            etikett="Hvor mange trengs?"
            hjelp="Lista stenger når så mange har meldt seg. La stå tomt hvis alle som vil, kan bli med. Har arrangementet oppgaver, er det de som teller."
            value={felt.trengs}
            onChangeText={(v) => sett("trengs", v)}
            keyboardType="number-pad"
            maxLength={4}
          />
          <DatoKlokkeFelt
            etikett="Frist for å melde seg"
            hjelp="La stå tomt for åpen liste fram til start."
            dato={frist.dato}
            klokke={frist.klokke}
            onDato={(dato) => settFrist((f) => (dato ? { ...f, dato } : { dato: "", klokke: "" }))}
            onKlokke={(klokke) => settFrist((f) => ({ ...f, klokke }))}
            apneVed={starter.dato}
            kanFjernes
          />
          <View>
            <Tekst halvfet>Kontaktopplysninger</Tekst>
            <Tekst variant="liten" farget="myk">
              Navn holder til vanlig. Krev bare mer når dere trenger å nå folk.
            </Tekst>
            <Avkryss
              merket={felt.krev_telefon}
              onEndre={(v) => sett("krev_telefon", v)}
              tekst="Krev telefonnummer"
              hjelp="Den enkelte velger selv om de andre frivillige får se nummeret."
            />
            <Avkryss
              merket={felt.krev_epost}
              onEndre={(v) => sett("krev_epost", v)}
              tekst="Krev e-postadresse"
              hjelp="Når dere skal sende ut informasjon i forkant."
            />
          </View>
        </Bolk>

        <Bolk tittel="Ansvarlig">
          <Tekst variant="liten" farget="myk">
            Den de frivillige skal forholde seg til. Navn og e-post står åpent på nettsiden.
            Telefonnummeret ser bare de som har meldt seg på.
          </Tekst>
          <Felt
            etikett="Navn"
            value={felt.ansvarlig_navn}
            onChangeText={(v) => sett("ansvarlig_navn", v)}
            autoCapitalize="words"
          />
          <Felt
            etikett="E-post"
            value={felt.ansvarlig_epost}
            onChangeText={(v) => sett("ansvarlig_epost", v)}
            keyboardType="email-address"
            autoCapitalize="none"
            autoCorrect={false}
          />
          <Felt
            etikett="Telefon"
            value={felt.ansvarlig_telefon}
            onChangeText={(v) => sett("ansvarlig_telefon", v)}
            keyboardType="phone-pad"
            maxLength={40}
          />
        </Bolk>

        <Bolk tittel="Publisering">
          <Avkryss
            merket={felt.publisert}
            onEndre={(v) => sett("publisert", v)}
            tekst="Vis arrangementet for alle"
            hjelp="Første gang det publiseres, går det ut et varsel om at det trengs frivillige. Kladder ser bare administratorer, og de varsler ingen."
          />
        </Bolk>

        {/* Rett over knappen, der man ser når man har trykket på den. */}
        {feil ? (
          <Notis tone="fare">
            <Tekst>{feil}</Tekst>
          </Notis>
        ) : null}
        <Knapp
          tittel={
            !nytt ? "Lagre endringer" : felt.publisert ? "Opprett arrangement" : "Lagre som kladd"
          }
          onPress={trykkLagre}
          travel={lagrer}
          fyllBredde
        />
      </TastaturRulle>
    </View>
  );
}

function Bolk({ tittel, children }: { tittel: string; children: ReactNode }) {
  return (
    <View style={stil.bolk}>
      <Tekst variant="mellom" accessibilityRole="header">
        {tittel}
      </Tekst>
      {children}
    </View>
  );
}

/* ── Bildet ──────────────────────────────────────────────────────────── */

/** Tre AI-forslag ut fra navnet, som på nettsiden. Bare det valgte sendes inn. */
function Bildevelger({
  tittel,
  eksisterende,
  bilde,
  onEndre,
}: {
  tittel: string;
  eksisterende: string | null;
  /** undefined = ikke rørt, null = fjernet, ellers det valgte forslaget. */
  bilde: string | null | undefined;
  onEndre: (bilde: string | null | undefined) => void;
}) {
  const [forslag, settForslag] = useState<string[]>([]);
  const [lager, settLager] = useState(false);
  const [feil, settFeil] = useState<string | null>(null);
  const vist = bilde === undefined ? eksisterende : bilde;

  async function generer() {
    settFeil(null);
    settLager(true);
    const svar = await hentBildeforslag(tittel);
    settLager(false);
    if (!svar.ok) return settFeil(svar.feil);
    settForslag(svar.dataUrler);
    onEndre(svar.dataUrler[0]);
  }

  return (
    <View style={{ gap: rom.s }}>
      <View style={{ gap: rom.xs }}>
        <Tekst halvfet>Bilde</Tekst>
        <Tekst variant="liten" farget="myk">
          Valgfritt. Lages med AI ut fra navnet på arrangementet, og du får tre forslag å velge
          mellom.
        </Tekst>
      </View>
      {vist ? (
        <Image source={{ uri: vist }} style={stil.bilde} accessibilityLabel="Valgt bilde" />
      ) : null}
      {forslag.length > 0 ? (
        <View style={stil.forslag} accessibilityRole="radiogroup">
          {forslag.map((url, i) => (
            <Trykk
              key={i}
              onPress={() => onEndre(url)}
              accessibilityRole="radio"
              accessibilityState={{ selected: bilde === url }}
              accessibilityLabel={`Forslag ${i + 1}`}
              style={[stil.valg, bilde === url && { borderColor: farge.gran }]}
            >
              <Image source={{ uri: url }} style={stil.smatt} />
            </Trykk>
          ))}
        </View>
      ) : null}
      {feil ? (
        <Tekst variant="liten" farget="rod">
          {feil}
        </Tekst>
      ) : null}
      {lager ? (
        <Tekst variant="liten" farget="myk" accessibilityLiveRegion="polite">
          Lager tre forslag. Det kan ta et halvt minutt.
        </Tekst>
      ) : null}
      <Knapp
        tittel={vist || forslag.length > 0 ? "Lag tre nye forslag" : "Lag bilde med AI"}
        variant="stille"
        onPress={generer}
        travel={lager}
        deaktivert={!tittel.trim()}
      />
      {!tittel.trim() ? (
        <Tekst variant="liten" farget="myk">
          Skriv inn navnet på arrangementet først.
        </Tekst>
      ) : null}
      {vist && !lager ? (
        <Trykk
          onPress={() => {
            settForslag([]);
            onEndre(eksisterende ? null : undefined);
          }}
          accessibilityRole="button"
          style={stil.fjern}
        >
          <Tekst farget="rod">Fjern bildet</Tekst>
        </Trykk>
      ) : null}
    </View>
  );
}

const stil = StyleSheet.create({
  innhold: { padding: rom.l, paddingBottom: rom.xxxl, gap: rom.xl },
  bolk: {
    gap: rom.l,
    borderTopWidth: 1,
    borderTopColor: farge.strek,
    paddingTop: rom.l,
  },
  oppgave: {
    gap: rom.m,
    padding: rom.l,
    borderRadius: radius.kort,
    backgroundColor: farge.papir,
    ...skygge.kort,
  },
  fjern: { minHeight: TREFF, justifyContent: "center", alignSelf: "flex-start" },
  bilde: { width: "100%", aspectRatio: 16 / 9, borderRadius: radius.kort },
  forslag: { flexDirection: "row", gap: rom.s },
  valg: { flex: 1, borderWidth: 3, borderColor: "transparent", borderRadius: radius.kort },
  smatt: { width: "100%", aspectRatio: 16 / 9 },
});
