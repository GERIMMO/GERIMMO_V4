import type { ReactNode } from "react";
import { CalendarDays } from "lucide-react";

/** Le haut du tableau de bord (maquette validée le 30/12/2026) : la date, « Bonjour », le patrimoine en une phrase. */
export function AccueilBienvenue({ jourParis, prenom, phrase, children }: {
  jourParis: string;
  prenom: string | null;
  phrase: ReactNode;
  /** Sous la phrase : les pastilles de détenteur. */
  children?: ReactNode;
}) {
  const date = new Date(`${jourParis}T12:00:00Z`).toLocaleDateString("fr-FR", {
    weekday: "long", day: "numeric", month: "long", timeZone: "Europe/Paris",
  });
  return <div className="bienvenue">
    <p className="bienvenue-date"><CalendarDays size={20} strokeWidth={1.8} aria-hidden="true" /><time dateTime={jourParis}>{date}</time></p>
    <h1>Bonjour{prenom ? ` ${prenom}` : ""},</h1>
    {phrase && <p className="bienvenue-phrase">{phrase}</p>}
    {children}
  </div>;
}
