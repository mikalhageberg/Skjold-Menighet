import { FIOLETT, GRONN, GULL, ROD } from "@skjold/delt";

/**
 * Designsystemet i appen.
 *
 * Fargene er hentet fra kirkerommet: kalket vegg, gran og messing, med de
 * liturgiske paramentfargene som aksent på hvert kort. Teksten er stor og
 * trykkflatene romslige, fordi mange av dem som skal bruke dette er godt
 * voksne — 17px er minstemål for brødtekst, 52px for alt man skal treffe.
 */

export const farge = {
  kalk: "#EFF2EE",
  kalkDyp: "#E5EAE5",
  papir: "#FFFFFF",
  gran: "#16302A",
  granMyk: "#3F5B53",
  // Den svakeste teksten vi har, men fortsatt over 4,5:1 mot kalken.
  granSvak: "#586C65",
  /** Avslåtte knapper og brytere. Aldri til tekst. */
  granLys: "#A9B8B1",
  strek: "#D3DBD5",
  strekSvak: "#E3E9E4",
  messing: "#7D590F",
  messingLys: "#F3EAD3",
  rod: "#99332A",
  rodLys: "#F6E4E0",
  gronnLys: "#DDE9E1",
  /** Lyset i ei rute som nettopp er tent — korset i tårnet på merket. */
  lys: "#E3B64C",
} as const;

/* ── Glasset ─────────────────────────────────────────────────────────── */
// Vinduet i Skjold kirke er satt sammen av små, fargede ruter. Kirkeårets
// farge vises som slikt glass: datoen på kortene, toppen av arrangementet og
// rutene som tennes når noen sier ja.

export type Glass = {
  /** Fylt rute. Hvit tekst oppå har minst 5:1. */
  dyp: string;
  /** Ei rute det ikke er lys i ennå. */
  svak: string;
  /** Kanten på ei slik rute. */
  kant: string;
};

const GLASS: Record<string, Glass> = {
  [FIOLETT]: { dyp: "#59468C", svak: "#EFECF6", kant: "#A79BC6" },
  // Gullet er mørkere enn i kirkeaar.ts, så hvit tekst er til å lese.
  [GULL]: { dyp: "#8C6912", svak: "#F8F1DF", kant: "#C4AA68" },
  [ROD]: { dyp: "#99332A", svak: "#F9ECE9", kant: "#CF958E" },
  [GRONN]: { dyp: "#3D6B55", svak: "#EAF2ED", kant: "#94B3A3" },
};

/** Glasset for en farge fra `sesongFor`. */
export function glassFor(sesongfarge: string): Glass {
  return GLASS[sesongfarge] ?? GLASS[GRONN];
}

export const skrift = {
  // Fraunces til titler — utskåret, med litt uro i formene.
  display: "Fraunces_500Medium",
  displayHalvfet: "Fraunces_600SemiBold",
  // Schibsted Grotesk til alt som skal leses raskt.
  tekst: "SchibstedGrotesk_400Regular",
  tekstMedium: "SchibstedGrotesk_500Medium",
  tekstHalvfet: "SchibstedGrotesk_600SemiBold",
} as const;

export const storrelse = {
  mega: 34,
  stor: 26,
  mellom: 21,
  brod: 17,
  liten: 15,
  etikett: 12,
} as const;

export const rom = {
  xs: 4,
  s: 8,
  m: 12,
  l: 16,
  xl: 24,
  xxl: 32,
  xxxl: 48,
} as const;

/** Minste trykkflate. Under dette bommer folk. */
export const TREFF = 52;

export const radius = {
  kort: 18,
  knapp: 14,
  liten: 7,
  /** Hjørnet på ei rute. Glass er skåret, ikke rundet. */
  rute: 3,
} as const;

/** Kortene løftes fra kalken med en myk skygge i stedet for en strek. */
export const skygge = {
  kort: { boxShadow: "0px 1px 2px rgba(22,48,42,0.07), 0px 6px 18px rgba(22,48,42,0.06)" },
  linje: { boxShadow: "0px -1px 0px rgba(22,48,42,0.07), 0px -8px 20px rgba(22,48,42,0.05)" },
} as const;

/* ── Tekststørrelsen på telefonen ────────────────────────────────────── */
// Appen følger tekststørrelsen brukeren har valgt i innstillingene. Mange
// av dem som skal bruke dette har skrudd den opp, og da skal det de leser
// faktisk bli større — ikke kuttes av med «…».

/**
 * Hvor mye titler og navigasjon får vokse. Brødteksten vokser fritt; det er
 * den som skal leses. Titlene er store fra før, og Apple gjør det samme i
 * sitt eget system: overskrifter vokser mindre enn brødtekst. Uten taket
 * brekkes lange ord som «Formiddagstreff» midt i allerede ved 1,5×, for
 * ett ord alene blir bredere enn hele kortet.
 */
export const MAKS_TITTELSKALA = 1.5;

/** Sidetitlene er alt store. Med mer enn dette brekkes «Formiddagstreff» på en smal telefon. */
export const MAKS_MEGASKALA = 1.2;

/**
 * Fra denne tekststørrelsen legges ting under hverandre i stedet for ved
 * siden av. Største vanlige trinn på iPhone er 1,35 og nest største på
 * Android 1,3; norske sammensatte ord begynner å brekke rundt der når de
 * deler bredden med noe annet.
 */
export const STOR_TEKST = 1.3;
