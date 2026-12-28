import { FIOLETT, GRONN, GULL, ROD } from "@skjold/delt";
import type { CSSProperties } from "react";

/**
 * Glasset fra vinduet i Skjold kirke, i kirkeårets farge. Samme farger som
 * i appen (mobil/design/tema.ts), så de to ser like ut.
 *
 * Gullet er mørkere enn i kirkeaar.ts, så hvit tekst oppå er til å lese.
 */
const GLASS: Record<string, { dyp: string; svak: string; kant: string }> = {
  [FIOLETT]: { dyp: "#59468c", svak: "#efecf6", kant: "#a79bc6" },
  [GULL]: { dyp: "#8c6912", svak: "#f8f1df", kant: "#c4aa68" },
  [ROD]: { dyp: "#99332a", svak: "#f9ece9", kant: "#cf958e" },
  [GRONN]: { dyp: "#3d6b55", svak: "#eaf2ed", kant: "#94b3a3" },
};

/** Fargene som CSS-variabler, til å legge på elementet glasset ligger i. */
export function glassFor(sesongfarge: string): CSSProperties {
  const g = GLASS[sesongfarge] ?? GLASS[GRONN];
  return { "--glass": g.dyp, "--glass-svak": g.svak, "--glass-kant": g.kant } as CSSProperties;
}

/** Plassen i en rekke, til bevegelser som kommer etter hverandre. */
export function nr(i: number): CSSProperties {
  return { "--nr": Math.min(i, 6) } as CSSProperties;
}
