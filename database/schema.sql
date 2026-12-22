-- ═══════════════════════════════════════════════════════════════════════
-- Skjold menighet — databaseoppsett for SQLite
--
-- Kjøres med:  npm run db:migrer
-- Trygt å kjøre om igjen; alt er «if not exists».
--
-- Databasen er én fil, som regel liggende på et Railway-volum. Bare
-- serveren har tilgang til fila, så det finnes ingen vei utenom serveren
-- til frivilliglistene.
--
-- SQLite har ingen egen boolean- eller tidssone-type: sant/usant lagres
-- som 0/1, og tidspunkt som ISO 8601-tekst (f.eks. 2026-08-12T07:00:00.000Z),
-- alltid generert i koden — aldri av databasen selv.
-- ═══════════════════════════════════════════════════════════════════════

-- ── Grupper ───────────────────────────────────────────────────────────
-- Arbeidsområdene i menigheten: kirkekaffe, seniortreff, forsangere osv.
-- Et arrangement kan høre til flere grupper, og hver telefon velger selv
-- hvilke grupper den vil høre fra. Selve gruppene legges inn av
-- migreringen (migrer.mjs), så lista er den samme overalt.

create table if not exists grupper (
  id         text primary key,
  navn       text not null,
  rekkefolge integer not null default 0
);

-- ── Arrangementer ─────────────────────────────────────────────────────
-- Et arrangement er en oppgave det trengs frivillige til.

create table if not exists arrangementer (
  id                text primary key,
  slug              text not null unique,
  tittel            text not null,
  ingress           text,
  beskrivelse       text,
  starter           text not null,
  slutter           text,
  sted              text not null default 'Skjold kirke',
  -- Hvor mange frivillige oppgaven trenger. null = ingen øvre grense.
  trengs            integer check (trengs is null or trengs > 0),
  pamelding_stenger text,
  -- Påmelding krever bare navn. Trenger oppgaven mer, skrus det på her.
  krev_telefon      integer not null default 0,
  krev_epost        integer not null default 0,
  ansvarlig_navn    text,
  ansvarlig_epost   text,
  -- Vises bare for admin og for dem som selv står på lista, i appen.
  ansvarlig_telefon text,
  publisert         integer not null default 0,
  -- Tidspunktet pushvarselet «det trengs frivillige til noe nytt» gikk ut.
  -- Null til det er sendt; sikrer at det bare går én gang per arrangement.
  nyhetsvarsel_sendt text,
  -- Når det sist gikk ut et avbudsvarsel for arrangementet. Brukes til å
  -- sende høyst ett per halvtime, så av- og påmelding i en løkke ikke kan
  -- fylle telefonene til alle med appen.
  avbud_varslet text,
  -- AI-generert headline-bilde. bilde_generert er null når det ikke finnes
  -- noe bilde; ellers tidspunktet det sist ble satt, brukt som cache-nøkkel.
  bilde             blob,
  bilde_type        text,
  bilde_generert    text,
  -- Satt når arrangementet ble opprettet som del av en serie med gjentakelser.
  -- Selve gjentakelsesregelen lagres ikke — hver forekomst er en helt vanlig,
  -- selvstendig rad etter at serien er opprettet, og kan endres for seg.
  serie_id          text,
  -- Fra da et arrangement bare kunne ha én gruppe. Det er
  -- arrangement_grupper under som gjelder; denne holder den første av dem,
  -- så en eldre versjon av serveren fortsatt kan kjøre mot basen.
  gruppe_id         text references grupper(id) on delete set null,
  opprettet         text not null,
  endret            text not null
);

create index if not exists arrangementer_starter_idx
  on arrangementer (starter)
  where publisert = 1;

-- Gruppene arrangementet hører til. Varselet om en ny oppgave og om avbud
-- går bare til telefonene som følger minst én av dem. Ingen rader = ingen
-- gruppe, og da går varslene til alle med appen.
create table if not exists arrangement_grupper (
  arrangement_id text not null references arrangementer(id) on delete cascade,
  gruppe_id      text not null references grupper(id) on delete cascade,
  primary key (arrangement_id, gruppe_id)
);

