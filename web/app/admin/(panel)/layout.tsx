import { Adminnav } from "@/components/Adminnav";
import { demomodus, erSuperadmin, hentInnlogget } from "@/lib/auth";
import { loggUt } from "@/app/admin/actions";

export default async function AdminLayout({ children }: { children: React.ReactNode }) {
  const kanInvitere = erSuperadmin((await hentInnlogget())?.id ?? "");
  return (
    <div className="side">
      {demomodus() && (
        <p className="notis" style={{ marginTop: "1.5rem" }}>
          <strong>Demovisning.</strong> Supabase er ikke koblet til, så data ligger i minnet og
          forsvinner når serveren stopper. Se <code>README.md</code> for oppsett.
        </p>
      )}

      <nav className="admnav">
        <Adminnav
          lenker={[
            { til: "/admin", navn: "Oversikt" },
            { til: "/admin/arrangementer", navn: "Alle arrangementer" },
            { til: "/admin/arrangement/nytt", navn: "Nytt arrangement" },
            { til: "/admin/varsler", navn: "Varslingssenter" },
            { til: "/android", navn: "Android-testere" },
            ...(kanInvitere ? [{ til: "/admin/administratorer", navn: "Administratorer" }] : []),
            { til: "/admin/meg", navn: "Mine opplysninger" },
          ]}
        />
        <form action={loggUt} className="admnav__ut">
          <button type="submit" className="tekstknapp">
            Logg ut
          </button>
        </form>
      </nav>

      {children}
    </div>
  );
}
