import { formaterDateHeureParis, formaterHeureParis } from "@/lib/heure-paris";

const libelles = {
  confirme: "Confirmé",
  reporte: "Reporté au nouvel horaire",
  annule: "Annulé · déplacement inutile",
};

export type DatePartagee = {
  intervention: string;
  debut: string;
  fin: string;
  etat: keyof typeof libelles;
};

// Une ligne par mission. L’horaire barré d’une annulation ne bloque plus l’agenda.
export function DatesPartagees({ dates }: { dates: DatePartagee[] | null }) {
  if (!dates) return <p role="alert" className="rounded-xl border p-4">
    Impossible de lire les rendez-vous partagés. Rechargez la page avant de vous déplacer.
  </p>;
  if (!dates.length) return null;
  return <section aria-label="Rendez-vous partagés" className="min-w-0 rounded-xl border p-4">
    <h2 className="text-lg font-semibold">Rendez-vous partagés</h2>
    <p className="text-sm text-muted-foreground">Prochaines interventions et annulations · heure de Paris</p>
    <ul className="mt-2 divide-y">
      {dates.map(d => <li key={d.intervention} className="flex flex-wrap items-center justify-between gap-2 py-3">
        <div className="grid gap-1">
          <span className="text-sm">Intervention {d.intervention.slice(0,8).toUpperCase()}</span>
          <time dateTime={d.debut} className={d.etat === "annule" ? "line-through" : undefined}>
            {formaterDateHeureParis(d.debut)} – {formaterHeureParis(d.fin)}
          </time>
        </div>
        <strong className="text-sm">{libelles[d.etat]}</strong>
      </li>)}
    </ul>
  </section>;
}