-- arrangementer_serie_idx opprettes i migrer.mjs, etter at serie_id-kolonnen
-- er lagt til — en «create index» her ville feile på en database som ennå
-- ikke har fått kolonnen fra alter table-steget.

-- ── Enheter ───────────────────────────────────────────────────────────
-- Telefoner som har sagt ja til varsler. Én rad per installasjon.
-- Vi lagrer ingenting om personen, bare tokenet Expo bruker for å nå den.
--
-- Alle som har appen ligger her, ikke bare de som har meldt seg på noe:
-- varselet om en ny oppgave, og om et avbud, skal jo nå dem som ennå ikke
-- har sagt ja til noe.

create table if not exists enheter (
  id         text primary key,
  expo_token text not null unique,
  plattform  text,
  -- Når telefonen sist sendte inn hvilke grupper den følger. Null betyr at
  -- den aldri har valgt — typisk en telefon med en eldre versjon av appen —
  -- og den får da varsler fra alle grupper, så ingen blir stille over natta.
  grupper_valgt text,
  opprettet  text not null,
  sist_sett  text not null
);

-- Hvilke grupper hver telefon følger. Så mange man vil.
create table if not exists enhet_grupper (
  enhet_id  text not null references enheter(id) on delete cascade,
  gruppe_id text not null references grupper(id) on delete cascade,
  primary key (enhet_id, gruppe_id)
);

-- ── Påmeldinger ───────────────────────────────────────────────────────
-- Én påmelding = én frivillig som har sagt ja til én oppgave. Man melder
-- bare på seg selv; ingen kan sette opp naboen til å bake kaker.

create table if not exists pameldinger (
  id                text primary key,
  arrangement_id    text not null references arrangementer(id) on delete cascade,
  enhet_id          text references enheter(id) on delete set null,
  navn              text not null,
  telefon           text,
  epost             text,
  -- «Jeg bidrar med» — hva den frivillige selv sa hun tar.
  bidrag            text,
  -- Om hun sa ja til at nummeret hennes vises til de andre frivillige på
  -- samme oppgave. Avslått med mindre hun krysser av; nummeret er gitt for
  -- at den ansvarlige skal kunne ringe, og deling er noe annet.
  del_nummer        integer not null default 0,
  avmeldt           text,
  paaminnelse_sendt text,
  opprettet         text not null
);

create index if not exists pameldinger_arrangement_idx
  on pameldinger (arrangement_id, opprettet);

-- Brukes av påminnelsesjobben: finn påmeldinger som ennå ikke er varslet.
create index if not exists pameldinger_paaminnelse_idx
  on pameldinger (arrangement_id)
  where avmeldt is null and paaminnelse_sendt is null;

-- ── Oppgaver ──────────────────────────────────────────────────────────
-- Det den ansvarlige trenger folk til på et arrangement: «Bake kake»,
-- «Koke kaffe», «Rydde». Hver rad er én plass, og kan tas av én frivillig.
-- Trengs det to kakebakere, er det to rader med samme tittel — appen
-- viser dem som én oppgave med to plasser.
--
-- pamelding_id er satt når plassen er tatt. Den settes med en betinget
-- oppdatering («… where pamelding_id is null»), så to som trykker
-- samtidig ikke kan få den samme plassen. Melder noen avbud, nulles den,
-- og plassen er ledig igjen.

create table if not exists oppgaver (
  id             text primary key,
  arrangement_id text not null references arrangementer(id) on delete cascade,
  tittel         text not null,
  beskrivelse    text,
  rekkefolge     integer not null default 0,
  pamelding_id   text references pameldinger(id) on delete set null,
  opprettet      text not null
);

create index if not exists oppgaver_arrangement_idx
  on oppgaver (arrangement_id, rekkefolge);

create index if not exists oppgaver_pamelding_idx
  on oppgaver (pamelding_id)
  where pamelding_id is not null;

