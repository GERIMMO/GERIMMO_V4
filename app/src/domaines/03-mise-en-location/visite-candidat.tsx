"use client";

import { useRef, useState, type FormEvent } from "react";
import { BoutonEnvoi } from "@/components/ui/bouton-envoi";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { confirmerSoumission, preparerSoumission } from "@/lib/protection-saisie";
import { noteHoraire } from "./heures-visites";
import type { DemandeVisite, RetourVisite, VueVisites } from "./visite";

type Props = {
  initiale: VueVisites;
  reserverAction: (demande: DemandeVisite) => Promise<RetourVisite>;
};

export function VisiteCandidat({ initiale, reserverAction }: Props) {
  const [vue, afficher] = useState(initiale);
  const [mode, choisir] = useState<"suivi" | "deplacer" | "annuler">("suivi");
  const [attente, patienter] = useState(false);
  const [message, informer] = useState("");
  const enCours = useRef(false);
  const { visite, libres, version, fuseau } = vue;
  const format = new Intl.DateTimeFormat("fr-FR", { dateStyle:"medium", timeStyle:"short", timeZone:fuseau });
  const libelle = (plage: { debut:string; fin:string }) => format.formatRange(new Date(plage.debut), new Date(plage.fin));

  async function envoyer(demande: DemandeVisite, champs?: FormData) {
    if (enCours.current) return;
    enCours.current = true;
    patienter(true);
    informer("Vérification de la place…");
    try {
      const resultat = await reserverAction(demande);
      if (resultat.succes && champs) confirmerSoumission(champs);
      afficher(resultat.vue);
      choisir("suivi");
      informer(resultat.message);
    } catch {
      informer("Réponse interrompue. Réessayez pour vérifier votre visite.");
    } finally {
      patienter(false);
      enCours.current = false;
    }
  }

  function enregistrer(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const champs = new FormData(event.currentTarget);
    preparerSoumission(event.currentTarget, champs);
    const destination = String(champs.get("destination") ?? "");
    if (visite) {
      void envoyer({ action:"deplacer", actuelle:visite.id, destination, version }, champs);
    } else {
      const contact = vue.contactConnu ? {} : { contact:String(champs.get("contact") ?? "").trim() };
      void envoyer({ action:"reserver", version, destination, ...contact }, champs);
    }
  }

  return (
    <Card className="mx-auto w-full max-w-2xl">
      <CardContent className="space-y-4">
        <h2 className="font-heading text-2xl">{visite ? "Ma visite" : "Voir les disponibilités"}</h2>
        <p>{noteHoraire(fuseau)}</p>
        <p role="status">{message}</p>
        {visite && <div className="space-y-3">
          <p className="font-semibold">{libelle(visite)}</p>
          <p>{visite.accueil}</p>
          {mode === "suivi" && <div className="flex flex-wrap gap-3">
            <Button disabled={attente} onClick={() => choisir("deplacer")}>Déplacer</Button>
            <Button disabled={attente} variant="outline" onClick={() => choisir("annuler")}>Annuler la visite</Button>
          </div>}
          {mode === "annuler" && <div className="flex flex-wrap gap-3">
            <Button disabled={attente} variant="outline" onClick={() => choisir("suivi")}>Garder la visite</Button>
            <Button variant="destructive" disabled={attente}
              onClick={() => envoyer({ action:"annuler", actuelle:visite.id, version })}>Confirmer l’annulation</Button>
          </div>}
        </div>}
        {(!visite || mode === "deplacer") && <>
          {libres.length === 0 ? <p>Aucune place libre pour le moment.</p> : (
            <form method="post" data-saisie-confirmee className="space-y-3" onSubmit={enregistrer}>
              <fieldset disabled={attente} className="min-w-0 space-y-2">
                <legend className="font-semibold">Choisissez une place</legend>
                {libres.map(place => (
                  <label key={place.id} className="flex min-h-11 cursor-pointer items-center gap-3 rounded-lg border p-3">
                    <input type="radio" name="destination" value={place.id} required />
                    <span>{libelle(place)}</span>
                  </label>
                ))}
                {!visite && !vue.contactConnu && <label className="mt-4 grid gap-2">
                  Votre courriel pour la visite
                  <Input type="email" name="contact" autoComplete="email" maxLength={254} required />
                </label>}
              </fieldset>
              <BoutonEnvoi enCours={attente} enCoursTexte="Vérification…">
                {visite ? "Confirmer le déplacement" : "Réserver"}
              </BoutonEnvoi>
            </form>
          )}
          {visite && <Button variant="outline" disabled={attente} onClick={() => choisir("suivi")}>Retour</Button>}
        </>}
      </CardContent>
    </Card>
  );
}
