"use client";

import { useRef, useState } from "react";
import { BoutonEnvoi } from "@/components/ui/bouton-envoi";
import { confirmerSoumission, preparerSoumission } from "@/lib/protection-saisie";
import type { DecisionFacture, ReferenceFacture } from "./facture";

export type FactureAffichee = ReferenceFacture & { montantFinal: number; aRevoir: boolean; statut: string };
const euros = new Intl.NumberFormat("fr-FR", { style: "currency", currency: "EUR" });

export function ExamenFacture({ facture, relireAction, traiterAction }: {
  facture: FactureAffichee;
  relireAction: () => Promise<FactureAffichee & { pdf: string }>;
  traiterAction: (d: DecisionFacture) => Promise<"validee" | "refusee">;
}) {
  // Un nouveau document efface le choix et la confirmation de la version précédente.
  return <Decision key={facture.factureId} facture={facture} relire={relireAction} traiter={traiterAction} />;
}

function Decision({ facture, relire, traiter }: {
  facture: FactureAffichee;
  relire: () => Promise<FactureAffichee & { pdf: string }>;
  traiter: (d: DecisionFacture) => Promise<"validee" | "refusee">;
}) {
  const { factureId, revision, centimes, montantFinal, aRevoir } = facture;
  const [choix, choisir] = useState("");
  const [statut, actualiser] = useState(facture.statut);
  const [erreur, signaler] = useState("");
  const [enCours, patienter] = useState(false);
  const verrou = useRef(false);
  const ecart = centimes !== montantFinal;

  async function telecharger() {
    if (verrou.current) return;
    verrou.current = true;
    signaler("");
    try {
      const doc = await relire();
      if (doc.factureId !== factureId || doc.centimes !== centimes || doc.revision !== revision) throw new Error();
      const lien = document.createElement("a");
      lien.href = "data:application/pdf;base64," + doc.pdf;
      lien.download = "facture-v" + revision + ".pdf";
      lien.click();
    } catch { signaler("Document indisponible. Actualisez le dossier."); }
    finally { verrou.current = false; }
  }

  return <section className="mx-auto grid max-w-xl gap-4 p-4">
    <h1 className="text-xl font-semibold">Facture de l’intervention · version {revision}</h1>
    <dl className="grid gap-2 rounded-xl border p-4">
      <dt>Montant facturé TTC</dt><dd className="text-2xl font-bold">{euros.format(centimes / 100)}</dd>
      <dt>Montant du compte rendu</dt><dd>{euros.format(montantFinal / 100)} TTC</dd>
    </dl>
    <button className="min-h-11 underline" type="button" onClick={telecharger}>Télécharger la facture PDF</button>
    {ecart && <p role="alert">Montants différents. Demandez une facture corrigée en motivant le refus.</p>}
    {aRevoir && <p>La cause a changé. Vérifiez qui doit prendre les frais en charge.</p>}
    {erreur && <p role="alert">{erreur}</p>}
    {statut === "deposee" ? <form method="post" className="grid gap-4" data-saisie-confirmee onSubmit={async e => {
      e.preventDefault();
      if (verrou.current || !choix) return;
      const donnees = new FormData(e.currentTarget);
      if (donnees.get("choix") !== choix) return;
      const reference = { factureId, revision, centimes };
      const motif = String(donnees.get("motif") ?? "").trim();
      if (choix === "oui" ? ecart || !donnees.has("accord") : !motif) {
        signaler("Confirmez votre accord ou précisez le motif de refus.");
        return;
      }
      preparerSoumission(e.currentTarget, donnees);
      verrou.current = true;
      signaler("");
      patienter(true);
      try {
        actualiser(await traiter(choix === "oui" ? { ...reference, valider: true, confirme: true }
          : { ...reference, valider: false, motif }));
        confirmerSoumission(donnees);
      } catch { signaler("Décision non confirmée. Vérifiez la version avant de réessayer."); }
      finally { verrou.current = false; patienter(false); }
    }}>
      <fieldset disabled={enCours} className="grid min-w-0 gap-2">
        <legend>Décision du bailleur</legend>
        <label className="flex min-h-11 items-center gap-2">
          <input name="choix" type="radio" value="oui" disabled={ecart} required onChange={() => choisir("oui")} />
          Valider la facture
        </label>
        <label className="flex min-h-11 items-center gap-2">
          <input name="choix" type="radio" value="non" required onChange={() => choisir("non")} />
          Refuser la facture
        </label>
        {choix === "non" && <label className="grid gap-2">Motif du refus
          <textarea className="min-h-24 rounded-md border p-2" name="motif" maxLength={500} required />
        </label>}
        {choix === "oui" && <label className="flex min-h-11 items-center gap-2">
          <input type="checkbox" name="accord" required />
          Je confirme la version {revision} pour {euros.format(centimes / 100)} TTC. Aucun paiement ne sera lancé.
        </label>}
      </fieldset>
      <BoutonEnvoi className="min-h-11" enCours={enCours} disabled={!choix}>Enregistrer la décision</BoutonEnvoi>
    </form> : <p role="status">{statut === "validee"
      ? "Facture validée. Aucun paiement effectué." : "Facture refusée. En attente d’une nouvelle version."}</p>}
  </section>;
}
