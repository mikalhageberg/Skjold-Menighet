# Skjold menighet

Erstatter ringerunden. Menigheten legger ut det som trenger frivillige, folk med
appen får beskjed, og alle ser hele tiden hvem som har meldt seg — også når noen
melder avbud og det trengs en avløser.

Tre deler i ett arbeidsområde:

| Mappe | Hva | Kjøres med |
| --- | --- | --- |
| `mobil/` | Appen til App Store og Google Play (Expo SDK 54 / React Native 0.81) | `npm run mobil` |
| `web/` | Nettsiden og admin (Next.js) — dette er det Railway kjører | `npm run web` |
| `delt/` | Kirkeåret, datoformat, datamodell og regler — brukes av begge | — |

Appen snakker med `web/` over et lite offentlig API. Det er bare ett sted som
kjenner databasen, og ingen nøkler ligger i appen.

Ordbruk: et **arrangement** er noe det trengs folk til, og en **påmelding** er én
frivillig som har sagt ja til det. Et arrangement kan ha **oppgaver** — «Bake kake»,
«Rydde» — som de frivillige velger mellom, og høre til en eller flere **grupper** —
kirkekaffe, seniortreff, forsangere — som bestemmer hvem som får varsel om det. Man
melder bare på seg selv.

## Kom i gang

```bash
npm install
```

Så, i to terminaler:

```bash
npm run web
```

```bash
npm run mobil
```

`npm run web` starter nettsiden og API-et på `http://localhost:3000`.
`npm run mobil` starter Expo — trykk `i` for iOS-simulator, `a` for Android,
eller `w` for å se appen i nettleseren.

Appen ligger på **SDK 54** fordi det er versjonen Expo Go på telefonen kjører.
Expo Go støtter bare én SDK om gangen, så hopper dere opp en versjon, må Expo Go
oppdateres i takt — eller dere går over til en development build.

Uten miljøvariabler kjører alt i **demomodus**: eksempeldata i minnet, admin åpen
uten innlogging, og e-post logges til konsollen i stedet for å sendes. Det er nok
til å se og teste hele flyten. Alt forsvinner når serveren stopper.

### Appen mot en telefon

`localhost` finnes ikke på telefonen. Kjører du appen på et fysisk apparat, sett
maskinens IP-adresse på nettverket:

```bash
EXPO_PUBLIC_API_BASE=http://192.168.1.42:3000 npm run mobil
```

## Appen

- **Velkomsten** — første gang appen åpnes spør vi om ett: hva heter du. Ingen
  konto, ingen kode, ingen passord. Navnet blir liggende på telefonen og fyller
  ut skjemaene siden. Telefon og e-post er frivillig her, og kan endres når
  som helst under Mine vakter. Det er også her vi ber om lov til å sende varsler.
- **Vi trenger deg** — én oppgave per kort, gruppert etter måned. Datoen står
  i en glassrute i den liturgiske fargen for tiden i kirkeåret. Under står hvor mange
  som mangler, i rødt når oppgaven er nær i tid og fortsatt ikke er dekket.
- **Grupper.** Etter navnet i velkomsten velger man hvilke grupper man vil høre
  fra, så mange man vil. Det kan endres under Mine vakter. Valget ligger på
  telefonen og sendes inn sammen med push-tokenet.
- **Å si ja uten innlogging** går i steg, som en karusell: først hva man vil dele
  (telefon og e-post er av med mindre arrangementet krever dem), så hvilke
  oppgaver man tar, og til slutt en oversikt. Uten oppgaver hoppes det steget
  over. Man blar med knapper, ikke sveip — et sveip er usynlig til man vet om det.
- **Oppgaver som er tatt, kan ikke tas av andre.** Hver oppgaveplass er én rad i
  `oppgaver`, og den tas med en betinget oppdatering i samme transaksjon som
  påmeldingen. Var en oppgave tatt mens man valgte, lagres ingenting, og appen
  henter lista på nytt og lar en velge igjen. Trengs det to kakebakere, har
  oppgaven to plasser; appen viser den som én oppgave med «1 av 2 plasser ledig».
  Avbud gjør oppgavene ledige igjen.
- **Hvem har meldt seg** står åpent på hvert arrangement, hele tiden: navn og
  hvilke oppgaver hver enkelt har tatt.
- **Telefonnumre deles bare mellom dem som deler vakta.** Tre ting må stemme
  samtidig før et nummer vises: hun har oppgitt nummeret, krysset av for å vise
  det til de andre, og den som spør står selv på lista. Da er nummeret ett trykk fra en
  samtale, så to som skal samarbeide kan avtale seg imellom uten å gå veien om
  den ansvarlige. E-postadresser deles aldri.
- **Mine vakter** — lista ligger på telefonen, ingen konto trengs. Herfra melder
  man også avbud.
- **Legg i kalenderen** — vakta inn i telefonens egen kalender med påminnelse.

