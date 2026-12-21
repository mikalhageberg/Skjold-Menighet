import { krevAdmin } from "@/lib/auth";
import { ArrangementSkjema } from "@/components/ArrangementSkjema";
import { hentAdminprofil } from "@/lib/administratorer";
import { hentGrupper } from "@/lib/data";

export const dynamic = "force-dynamic";

export default async function NyttArrangement() {
  const admin = await krevAdmin();
  const grupper = await hentGrupper();

  return (
    <section className="adm">
      <header className="adm__hode">
        <div>
          <p className="merke">Nytt</p>
          <h1 className="adm__tittel">Legg inn et arrangement</h1>
        </div>
      </header>

      <div className="kort" style={{ marginTop: "2rem", maxWidth: "48rem" }}>
        <ArrangementSkjema grupper={grupper} ansvarlig={hentAdminprofil(admin.id)} />
      </div>
    </section>
  );
}
