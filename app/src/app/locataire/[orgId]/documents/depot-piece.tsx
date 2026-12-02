"use client";

import { useState } from "react";
import { useActionStateProtegee as useActionState } from "@/lib/use-action-state-protegee";
import { deposerMaPiece, type EtatPieceDemandee } from "@/app/actions/pieces-demandees";
import { BoutonEnvoi } from "@/components/ui/bouton-envoi";
import { ChampFichier } from "@/components/champ-fichier";
import { formaterDate } from "@/lib/ged";
import type { InterlocuteurLocataire } from "@/lib/interlocuteur-locataire";

export type DemandePiece = {
  id: string;
  type: string;
  libelle: string;
  note: string | null;
  demandee_le: string;
  relancee_le: string | null;
};

// Une pièce réclamée par le gestionnaire : la ligne porte son dépôt —
// choisir le fichier, envoyer, c'est réglé (RM-0b.2.5).
// Lot 47 : `interlocuteur` — « gestionnaire » dans un espace d'agence, « bailleur » chez un propriétaire.
export function DepotPiece({ orgId, demande, interlocuteur, surDepot }: { orgId: string; demande: DemandePiece; interlocuteur: InterlocuteurLocataire; surDepot?: (demande: DemandePiece) => void }) {
  const [etat, action] = useActionState<EtatPieceDemandee, FormData>(
    async (precedent, donnees) => {
      const retour = await deposerMaPiece(orgId, demande.id, precedent, donnees);
      // Dans la même transition que le rafraîchissement de la page : la liste qui garde l'accusé l'apprend avant que
      // cette ligne disparaisse (la demande satisfaite n'est plus relue par la page).
      if (retour.succes) surDepot?.(demande);
      return retour;
    },
    {}
  );

  if (etat.succes) {
    return (
      <div className="flex flex-wrap items-center gap-2 py-2.5 text-sm">
        <span className="min-w-0 flex-1">
          <b className="font-medium">{demande.libelle}</b>
        </span>
        <span className="loc-tag vert">✓ Déposée — votre {interlocuteur} est notifié</span>
      </div>
    );
  }

  return (
    <form data-saisie-confirmee action={action} className="flex flex-wrap items-center gap-2 py-2.5 text-sm">
      <span className="min-w-0 flex-1">
        <b className="font-medium">{demande.libelle}</b>
        <small className="block text-muted-foreground">
          demandée le {formaterDate(demande.demandee_le)}
          {demande.relancee_le ? ` · relancée le ${formaterDate(demande.relancee_le)}` : ""}
          {demande.note ? ` · ${demande.note}` : ""} — une photo lisible suffit
        </small>
      </span>
      {/* Champ fichier en français (25/09, D10) */}
      <ChampFichier
            depotDirect
        id={`piece-${demande.id}`}
        name="fichier"
        accept=".pdf,.jpg,.jpeg,.png"
        required
        aria-label={`Fichier pour ${demande.libelle}`}
        className="w-full sm:w-auto sm:max-w-72"
      />
      <BoutonEnvoi enCoursTexte="Envoi…" size="sm">
        Déposer
      </BoutonEnvoi>
      {etat.erreur && (
        <p className="err !mb-0 w-full" role="alert">
          {etat.erreur}
        </p>
      )}
    </form>
  );
}

/** Ce que la carte des pièces demandées affiche : les demandes encore attendues, et les dépôts faits sur cet écran. */
export function etatDemandesPieces(demandes: DemandePiece[], deposees: DemandePiece[]) {
  const ids = new Set(deposees.map((d) => d.id));
  const enAttente = demandes.filter((d) => !ids.has(d.id));
  const titre = enAttente.length > 1
    ? "Des pièces vous sont demandées"
    : enAttente.length === 1
      ? "Une pièce vous est demandée"
      : deposees.length > 1 ? "Pièces déposées" : "Pièce déposée";
  return { enAttente, deposees, titre, aDeposer: enAttente.length > 0, vide: enAttente.length === 0 && deposees.length === 0 };
}

/**
 * La carte « Des pièces vous sont demandées » (audit « concurrent hostile » du 02/12/2026, complément de Codex) :
 * après un dépôt, la page se rafraîchit et ne relit plus la demande satisfaite ; la ligne qui portait l'accusé
 * « ✓ Déposée » disparaissait avec elle — et la carte entière quand c'était la dernière —, laissant le locataire sans
 * preuve que son envoi avait abouti (la pièce était pourtant enregistrée). La carte garde désormais, pour la durée de
 * l'écran, l'accusé de chaque dépôt fait ici ; « Mes fichiers » le retrouve après un rechargement.
 */
export function DemandesPieces({ orgId, demandes, interlocuteur }: { orgId: string; demandes: DemandePiece[]; interlocuteur: InterlocuteurLocataire }) {
  const [deposees, setDeposees] = useState<DemandePiece[]>([]);
  const etat = etatDemandesPieces(demandes, deposees);
  if (etat.vide) return null;
  return (
    <div className="loc-carte">
      <div className="entete-carte !mb-0">
        <h2 className="titre-carte text-base font-medium">{etat.titre}</h2>
        {etat.aDeposer ? <span className="loc-tag ambre">à déposer</span> : <span className="loc-tag vert">transmise{deposees.length > 1 ? "s" : ""}</span>}
      </div>
      <div className="divide-y divide-border">
        {etat.enAttente.map((d) => (
          <DepotPiece key={d.id} orgId={orgId} demande={d} interlocuteur={interlocuteur}
            surDepot={(depose) => setDeposees((avant) => (avant.some((x) => x.id === depose.id) ? avant : [...avant, depose]))} />
        ))}
        {etat.deposees.map((d) => (
          <div key={`depose-${d.id}`} role="status" className="flex flex-wrap items-center gap-2 py-2.5 text-sm">
            <span className="min-w-0 flex-1"><b className="font-medium">{d.libelle}</b></span>
            <span className="loc-tag vert">✓ Déposée — votre {interlocuteur} est notifié</span>
          </div>
        ))}
      </div>
    </div>
  );
}
