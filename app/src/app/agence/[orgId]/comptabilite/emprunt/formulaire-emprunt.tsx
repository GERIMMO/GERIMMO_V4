"use client";

import { BoutonEnvoi } from "@/components/ui/bouton-envoi";

import Link from "next/link";
import { useRef, useState, useTransition } from "react";
import { ajouterEcheanceEmprunt } from "@/app/actions/echeance-emprunt";
import { nouvelleCleEnvoi } from "@/lib/cle-envoi";
import { confirmerSoumission, preparerSoumission } from "@/lib/protection-saisie";

const CHAMP = "min-h-11 w-full rounded-lg border border-input bg-background px-3";
const PARTS = [["total", "Montant prélevé"], ["capital", "Capital remboursé"], ["interets", "Intérêts payés"], ["assurance", "Assurance de prêt"]];

export function FormulaireEmprunt({ orgId, lots, pieces, aujourdhui, retour }: {
  orgId: string;
  lots: { id: string; nom: string }[];
  pieces: { lot: string; id: string; titre: string }[];
  aujourdhui: string;
  retour: string;
}) {
  const cle = useRef<string | null>(null);
  const [lot, choisirLot] = useState("");
  const [erreur, afficherErreur] = useState("");
  const [succes, afficherSucces] = useState(false);
  const [attente, demarrer] = useTransition();
  return (
    <form data-saisie-confirmee className="loc-carte space-y-3" onSubmit={event => {
      event.preventDefault();
      const formulaire = new FormData(event.currentTarget);
      preparerSoumission(event.currentTarget, formulaire);
      cle.current ??= nouvelleCleEnvoi();
      formulaire.set("cle_envoi", cle.current);
      afficherErreur("");
      demarrer(async () => {
        try {
          const resultat = await ajouterEcheanceEmprunt(orgId, formulaire);
          if ("erreur" in resultat) afficherErreur(resultat.erreur);
          else {
            confirmerSoumission(formulaire);
            afficherSucces(true);
          }
        } catch { afficherErreur("La confirmation n’a pas abouti. Réessayez avec les mêmes informations."); }
      });
    }}>
      <fieldset disabled={attente || succes} className="min-w-0 space-y-3">
        <label className="grid gap-1 text-sm">Logement loué nu
          <select className={CHAMP} required name="lot" value={lot} onChange={event => choisirLot(event.target.value)}>
            <option value="">Choisir le logement</option>
            {lots.map(l => <option value={l.id} key={l.id}>{l.nom}</option>)}
          </select>
        </label>
        <label className="grid gap-1 text-sm">Justificatif bancaire rattaché au logement
          <select className={CHAMP} required name="document" key={lot}>
            <option value="">Choisir le justificatif</option>
            {pieces.filter(p => p.lot === lot).map(p => <option key={p.id} value={p.id}>{p.titre}</option>)}
          </select>
        </label>
        <label className="grid gap-1 text-sm">Référence du prêt ou de l’échéance
          <input className={CHAMP} required name="reference" minLength={3} maxLength={250} />
        </label>
        <label className="grid gap-1 text-sm">Date du prélèvement
          <input className={CHAMP} required type="date" name="jour" max={aujourdhui} />
        </label>
        <div className="grid gap-3 sm:grid-cols-2">
          {PARTS.map(([id, libelle]) => <label className="grid gap-1 text-sm" key={id}>{libelle} (€)
            <input className={CHAMP} inputMode="decimal" name={id} placeholder="0,00" required={id === "total"} />
          </label>)}
        </div>
        <label className="flex items-start gap-2 text-sm"><input type="checkbox" className="mt-1" name="assurance_deductible" value="oui" />
          <span>J’ai vérifié que cette assurance de prêt satisfait aux conditions de déduction de la notice 2044.</span></label>
        <label className="flex items-start gap-2 text-sm"><input type="checkbox" className="mt-1" required name="confirme" value="oui" />
          <span>J’ai vérifié l’affectation du prêt au logement loué nu et les montants payés indiqués sur le justificatif.</span></label>
        <BoutonEnvoi className="btn-or min-h-11" enCours={attente} enCoursTexte="Enregistrement…">Enregistrer l’échéance</BoutonEnvoi>
      </fieldset>
      {erreur && <p className="err" role="alert">{erreur}</p>}
      {succes && <div role="status" className="space-y-2">
        <p>L’échéance et ses qualifications fiscales sont enregistrées.</p>
        <Link className="lien-discret inline-flex min-h-11 items-center" href={retour}>Revenir aux opérations</Link>
      </div>}
    </form>
  );
}
