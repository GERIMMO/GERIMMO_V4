"use client";

import { useRef, useState } from "react";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import type { DemandeDepot, ModeDepot, VueDepot } from "./dossier";

type Props = {
  vue: VueDepot;
  ouvrirAction: (demande: DemandeDepot) => Promise<boolean>;
};

export function DepotDossier({ vue, ouvrirAction }: Props) {
  const [message, informer] = useState("");
  const [attente, patienter] = useState(false);
  const [refus, fermer] = useState(false);
  const enCours = useRef(false);

  async function choisir(mode: ModeDepot) {
    if (!vue || refus || enCours.current) return;
    enCours.current = true;
    patienter(true);
    informer("Vérification de la visite…");
    try {
      if (await ouvrirAction({ mode, version:vue.version })) {
        informer("Parcours ouvert. Vous décidez ensuite de transmettre ou non le dossier.");
      } else {
        fermer(true);
        informer("Le dossier n’est plus disponible. Actualisez l’annonce.");
      }
    } catch {
      informer("Ouverture interrompue. Réessayez.");
    } finally {
      patienter(false);
      enCours.current = false;
    }
  }

  if (!vue) return null;
  return (
    <Card className="mx-auto w-full max-w-2xl">
      <CardContent className="space-y-4">
        <h2 className="font-heading text-2xl">Déposer mon dossier</h2>
        <p role="status">{message}</p>
        {!refus && <>
          <p>Choisissez comment préparer votre dossier pour ce logement. Rien n’est envoyé au propriétaire à cette étape.</p>
          {vue.rubriques.length > 0 && <ul className="list-disc space-y-1 pl-5">
            {vue.rubriques.map(nom => <li key={nom}>{nom}</li>)}
          </ul>}
          <div className="flex flex-wrap gap-3">
            <Button disabled={attente} onClick={() => choisir("classique")}>Utiliser mon dossier</Button>
            <Button disabled={attente} className="h-auto min-h-11 whitespace-normal" variant="outline"
              onClick={() => choisir("dossierfacile")}>Partager mon dossier DossierFacile</Button>
          </div>
        </>}
      </CardContent>
    </Card>
  );
}
