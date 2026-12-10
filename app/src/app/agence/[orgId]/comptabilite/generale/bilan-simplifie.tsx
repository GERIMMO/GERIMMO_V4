import { euroComptable } from "@/lib/immobilisations-comptables";
import type { preparerBilanSimplifie } from "@/lib/bilan-simplifie";
import type { preparerCompteResultatSimplifie } from "@/lib/compte-resultat-simplifie";

export function BilanSimplifie({ bilan }: { bilan: ReturnType<typeof preparerBilanSimplifie> }) {
  return <details className="space-y-3">
    <summary className="min-h-11 cursor-pointer content-center font-semibold">Détail du bilan simplifié 2033-A</summary>
    {!bilan.controle && <div className="rounded-lg border border-border p-3 text-sm" role="status">
      <p>Vérifiez les comptes à classer et les écarts de total avant de reporter ce tableau.</p>
      {!!bilan.nonClasses.length && <ul>{bilan.nonClasses.map(l => <li key={l.compte}>{l.compte} · {l.intitule} · {euroComptable(l.debit - l.credit)}</li>)}</ul>}
    </div>}
    <div className="overflow-x-auto" role="region" aria-label="Actif de la 2033-A" tabIndex={0}>
      <table className="w-full text-sm">
        <caption className="pb-2 text-left font-semibold">Actif de la 2033-A</caption>
        <thead><tr className="border-b border-border">
          <th className="px-2 py-1 text-left" scope="col">Rubrique</th>
          <th className="px-2 py-1 text-right" scope="col">Brut</th>
          <th className="px-2 py-1 text-right" scope="col">Amortissements et dépréciations</th>
          <th className="px-2 py-1 text-right" scope="col">Net</th>
        </tr></thead>
        <tbody>{bilan.actif.filter(l => l.brut || l.correction || l.caseNet === "112").map(l => <tr key={l.caseNet} className="border-b border-border">
          <th className="px-2 py-1 text-left font-medium" scope="row">{l.libelle}</th>
          <td className="whitespace-nowrap px-2 py-1 text-right"><span className="block text-xs text-muted-foreground">Case {l.caseBrut}</span>{euroComptable(l.brut)}</td>
          <td className="whitespace-nowrap px-2 py-1 text-right">{euroComptable(l.correction)}</td>
          <td className="whitespace-nowrap px-2 py-1 text-right"><span className="block text-xs text-muted-foreground">Case {l.caseNet}</span>{euroComptable(l.net)}</td>
        </tr>)}</tbody>
      </table>
    </div>
    <h4 className="text-sm font-semibold">Passif de la 2033-A</h4>
    <dl className="divide-y divide-border">{bilan.passif.filter(l => l.montant || l.code === "180").map(l => <div key={l.code} className="flex flex-wrap justify-between gap-2 py-2 text-sm">
      <dt>{l.code} · {l.libelle}</dt><dd className="font-semibold">{euroComptable(l.montant)}</dd>
    </div>)}</dl>
    <p className="text-sm text-muted-foreground">Montants au centime. Vérifiez les échéances, la TVA nette et les autres renvois dans la notice du formulaire.</p>
  </details>;
}

export function CompteResultatSimplifie({ etat }: { etat: ReturnType<typeof preparerCompteResultatSimplifie> }) {
  return <details className="space-y-3">
    <summary className="min-h-11 cursor-pointer content-center font-semibold">Détail du compte de résultat 2033-B</summary>
    {!etat.controle && <div className="rounded-lg border border-border p-3 text-sm" role="status">
      <p>Solde à ventiler : {euroComptable(etat.ecart)}.</p>
      {!!etat.nonClasses.length && <ul>{etat.nonClasses.map(l => <li key={l.compte}>{l.compte} · {l.intitule}</li>)}</ul>}
    </div>}
    <dl className="divide-y divide-border">{etat.lignes.filter(l => l.montant || l.code === "310").map(l =>
      <div key={l.code} className="flex flex-wrap justify-between gap-2 py-2 text-sm"><dt>{l.code} · {l.libelle}</dt>
        <dd className="font-semibold">{euroComptable(l.montant)}</dd></div>)}</dl>
    <p className="text-sm text-muted-foreground">Vérifiez les sous-cases relatives notamment à l’export, au crédit-bail et aux cotisations.</p>
  </details>;
}