-- ── Beskjeder fra den ansvarlige ──────────────────────────────────────
-- Det den ansvarlige skriver til alle som har sagt ja til et arrangement:
-- «Vi møtes ved kjøkkeninngangen», «Hvem kan ta med kaffetrakteren?».
-- Blir liggende på arrangementet i appen, så den som sveipet bort varselet
-- fortsatt finner det. Bare de som står på lista får se dem.
--
-- Det er bevisst ingen gruppechat: bare den ansvarlige skriver til alle,
-- og de frivillige svarer bare den ansvarlige (svar under). Da blir det
-- lite fritekst om folk liggende, og ingenting som må modereres.
--
-- Beskjeder og svar slettes sammen med arrangementet, som timesjobben
-- sletter 30 dager etter at det er ferdig.

create table if not exists beskjeder (
  id             text primary key,
  arrangement_id text not null references arrangementer(id) on delete cascade,
  tittel         text,
  tekst          text not null,
  -- Navnet som står under beskjeden i appen.
  fra            text,
  opprettet      text not null
);

create index if not exists beskjeder_arrangement_idx
  on beskjeder (arrangement_id, opprettet);

-- Det en frivillig skriver tilbake. Går bare til den ansvarlige (og admin),
-- aldri til de andre på lista. Den som skrev det ser sitt eget i appen.
create table if not exists svar (
  id             text primary key,
  arrangement_id text not null references arrangementer(id) on delete cascade,
  pamelding_id   text references pameldinger(id) on delete set null,
  navn           text not null,
  tekst          text not null,
  opprettet      text not null,
  -- Når den ansvarlige fikk det på e-post. Timesjobben samler opp de
  -- umerkede og sender én e-post per arrangement.
  varslet        text
);

create index if not exists svar_arrangement_idx on svar (arrangement_id, opprettet);
create index if not exists svar_ventende_idx on svar (arrangement_id) where varslet is null;

-- ── Utsendinger ───────────────────────────────────────────────────────
-- Varsler admin har sendt selv fra varslingssenteret. Lagres så det går an
-- å se hva som er sendt, til hvem og av hvem — og ikke sende det samme to
-- ganger fordi man ikke husket om det gikk.

create table if not exists utsendinger (
  id          text primary key,
  tittel      text not null,
  tekst       text not null,
  -- «alle», «grupper» eller «arrangement».
  mottakere   text not null,
  -- Gruppe-idene (kommaseparert) eller arrangement-iden, alt etter mottakere.
  mal         text,
  -- Lesbar beskrivelse av mottakerne slik de var da det ble sendt.
  beskrivelse text not null,
  antall      integer not null,
  sendt_av    text,
  opprettet   text not null
);

-- ── Varsler telefonene har fått ───────────────────────────────────────
-- Alt serveren sender som push, slik at appen kan vise det igjen i sitt
-- eget varslingssenter. Et varsel man sveipet bort, eller som kom mens
-- telefonen var av, skal ikke være borte for godt.
--
-- Mottakeren er push-koden, ikke en person — det er det samme vi alt har.
-- Timesjobben sletter varsler om et arrangement 30 dager etter at det var
-- (slug peker på det), og andre varsler 30 dager etter at de ble sendt.

create table if not exists varsler (
  id     text primary key,
  tittel text not null,
  tekst  text not null,
  -- «paaminnelse», «ny-oppgave», «avbud», «melding» eller «avlyst», og til
  -- den ansvarlige: «admin-pamelding», «admin-avbud» eller «admin-svar».
  type   text,
  -- Arrangementet varselet gjelder, så et trykk kan åpne det.
  slug   text,
  sendt  text not null
);

create index if not exists varsler_sendt_idx on varsler (sendt);

create table if not exists varsel_mottakere (
  varsel_id  text not null references varsler(id) on delete cascade,
  expo_token text not null,
  primary key (varsel_id, expo_token)
);

create index if not exists varsel_mottakere_token_idx on varsel_mottakere (expo_token);

