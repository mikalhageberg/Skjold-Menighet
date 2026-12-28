import { useCallback, useState } from "react";
import type { Gruppe } from "@skjold/delt";
import { Alert, StyleSheet, View } from "react-native";
import { useFocusEffect, useRouter } from "expo-router";
import { klokka, nartid, sesongFor } from "@skjold/delt";
import { hentGrupper, meldAv } from "@/lib/api";
import { hentMineGrupper } from "@/lib/grupper";
import { glem, hentMine, type MinPamelding } from "@/lib/lager";
import { hentProfil, type Profil } from "@/lib/profil";
import { useAdmin } from "@/lib/admin";
import { Faneside } from "@/komponenter/Faneside";
import { Datorute } from "@/komponenter/Glass";
import { Inn, mykOvergang, Trykk } from "@/design/Bevegelse";
import { useTekstskala } from "@/design/tekstskala";
import { Knapp, Tekst } from "@/design/Grunnelementer";
import { Personvernlenke } from "@/komponenter/Personvernlenke";
import { farge, radius, rom, skygge, TREFF } from "@/design/tema";

/**
 * Vaktene telefonen husker at du har sagt ja til. Ingen innlogging — lista
 * bor på telefonen, og er der for å svare på «hva var det jeg sa ja til?»
 *
 * Det er også herfra man melder avbud. Da går det ut et varsel til de andre
 * med appen om at det trengs en avløser, så ingen trenger å ringe rundt.
 */
export default function Mine() {
  const router = useRouter();
  const admin = useAdmin();
  const { stor } = useTekstskala();
  const [mine, settMine] = useState<MinPamelding[] | null>(null);
  const [profil, settProfil] = useState<Profil | null>(null);
  const [avmelder, settAvmelder] = useState<string | null>(null);
  const [mineGrupper, settMineGrupper] = useState<string[] | null>(null);
  const [alleGrupper, settAlleGrupper] = useState<Gruppe[]>([]);

  useFocusEffect(
    useCallback(() => {
      hentMine().then(settMine);
      hentProfil().then(settProfil);
      hentMineGrupper().then(settMineGrupper);
      // Navnene på gruppene. Uten nett står bare antallet.
      hentGrupper().then(settAlleGrupper, () => {});
    }, []),
  );

  function sporAvmelding(p: MinPamelding) {
    Alert.alert(
      "Melde avbud?",
      `Du tas av lista til «${p.tittel}», og de andre med appen får beskjed om at det trengs en avløser. Du kan ikke angre selv i appen etterpå.`,
      [
        { text: "Avbryt", style: "cancel" },
        { text: "Meld avbud", style: "destructive", onPress: () => utforAvmelding(p) },
      ],
    );
  }

  async function utforAvmelding(p: MinPamelding) {
    settAvmelder(p.pameldingId);
    const svar = await meldAv(p.pameldingId);

    if (!svar.ok) {
      settAvmelder(null);
      Alert.alert("Fikk det ikke til", svar.feil);
      return;
    }

    // Kortet står med «Melder avbud …» til det er borte, så teksten ikke
    // blinker tilbake mens det toner ut.
    await glem(p.pameldingId);
    mykOvergang();
    settMine((liste) => liste?.filter((x) => x.pameldingId !== p.pameldingId) ?? liste);
  }

  const gruppenavn = (mineGrupper ?? [])
    .map((id) => alleGrupper.find((g) => g.id === id)?.navn)
    .filter(Boolean)
    .join(", ");

  // Hvem man er i denne appen, og hvilke grupper man får varsler fra. Står
  // under vaktene: det er dem man kommer hit for.
  const omDeg = (
    <Inn nr={(mine?.length ?? 0) + 1} style={stil.omDeg}>
      <Tekst variant="mellom" halvfet accessibilityRole="header">
        Om deg
      </Tekst>
      <View style={stil.panel}>
        <Rad
          navn="Du er"
          verdi={profil?.navn ?? "…"}
          onPress={() => router.push("/velkommen?rediger=1")}
          etikett={`Endre opplysningene dine. Du er registrert som ${profil?.navn ?? ""}`}
        />
        <View style={stil.skille} />
        <Rad
          navn="Du får varsler fra"
          verdi={
            mineGrupper === null
              ? "Alle grupper — du har ikke valgt ennå"
              : mineGrupper.length === 0
                ? "Ingen grupper"
                : gruppenavn || `${mineGrupper.length} grupper`
          }
          onPress={() => router.push("/grupper")}
          etikett="Endre hvilke grupper du får varsler fra"
        />
      </View>
    </Inn>
  );

  // Inngangen til admin. Liten og nederst: de fleste skal aldri hit.
  const adminlenke =
    admin.innlogget === false ? (
      <Trykk
        onPress={() => router.push("/adm/logg-inn")}
        accessibilityRole="link"
        accessibilityLabel="For administratorer: logg inn"
        style={stil.adminlenke}
      >
        <Tekst variant="liten" farget="svak">
          For administratorer: logg inn
        </Tekst>
      </Trykk>
    ) : null;

  return (
    <Faneside tittel="Mine vakter">
      {mine && mine.length === 0 ? (
        <Inn style={stil.tomt}>
          <Tekst variant="mellom" halvfet>
            Ingen vakter ennå
          </Tekst>
          <Tekst farget="myk">
            Når du sier ja til noe, samles det her — med tid, sted og oppgavene du tok.
          </Tekst>
          <View style={{ marginTop: rom.s, alignSelf: "stretch" }}>
            <Knapp
              tittel="Se hva som trenger folk"
              onPress={() => router.navigate("/")}
              fyllBredde
            />
          </View>
        </Inn>
      ) : null}

      {mine?.map((p, i) => {
        const start = new Date(p.starter);
        const melderAvbud = avmelder === p.pameldingId;
        return (
          <Inn key={p.pameldingId} nr={i} style={stil.kort}>
            <Trykk
              dypde={0.98}
              onPress={() =>
                router.push(`/arrangement/${p.slug}?fra=${encodeURIComponent("Mine vakter")}`)
              }
              accessibilityRole="button"
              accessibilityLabel={`${p.tittel}, ${nartid(start)}`}
              style={stil.kortinnhold}
            >
              <View style={stor ? stil.toppStor : stil.topp}>
                <Datorute start={start} sesongfarge={sesongFor(start).farge} />
                <View style={[{ gap: 2 }, !stor && { flex: 1 }]}>
                  <Tekst variant="liten" farget="messing" halvfet>
                    {nartid(start).replace(/^./, (b) => b.toUpperCase())}
                  </Tekst>
                  <Tekst variant="mellom" halvfet>
                    {p.tittel}
                  </Tekst>
                  <Tekst variant="liten" farget="myk">
                    kl. {klokka(start).replace(":", ".")} · {p.sted}
                  </Tekst>
                </View>
              </View>

              {p.oppgaver?.length ? (
                <View style={stil.oppgaver}>
                  <Tekst variant="liten" farget="myk">
                    {p.oppgaver.length === 1 ? "Din oppgave" : "Dine oppgaver"}
                  </Tekst>
                  {p.oppgaver.map((o) => (
                    <Tekst key={o} halvfet>
                      {o}
                    </Tekst>
                  ))}
                </View>
              ) : null}

              {p.bidrag ? (
                <View style={stil.oppgaver}>
                  <Tekst variant="liten" farget="myk">
                    Du bidrar med
                  </Tekst>
                  <Tekst halvfet>{p.bidrag}</Tekst>
                </View>
              ) : null}
            </Trykk>

            <View style={stil.skille} />
            <Trykk
              onPress={() => sporAvmelding(p)}
              disabled={melderAvbud}
              accessibilityRole="button"
              accessibilityLabel={`Meld avbud fra ${p.tittel}`}
              style={stil.avmeld}
            >
              <Tekst farget="rod" halvfet>
                {melderAvbud ? "Melder avbud …" : "Meld avbud"}
              </Tekst>
            </Trykk>
          </Inn>
        );
      })}

      {mine && mine.length > 0 ? (
        <Tekst variant="liten" farget="svak">
          Lista ligger på denne telefonen. Blir du forhindret, meld avbud over — da spør vi
          de andre for deg.
        </Tekst>
      ) : null}

      {mine ? omDeg : null}

      <Personvernlenke />

      {adminlenke}
    </Faneside>
  );
}