### De tre varslene

Push er den eneste veien menigheten når folk av seg selv. Derfor er det få og
korte varsler, og ingen av dem er e-post:

| Når | Hvem får det |
| --- | --- |
| Det er lagt ut noe nytt som trenger folk | Telefonene som følger minst én av gruppene arrangementet hører til. Én gang per arrangement — en hel serie deler ett varsel |
| Noen har meldt avbud | De som følger minst én av gruppene, unntatt hun som meldte avbud og de som alt står på lista |
| Dagen før en vakt du har sagt ja til | Bare du |

Har arrangementet ingen gruppe, går de to første til alle med appen. En telefon
som **aldri har valgt grupper** — typisk en med en eldre versjon av appen — får
varsler fra alle grupper, så ingen blir stille over natta når dette rulles ut.
Har man valgt, og valgt bort alt, får man bare påminnelsen om sine egne vakter.

**Den ansvarlige** får i tillegg varsel om sine egne arrangementer: når noen melder
seg på, melder avbud eller skriver til henne (`web/lib/ansvarligvarsel.ts`). Det
går til telefonene der hun er logget inn som admin i appen — push-koden ligger på
innloggingen i `admin_okter`, og forsvinner når hun logger ut. Et arrangement er
ikke knyttet til en bruker, så den ansvarlige er administratoren med samme e-post
som `ansvarlig_epost`, eller samme navn når adressen mangler. Er den ansvarlige
ikke administrator, går det ikke noe varsel. Varslene har ikke med navn, for de går
gjennom Expo. Det hun gjør selv, får hun ikke varsel om, og det går høyst 20 i timen
per arrangement.

I tillegg kan de ansvarlige sende egne varsler fra **varslingssenteret** i admin —
se under.

Avbudsvarselet er grunnen til at avbud er en knapp og ikke en telefonsamtale: den
som blir forhindret slipper å ringe rundt etter en avløser selv.

Fordi de to første varslene skal nå dem som *ikke* har sagt ja til noe ennå, melder
telefonen seg inn med `POST /api/offentlig/enheter` ved hver oppstart — ikke først
når noen melder seg på noe. Vi lagrer ingenting om personen, bare Expo-tokenet.
Sier man nei til varsler, virker resten av appen som før.

**Varsler-fanen** i appen samler alt telefonen har fått de siste 30 dagene, så
et varsel som ble sveipet bort ikke er borte for godt. Telefonen får ikke kjørt
noe når et varsel kommer mens appen er lukket, så det er serveren som husker:
`sendVarsel` lagrer hvert varsel i `varsler`, og push-kodene det faktisk kom fram
til i `varsel_mottakere`. Appen henter sine med `POST /api/offentlig/varsler`
(koden i kroppen, ikke i adressen) og legger det siste den fikk på telefonen, så
lista vises uten nett. Hva som er lest, vet bare telefonen. Timesjobben sletter
varsler om et arrangement 30 dager etter arrangementet (koblet på `slug`), og
andre varsler 30 dager etter at de ble sendt. Er arrangementet slettet, gjelder
regelen for varsler uten arrangement. Henteren ser bort fra utgåtte varsler
uansett, og sender med `utloper` så appen rydder likt på telefonen. Varsler sendt
før dette kom på plass, finnes ikke i lista.

### Hva det krever å melde seg

Navn er alt som kreves, pluss minst én oppgave når arrangementet har oppgaver.
Trenger en oppgave mer, krysser den ansvarlige av for **Krev telefonnummer** eller
**Krev e-postadresse**, og da må det være med. Ellers velger den frivillige selv i
første steg om nummer og e-post skal deles — begge er av til man slår dem på. Har
man fylt inn nummeret sitt én gang, ligger det klart neste gang.

Dette er et bevisst valg: hvert felt til er en terskel for dem som synes mobil er
vanskelig, og det er den gruppa appen er til for.

### Bygge og sende inn

