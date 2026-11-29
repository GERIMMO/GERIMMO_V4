// FICHE SCI (2072-S) — formulaire de création (29/11/2026). Les associés et leurs parts sont saisis ici, envoyés en POST à la route
// qui rend le PDF, et ne sont enregistrés nulle part (Gerimmo ne tient pas le registre des associés). Sans JavaScript, le
// navigateur télécharge le fichier et la page reste affichée.
import type { DetenteurFiscal } from "@/lib/profil-fiscal";

const LIGNES = 6;
const champ = "mt-1 block min-h-11 w-full rounded-lg border border-border bg-background px-3";

export function FicheSci({ action, annee, societe, indisponible, lienSociete }: {
  action: string; annee: number; societe: DetenteurFiscal; indisponible: string | null;
  /** Relecture du 29/11 (S1) : la fiche porte sur les biens de la société ; l'écran doit d'abord afficher ce même périmètre. */
  lienSociete: string | null;
}) {
  const nom = [societe.prenom, societe.nom].filter(Boolean).join(" ");
  return <div className="space-y-2 border-t border-border pt-3">
    <h3 className="font-medium">Fiche SCI préremplie (déclaration n° 2072-S, PDF)</h3>
    {lienSociete ? <><p className="text-sm text-muted-foreground">La fiche reprend les seuls biens de {nom}. Affichez d’abord ses montants, pour vérifier ceux qui seront imprimés.</p><a className="btn-secondaire inline-flex min-h-11 items-center" href={lienSociete}>Afficher les montants de {nom}</a></> : indisponible ? <p className="text-sm text-muted-foreground">{indisponible}</p> : <form data-saisie-libre method="post" action={action} className="space-y-3">
      <p className="text-sm text-muted-foreground">Les lignes de l’annexe 1 pour chaque immeuble, le résultat à répartir et la quote-part de chaque associé, à saisir dans la déclaration en ligne de la société. Indiquez les associés et leurs parts : ils servent à cette fiche seulement et ne sont pas enregistrés.</p>
      <input type="hidden" name="annee" value={annee} />
      <input type="hidden" name="entite" value={societe.id} />
      <fieldset className="space-y-2">
        <legend className="text-sm font-medium">Associés de {nom}</legend>
        {Array.from({ length: LIGNES }, (_, i) => <div key={i} className="grid gap-2 sm:grid-cols-[2fr_1fr]">
          <label className="text-sm">Associé {i + 1} : nom et prénom<input name="associe_nom" autoComplete="off" maxLength={120} required={i === 0} className={champ} /></label>
          <label className="text-sm">Nombre de parts<input name="associe_parts" inputMode="numeric" pattern="[0-9 ]*" autoComplete="off" maxLength={12} required={i === 0} className={champ} /></label>
        </div>)}
        <label className="block text-sm sm:max-w-xs">Nombre total de parts de la société<input name="total_parts" inputMode="numeric" pattern="[0-9 ]*" autoComplete="off" maxLength={13} required className={champ} /></label>
        <p className="text-xs text-muted-foreground">Le total des parts des associés doit être égal à ce nombre. Plus de {LIGNES} associés : préparez la déclaration avec votre comptable.</p>
      </fieldset>
      <label className="flex gap-2 text-sm"><input type="checkbox" name="pleine_propriete" value="oui" required className="mt-1 size-4" />Tous les associés sont des personnes physiques et détiennent leurs parts en pleine propriété (ni usufruit, ni nue-propriété).</label>
      <label className="flex gap-2 text-sm"><input type="checkbox" name="sans_changement" value="oui" required className="mt-1 size-4" />Aucun associé n’est entré ni sorti, et aucune part n’a été cédée, en {annee}.</label>
      <button type="submit" className="btn-secondaire inline-flex min-h-11">Télécharger la fiche SCI</button>
    </form>}
  </div>;
}
