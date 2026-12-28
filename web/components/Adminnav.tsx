"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";

/** Menyen i admin. Siden man står på, er markert. */
export function Adminnav({ lenker }: { lenker: { til: string; navn: string }[] }) {
  const sti = usePathname();
  return lenker.map((l) => (
    <Link
      key={l.til}
      href={l.til}
      className="admnav__lenke"
      aria-current={sti === l.til ? "page" : undefined}
    >
      {l.navn}
    </Link>
  ));
}
