"use client";

import { useActionState, useRef, useState, type FormEvent } from "react";
import { useFormStatus } from "react-dom";
import { meldPaaAndroidtest, type Teststatus } from "@/app/app/actions";

const START: Teststatus = { steg: "skjema" };

/**
 * Nesten alle har en Gmail-adresse i Play-butikken. En annen adresse er
 * oftest en jobb- eller Hotmail-adresse som ikke er den de er logget inn
 * med, og da slipper Google dem ikke inn. Det går likevel an å ha en
 * Google-konto på en annen adresse, så vi spør i stedet for å stoppe.
 */
function erGmail(epost: string) {
  const domene = epost.trim().toLowerCase().split("@").pop() ?? "";
  return domene === "gmail.com" || domene === "googlemail.com";
}

/**
 * De to veiene til appen.
 *
 * iPhone går rett i App Store. Android kan ikke det: appen ligger i lukket
 * test, og Google slipper bare inn adresser vi har lagt inn på forhånd.
 * Derfor åpner Android-knappen et felt for e-postadressen i stedet for en
 * butikklenke — og teksten sier hvorfor, så det ikke føles som en sperre.
 */
export function Nedlasting({ appStore }: { appStore: string | null }) {
  const [aapen, settAapen] = useState(false);
  const [status, send] = useActionState(meldPaaAndroidtest, START);
  const [advarsel, settAdvarsel] = useState(false);
  const feltet = useRef<HTMLInputElement>(null);

  // Første trykk på «Send» med en annen adresse enn Gmail stopper og spør.
  // «Ja, send til denne» sender likevel; endres adressen, spør vi på nytt.
  function forSending(e: FormEvent<HTMLFormElement>) {
    const likevel = (e.nativeEvent as SubmitEvent).submitter?.hasAttribute("data-likevel");
    const epost = feltet.current?.value ?? "";
    if (!likevel && epost.includes("@") && !erGmail(epost)) {
      e.preventDefault();
      settAdvarsel(true);
    }
  }

  return (
    <div className="nedlast">
      <div className="nedlast__valg">
        {appStore ? (
          <a className="knapp nedlast__knapp" href={appStore}>
            <span className="nedlast__for">iPhone</span>
            <span className="nedlast__hva">Hent i App Store</span>
          </a>
        ) : (
          <p className="nedlast__venter">
            <span className="nedlast__for">iPhone</span>
            <span className="nedlast__hva">Appen er ikke i App Store ennå.</span>
          </p>
        )}

        <button
          type="button"
          className="knapp nedlast__knapp"
          onClick={() => settAapen(true)}
          aria-expanded={aapen}
          aria-controls="android-skjema"
        >
          <span className="nedlast__for">Android</span>
          <span className="nedlast__hva">Hent i Google Play</span>
        </button>
      </div>

      {aapen && (
        <section id="android-skjema" className="nedlast__android">
          {status.steg === "kvittert" ? (
            <div className="notis notis--klar" role="status">
              <p className="merke">Takk</p>
              <h2 className="kvittering__tittel">Vi har adressen din.</h2>
              <p>
                Du får lenken til appen på e-post så snart vi har lagt deg inn. Det
                pleier å gå en dag eller to. Se gjerne i søppelposten hvis den ikke
                dukker opp.
              </p>
            </div>
          ) : (
            <form action={send} onSubmit={forSending} className="skjema" noValidate>
              <div className="bolk">
                <h2 className="nedlast__tittel">Vi sender deg lenken på e-post</h2>
                <p className="felt__hjelp">
                  Android-appen er ennå på test, og da må du oppgi e-post for å få
                  tilsendt lenken til appen på mail. Google slipper bare inn den
                  adressen du er logget inn med i Play-butikken — en annen virker
                  ikke.
                </p>
              </div>

              <div className="felt">
                <label className="felt__etikett" htmlFor="epost">
                  E-postadressen du bruker i Google Play
                </label>
                <p className="felt__hjelp">
                  Er du usikker på hvilken det er: åpne Play-butikken og trykk på det
                  runde bildet øverst til høyre. Adressen står der.
                </p>
                <input
                  ref={feltet}
                  onChange={() => settAdvarsel(false)}
                  id="epost"
                  name="epost"
                  type="email"
                  inputMode="email"
                  className="felt__inn"
                  autoComplete="email"
                  autoCapitalize="none"
                  autoCorrect="off"
                  spellCheck={false}
                  placeholder="navn@example.no"
                  required
                />
                {status.feil && (
                  <p className="felt__feil" role="alert">
                    {status.feil}
                  </p>
                )}
              </div>

              {advarsel ? (
                <div className="notis gmailsjekk" role="alert">
                  <p>
                    <strong>Dette er mest sannsynlig feil adresse.</strong> Adressen du
                    bruker i Google Play slutter nesten alltid på <strong>@gmail.com</strong>.
                    Står det noe annet når du trykker på det runde bildet i Play-butikken,
                    er det den du skal skrive inn.
                  </p>
                  <div className="gmailsjekk__valg">
                    <button
                      type="button"
                      className="knapp knapp--liten"
                      onClick={() => {
                        settAdvarsel(false);
                        feltet.current?.focus();
                        feltet.current?.select();
                      }}
                    >
                      Rett adressen
                    </button>
                    <Send likevel />
                  </div>
                </div>
              ) : (
                <Send />
              )}

              <p className="felt__hjelp">
                Adressen brukes bare til å gi deg tilgang til appen, og til å sende
                deg lenken. Ingenting annet.
              </p>
            </form>
          )}
        </section>
      )}
    </div>
  );
}

function Send({ likevel = false }: { likevel?: boolean }) {
  const { pending } = useFormStatus();
  if (likevel) {
    return (
      <button
        type="submit"
        className="knapp knapp--stille knapp--liten"
        disabled={pending}
        data-likevel
      >
        {pending ? "Sender …" : "Den er riktig, send likevel"}
      </button>
    );
  }
  return (
    <div className="skjema__send">
      <button type="submit" className="knapp" disabled={pending}>
        {pending ? "Sender …" : "Send meg lenken"}
      </button>
    </div>
  );
}