Krever [Expo-konto](https://expo.dev) og `npm i -g eas-cli`.

```bash
cd mobil && eas init
```

Det setter `extra.eas.projectId` i `app.json`. Bytt så `EXPO_PUBLIC_API_BASE`
i `eas.json` til den ekte adressen til nettsiden, og bygg:

```bash
eas build --profile produksjon --platform all
```

```bash
eas submit --profile produksjon --platform all
```

Fire profiler i `eas.json`: `utvikling` (development client mot localhost),
`simulator` (kjører i iOS-simulatoren, og er den eneste som ikke krever et
betalt Apple-medlemskap), `test` (intern distribusjon) og `produksjon` (til
butikkene).

### Oppdatere appen over lufta

**Serveren først, så appen.** Trenger appen noe nytt fra API-et — som gruppene
(`/api/offentlig/grupper`) og oppgavene — må `web/` være rullet ut på Railway før
oppdateringen sendes. Appen tåler en eldre server (gruppevalget sier fra og lar
en gjøre det senere, og et arrangement uten oppgaver melder man seg på som før),
men da får ingen glede av det nye før serveren er oppe.

Endringer som bare er JavaScript og bilder — tekst, oppsett, feilrettinger —
kan sendes rett til telefonene med EAS Update, uten nytt bygg og uten å vente på
App Store eller Google Play. Appen henter oppdateringen når den åpnes, og tar
den i bruk neste gang den startes.

```bash
npm run oppdater -- "Større tekst uten avkutting"
```

Skriptet (`mobil/verktoy/send-oppdatering.mjs`) sjekker først at native-koden er
den samme som i siste produksjonsbygg, ved å sammenligne fingeravtrykket for
Android og iOS. Er noe native endret — en ny modul, en ny tillatelse, noe i
`app.json` som havner i selve appen — stopper det, for en oppdatering som
trenger native-kode appen ikke har, krasjer den ved oppstart hos alle som får
den. Da må `version` i `app.json` økes og appen bygges og sendes inn på nytt.
Vil du bare se om det er trygt, uten å sende noe:

```bash
npm run oppdater -- --sjekk
```

Det sender også med miljøvariablene fra produksjonsprofilen i `eas.json`.
`eas update` leser dem ikke selv, men tar det som ligger i skallet — og en
`EXPO_PUBLIC_API_BASE` som peker på en maskin på hjemmenettet ville ellers gått
ut til alle.

Kommandoen ligger i rot-`package.json`, ikke i `mobil/`. Skriptene i
`mobil/package.json` er med i fingeravtrykket, så å legge den der ville i seg
selv gjort at ingen oppdatering passet til byggene som er ute.

**Dette trenger dere før innsending:**

- Apple Developer Program, 99 USD i året, og en App Store Connect-app med
  pakke-id `no.skjoldmenighet.app`.
- Google Play Developer, 25 USD én gang.
- Personvernerklæringen ligger på `/personvern`, og appen lenker dit fra
  velkomsten og fra Mine vakter — Apple krever at den er å finne inne i appen,
  ikke bare i butikkoppføringen. Den bør leses av noen som kan personvern før
  dere sender inn, og må endres i samme slengen som dere endrer hva som lagres
  eller deles.
- **Arrangementer slettes av seg selv** 30 dager etter at de er ferdige, med
  påmeldinger, beskjeder og svar (`ARRANGEMENT_DAGER` i `delt/src/typer.ts`).
  Det samme står i personvernerklæringen, så endrer dere det ene, må dere endre
  det andre.
- **Serveren står i Amsterdam**, innenfor EØS. Flytter dere den ut igjen, må
  personvernerklæringen endres i samme slengen — og overføringen trenger da et
  grunnlag.
- Skjermbilder. Apple godtar bare noen få eksakte pikselstørrelser, og avviser
  alt annet med «dimensions are wrong». Ta bildene på telefonen og kjør dem
  gjennom:

  ```bash
  python3 verktoy/skjermbilder.py ~/Desktop/*.PNG
  ```

  Den skalerer til 1284 × 2778 og klipper midtstilt — noen få piksler i kanten,
  ingen strekking. Andre mål står i `--hjelp`.

Ikonene ligger i `mobil/assets/`, og nettsidens i `web/app/icon.png`. Alle lages av
`mobil/verktoy/lag-ikoner.py`.
Grafikken butikkene vil ha, men som ikke ligger i appen — Play-ikonet på 512 og
promografikken på 1024 × 500 — lages av `mobil/verktoy/lag-butikkgrafikk.py` og
havner i `verktoy/butikk/`, utenfor git. Butikkgrafikken og flygebladet
låner kirka fra ikon-skriptet, så merket bare finnes ett sted.
Merket er Skjold kirke sett forfra, med kirkeåret som glass i korsvinduet.

**Om Apples «minimum functionality»:** Apple avviser apper som bare er en
nettside i et skall. Push-varsler og kalenderintegrasjon er grunnen til at dette
er en app og ikke bare nettsiden — nevn dem i innsendingsnotatet. Avbudsvarselet
er det tydeligste eksemplet: det er hele grunnen til at appen finnes.

## Nettsiden og admin

Samme innhold som appen, for dem som ikke laster ned noe — også lista over hvem
som har meldt seg. Fra nett får man ingen varsler; det er appen som gjør det.
Admin ligger på `/admin`: hvor mange som mangler, frivilliglista med kontakt-
opplysninger, nedlasting som Excel-fil, meldingsutsending og skjema for å
opprette og redigere arrangementer. Arrangementer slettes fra lista
under **Alle arrangementer** — man trenger ikke åpne dem først.

**Grupper og oppgaver.** Et arrangement kan høre til flere grupper; de krysses
av øverst i skjemaet, og ligger i `arrangement_grupper`. Eldre versjoner av appen
kjenner bare til én gruppe, og viser et arrangement med flere for alle. Gruppene ligger fast i databasen og legges inn av migreringen
(`web/scripts/migrer.mjs`) — vil dere ha flere, legg dem til i lista der. Oppgaver
legges inn i skjemaet når arrangementet opprettes (en serie får egne plasser hver
gang), og styres etterpå på arrangementssiden i admin: **Én plass til** lager en
kopi, **Én plass færre** fjerner en ledig, og teksten kan endres for alle plassene
samtidig. Plasser noen har tatt, kan ikke fjernes — meld av den frivillige først,
så får hun vite det.

**Varslingssenteret** (`/admin/varsler`) sender pushvarsler den ansvarlige skriver
selv: til alle med appen, til en eller flere grupper, eller til dem som står på
lista til ett arrangement. Det står hvor mange telefoner det gjelder, og det spørres
én gang til før det sendes. Alt som er sendt, lagres i `utsendinger` og vises under
skjemaet, med hvem som sendte det.

### Admin i appen

Administratorer kan logge inn i appen med det samme brukernavnet og passordet
som på `/admin` (lenken står nederst under *Mine vakter*). Da får appen en fjerde
fane, **Admin**, med arrangementene som kommer og den siste uka. Under hvert
arrangement står alle påmeldte med telefon og e-post, med knapper for å ringe,
sende SMS og e-post, og beskjedene og svarene. Derfra sendes beskjed til alle
påmeldte, og fra fanen et varsel til alle eller til grupper — det samme som i
admin på nettsiden, fra den samme koden (`web/lib/meldinger.ts`).

**Nytt arrangement** åpner det samme skjemaet som på nettsiden: tider, sted,
grupper, gjentakelse, oppgaver, AI-bilde, ansvarlig og publisering. Et arrangement
som finnes, kan redigeres og en kladd publiseres derfra, men oppgavene på det
endres på nettsiden. Nederst på arrangementet avlyses eller slettes det, eller
hele serien det hører til. Nettsiden og appen
lagrer gjennom den samme koden (`web/lib/arrangementer.ts`). Dato- og
klokkeslettfeltene (`mobil/design/DatoKlokke.tsx`) er ren JavaScript, så skjemaet
kan sendes over lufta.

Innloggingen gir en nøkkel som ligger i telefonens nøkkelring (`expo-secure-store`).
Serveren lagrer bare en sha256-hash av den, i `admin_okter`. Rutene ligger under
`/api/admin-app/` og krever `authorization: Bearer <nøkkel>`. En nøkkel som står
ubrukt i 60 dager, går ut; logger man ut, slettes den med en gang. Svarer
serveren 401, logger appen seg selv ut. Etter åtte feil passord på samme
brukernavn fra samme adresse stenges innloggingen i et kvarter, både i appen og på
nettsiden. I demomodus er admin i
appen åpen, som på nettsiden.

`expo-secure-store` er native kode, så dette krever nye bygg gjennom butikkene —
det kan ikke sendes over lufta. Apple vil ha en testbruker når appen sendes inn,
siden den har innlogging: lag en egen med `npm run ny-admin` og legg den inn
under *App Review Information*.

Nettadressen til et arrangement lages av tittelen og settes én gang. Den står
fast når tittelen endres senere, slik at lenker folk har delt fortsetter å virke.
Heter to arrangementer det samme, får det andre et tall bak: `/kirkekaffe-2`.

### Nedlastingssiden og den lukkede Android-testen

`/app` er sida vi deler på kirkebakken og i menighetsbladet: to knapper, laget
for en telefon holdt i én hånd. Butikklenkene er miljøvariabler
(`APP_STORE_URL`, `GOOGLE_PLAY_URL`), ikke kode — App Store-lenken finnes ikke
før appen er godkjent, og Play-lenken byttes den dagen testen går over til åpen
utgivelse. Mangler en av dem, faller knappen bort i stedet for å lenke til
ingenting.

iPhone går rett i App Store. Android kan ikke det så lenge appen ligger i lukket
test: Google slipper bare inn adresser som er lastet opp i Play Console på
forhånd. Derfor åpner Android-knappen et felt for e-postadressen, og lenken
kommer på e-post etterpå. **Play-lenken vises aldri på nettsiden** — da ville
folk møtt en butikkside som ikke slipper dem inn.

Runden gjøres fra **`/android`**, bak samme innlogging som resten av admin:

1. Last ned CSV-fila. Den er én adresse per linje uten overskriftsrad, som er
   det Play Console vil ha — alt annet blir lest som en adresse og avvist.
   Fila har med **alle** adressene, også dem som er lagt inn før: Play Console
   tar bare imot én fil per liste, og en ny fil erstatter den gamle.
2. Last den opp i Play Console under *Testing → Closed testing → Testers*, i
   stedet for fila som lå der.
3. Trykk **«Lagt til alle foreløpige e-poster»**. Lenken går ut på e-post til
   dem som er nye siden sist, og de merkes som lagt inn. De som allerede har
   fått lenken, får den ikke på nytt.

Du trenger ikke se innom sida for å oppdage at noen har meldt seg. Timesjobben
sender én samlet beskjed til `VARSEL_EPOST` — «3 har bedt om Android-appen»,
med adressene og en lenke rett hit — og ingenting når det ikke er kommet noen.
Den samles opp i stedet for å gå med én gang fordi skjemaet på `/app` ligger
åpent uten innlogging: en bot ville ellers kunne fylle innboksen og bruke opp
Brevo-kvoten. Står `VARSEL_EPOST` tom, går det ingen beskjed, og `/android` sier
fra om det.

E-postene sendes én om gangen, ikke som én e-post med mange mottakere, og hver
adresse merkes først når den faktisk gikk av gårde. En adresse Brevo ikke fikk
sendt til blir stående på lista og kommer med neste gang knappen trykkes, i
stedet for å bli glemt.

Adressene ligger i tabellen `android_testere` og brukes ikke til noe annet enn
å gi tilgang til appen.

QR-koden til `/app` lages av `verktoy/lag-qr.py` (SVG til trykk, PNG til
skjerm), og plakaten som henger i kirken av `verktoy/lag-plakat.py` — A4
stående i 300 dpi, som PDF og PNG:

```bash
python3 verktoy/lag-plakat.py
```

Plakaten viser appikonet, koden og tre linjer om hvordan man skanner den. Den
sier med vilje ingenting om App Store eller lukket test: det er `/app` sin
jobb å velge riktig vei ut fra hvilken telefon man har, og en plakat på veggen
henger lenger enn appen blir stående på samme steg. Teksten ligger samlet
øverst i skriptet. Begge skriptene krever `segno`, plakaten dessuten `Pillow`
og at `npm install` er kjørt — skriftene hentes fra `node_modules`. Bildene
havner utenfor git, som butikkgrafikken.

### Databasen

SQLite — én fil, ikke en egen tjeneste å sette opp eller betale for. Fila skal
ligge på et **volum** (en persistent disk), ikke i selve koden, ellers
forsvinner den ved hver utrulling.

```bash
npm run db:migrer
```

Leser `database/schema.sql` og setter opp tabellene i fila `DATABASE_PATH`
peker på. Trygt å kjøre om igjen; alt er «if not exists», så data som ligger
der blir stående. På Railway kjøres den av seg selv ved hver utrulling, så
skjemaendringer følger med koden.

Migreringen døper også om kolonnene fra den gamle modellen — `kapasitet` ble
`trengs`, `kontakt_navn` ble `navn`, `melding` ble `bidrag` — uten å miste noe,
og merker arrangementer som alt lå der som «allerede varslet», så ingen får
tolv varsler første gang den nye koden ruller ut. Tabellen `deltakere` hører til
modellen der én kunne melde på flere, og røres ikke. Er dere ferdige med
innholdet: `drop table deltakere;`

Uten `DATABASE_PATH` kjører appen i **demomodus** med eksempeldata i minnet, og
admin er åpen uten innlogging. Da virker `npm run web` før noe er satt opp.
Lokalt holder det å peke den på en mappe i prosjektet, f.eks.
`./data/skjold.db` — mappa opprettes automatisk.

#### Administratorer

```bash
npm run ny-admin
```

Legger til den **første** administratoren, som blir superadmin. Den spør om
brukernavn, navn og passord. Kjører du den med et brukernavn som finnes, settes
nytt passord i stedet, og du kan gjøre personen til superadmin. Et nytt passord
logger personen ut overalt, både på nettsiden og i appen.

Resten inviteres på nettsiden: en superadmin skriver e-postadressen på
`/admin/administratorer`, velger om den nye også skal være superadmin, og den nye får en lenke for å oppgi navn og telefon og
velge passord. E-postadressen blir brukernavnet. Lenken virker i sju dager og bare
én gang, og databasen har bare en hash av den (`admin_invitasjoner`). Går ikke
e-posten, vises lenken for superadmin, så den kan sendes for hånd. Koden ligger i
`web/lib/administratorer.ts`.

Veiledningen til nye administratorer ligger ved e-posten, fra `web/vedlegg/`.
Endres teksten i `verktoy/adminveiledning.html`, lages PDF-en på nytt med
`python3 verktoy/lag-adminveiledning.py`, og fila i `web/vedlegg/` committes.

Superadmin fjerner administratorer fra den samme siden, men ikke seg selv. Den som
fjernes, er ute med en gang, både på nettsiden og i appen, og ubrukte invitasjoner hun har
sendt, trekkes tilbake; arrangementene blir stående.

Finnes det ingen superadmin når migreringen kjører, blir det den som ble lagt til
først. Passord lagres aldri, bare en argon2-hash.

Navn, e-post og telefon fylles ut som ansvarlig på nye arrangementer, på nettsiden
og i appen. Hver administrator endrer sine egne under **Mine opplysninger**
(`/admin/meg`). Telefonnummeret til den ansvarlige sendes bare til admin og til dem
som selv står på lista, i appen — det ligger derfor ikke i typen `Arrangement`.

#### Om sikkerheten

Bare serveren har databasefila. Verken nettleseren eller appen ser den, så det
finnes ingen vei utenom serveren til det som ligger der. Innloggingen er Auth.js
med økten i en signert cookie.

Vær klar over hva som *med vilje* er åpent: navnene på frivilliglista, og hva
hver enkelt bidrar med, ligger på `/api/offentlig/arrangementer/{slug}` og på
arrangementssiden, uten innlogging. Det er lesbart for alle som kjenner
adressen. Det er prisen for en app helt uten kontoer, og den er tatt med vilje.

**Telefonnumrene er ikke en del av det.** De krever tre ting samtidig:

1. den frivillige har oppgitt nummeret (fordi arrangementet krever det, eller
   fordi hun valgte å dele det),
2. hun har krysset av for å vise det til de andre (`del_nummer` på påmeldingen,
   avslått som standard),
3. og den som spør står selv på lista.

Det siste vises ved å sende sin egen påmeldings-id i `x-pamelding-id`. Den ligger
bare på telefonen til den som har sagt ja, og er det nærmeste en nøkkel vi har.
Den er ingen ekte innlogging — den som får tak i en gyldig id, kommer inn — men
den skiller den som deler vakta fra hvem som helst, og det er skillet som betyr
noe her.

Arrangementssidene på nett er merket `noindex`. De navngir folk, og skal ikke
kunne søkes opp på navnet til en frivillig. Forsiden indekseres som før; den
viser hva som skjer, uten navn. Numrene skrives aldri inn i HTML-en i det hele
tatt, bare i API-svaret til appen.

E-postadresser deles aldri; de brukes bare til utsending fra admin.

### Beskjeder fra den ansvarlige

Hvert arrangement har en beskjedtavle i appen, ikke en gruppechat. Den
ansvarlige skriver fra arrangementet i admin («Beskjeder til de påmeldte»), og
beskjeden

- blir liggende på arrangementet i appen hos alle påmeldte,
- går ut som pushvarsel til telefonene deres,
- kan i tillegg sendes på e-post til dem som har oppgitt adresse (de som
  meldte seg på nett har ingen app å se den i).

Et varsel fra varslingssenteret til «alle som er påmeldt et arrangement» blir
også lagret som en beskjed på arrangementet.

I appen har beskjedene en egen skjerm (`mobil/app/beskjeder/[slug].tsx`), satt
opp som en meldingsapp: den ansvarlige til venstre, det man selv skriver til
høyre, og skrivefeltet nederst. Arrangementssiden viser bare den siste
meldingen og «ny beskjed» når noe er kommet siden man sist åpnet skjermen
(husket på telefonen). Et trykk på et beskjedvarsel åpner skjermen direkte.
Admin viser den samme samtalen speilvendt.

De frivillige kan svare den ansvarlige fra appen, men ikke hverandre. Svaret
står i admin, den ansvarlige får et pushvarsel om det, og timesjobben sender alt som er kommet inn på ett arrangement i
én e-post til `ansvarlig_epost` (eller `VARSEL_EPOST` når den mangler). Uten
Brevo blir svarene bare liggende i admin.

Vil hun ikke ha e-posten, krysser hun av for **Bare varsel i appen, ikke e-post**
under **Mine opplysninger** på nettsiden, eller skrur på bryteren **Bare varsel i appen**
nederst på Admin-fanen i appen
(`kun_app` i `administratorer`). Svaret merkes da som varslet idet Expo har tatt imot
pushvarselet, så timesjobben lar det ligge. Er ingen telefon logget inn, eller
feiler varselet, går e-posten likevel. Påmeldinger og avbud har aldri gitt e-post.

Tilgangen styres på samme måte som telefonnumrene: beskjedene følger med
API-svaret, og svar kan sendes, bare med en gyldig påmeldings-id i
`x-pamelding-id`. Navnet på et svar hentes fra påmeldingen, ikke fra appen, og
hver påmelding kan sende høyst 20 svar i døgnet. Beskjeder og svar slettes
sammen med arrangementet, 30 dager etter at det er ferdig.

Det ble valgt bort å lage en ekte gruppechat. Uten innlogging kan hvem som helst
skrive i et hvilket som helst navn, de eldre som blir meldt på av andre ville
ikke vært med, og App Store og Google Play krever rapportering, blokkering og
moderering av innhold brukerne skriver til hverandre.

Dette er teknikken. Selve personvernvurderingen — og personvernerklæringen
butikkene krever — hører hjemme hos menigheten som behandlingsansvarlig, og bør
nevne uttrykkelig at numre kan vises til andre frivillige.

### Koble til Brevo

1. Lag en API-nøkkel på [brevo.com](https://brevo.com) under **SMTP & API → API Keys**.
2. Legg inn i `web/.env.local`:

   ```
   BREVO_API_KEY=xkeysib-...
   BREVO_SENDER_NAME=Skjold menighet
   BREVO_SENDER_EMAIL=post@skjold-menighet.no
   ```

3. Avsenderadressen må være verifisert i Brevo under **Senders & IP**.

E-post går bare **én** vei: meldinger den ansvarlige skriver og sender selv fra
admin. Alt som går ut av seg selv er push til appen — se «De tre varslene»
ovenfor. Den som melder seg får **ingen** bekreftelses-e-post; kvitteringen i
appen kommer med én gang.

Utsending kan aldri velte det som utløste den: feiler e-posten eller pushen, er
påmeldingen eller avbudet likevel lagret, og feilen logges.

Den ansvarlige får heller ingen oppsummering på e-post lenger. Hun trenger den
ikke — lista står oppdatert i appen og i admin hele tiden, og kan lastes ned som en
Excel-fil når hun skal handle inn.

### Påminnelser og utsending

`GET /api/varsler/paaminnelser` gjør tre ting: sender påminnelsen til alle som
har en vakt som starter om mellom 20 og 28 timer, tar igjen «det trengs
frivillige»-varsler som ikke kom av gårde da arrangementet ble publisert, og
sender beskjed til `VARSEL_EPOST` om hvem som har bedt om Android-appen siden
sist. Alle tre merkes som sendt, så ingenting går ut to ganger. Til slutt slettes
utgåtte varsler fra appens varslingssenter — 30 dager etter arrangementet, eller
30 dager etter sending når varselet ikke gjelder noe arrangement — og arrangementer
som var ferdige for mer enn 30 dager siden, med alt som hører til dem. Serveren kjører
den selv hver time, og GitHub Actions kaller ruta som sikkerhetsnett — se
**Timesjobben** under utrullingen nedenfor. Hver vellykket kjøring skriver
tidspunktet sitt, så admin kan si fra når den stopper.

Varselet om en ny oppgave sendes til vanlig med én gang den ansvarlige
publiserer, ikke av timesjobben. Jobben er sikkerhetsnettet.

### Legge det ut på Railway

Alt ligger i ett repo. Railway bygger og kjører `web/`; appen i `mobil/` går til
butikkene og hører ikke hjemme på serveren.

1. **Nytt prosjekt** på [railway.com](https://railway.com) → *Deploy from GitHub
   repo* → velg dette repoet. Railway finner flere `package.json`-filer i
   arbeidsområdet og foreslår én tjeneste per mappe — behold bare **web**, og
   hopp over `@skjold/delt` (ikke en kjørbar app, bare delt kode) og `mobil`
   (går til app-butikkene, ikke til Railway).
2. På **web**-tjenesten: sjekk under *Settings* → *Source* at **Root
   Directory** er satt til repo-roten (tom, eller `/`) — ikke `web`.
   Arbeidsområdet krever at `npm install` kjøres fra roten for at `web` skal
   finne koden den låner fra `delt`.
3. **Legg til et volum**: samme tjeneste, *Settings* → *Volumes* → *Add
   Volume*, med *Mount Path* `/data`. Dette er disken databasefila bor på —
   uten den forsvinner alt ved neste utrulling.
4. **Miljøvariabler** på web-tjenesten:

   | Variabel | Verdi |
   | --- | --- |
   | `DATABASE_PATH` | `/data/skjold.db` |
   | `AUTH_SECRET` | `openssl rand -base64 32` |
   | `CRON_SECRET` | `openssl rand -base64 32` |
   | `BREVO_API_KEY` | fra Brevo |
   | `BREVO_SENDER_NAME` | Skjold menighet |
   | `BREVO_SENDER_EMAIL` | en **verifisert** avsender i Brevo |
   | `APP_STORE_URL` | lenken til appen i App Store — vises på `/app` |
   | `GOOGLE_PLAY_URL` | lenken til den lukkede testen i Google Play |
   | `VARSEL_EPOST` | hvem som skal ha beskjed når noen ber om Android-appen |
   | `NETTSTED_URL` | valgfri; `https://skjold.online`, så lenkene i e-post blir pene |

   `PORT` settes av Railway selv. Ikke rør den.
5. **Generer en adresse** under *Settings* → *Networking* → *Generate Domain*.
6. **Første administrator.** Åpne Railway-terminalen på web-tjenesten og kjør
   `npm run ny-admin`.

`railway.json` sier hvordan det bygges og startes. Startkommandoen kjører
migreringen først, så databasen er i takt med koden ved hver utrulling.

#### Om avbrudd ved deploy

Et volum kan bare festes til én kjørende beholder om gangen, så Railway kan
ikke gjøre en helt sømløs utrulling av denne tjenesten — den gamle beholderen
må stoppe før den nye kan feste seg til volumet og starte. I praksis et par
sekunders avbrudd per deploy, ikke noe en menighet merker. Skulle dere en dag
trenge flere samtidige instanser av `web`, er det tidspunktet å vurdere en
ekte databasetjeneste i stedet.

#### Timesjobben

Påminnelsen dagen før og beskjeden om nye Android-testere går ikke av seg selv
— noe må kjøre jobben hver time. Mens den står, ser resten av appen ut til å
virke: varselet om en ny oppgave sendes jo ved publisering. Den fella har slått
til to ganger. Først var jobben aldri satt opp, og påminnelsene gikk ikke ut på
en måned. Så gikk den fra GitHub Actions, som kjører planlagte jobber bare når
det er ledig kapasitet — det ble seks kjøringer i døgnet i stedet for 24.

**Serveren kjører den selv.** `web/instrumentation.ts` starter en tidtaker når
serveren starter: første runde et minutt etter oppstart, så hver time. Det
trengs ikke noe oppsett for det; det følger med hver utrulling. Tidtakeren går
bare i den ekte serveren, ikke under `npm run web`, der den ellers ville sendt
ekte påminnelser fra en utviklingsmaskin.

**GitHub Actions er sikkerhetsnettet.** `.github/workflows/timesjobb.yml` kaller
`/api/varsler/paaminnelser` kvart over hver time, så jobben går selv om
tidtakeren i serveren skulle stoppe. Kvart over og ikke hel time, fordi GitHub
dropper flest planlagte jobber på hel time. Den trenger to ting under
*Settings* på repoet, begge under *Secrets and variables → Actions*:

| Hva | Hvor | Verdi |
| --- | --- | --- |
| `CRON_SECRET` | Secrets | samme verdi som på web-tjenesten i Railway |
| `APP_URL` | Variables | `https://skjold.online` |

Feiler kallet, stopper jobben med feil, og GitHub sender deg en e-post. Planlagte
kjøringer der skrus av automatisk etter 60 dager uten aktivitet i repoet — da
går den videre i serveren, og det er bare reserven som er borte.

Kommer serveren og GitHub samtidig, slipper serveren bare én runde til om
gangen. Det går an fordi det aldri kjører mer enn én server: volumet med
databasen kan bare festes til én beholder.

#### Når jobben stopper

Hver vellykket kjøring skriver tidspunktet til tabellen `jobbkjoringer`. Admin
leser det og setter et varsel øverst på *Oversikt* og på *Android-testere* når
jobben aldri har kjørt, eller ikke har kjørt på over tre timer. Det er der en
manglende cron-jobb blir synlig — ikke i en logg noen leser.

#### Appen mot serveren

Når adressen finnes, bytt `EXPO_PUBLIC_API_BASE` i `mobil/eas.json` fra
`http://localhost:3000` til den, for profilene `test` og `produksjon`. Da slutter
appen å være avhengig av at maskinen din står på.

## Designet

Fargene er hentet fra kirkerommet: kalket vegg, gran og messing. Hvert
arrangement er et kort der datoen står i en glassrute, som i vinduene i Skjold
kirke, farget etter tiden det faller i
— grønn i treenighetstiden, fiolett i advent og faste, gull i jule- og
påsketiden, rød i pinsen. Datoene er regnet ut fra påskedag i
`delt/src/kirkeaar.ts`, så det følger med av seg selv år for år.

Skriftene er Fraunces til titler og Schibsted Grotesk til alt som skal leses
raskt. Brødteksten er 17–18px og trykkflatene minst 52px, fordi en stor del av
dem som skal bruke dette er godt voksne.

Bevegelsene ligger i `mobil/design/Bevegelse.tsx` og bruker bare det som følger
med React Native, så de kan sendes ut med `npm run oppdater`. De slås av når
telefonen er stilt inn på å redusere bevegelse.

Nettsiden har samme uttrykk. Glassrutene ligger i `web/components/Glass.tsx`, og
bevegelsene er ren CSS i `web/app/globals.css`, så de virker uten JavaScript og
slås av på samme måte.

## Neste steg

Ting som bevisst er utelatt i første versjon:

- **Profilen følger ikke med til ny telefon.** Den ligger bare lokalt. Skal den
  flytte med, må det en ekte innlogging til — SMS-kode eller e-postlenke.
- **Ingen kan skru av enkelte varsler.** Man sier ja eller nei til alt, i
  telefonens egne innstillinger. Blir det for mye, er det per-oppgave-typer som
  må til — ikke flere brytere i appen.
- **Faste vaktlister.** «Ingrid tar kirkekaffen hver tredje søndag» må legges inn
  som en serie, og Ingrid må si ja til hver enkelt.
- **Ingen ser hvem som pleier å stille.** Systemet husker ikke folk mellom
  oppgaver, så ingen kan se at noen har tatt fire vakter på rad — eller ingen.