/** Én opplysning om deg, med «Endre» til høyre. */
function Rad({
  navn,
  verdi,
  etikett,
  onPress,
}: {
  navn: string;
  verdi: string;
  etikett: string;
  onPress: () => void;
}) {
  return (
    <Trykk
      dypde={0.985}
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={etikett}
      style={stil.rad}
    >
      <View style={{ flex: 1, gap: 2 }}>
        <Tekst variant="liten" farget="myk">
          {navn}
        </Tekst>
        <Tekst halvfet>{verdi}</Tekst>
      </View>
      <Tekst farget="messing" halvfet>
        Endre
      </Tekst>
    </Trykk>
  );
}

const stil = StyleSheet.create({
  tomt: {
    padding: rom.xl,
    gap: rom.s,
    alignItems: "flex-start",
    borderRadius: radius.kort,
    backgroundColor: farge.papir,
    ...skygge.kort,
  },
  kort: { backgroundColor: farge.papir, borderRadius: radius.kort, ...skygge.kort },
  kortinnhold: { padding: rom.l, gap: rom.m },
  topp: { flexDirection: "row", gap: rom.l, alignItems: "center" },
  toppStor: { gap: rom.m },
  oppgaver: {
    gap: 2,
    paddingHorizontal: rom.m,
    paddingVertical: rom.s,
    borderRadius: radius.liten,
    backgroundColor: farge.kalk,
  },
  skille: { height: 1, backgroundColor: farge.strekSvak, marginHorizontal: rom.l },
  avmeld: { minHeight: TREFF, alignItems: "center", justifyContent: "center" },
  omDeg: { gap: rom.m, marginTop: rom.xl },
  panel: { backgroundColor: farge.papir, borderRadius: radius.kort, ...skygge.kort },
  rad: {
    flexDirection: "row",
    alignItems: "center",
    gap: rom.m,
    paddingVertical: rom.m,
    paddingHorizontal: rom.l,
    minHeight: 68,
  },
  adminlenke: { alignSelf: "flex-start", minHeight: TREFF, justifyContent: "center" },
});
