import type { Metadata } from "next";
import { Profilskjema } from "@/components/Profilskjema";
import { hentAdminprofil, hentAdminvarsling } from "@/lib/administratorer";
import { krevAdmin } from "@/lib/auth";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "Mine opplysninger" };

export default async function MineOpplysninger() {
  const admin = await krevAdmin();
  return (
    <section className="adm">
      <header className="adm__hode">
        <div>
          <p className="merke">Din bruker</p>
          <h1 className="adm__tittel">Mine opplysninger</h1>
        </div>
      </header>
      <div className="kort" style={{ marginTop: "2rem", maxWidth: "48rem" }}>
        <p className="stille" style={{ marginBottom: "1.5rem" }}>
          Fylles ut som ansvarlig når du lager et nytt arrangement. Arrangementer som alt er
          laget, endres ikke, og heller ikke brukernavnet ditt.
        </p>
        <Profilskjema
          profil={hentAdminprofil(admin.id)}
          varsling={hentAdminvarsling(admin.id)}
        />
      </div>
    </section>
  );
}
