"use client";

import { useRef, useState } from "react";
import { BoutonEnvoi } from "@/components/ui/bouton-envoi";
import { confirmerSoumission, preparerSoumission } from "@/lib/protection-saisie";
import type { Choix, Proposition } from "./choix";
import { Comparaison } from "./comparaison";

const euros = new Intl.NumberFormat("fr-FR", { style: "currency", currency: "EUR" });

// Un centime de différence change la décision. Pas d'arrondi implicite.
function lireSeuil(saisie: string) {
  const match = /^(\d+)(?:[,.](\d{1,2}))?$/.exec(saisie.trim());
  if (!match) return null;
  const centimes = Number(match[1] + (match[2] ?? "").padEnd(2, "0"));
  return Number.isSafeInteger(centimes) ? centimes : null;
}

export type Seuil = { centimes: number | null; version: number };

export function SeuilDelegation({ initial, enregistrerAction, comparaison }: {
  comparaison?: { offres: Proposition[]; choisirAction: (choix: Choix) => Promise<void> };
  initial: Seuil;
  enregistrerAction: (centimes: number, versionLue: number) => Promise<Seuil>;
}) {
  const [seuil, actualiser] = useState(initial);
  const [choix, attribuer] = useState<"libre" | "envoi" | "fini">("libre");
  const [etat, indiquer] = useState<"repos" | "modification" | "invalide" | "envoi" | "erreur" | "fini">("repos");
  const verrou = useRef(false);
  const reglage = <form className="mx-auto grid max-w-2xl gap-3 p-4" method="post" data-saisie-confirmee onSubmit={async e => {
    e.preventDefault();
    if (verrou.current || choix !== "libre") return;
    const donnees = new FormData(e.currentTarget);
    const centimes = lireSeuil(String(donnees.get("seuil")));
    if (centimes === null) return indiquer("invalide");
    preparerSoumission(e.currentTarget, donnees);
    verrou.current = true;
    indiquer("envoi");
    try {
      const relu = await enregistrerAction(centimes, seuil.version);
      // Une saisie inchangée conserve sa version. Une réponse perdue puis
      // rejouée retrouve exactement la nouvelle version du même réglage.
      const attendue = seuil.version + (centimes === seuil.centimes ? 0 : 1);
      if (relu.centimes !== centimes || relu.version !== attendue) throw new Error("Seuil non confirmé.");
      actualiser(relu);
      confirmerSoumission(donnees);
      indiquer("fini");
    } catch { indiquer("erreur"); }
    finally { verrou.current = false; }
  }}>
    <h2 className="text-lg font-semibold">Votre seuil de délégation</h2>
    <p>Pour cette consultation, vous choisissez toujours l’artisan. Au-dessus du seuil, vous devez aussi autoriser le dépassement.</p>
    <p>{seuil.centimes === null ? "Aucun seuil enregistré." : "Seuil enregistré de " + euros.format(seuil.centimes / 100) + " TTC."}</p>
    <label className="grid gap-1">
      Seuil en euros TTC
      <input className="min-h-11 rounded-md border p-2" name="seuil" required inputMode="decimal"
        defaultValue={initial.centimes === null ? "" : (initial.centimes / 100).toFixed(2).replace(".", ",")}
        disabled={etat === "envoi" || choix !== "libre"} onChange={() => indiquer("modification")} />
    </label>
    {etat === "invalide" && <p role="alert">Entrez zéro ou un montant positif avec deux décimales au maximum.</p>}
    {etat === "erreur" && <p role="alert">Enregistrement non confirmé. Réessayez ou actualisez pour relire le seuil.</p>}
    {etat === "fini" && <p role="status">Seuil confirmé. Relisez les devis avant de choisir.</p>}
    <BoutonEnvoi className="min-h-11" enCours={etat === "envoi"} disabled={etat === "fini" || choix !== "libre"}>Enregistrer le seuil</BoutonEnvoi>
  </form>;
  if (!comparaison) return reglage;
  // Quand le seuil change, repartir sans sélection ni accord précoché.
  // La décision ne contient que la version relue et, si nécessaire, le
  // seuil accepté. Le serveur compare les deux à son propre historique.
  const offres = comparaison.offres.map(o => ({
    ...o, seuilCentimes: seuil.centimes, versionSeuil: seuil.centimes === null ? undefined : seuil.version,
  }));
  return <>
    {choix !== "fini" && reglage}
    {etat === "repos" || etat === "fini"
      ? <Comparaison key={seuil.version} offres={offres} choisirAction={async decision => {
        attribuer("envoi");
        try {
          await comparaison.choisirAction(decision);
          attribuer("fini");
        } catch (erreur) {
          attribuer("libre");
          throw erreur;
        }
      }} />
      : <p className="mx-auto max-w-2xl p-4">Enregistrez le seuil ou actualisez avant de choisir une entreprise.</p>}
  </>;
}
