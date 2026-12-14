// La répartition est envoyée en POST. Le téléchargement seul reste sans écriture.
import type { DetenteurFiscal } from "@/lib/profil-fiscal";
import type { Associe } from "@/lib/fiscal-2072/fiche";
import type { VersionDroitsSci } from "@/lib/fiscal-2072/droits";
import { DroitsSci } from "./droits-sci";

const LIGNES = 6;
const champ = "mt-1 block min-h-11 w-full rounded-lg border border-border bg-background px-3";

export type RepartitionSci = { annee: number; version: number; total_parts: number; associes: Associe[] };

export function FicheSci({ action, annee, societe, indisponible, lienSociete, repartition, droits, anneeTerminee, lectureEchouee = false }: {
  action: string; annee: number; societe: DetenteurFiscal; indisponible: string | null;
  /** Relecture du 29/11 (S1) : la fiche porte sur les biens de la société ; l'écran doit d'abord afficher ce même périmètre. */
  lienSociete: string | null;
  repartition?: RepartitionSci | null;
  droits?: VersionDroitsSci | null;
  anneeTerminee?: boolean;
  lectureEchouee?: boolean;
}) {
  const nom = [societe.prenom, societe.nom].filter(Boolean).join(" ");
  return <div id="fiche-sci" className="space-y-2 border-t border-border pt-3">
    <h3 className="font-medium">Fiche SCI préremplie (déclaration n° 2072-S, PDF)</h3>
    {lienSociete ? <><p className="text-sm text-muted-foreground">La fiche reprend les seuls biens de {nom}. Affichez d’abord ses montants, pour vérifier ceux qui seront imprimés.</p><a className="btn-secondaire inline-flex min-h-11 items-center" href={lienSociete}>Afficher les montants de {nom}</a></> : indisponible ? <p className="text-sm text-muted-foreground">{indisponible}</p> : <>
    {!droits && <form data-saisie-libre method="post" action={action} className="space-y-3">
      <p className="text-sm text-muted-foreground">La fiche donne les lignes par immeuble et la quote-part des associés à saisir en ligne. Enregistrez la répartition pour la retrouver lors d’un prochain accès.</p>
      {repartition && <p className="text-sm" role="status">{repartition.annee === annee
        ? `Répartition enregistrée pour ${annee} · version ${repartition.version}.`
        : `Répartition de ${repartition.annee} proposée en reprise. Vérifiez les parts pour ${annee} avant d’enregistrer.`}</p>}
      {lectureEchouee && <p className="text-sm" role="status">La répartition enregistrée n’a pas pu être lue. Rechargez la page pour pouvoir la modifier.</p>}
      <input type="hidden" name="annee" value={annee} />
      <input type="hidden" name="entite" value={societe.id} />
      <input type="hidden" name="version_repartition" value={repartition?.annee === annee ? repartition.version : 0} />
      <fieldset className="min-w-0 space-y-2">
        <legend className="text-sm font-medium">Associés de {nom}</legend>
        {Array.from({ length: Math.max(LIGNES, repartition?.associes.length ?? 0) }, (_, i) => <div key={i} className="grid gap-2 sm:grid-cols-[2fr_1fr]">
          <label className="min-w-0 text-sm">Associé {i + 1} : nom et prénom<input name="associe_nom" autoComplete="off" maxLength={120}
            defaultValue={repartition?.associes[i]?.nom} required={i === 0} className={champ} /></label>
          <label className="min-w-0 text-sm">Nombre de parts<input name="associe_parts" inputMode="numeric" pattern="[0-9 ]*" autoComplete="off" maxLength={12}
            defaultValue={repartition?.associes[i]?.parts} required={i === 0} className={champ} /></label>
        </div>)}
        <label className="block text-sm sm:max-w-xs">Nombre total de parts de la société<input name="total_parts" inputMode="numeric" pattern="[0-9 ]*" autoComplete="off" maxLength={13}
          defaultValue={repartition?.total_parts} required className={champ} /></label>
        <p className="text-xs text-muted-foreground">Le total des parts des associés doit être égal à ce nombre. Plus de {LIGNES} associés : préparez la déclaration avec votre comptable.</p>
      </fieldset>
      <label className="flex gap-2 text-sm"><input type="checkbox" name="pleine_propriete" value="oui" required className="mt-1 size-4" />Tous les associés sont des personnes physiques et détiennent leurs parts en pleine propriété (ni usufruit, ni nue-propriété).</label>
      <label className="flex gap-2 text-sm"><input type="checkbox" name="sans_changement" value="oui" required className="mt-1 size-4" />Aucun associé n’est entré ni sorti, et aucune part n’a été cédée, en {annee}.</label>
      <div className="flex flex-wrap gap-2">
        <button type="submit" className="btn-secondaire inline-flex min-h-11">Télécharger la fiche SCI</button>
        <button type="submit" name="enregistrer_repartition" value="oui" disabled={lectureEchouee} className="btn-secondaire inline-flex min-h-11">Enregistrer la répartition</button>
      </div>
    </form>}
    {anneeTerminee && <DroitsSci action={action} annee={annee} entite={societe.id} initial={droits} simple={repartition} erreurLecture={lectureEchouee} />}
    </>}
  </div>;
}
