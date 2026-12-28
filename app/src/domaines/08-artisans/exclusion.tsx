"use client";

import { useRef, useState } from "react";
import { BoutonEnvoi } from "@/components/ui/bouton-envoi";
import { confirmerSoumission, preparerSoumission } from "@/lib/protection-saisie";

export type FicheExclusion = {
  artisanId: string;
  entreprise: string;
  exclu: boolean;
  precedente: string | null;
};

export type DecisionExclusion = {
  artisanId: string;
  precedente: string | null;
  exclure: boolean;
  motif: string;
  confirme: true;
};

export type ResultatExclusion = "enregistree" | "en_cours" | "refusee" | "obsolete" | "incertaine";
type Props = {
  fiche: FicheExclusion;
  deciderAction: (choix: DecisionExclusion) => Promise<ResultatExclusion>;
};

// Un changement de fiche ou une nouvelle décision impose de confirmer de nouveau.
export function ExclusionReseau(props: Props) {
  const { artisanId, precedente } = props.fiche;
  return <Decision key={artisanId + (precedente ?? "")} {...props} />;
}

function Decision({ fiche, deciderAction }: Props) {
  const { artisanId, entreprise, precedente, exclu } = fiche;
  const [etat, afficher] = useState<ResultatExclusion | "repos" | "envoi" | "invalide">("repos");
  const verrou = useRef(false);
  const aReprendre = useRef<DecisionExclusion | null>(null);
  const geste = exclu ? "Lever l’exclusion du réseau" : "Écarter du réseau";
  if (etat === "enregistree") return <p role="status" className="text-sm">
    {exclu ? "Exclusion levée." : "Exclusion enregistrée."} Retrouvez cette décision dans l’historique de la fiche.
  </p>;
  const relire = etat === "obsolete" || etat === "refusee";
  return <form className="grid min-w-0 gap-4 text-sm" method="post" data-saisie-confirmee onSubmit={async e => {
    e.preventDefault();
    if (verrou.current || relire) return;
    const donnees = new FormData(e.currentTarget);
    const motif = String(donnees.get("motif") ?? "").trim();
    if (!aReprendre.current && (!motif || motif.length > 1000 || donnees.get("confirmation") !== "oui")) {
      afficher("invalide");
      return;
    }
    const choix: DecisionExclusion = aReprendre.current ?? {
      artisanId, precedente, exclure: !exclu, motif, confirme: true,
    };
    preparerSoumission(e.currentTarget,donnees);
    verrou.current = true;
    afficher("envoi");
    try {
      const resultat = await deciderAction(choix);
      if (resultat === "enregistree") confirmerSoumission(donnees);
      aReprendre.current = resultat === "incertaine" ? choix : null;
      afficher(resultat);
    } catch {
      // Si la réponse se perd, ne soumettre que la décision initiale.
      aReprendre.current = choix;
      afficher("incertaine");
    } finally { verrou.current = false; }
  }}>
    <p className="break-words font-medium">{entreprise}</p>
    <p>{exclu
      ? "La levée concerne tout le réseau. Une suspension de validation ou une exclusion propre à une agence reste en place."
      : "L’exclusion empêche toutes les agences et tous les propriétaires de faire de nouvelles demandes à cette entreprise. Une intervention en cours empêche l’exclusion."}</p>
    <p>Essai fictif. Aucun courriel ne part. Le motif reste dans l’historique et peut être lu par l’artisan.</p>
    <fieldset className="grid min-w-0 gap-3" disabled={etat === "envoi" || etat === "incertaine" || relire}>
      <legend className="sr-only">{geste}</legend>
      <label className="grid gap-1">
        {exclu ? "Motif de la levée" : "Motif de l’exclusion"}
        <textarea name="motif" required maxLength={1000} rows={3}
          className="w-full min-w-0 rounded-lg border border-input bg-background p-3 text-base" />
      </label>
      <label className="flex min-h-11 cursor-pointer items-center gap-3">
        <input type="checkbox" name="confirmation" value="oui" required className="size-5 shrink-0 accent-[var(--encre)]" />
        {exclu ? "Je confirme la levée de l’exclusion." : "Je confirme l’exclusion pour tout le réseau."}
      </label>
    </fieldset>
    {etat === "invalide" && <p role="alert">Précisez le motif et confirmez la décision.</p>}
    {etat === "en_cours" && <p role="alert">Une intervention est en cours. Terminez son suivi avant cette décision.</p>}
    {etat === "obsolete" && <p role="alert">La décision a changé. Rechargez la fiche avant de continuer.</p>}
    {etat === "refusee" && <p role="alert">Décision refusée. Vérifiez votre accès et rechargez la fiche.</p>}
    {etat === "incertaine" && <p role="alert">Réponse non reçue. Renvoyez la même décision ou consultez l’historique.</p>}
    {!relire && <BoutonEnvoi enCours={etat === "envoi"} className="h-auto min-h-11 whitespace-normal">
      {etat === "incertaine" ? "Renvoyer la même décision" : geste}
    </BoutonEnvoi>}
  </form>;
}
