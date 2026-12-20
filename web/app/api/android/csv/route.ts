import { NextResponse } from "next/server";
import { auth } from "@/auth";
import { demomodus } from "@/lib/auth";
import { hentTestere } from "@/lib/testere";

/**
 * Fila som lastes opp i Play Console under den lukkede testen.
 *
 * Google vil ha én e-postadresse per linje og ingen overskriftsrad — alt
 * annet, som en «E-post»-kolonne øverst, blir lest som en adresse og
 * avvist. Ingen BOM heller, av samme grunn.
 *
 * Alle er med, også de som er lagt inn før. Play Console tar bare imot én
 * fil per liste, og en ny fil erstatter den gamle — en fil med bare de nye
 * ville kastet ut alle som allerede har tilgang.
 */
export async function GET() {
  if (!demomodus() && !(await auth())?.user) {
    return new NextResponse("Ikke tilgang", { status: 401 });
  }

  const { ventende, ferdige } = await hentTestere();
  const alle = [...ferdige, ...ventende].sort((a, b) => a.opprettet.localeCompare(b.opprettet));
  const csv = alle.map((t) => t.epost).join("\r\n") + (alle.length > 0 ? "\r\n" : "");
  const filnavn = `skjold-android-testere-${new Date().toISOString().slice(0, 10)}.csv`;

  return new NextResponse(csv, {
    headers: {
      "content-type": "text/csv; charset=utf-8",
      "content-disposition": `attachment; filename="${filnavn}"`,
      "cache-control": "no-store",
    },
  });
}
