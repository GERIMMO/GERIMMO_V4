"use client";

import { suivrePartLocataireFacture, type EtatReglementAction } from "@/app/actions/reglement-facture";
import { BoutonEnvoi } from "@/components/ui/bouton-envoi";
import { CleEnvoi } from "@/components/cle-envoi";
import { InputDateJour } from "@/components/input-date-jour";
import { eur } from "@/lib/ged";
import { MOYENS_REGLEMENT } from "@/lib/reglement-facture";
import { useActionStateProtegee as useActionState } from "@/lib/use-action-state-protegee";

const champ = "min-h-11 w-full rounded-md border border-input bg-background px-3";
const eurosSaisie = (c: number) => (c / 100).toFixed(2).replace(".", ",");

type Props = {
  orgId: string; factureId: string; part: number | null; version: number; justification: string;
  avance: number; direct: number; rembourse: number; resteArtisan: number; actif: boolean;
};

export function PartLocataireFacture(p: Props) {
  const [etat, action] = useActionState<EtatReglementAction, FormData>(
    suivrePartLocataireFacture.bind(null, p.orgId, p.factureId, "part", p.version), {}
  );
  const restePart = p.part === null ? 0 : Math.max(0, p.part - p.direct - p.rembourse);
  const resteAvance = Math.min(restePart, Math.max(0, p.avance - p.rembourse));
  const resteDirect = Math.min(p.resteArtisan, restePart);
  return <section className="space-y-3 rounded-lg border border-border p-3" aria-label="Part du locataire pour cette facture">
    <h4 className="font-semibold">Part du locataire</h4>
    {!p.actif && <p className="text-sm">Vérifiez le bail et l’imputation de l’incident avant d’ajouter un règlement du locataire.</p>}
    {p.part !== null && <dl className="grid gap-3 text-sm sm:grid-cols-2">
      {([
        ["Part confirmée", p.part],
        ["Déjà payé à l’artisan par le locataire", p.direct],
        ["Déjà remboursé au bailleur", p.rembourse],
        ["Avance restant à rembourser au bailleur", resteAvance],
      ] as const).map(([libelle, montant]) => <div key={libelle}>
        <dt>{libelle}</dt><dd className="font-semibold">{eur(montant / 100)}</dd>
      </div>)}
    </dl>}
    {p.actif && <details>
      <summary className="min-h-11 cursor-pointer content-center font-medium">{p.part === null ? "Confirmer la part du locataire" : "Modifier la part du locataire"}</summary>
      <form data-saisie-confirmee action={action} className="space-y-3">
        <label className="grid gap-1 text-sm">Montant à la charge du locataire (€)
          <input name="montant" inputMode="decimal" className={champ}
            defaultValue={etat.valeurs?.montant ?? (p.part !== null ? eurosSaisie(p.part) : "")} required />
        </label>
        <label className="grid gap-1 text-sm">Référence du justificatif de la répartition
          <input name="reference" className={champ} defaultValue={etat.valeurs?.reference ?? p.justification} minLength={6} maxLength={200} required />
        </label>
        <label className="flex items-start gap-2 text-sm"><input type="checkbox" className="mt-1" name="confirme" value="oui" required />
          <span>J’ai vérifié la répartition et je conserve son justificatif. Cette somme est suivie à part du loyer.</span></label>
        <BoutonEnvoi variant="outline">Enregistrer la part du locataire</BoutonEnvoi>
        {etat.erreur && <p role="alert" className="err">{etat.erreur}</p>}
      </form>
    </details>}
    {etat.succes && <p role="status" className="text-sm">{etat.succes}</p>}
    {p.actif && p.part !== null && <>
      <ReglementParLocataire orgId={p.orgId} factureId={p.factureId} operation="locataire" max={resteDirect} />
      <ReglementParLocataire orgId={p.orgId} factureId={p.factureId} operation="remboursement" max={resteAvance} />
    </>}
  </section>;
}

function ReglementParLocataire({ orgId, factureId, operation, max }: {
  orgId: string; factureId: string; operation: "locataire" | "remboursement"; max: number;
}) {
  const [etat, action] = useActionState<EtatReglementAction, FormData>(
    suivrePartLocataireFacture.bind(null, orgId, factureId, operation, 0), {}
  );
  const direct = operation === "locataire";
  const titre = direct ? "Déclarer un paiement direct à l’artisan" : "Déclarer un remboursement reçu par le bailleur";
  return <>{max > 0 && <details>
    <summary className="min-h-11 cursor-pointer content-center font-medium">{titre}</summary>
    <form data-saisie-confirmee action={action} className="space-y-3">
      <CleEnvoi etat={etat} />
      <div className="grid gap-3 sm:grid-cols-2">
        <label className="grid gap-1 text-sm">Montant reçu (€)
          <input name="montant" inputMode="decimal" className={champ} defaultValue={etat.valeurs?.montant ?? eurosSaisie(max)} required />
        </label>
        <label className="grid gap-1 text-sm">Date du règlement
          <InputDateJour name="date_reglement" pasDansLeFutur valeurSoumise={etat.valeurs?.date_reglement} className={champ} required />
        </label>
        <label className="grid gap-1 text-sm">Moyen de règlement
          <select name="moyen" className={champ} defaultValue={etat.valeurs?.moyen ?? "virement"}>
            {Object.entries(MOYENS_REGLEMENT).map(([moyen, libelle]) => <option value={moyen} key={moyen}>{libelle}</option>)}
          </select>
        </label>
        <label className="grid gap-1 text-sm">Référence de la preuve de règlement
          <input name="reference" className={champ} defaultValue={etat.valeurs?.reference} minLength={6} maxLength={200} required />
        </label>
      </div>
      <label className="flex items-start gap-2 text-sm"><input type="checkbox" className="mt-1" name="confirme" value="oui" required />
        <span>{direct ? "J’ai vérifié que l’artisan a déjà reçu ce règlement du locataire." : "J’ai déjà reçu cette somme du locataire pour cette facture."}</span></label>
      <BoutonEnvoi variant="outline">{direct ? "Enregistrer le paiement direct" : "Enregistrer le remboursement"}</BoutonEnvoi>
      {etat.erreur && <p role="alert" className="err">{etat.erreur}</p>}
    </form>
  </details>}{etat.succes && <p role="status" className="text-sm">{etat.succes}</p>}</>;
}
