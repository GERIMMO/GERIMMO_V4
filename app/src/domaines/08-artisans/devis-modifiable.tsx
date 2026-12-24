"use client";

import { useId, useRef, useState } from "react";
import { BoutonEnvoi } from "@/components/ui/bouton-envoi";
import { Input } from "@/components/ui/input";
import { confirmerSoumission, preparerSoumission } from "@/lib/protection-saisie";
import { lireMontant } from "@/lib/saisie-montant";
import type { Devis } from "./choix";
import { posteDevis, type DemandeChiffrage } from "./reperes-devis";

type Props = {
  fiche: DemandeChiffrage;
  deposerAction: (offre: Devis) => Promise<void>;
};

export function DevisModifiable(props: Props) {
  // En changeant de dossier, ne jamais reprendre la saisie d’un autre client.
  return <Edition key={props.fiche.demande} {...props} />;
}

const euros = new Intl.NumberFormat("fr-FR", { style: "currency", currency: "EUR" });

function Edition({ fiche, deposerAction }: Props) {
  const poste = posteDevis(fiche);
  const aide = useId();
  // Tant que l’artisan n’a rien saisi, le champ suit la médiane. Une correction,
  // même un effacement volontaire, reste prioritaire si la fiche est relue.
  const [saisie, modifier] = useState<string | null>(null);
  const [etat, indiquer] = useState<"repos" | "envoi" | "erreur" | "fini">("repos");
  const verrou = useRef(false);
  const montant = saisie ?? poste.montant;
  const prix = lireMontant(montant);
  const invalide = "erreur" in prix;

  if (etat === "fini") return <p role="status">Devis envoyé.</p>;
  return <form className="mx-auto grid min-w-0 max-w-lg gap-4 p-4" method="post" data-saisie-confirmee onSubmit={async e => {
    e.preventDefault();
    if (invalide || verrou.current) return;
    const donnees = new FormData(e.currentTarget);
    preparerSoumission(e.currentTarget, donnees);
    verrou.current = true;
    indiquer("envoi");
    try {
      await deposerAction({
        centimes: Math.round(prix.montant * 100), emisLe: fiche.jour,
        valableJusquAu: String(donnees.get("validite")),
      });
      confirmerSoumission(donnees);
      indiquer("fini");
    } catch { indiquer("erreur"); }
    finally { verrou.current = false; }
  }}>
    <h3 className="text-lg font-semibold">{poste.libelle}</h3>
    <fieldset className="grid min-w-0 gap-4" disabled={etat === "envoi"}>
      <legend className="sr-only">Forfait demandé</legend>
      <p className="text-sm" id={aide}>{fiche.medianeCentimes === null
        ? "Moins de cinq devis comparables. Indiquez votre prix."
        : "Prix médian des devis comparables · " + euros.format(fiche.medianeCentimes / 100) + " TTC. Vous pouvez le modifier."}</p>
      <label className="grid min-w-0 gap-2">Montant du devis TTC en euros
        <Input name="montant" inputMode="decimal" type="text" required className="min-h-11"
          value={montant} aria-describedby={aide} aria-invalid={Boolean(montant) && invalide}
          onChange={e => { modifier(e.target.value); indiquer("repos"); }} />
      </label>
      {montant && invalide && <p role="alert">{prix.erreur}</p>}
      <label className="grid min-w-0 gap-2">Valable jusqu’au
        <Input name="validite" className="min-h-11" type="date" min={fiche.jour} required />
      </label>
    </fieldset>
    {etat === "erreur" && <p role="alert">Envoi non confirmé. Vérifiez le montant et la date avant de réessayer.</p>}
    <BoutonEnvoi className="min-h-11" disabled={invalide} enCours={etat === "envoi"}>Envoyer mon devis</BoutonEnvoi>
  </form>;
}
