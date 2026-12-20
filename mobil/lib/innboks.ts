import { useEffect, useState } from "react";
import AsyncStorage from "@react-native-async-storage/async-storage";
import { varseletUtloper, type MottattVarsel } from "@skjold/delt";
import { hentMottatteVarsler } from "@/lib/api";
import { hentPushToken } from "@/lib/varsler";

/**
 * Varslingssenteret: alle push-varsler telefonen har fått, samlet på ett
 * sted. Et varsel som ble sveipet bort, eller som kom mens telefonen lå i
 * en skuff, skal ikke være borte for godt.
 *
 * Serveren husker hva den har sendt til hvilken push-kode, og det er derfra
 * lista kommer — telefonen får ikke kjørt noe når et varsel kommer mens
 * appen er lukket. Det siste vi hentet, ligger også her, så lista vises
 * uten nett. Et varsel om et arrangement tas bort 30 dager etter at
 * arrangementet var, andre 30 dager etter at de kom — både her og på
 * serveren.
 *
 * Hva som er lest, vet bare telefonen: tidspunktet man sist åpnet
 * varslingssenteret. Alt som kom etter det, er nytt.
 */

const LISTE = "skjold.innboks.v1";
const LEST = "skjold.innboks.lest.v1";

export type Innboks = {
  varsler: MottattVarsel[];
  /** Når man sist åpnet varslingssenteret, eller null om aldri. */
  lest: string | null;
  /** Har telefonen varsler på? Uten det er det ingen push-kode å spørre om. */
  harVarsler: boolean | null;
  laster: boolean;
  feil: string | null;
};

let tilstand: Innboks = { varsler: [], lest: null, harVarsler: null, laster: false, feil: null };
const lyttere = new Set<(i: Innboks) => void>();
let startet = false;

function sett(endring: Partial<Innboks>) {
  tilstand = { ...tilstand, ...endring };
  for (const l of lyttere) l(tilstand);
}

/**
 * Bare det som ikke har gått ut. Serveren sier når hvert varsel går ut;
 * mangler det (en eldre server), regnes 30 dager fra det ble sendt.
 */
function ferske(varsler: MottattVarsel[]) {
  const na = Date.now();
  return varsler.filter(
    (v) => new Date(v.utloper ?? varseletUtloper(v.sendt, null)).getTime() >= na,
  );
}

async function lesLagret() {
  try {
    const [liste, lest] = await Promise.all([
      AsyncStorage.getItem(LISTE),
      AsyncStorage.getItem(LEST),
    ]);
    const varsler = liste ? ferske(JSON.parse(liste) as MottattVarsel[]) : [];
    sett({ varsler, lest });
  } catch {
    // Ødelagt eller tomt lager: vi henter på nytt fra serveren.
  }
}

/** Henter lista fra serveren. Feiler det, står det vi hadde fra før. */
export async function oppdaterInnboks() {
  if (!startet) {
    startet = true;
    await lesLagret();
  }
  sett({ laster: true, feil: null });

  const token = await hentPushToken({ spor: false });
  if (!token) {
    sett({ harVarsler: false, laster: false });
    return;
  }

  try {
    const varsler = ferske(await hentMottatteVarsler(token));
    sett({ varsler, harVarsler: true, laster: false });
    await AsyncStorage.setItem(LISTE, JSON.stringify(varsler)).catch(() => {});
  } catch (f) {
    sett({
      harVarsler: true,
      laster: false,
      feil: f instanceof Error ? f.message : "Fikk ikke hentet varslene.",
    });
  }
}

/** Alt som har kommet til nå, regnes som sett. */
export async function merkAlleLest() {
  const na = new Date().toISOString();
  sett({ lest: na });
  await AsyncStorage.setItem(LEST, na).catch(() => {});
}

export function erUlest(v: MottattVarsel, lest: string | null) {
  return !lest || v.sendt > lest;
}

/** Varslingssenteret, og telleren på fanen, holder seg oppdatert med denne. */
export function useInnboks(): Innboks & { uleste: number } {
  const [i, settI] = useState(tilstand);
  useEffect(() => {
    lyttere.add(settI);
    settI(tilstand);
    if (!startet) oppdaterInnboks().catch(() => {});
    return () => {
      lyttere.delete(settI);
    };
  }, []);
  return { ...i, uleste: i.varsler.filter((v) => erUlest(v, i.lest)).length };
}
