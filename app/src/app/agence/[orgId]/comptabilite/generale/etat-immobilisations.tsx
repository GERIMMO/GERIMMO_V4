import { formaterDate } from "@/lib/ged";
import { euroComptable, type etatImmobilisations, type LigneImmobilisations } from "@/lib/immobilisations-comptables";
import type { preparerProvisionsSimplifiees } from "@/lib/provisions-comptables";

const COLONNES = ["Début", "Augmentations", "Diminutions", "Fin"];

function Mouvements({ lignes, titre, afficherCases }: {
  lignes: LigneImmobilisations[]; titre: string; afficherCases: boolean;
}) {
  return <div className="overflow-x-auto" role="region" aria-label={titre} tabIndex={0}>
    <table className="block w-full text-sm sm:table" role="table" aria-label={titre}>
      <caption className="block pb-2 text-left font-semibold sm:table-caption">{titre}</caption>
      <thead className="sr-only sm:not-sr-only" role="rowgroup"><tr className="border-b border-border" role="row">
        <th scope="col" className="px-2 py-1 text-left">Rubrique</th>
        {COLONNES.map(nom => <th key={nom} scope="col" className="px-2 py-1 text-right">{nom}</th>)}
      </tr></thead>
      <tbody className="block sm:table-row-group" role="rowgroup">{lignes.map(l => <tr key={l.titre} className="grid grid-cols-2 border-b border-border py-2 sm:table-row" role="row">
        <th scope="row" className="col-span-2 px-2 py-1 text-left font-medium" role="rowheader">{l.titre}</th>
        {[l.debut, l.hausses, l.baisses, l.fin].map((montant, i) => <td key={i} className="px-2 py-1 sm:whitespace-nowrap sm:text-right" role="cell">
          <span className="block text-xs font-medium sm:hidden" aria-hidden>{COLONNES[i]}</span>
          {afficherCases && <span className="block text-xs text-muted-foreground">Case {l.cases[i]}</span>}
          {euroComptable(montant)}
        </td>)}
      </tr>)}</tbody>
    </table>
  </div>;
}

export function EtatImmobilisations({ etat, afficherCases }: {
  etat: ReturnType<typeof etatImmobilisations>; afficherCases: boolean;
}) {
  return <details className="loc-carte space-y-3" id="immobilisations">
    <summary className="min-h-11 cursor-pointer content-center font-semibold">
      {afficherCases ? "Immobilisations et amortissements · 2033-C" : "Immobilisations et amortissements"}
    </summary>
    {!etat.controle && <div className="rounded-lg border border-border p-3 text-sm" role="status">
      <p>Vérifiez les comptes à classer et les soldes négatifs avant de reporter ce tableau.</p>
      {!!etat.nonClasses.length && <p>Comptes à classer : {etat.nonClasses.join(", ")}.</p>}
    </div>}
    <Mouvements lignes={etat.brut} titre="Immobilisations brutes" afficherCases={afficherCases} />
    <Mouvements lignes={etat.amorti} titre="Amortissements comptables" afficherCases={afficherCases} />
    <h3 className="font-semibold">Sorties d’immobilisations enregistrées</h3>
    <p className="text-sm text-muted-foreground">Les montants ci-dessous servent à vérifier les écritures. La qualification de la plus-value fiscale dépend du régime applicable à la cession.</p>
    {etat.sorties.length ? <ul className="divide-y divide-border">{etat.sorties.map(s => <li key={s.ecriture_id} className="space-y-2 py-3 text-sm">
      <p><strong>{s.libelle}</strong> · {s.reference_actif} · {formaterDate(s.jour)}</p>
      <p>Pièce {s.piece} · {s.nature === "cession" ? "Vente" : "Mise au rebut"}</p>
      <dl className="grid gap-2 sm:grid-cols-3">
        <div><dt>Valeur nette comptable</dt><dd className="font-medium">{euroComptable(s.nette)}</dd></div>
        <div><dt>Prix hors TVA</dt><dd className="font-medium">{euroComptable(s.prix_ht)}</dd></div>
        <div><dt>Écart comptable</dt><dd className="font-medium">{euroComptable(s.ecart)}</dd></div>
      </dl>
    </li>)}</ul> : <p className="text-sm">Aucune sortie enregistrée par le formulaire de sortie.</p>}
  </details>;
}

export function EtatProvisions({ etat }: { etat: ReturnType<typeof preparerProvisionsSimplifiees> }) {
  return <details className="loc-carte space-y-3">
    <summary className="min-h-11 cursor-pointer content-center font-semibold">Provisions et déficits · 2033-D</summary>
    {!etat.controle && <p className="err" role="status">Une provision présente un solde débiteur à vérifier.</p>}
    <Mouvements lignes={etat.mouvements} titre="Mouvements des provisions" afficherCases />
    {etat.deficits.length > 0 && <dl className="divide-y divide-border">{etat.deficits.map(l =>
      <div key={l.code} className="flex flex-wrap justify-between gap-2 py-2 text-sm"><dt>{l.code} · {l.libelle}</dt>
        <dd className="font-semibold">{euroComptable(l.montant)}</dd></div>)}</dl>}
    <p className="text-sm text-muted-foreground">Reprenez les sous-cases, le solde de déficits antérieurs et les autres éléments depuis les pièces du dossier.</p>
  </details>;
}
