const TZ = "Europe/Oslo";

const ukedagLang = new Intl.DateTimeFormat("nb-NO", { weekday: "long", timeZone: TZ });
const dagOgManed = new Intl.DateTimeFormat("nb-NO", { day: "numeric", month: "long", timeZone: TZ });
const dagOgManedKort = new Intl.DateTimeFormat("nb-NO", {
  day: "numeric",
  month: "short",
  timeZone: TZ,
});
const klokkeslett = new Intl.DateTimeFormat("nb-NO", {
  hour: "2-digit",
  minute: "2-digit",
  timeZone: TZ,
});
const manedOgAr = new Intl.DateTimeFormat("nb-NO", { month: "long", year: "numeric", timeZone: TZ });
const dagTall = new Intl.DateTimeFormat("nb-NO", { day: "numeric", timeZone: TZ });
const manedTall = new Intl.DateTimeFormat("en-US", { month: "numeric", timeZone: TZ });

// Skrevet ut for hånd: Intl gir «nov.» med punktum, og ikke alle motorer har
// de norske forkortelsene.
const MANEDER_KORT = ["jan", "feb", "mar", "apr", "mai", "jun", "jul", "aug", "sep", "okt", "nov", "des"];

export function ukedag(d: Date) {
  return ukedagLang.format(d);
}

export function dato(d: Date) {
  return dagOgManed.format(d);
}

export function datoKort(d: Date) {
  return dagOgManedKort.format(d).replace(".", "");
}

export function dag(d: Date) {
  // nb-NO setter punktum etter dagen («13.»). Vi vil bare ha tallet.
  return dagTall.format(d).replace(/\D/g, "");
}

export function klokka(d: Date) {
  return klokkeslett.format(d);
}

/** «nov» */
export function manedKort(d: Date) {
  return MANEDER_KORT[Number(manedTall.format(d)) - 1];
}

export function maned(d: Date) {
  return manedOgAr.format(d);
}

/** «onsdag 13. august kl. 11.00» */
export function langDato(d: Date) {
  return `${ukedag(d)} ${dato(d)} kl. ${klokka(d).replace(":", ".")}`;
}

export function tidsrom(start: Date, slutt: Date | null) {
  const fra = klokka(start).replace(":", ".");
  if (!slutt) return `kl. ${fra}`;
  return `kl. ${fra}–${klokka(slutt).replace(":", ".")}`;
}

/** «om 3 dager», «i dag», «i morgen» */
export function nartid(d: Date, na = new Date()) {
  const startDag = (x: Date) =>
    Date.UTC(x.getFullYear(), x.getMonth(), x.getDate()) / 86400000;
  const diff = startDag(d) - startDag(na);
  if (diff === 0) return "i dag";
  if (diff === 1) return "i morgen";
  if (diff < 0) return "har vært";
  if (diff < 7) return `om ${diff} dager`;
  if (diff < 14) return "om en uke";
  return `om ${Math.round(diff / 7)} uker`;
}

/** Hvor mange millisekunder Oslo ligger foran UTC på et gitt tidspunkt. */
function osloForskjell(ms: number): number {
  const deler = new Intl.DateTimeFormat("sv-SE", {
    timeZone: TZ,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
    hour12: false,
  }).format(new Date(ms));
  return Date.parse(deler.replace(" ", "T") + "Z") - ms;
}

/**
 * Motstykket til tilInputVerdi: tar «2026-09-16T14:00» fra et skjemafelt og
 * gir tidspunktet som ISO-tekst.
 *
 * Klokkeslettet i feltet er alltid ment som norsk tid — det er det den
 * ansvarlige ser på veggklokka. `new Date("2026-09-16T14:00")` ville tolket
 * det i serverens tidssone, og serveren står i UTC. Da ble 14:00 lagret som
 * 14:00Z og vist som 16:00, og tidspunktet flyttet seg to timer for hver
 * lagring. Lokalt merket man det ikke, fordi utviklingsmaskinen står i Oslo.
 *
 * To runder holder også over sommertidsskiftet: første gjetning kan lande
 * på feil side av skiftet, den andre retter det opp.
 */
export function fraInputVerdi(naiv: string): string | null {
  if (!naiv) return null;
  const [datoDel, klokkeDel = "00:00"] = naiv.split("T");
  const [aar, maned, dag] = datoDel.split("-").map(Number);
  const [time, minutt] = klokkeDel.split(":").map(Number);
  if ([aar, maned, dag, time, minutt].some((n) => !Number.isFinite(n))) return null;

  const gjett = Date.UTC(aar, maned - 1, dag, time, minutt);
  let ms = gjett - osloForskjell(gjett);
  ms = gjett - osloForskjell(ms);
  return new Date(ms).toISOString();
}

/** For datetime-local-felt i admin. */
export function tilInputVerdi(iso: string | null) {
  if (!iso) return "";
  const d = new Date(iso);
  const deler = new Intl.DateTimeFormat("sv-SE", {
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    timeZone: TZ,
  }).format(d);
  return deler.replace(" ", "T");
}

/** Så mange arrangementer kan én gjentakelse lage. */
export const MAKS_FOREKOMSTER = 52;

/**
 * Hvor mange dager hver forekomst i en gjentakelse ligger etter den første.
 * `fra` og `til` er «2026-12-24», og `til` er med. Tom liste når datoene
 * eller intervallet ikke gir noen forekomster.
 */
export function gjentakelseDager(fra: string, hverUker: number, til: string): number[] {
  if (!Number.isInteger(hverUker) || hverUker < 1) return [];
  const start = Date.parse(`${fra}T00:00:00Z`);
  const slutt = Date.parse(`${til}T00:00:00Z`);
  if (Number.isNaN(start) || Number.isNaN(slutt)) return [];
  const dager: number[] = [];
  for (let d = 0; dager.length < MAKS_FOREKOMSTER; d += hverUker * 7) {
    if (start + d * 86400_000 > slutt) break;
    dager.push(d);
  }
  return dager;
}

export function lagSlug(tekst: string) {
  return tekst
    .toLowerCase()
    .replace(/æ/g, "ae")
    .replace(/ø/g, "o")
    .replace(/å/g, "a")
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-|-$/g, "")
    .slice(0, 60);
}
