"use client";

import { useEffect, useRef } from "react";
import { useActionStateProtegee as useActionState } from "@/lib/use-action-state-protegee";
import {
  deposerMonAttestation,
  type EtatAttestation,
} from "@/app/actions/attestation-locataire";
import { BoutonEnvoi } from "@/components/ui/bouton-envoi";
import { ChampFichier } from "@/components/champ-fichier";
import { Input } from "@/components/ui/input";
import { LegendeChamps } from "@/components/titre-ecran";
import { Label } from "@/components/ui/label";
import { aujourdhuiParis } from "@/lib/ged";

// Une attestation déjà expirée ne protège personne : la date plancher est
// aujourd'hui, jour de Paris (le serveur revérifie, avec le même jour : le jour
// UTC donnait la veille entre minuit et 2 h à Paris — VFL-06).

export function FormulaireAttestation({
  orgId,
  renouvellement,
  sansTitre = false,
}: {
  orgId: string;
  renouvellement: boolean;
  sansTitre?: boolean;
}) {
  const action = deposerMonAttestation.bind(null, orgId);
  const [etat, formAction] = useActionState<EtatAttestation, FormData>(action, {});
  const formulaire = useRef<HTMLFormElement>(null);

  useEffect(() => {
    if (etat.succes) formulaire.current?.reset();
  }, [etat]);

  return (
    <form data-saisie-confirmee ref={formulaire} action={formAction} className="formulaire-reperes space-y-3 border-t border-border pt-4">
      {!sansTitre && <p className="text-sm font-medium">
        {renouvellement ? "Déposer une nouvelle attestation" : "Déposer mon attestation"}
      </p>}
      <LegendeChamps />
      <div className="grid gap-3 sm:grid-cols-2">
        <div className="space-y-1.5">
          <Label htmlFor="att-fichier">Fichier (PDF, JPEG ou PNG) *</Label>
          {/* Champ fichier en français (25/09, D10) */}
          <ChampFichier depotDirect id="att-fichier" name="fichier" accept=".pdf,.jpg,.jpeg,.png" required />
        </div>
        <div className="space-y-1.5">
          <Label htmlFor="att-expire">Date d&apos;expiration *</Label>
          {/* En erreur, la saisie est reposée via etat.valeurs (recette 22/08 —
              le fichier, lui, est à re-choisir). */}
          <Input
            id="att-expire"
            name="expire_le"
            type="date"
            required
            min={aujourdhuiParis()}
            defaultValue={etat.valeurs?.expire_le}
          />
        </div>
        <div className="space-y-1.5 sm:col-span-2">
          <Label htmlFor="att-titre">Assureur (facultatif)</Label>
          <Input id="att-titre" name="titre" maxLength={200} placeholder="ex. MAIF, contrat n°…" defaultValue={etat.valeurs?.titre} />
        </div>
      </div>
      {etat.erreur && (
        <p className="message-formulaire" role="alert">
          {etat.erreur}
        </p>
      )}
      {etat.succes && <p className="message-formulaire" data-succes role="status">{etat.succes}</p>}
      <BoutonEnvoi enCoursTexte="Dépôt…" size="sm">
        Déposer
      </BoutonEnvoi>
    </form>
  );
}