-- ── Administratorer ───────────────────────────────────────────────────
-- De som skal inn på /admin. Passordet lagres aldri, bare en argon2-hash.
-- En superadmin inviterer nye på /admin/administratorer, og da er
-- brukernavnet e-postadressen. Den første legges til med:  npm run ny-admin

create table if not exists administratorer (
  id             text primary key,
  brukernavn     text not null unique,
  navn           text,
  passord_hash   text not null,
  opprettet      text not null,
  sist_innlogget text,
  -- Fylles ut som ansvarlig på nye arrangementer.
  epost          text,
  telefon        text,
  -- 1 = kan invitere nye administratorer.
  superadmin     integer not null default 0,
  -- 1 = vil bare ha varsel i appen når noen skriver, ikke e-post.
  kun_app        integer not null default 0
);

-- Invitasjoner som ikke er brukt ennå. Lenken i e-posten har en tilfeldig
-- nøkkel; her ligger bare en sha256-hash av den. Raden slettes når brukeren
-- er opprettet, så en lenke virker bare én gang.
create table if not exists admin_invitasjoner (
  id           text primary key,
  epost        text not null unique,
  nokkel_hash  text not null unique,
  invitert_av  text references administratorer(id) on delete set null,
  opprettet    text not null,
  utloper      text not null,
  -- 1 = brukeren blir superadmin når den opprettes.
  superadmin   integer not null default 0
);

-- Innlogginger fra appen. Nettsiden har økten i en signert
-- informasjonskapsel og trenger ingen tabell; appen får en nøkkel som
-- ligger kryptert på telefonen. Her lagres bare en sha256-hash av den.
-- En nøkkel som står ubrukt i 60 dager, går ut og slettes av timesjobben.
-- Logger man ut i appen, slettes raden med en gang.
create table if not exists admin_okter (
  id          text primary key,
  admin_id    text not null references administratorer(id) on delete cascade,
  nokkel_hash text not null unique,
  -- Hva slags telefon, så en administrator kan kjenne igjen sine egne.
  enhet       text,
  opprettet   text not null,
  sist_brukt  text not null,
  -- Push-koden til telefonen, så den ansvarlige for et arrangement kan få
  -- varsel når noen melder seg på, melder avbud eller skriver til henne.
  -- Forsvinner med innloggingen.
  expo_token  text
);

-- ── Android-testere ───────────────────────────────────────────────────
-- Android-appen ligger i lukket test hos Google Play, og bare adresser som
-- er lastet opp i Play Console slipper inn. Her ligger de som har bedt om
-- lenken på /app, i den rekkefølgen de meldte seg.
--
-- lagt_til står tom helt til den ansvarlige har lastet opp lista i Play
-- Console og trykt «Lagt til alle foreløpige e-poster». CSV-fila har med
-- alle radene, siden en ny fil i Play Console erstatter den gamle.

create table if not exists android_testere (
  id            text primary key,
  -- Alltid småbokstaver, så samme adresse ikke kommer inn to ganger.
  epost         text not null unique,
  opprettet     text not null,
  lagt_til      text,
  -- Tidspunktet den ansvarlige fikk beskjed om at denne meldte seg.
  -- Timesjobben samler opp de umerkede og sender én e-post om dem.
  admin_varslet text
);

-- Brukes av utsendingen: finn dem som ennå ikke er lagt inn.
create index if not exists android_testere_ventende_idx
  on android_testere (opprettet)
  where lagt_til is null;

-- ── Jobbkjøringer ─────────────────────────────────────────────────────
-- Når timesjobben sist kom gjennom. Én rad, som oppdateres.
--
-- Finnes fordi en cron-jobb som aldri ble satt opp er usynlig: alt ser ut
-- til å virke, varselet om nye oppgaver går jo ut ved publisering, og så
-- oppdager ingen at påminnelsen dagen før aldri har gått. Admin leser
-- denne og sier fra når det er for lenge siden sist.

create table if not exists jobbkjoringer (
  navn       text primary key,
  sist_kjort text not null
);
