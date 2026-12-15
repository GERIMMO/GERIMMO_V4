import { formaterDateHeure } from "@/lib/ged";
import type { prochaineActionIncident } from "@/lib/prochaine-action-incident";

// Audit visuel du 15/12/2026 (L7) : le locataire lisait « à faire par : Locataire », comme s'il s'agissait d'un autre.
// `lecteur` est le responsable qui lit l'écran (« Locataire » dans son espace, « Artisan » dans le sien) : son action
// s'écrit « À vous : … » ; celle d'une autre personne la nomme comme avant.
export function BandeauProchaineAction({ action, lecteur }: {
  action: ReturnType<typeof prochaineActionIncident>;
  lecteur?: "Locataire" | "Artisan";
}) {
  const aVous = lecteur != null && action.responsable === lecteur;
  return <p className="rounded-lg border border-[var(--filet)] bg-[var(--ivoire)] px-3 py-2 text-sm">
    {aVous
      ? <><strong>À vous :</strong> {action.titre.charAt(0).toLocaleLowerCase("fr-FR") + action.titre.slice(1)}</>
      : <><strong>Prochaine action :</strong> {action.titre}</>}
    {!aVous && action.responsable && <> — <strong>à faire par :</strong> {action.responsable}</>}
    {action.date && <> (<time dateTime={action.date}>{formaterDateHeure(action.date)}</time>)</>}
  </p>;
}
