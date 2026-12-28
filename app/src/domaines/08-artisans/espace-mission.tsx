"use client";

import { useId, useRef, useState } from "react";
import { BoutonEnvoi } from "@/components/ui/bouton-envoi";
import { Input } from "@/components/ui/input";
import { confirmerSoumission, preparerSoumission } from "@/lib/protection-saisie";
import { lireMontant } from "@/lib/saisie-montant";
import type { CompteRendu, Reponse } from "./mission";

type Props = {
  etat: "proposee" | "confirmee" | "en_cours";
  repondreAction: (choix: Reponse) => Promise<void>;
  demarrerAction: () => Promise<void>;
  photoAction: (photo: File) => Promise<string>;
  terminerAction: (rapport: CompteRendu) => Promise<void>;
};

export function EspaceMission(actions: Props) {
  const [etat, definir] = useState(actions.etat);
  const [refus, refuser] = useState(false);
  const [attente, patienter] = useState(false);
  const [bilan, afficher] = useState("");
  const [erreur, signaler] = useState("");
  const id = useId();
  const verrou = useRef(false);
  const depot = useRef<{ fichier: File; photoId: string } | null>(null);
  if (bilan) return <p role="status">{bilan}</p>;
  return <form key={etat} method="post" data-saisie-confirmee className="mx-auto grid max-w-lg gap-4 p-4"
    onSubmit={async e => {
      e.preventDefault();
      if (verrou.current) return;
      const donnees = new FormData(e.currentTarget);
      preparerSoumission(e.currentTarget, donnees);
      verrou.current = true;
      patienter(true);
      signaler("");
      try {
        if (etat === "proposee") {
          const motif = String(donnees.get("motif") ?? "").trim();
          if (!donnees.has("reponse") || (refus && !motif)) return signaler("Précisez votre réponse.");
          await actions.repondreAction(refus ? { accepte: false, motif } : { accepte: true });
          afficher(refus ? "Mission refusée." : "Mission acceptée. Proposez vos disponibilités.");
        } else if (etat === "confirmee") {
          await actions.demarrerAction();
          definir("en_cours");
        } else {
          const montant = lireMontant(donnees.get("montant"));
          if ("erreur" in montant) return signaler(montant.erreur);
          const fichier = donnees.get("photo");
          if (!(fichier instanceof File) || !fichier.size) return signaler("Ajoutez la photo après travaux.");
          if (depot.current?.fichier !== fichier) {
            depot.current = { fichier, photoId: await actions.photoAction(fichier) };
          }
          await actions.terminerAction({
            travaux: String(donnees.get("travaux")), cause: String(donnees.get("cause")),
            causeDifferente: donnees.get("changement") === "oui",
            centimes: Math.round(montant.montant * 100), photoId: depot.current.photoId,
          });
          afficher("Compte rendu enregistré.");
        }
        confirmerSoumission(donnees);
      } catch {
        signaler("Enregistrement non confirmé. Vérifiez la mission et réessayez.");
      } finally { patienter(false); verrou.current = false; }
    }}>
    <h1 className="text-xl font-semibold">{etat === "en_cours" ? "Compte rendu" : "Votre intervention"}</h1>
    <fieldset disabled={attente} className="grid min-w-0 gap-4">
      {etat === "proposee" && <>
        <legend>Acceptez-vous cette mission ?</legend>
        <label className="flex min-h-11 items-center gap-2"><input required type="radio" name="reponse" value="oui"
          onChange={() => refuser(false)} />Accepter la mission</label>
        <label className="flex min-h-11 items-center gap-2"><input required type="radio" name="reponse" value="non"
          onChange={() => refuser(true)} />Refuser la mission</label>
        {refus && <label>Motif du refus<Input name="motif" maxLength={500} required /></label>}
      </>}
      {etat === "confirmee" && <legend>Rendez-vous confirmé</legend>}
      {etat === "en_cours" && <>
        <legend>Après les travaux</legend>
        <label>Travaux réalisés<textarea className="block w-full rounded-md border p-2" name="travaux" required maxLength={2000} /></label>
        <label>Cause constatée<Input name="cause" required maxLength={1000} /></label>
        <label>La cause a-t-elle changé ?
          <select className="block min-h-11 w-full rounded-md border" name="changement" required defaultValue="">
            <option value="" disabled>Choisir</option><option value="oui">Oui</option><option value="non">Non</option>
          </select>
        </label>
        <label>Montant final TTC en euros<Input name="montant" type="text" inputMode="decimal" required /></label>
        <input id={id} type="file" name="photo" accept="image/png,image/jpeg" className="peer sr-only" required />
        <label htmlFor={id} className="cursor-pointer rounded-md border p-3 peer-focus-visible:ring-2">Photo après travaux</label>
      </>}
    </fieldset>
    {erreur && <p role="alert">{erreur}</p>}
    <BoutonEnvoi enCours={attente} className="min-h-11">
      {etat === "proposee" ? "Confirmer la réponse" : etat === "confirmee" ? "Commencer les travaux" : "Enregistrer le compte rendu"}
    </BoutonEnvoi>
  </form>;
}
