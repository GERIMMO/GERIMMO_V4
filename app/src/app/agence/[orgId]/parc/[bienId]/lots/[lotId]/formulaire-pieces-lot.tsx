"use client";

import { useId } from "react";
import { useActionStateProtegee as useActionState } from "@/lib/use-action-state-protegee";
import {
  ajouterPieceLot,
  supprimerPieceLot,
  proposerPiecesLot,
  type EtatParc,
} from "@/app/actions/parc";
import { BoutonEnvoi } from "@/components/ui/bouton-envoi";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";

export type PieceLot = { id: string; nom: string };

const COURANTES = ["Entrée", "Séjour", "Cuisine", "Chambre", "Salle de bain", "WC", "Couloir"];

// L'erreur de l'action s'affiche sous la pièce — avant, elle était jetée
// (audit vie du bail 09/09).
function BoutonRetirer({ orgId, bienId, lotId, pieceId }: { orgId: string; bienId: string; lotId: string; pieceId: string }) {
  const [etat, formAction] = useActionState<EtatParc, FormData>(
    () => supprimerPieceLot(orgId, bienId, lotId, pieceId),
    {}
  );
  return (
    <>
      <form data-saisie-confirmee action={formAction}>
        <BoutonEnvoi size="sm" variant="outline" className="btn-retirer">
          Retirer
        </BoutonEnvoi>
      </form>
      {etat.erreur && <p className="w-full text-sm text-destructive">{etat.erreur}</p>}
    </>
  );
}

// Ajout en un geste d'une pièce courante. Même motif que « Retirer » : l'action
// passait par un `form action` anonyme qui jetait son retour — un refus de la
// base (droits, doublon) laissait croire que la pièce était ajoutée.
function BoutonPieceCourante({ orgId, bienId, lotId, nom }: { orgId: string; bienId: string; lotId: string; nom: string }) {
  const [etat, formAction] = useActionState<EtatParc, FormData>(
    ajouterPieceLot.bind(null, orgId, bienId, lotId),
    {}
  );
  return (
    <form data-saisie-confirmee action={formAction} className="flex flex-wrap items-center gap-1.5">
      <input type="hidden" name="nom" value={nom} />
      <BoutonEnvoi variant="outline" size="sm">
        + {nom}
      </BoutonEnvoi>
      {etat.erreur && (
        <p role="alert" className="text-sm text-destructive">
          {etat.erreur}
        </p>
      )}
    </form>
  );
}

function FormProposition({
  orgId,
  bienId,
  lotId,
}: {
  orgId: string;
  bienId: string;
  lotId: string;
}) {
  const [etat, action] = useActionState<EtatParc, FormData>(
    async () => proposerPiecesLot(orgId, bienId, lotId),
    {}
  );
  return (
    <form data-saisie-confirmee action={action} className="space-y-1">
      <BoutonEnvoi size="sm" enCoursTexte="…">
        Proposer les pièces de ce logement
      </BoutonEnvoi>
      {etat.erreur && <p className="text-sm text-destructive">{etat.erreur}</p>}
      {etat.succes && (
        <p className="text-sm text-success-soft-foreground">{etat.succes}</p>
      )}
    </form>
  );
}

export function FormulairePiecesLot({
  orgId,
  bienId,
  lotId,
  pieces,
}: {
  orgId: string;
  bienId: string;
  lotId: string;
  pieces: PieceLot[];
}) {
  const action = ajouterPieceLot.bind(null, orgId, bienId, lotId);
  const [etat, formAction] = useActionState<EtatParc, FormData>(action, {});
  // Champ et bouton sur la même ligne : un libellé visible casserait la rangée,
  // celui-ci ne s'adresse donc qu'à la synthèse vocale. Identifiant tiré de
  // useId() — plusieurs lots peuvent cohabiter sur un même écran.
  const idNom = useId();

  return (
    <div className="space-y-3">
      <p className="text-sm text-muted-foreground">
        La liste des pièces sert à générer la grille d&apos;état des lieux, pièce par pièce.
      </p>

      {pieces.length === 0 ? (
        // La page blanche fait sauter l'étape. On propose la liste d'un coup,
        // d'après le nombre de pièces du lot : retirer est plus rapide qu'écrire.
        <div className="space-y-2 rounded-lg bg-muted p-3">
          <p className="text-sm">
            Aucune pièce déclarée. L&apos;état des lieux se résumera alors à une
            grille générale — sols, murs, plafonds — sans distinguer la cuisine de
            la chambre. C&apos;est ce document qui permet, ou non, de retenir une
            somme sur le dépôt de garantie à la sortie.
          </p>
          <FormProposition orgId={orgId} bienId={bienId} lotId={lotId} />
        </div>
      ) : (
        <ul className="flex flex-wrap gap-1.5">
          {pieces.map((p) => (
            <li key={p.id} className="flex flex-wrap items-center gap-1 rounded-full border border-border pl-3 text-sm">
              {p.nom}
              <BoutonRetirer orgId={orgId} bienId={bienId} lotId={lotId} pieceId={p.id} />
            </li>
          ))}
        </ul>
      )}

      {/* Ajout rapide des pièces courantes */}
      <div className="flex flex-wrap gap-1.5">
        {COURANTES.map((nom) => (
          <BoutonPieceCourante key={nom} orgId={orgId} bienId={bienId} lotId={lotId} nom={nom} />
        ))}
      </div>

      {/* Ajout libre */}
      <form data-saisie-confirmee action={formAction} className="flex items-end gap-2">
        {/* En erreur, la saisie est reposée via etat.valeurs (recette 22/08) */}
        <Label htmlFor={idNom} className="sr-only">
          Nom de la pièce à ajouter
        </Label>
        <Input id={idNom} name="nom" maxLength={60} placeholder="Autre pièce (ex. Bureau, Dressing)…" className="max-w-xs" defaultValue={etat.valeurs?.nom} />
        <BoutonEnvoi size="sm" variant="outline" enCoursTexte="Ajout…">
          Ajouter
        </BoutonEnvoi>
      </form>
      {etat.erreur && <p className="text-sm text-destructive">{etat.erreur}</p>}
    </div>
  );
}
