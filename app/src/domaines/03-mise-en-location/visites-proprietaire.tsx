"use client";

import { useRef, useState } from "react";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { BoutonEnvoi } from "@/components/ui/bouton-envoi";
import { confirmerSoumission, preparerSoumission } from "@/lib/protection-saisie";
import { lireHeure, noteHoraire } from "./heures-visites";
import type { DemandePlage, RetourPlage, VuePlages } from "./disponibilites";

type Props = {
  initiale: VuePlages;
  modifierAction: (demande: DemandePlage) => Promise<RetourPlage>;
};

export function VisitesProprietaire({ initiale, modifierAction }: Props) {
  const [vue, afficher] = useState(initiale);
  const [message, informer] = useState("");
  const [ajout, ouvrir] = useState(false);
  const [confirmation, confirmer] = useState<string | null>(null);
  const [attente, patienter] = useState(false);
  const enCours = useRef(false);

  async function executer(demande: DemandePlage, champs?: FormData) {
    if (enCours.current) return;
    enCours.current = true;
    patienter(true);
    informer("Vérification du planning…");
    try {
      const resultat = await modifierAction(demande);
      afficher(resultat.vue);
      confirmer(null);
      if (champs && resultat.succes && confirmerSoumission(champs)) ouvrir(false);
      informer(resultat.message);
    } catch {
      informer("Impossible de vérifier le planning. Réessayez.");
    } finally {
      patienter(false);
      enCours.current = false;
    }
  }

  return (
    <Card className="mx-auto w-full max-w-2xl">
      <CardContent className="space-y-4">
        <h2 className="font-heading text-2xl">Visites</h2>
        <p>{noteHoraire(vue.fuseau)}</p>
        <p role="status">{message}</p>
        {vue.plages.length === 0 && <p>Aucune disponibilité proposée pour le moment.</p>}
        <ul className="divide-y">
          {vue.plages.map(plage => (
            <li key={plage.id} className="space-y-2 py-4">
              <h3 className="font-semibold">{plage.etat === "libre" ? "Disponible" : "Visite réservée"}</h3>
              <p>Du {lireHeure(plage.debut, vue.fuseau)} au {lireHeure(plage.fin, vue.fuseau)}</p>
              {plage.etat === "libre" ? (
                <Button type="button" variant="outline" disabled={attente}
                  onClick={() => executer({ action:"retirer", version:vue.version, id:plage.id })}>Retirer</Button>
              ) : confirmation === plage.id ? (
                <div className="space-y-2">
                  <p>La place sera libérée et le visiteur sera prévenu.</p>
                  <div className="flex flex-wrap gap-2">
                    <Button disabled={attente} variant="outline" onClick={() => confirmer(null)}>Garder la visite</Button>
                    <Button disabled={attente} variant="destructive"
                      onClick={() => executer({ action:"annuler", version:vue.version, id:plage.id })}>
                      Confirmer l’annulation
                    </Button>
                  </div>
                </div>
              ) : (
                <Button disabled={attente} variant="outline" onClick={() => confirmer(plage.id)}>Annuler la visite</Button>
              )}
            </li>
          ))}
        </ul>
        {ajout ? (
          <form method="post" data-saisie-confirmee className="space-y-3" onSubmit={event => {
            event.preventDefault();
            const champs = new FormData(event.currentTarget);
            const debut = String(champs.get("debut") ?? "");
            const fin = String(champs.get("fin") ?? "");
            if (fin <= debut) return informer("La fin doit être après le début.");
            preparerSoumission(event.currentTarget, champs);
            void executer({ action:"ajouter", version:vue.version, debut, fin }, champs);
          }}>
            <div className="grid gap-3 sm:grid-cols-2">
              <label className="min-w-0 space-y-1">Début<Input type="datetime-local" name="debut" required /></label>
              <label className="min-w-0 space-y-1">Fin<Input type="datetime-local" name="fin" required /></label>
            </div>
            <div className="flex flex-wrap gap-2">
              <BoutonEnvoi enCours={attente} enCoursTexte="Enregistrement…">Enregistrer</BoutonEnvoi>
              <Button type="button" disabled={attente} variant="outline" onClick={() => ouvrir(false)}>Retour</Button>
            </div>
          </form>
        ) : (
          <Button type="button" disabled={attente} onClick={() => { ouvrir(true); informer(""); }}>
            Ajouter une disponibilité
          </Button>
        )}
      </CardContent>
    </Card>
  );
}
