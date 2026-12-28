"use client";

import { useEffect, useState } from "react";

/**
 * Knappen som står fast nederst på telefonen, som i appen. Den fører ned til
 * skjemaet, og er borte så lenge skjemaet er på skjermen.
 */
export function Meldknapp() {
  const [vis, settVis] = useState(true);

  useEffect(() => {
    const skjema = document.getElementById("meld-pa");
    if (!skjema) return;
    const vakt = new IntersectionObserver(([e]) => settVis(!e.isIntersecting));
    vakt.observe(skjema);
    return () => vakt.disconnect();
  }, []);

  return (
    <div className="meldknapp" data-borte={!vis || undefined}>
      <a href="#meld-pa" className="knapp" tabIndex={vis ? undefined : -1}>
        Jeg kan hjelpe
      </a>
    </div>
  );
}
