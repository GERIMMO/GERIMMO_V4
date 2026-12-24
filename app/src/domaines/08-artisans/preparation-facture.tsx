"use client";

import { useRef, useState } from "react";
import { BoutonEnvoi } from "@/components/ui/bouton-envoi";
import { libelleQuantite, libelleTauxTva } from "@/lib/devis-structure";
import { confirmerSoumission, preparerSoumission } from "@/lib/protection-saisie";
import { verifierConfirmation, visaArtisan, type Brouillon, type Visa } from "./brouillon";

const euros = new Intl.NumberFormat("fr-FR", { style: "currency", currency: "EUR" });
const prix = (centimes: number) => euros.format(centimes / 100);

// Q14 reste fermé. La seule commande possible ici est la relecture confirmée
// du brouillon. Le dépôt du PDF externe conserve son propre formulaire.
export type Preparation = {
  copie: Brouillon;
  confirmerAction: (visa: Visa) => Promise<Brouillon>;
};

export function PreparationFacture({ copie, confirmerAction }: Preparation) {
  const [retour, memoriser] = useState<Brouillon | null>(null);
  const [etat, indiquer] = useState<"repos" | "motif" | "envoi" | "erreur">("repos");
  const verrou = useRef(false);
  const b = copie.confirme ? copie : retour ?? copie;
  const ecart = b.finalCentimes - b.devisCentimes;
  return <section className="mx-auto grid max-w-xl gap-4 p-4">
    <h2 className="text-xl font-semibold">Brouillon de facture · devis signé version {b.version}</h2>
    <p>Aucune facture émise. La facturation par l’application et les acomptes sont désactivés.</p>
    <ol className="grid gap-3">
      {b.lignes.map((l, i) => <li key={i} className="grid min-w-0 gap-1 rounded-lg border p-3">
        <strong className="break-words">{l.libelle}</strong>
        <span>{libelleQuantite(l.quantite)} × {prix(l.prix_unitaire_ht_cents)} HT</span>
        <span>TVA {libelleTauxTva(l.tva_bps)} · {prix(l.montant_tva_cents)}</span>
        <span>{prix(l.montant_ttc_cents)} TTC</span>
      </li>)}
    </ol>
    <p>Devis signé · {prix(b.devisCentimes)} TTC</p>
    <p>Compte rendu · {prix(b.finalCentimes)} TTC</p>
    {ecart !== 0 && <p>Écart · {ecart > 0 ? "+" : ""}{prix(ecart)}</p>}
    {b.confirme ? <>
      {b.justification && <p className="whitespace-pre-wrap break-words">Votre justification · {b.justification}</p>}
      <p role="status">Brouillon confirmé. Déposez votre propre PDF pour le soumettre au bailleur.</p>
    </> : !b.mandatId ? <p>Sans mandat de facturation actif, seul le dépôt de votre PDF est disponible.</p>
      : <form className="grid gap-4" method="post" data-saisie-confirmee onSubmit={async e => {
        e.preventDefault();
        if (verrou.current) return;
        const saisie = new FormData(e.currentTarget);
        if (!saisie.has("accord")) return;
        const motif = String(saisie.get("justification") ?? "");
        let visa: Visa;
        try { visa = visaArtisan(b, true, motif); }
        catch { return indiquer("motif"); }
        preparerSoumission(e.currentTarget, saisie);
        verrou.current = true;
        indiquer("envoi");
        try {
          const resultat = await confirmerAction(visa);
          verifierConfirmation(visa, resultat);
          confirmerSoumission(saisie);
          memoriser({ ...b, confirme: true, justification: resultat.justification });
        } catch { indiquer("erreur"); }
        finally { verrou.current = false; }
      }}>
        {ecart !== 0 && <label className="grid gap-2">
          Justification de l’écart
          <textarea className="min-h-24 rounded-md border p-2" name="justification" maxLength={500}
            required disabled={etat === "envoi"} onChange={() => indiquer("repos")} />
        </label>}
        <label className="flex min-h-11 items-center gap-3">
          <input type="checkbox" name="accord" required disabled={etat === "envoi"} />
          Je confirme le brouillon issu du devis signé version {b.version} pour {prix(b.finalCentimes)} TTC.
        </label>
        {etat === "motif" && <p role="alert">Expliquez la différence de montant en 500 caractères maximum.</p>}
        {etat === "erreur" && <p role="alert">Confirmation non reçue. Réessayez ou actualisez pour vérifier le devis et le mandat.</p>}
        <BoutonEnvoi className="min-h-11" enCours={etat === "envoi"}>Confirmer le brouillon</BoutonEnvoi>
      </form>}
  </section>;
}
