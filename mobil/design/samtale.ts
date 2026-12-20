import { useEffect, useState } from "react";
import { Dimensions, Keyboard, Platform, type KeyboardEvent } from "react-native";
import { dato, ukedag } from "@skjold/delt";

/**
 * Det samtaleskjermene deler: beskjedene de frivillige ser, og samtalen
 * admin ser i appen. Begge er satt opp som en vanlig meldingsapp.
 */

/* ── Tastaturet ──────────────────────────────────────────────────────── */

const VIS = Platform.OS === "ios" ? "keyboardWillShow" : "keyboardDidShow";
const SKJUL = Platform.OS === "ios" ? "keyboardWillHide" : "keyboardDidHide";

/**
 * Hvor mye av skjermen tastaturet dekker, så skrivefeltet kan løftes over
 * det. Regnet ut fra hvor tastaturet begynner i forhold til bunnen av
 * vinduet, ikke fra hvor høyt det er: krymper Android vinduet selv, dekker
 * tastaturet ingenting av det vi tegner, og da skal det ikke løftes to ganger.
 */
export function useTastaturLuft() {
  const [luft, settLuft] = useState(0);
  useEffect(() => {
    const vis = Keyboard.addListener(VIS, (e: KeyboardEvent) => {
      const bunn = Dimensions.get("window").height;
      settLuft(Math.max(0, bunn - e.endCoordinates.screenY));
    });
    const skjul = Keyboard.addListener(SKJUL, () => settLuft(0));
    return () => {
      vis.remove();
      skjul.remove();
    };
  }, []);
  return luft;
}

/* ── Datoer ──────────────────────────────────────────────────────────── */

export function dagnokkel(iso: string) {
  const d = new Date(iso);
  return `${d.getFullYear()}-${d.getMonth()}-${d.getDate()}`;
}

export function dagtekst(iso: string) {
  const d = new Date(iso);
  const idag = new Date();
  const igar = new Date(Date.now() - 86400_000);
  if (dagnokkel(iso) === dagnokkel(idag.toISOString())) return "I dag";
  if (dagnokkel(iso) === dagnokkel(igar.toISOString())) return "I går";
  return `${ukedag(d)} ${dato(d)}`;
}

