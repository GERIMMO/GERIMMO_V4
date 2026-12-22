"use client";

import { useRef, useState } from "react";
import { BoutonEnvoi } from "@/components/ui/bouton-envoi";
import { Input } from "@/components/ui/input";
import { confirmerSoumission, preparerSoumission } from "@/lib/protection-saisie";
import { lireMontant } from "@/lib/saisie-montant";
import type { EntrepriseTrouvee, Travaux } from "@/domaines/08-artisans/choix";
import type { Demande, DossierBailleur } from "./lecture";
import type { Envoyer } from "./envoi";

const metiers = {
  plomberie: "Plomberie", chauffage: "Chauffage", electricite: "Électricité", menuiserie: "Menuiserie",
  serrurerie: "Serrurerie", nuisibles: "Nuisibles", autre: "Autre",
};
const natures = {
  entretien_courant: "Entretien courant", remplacement_equipement: "Remplacement d’équipement",
  clos_et_couvert: "Clos et couvert", reseaux_encastres: "Réseaux encastrés", gros_oeuvre: "Gros œuvre",
};

export function Consulter({ fiche, envoyer }: { fiche: DossierBailleur; envoyer: Envoyer }) {
  const [liste, afficher] = useState<EntrepriseTrouvee[] | null>(null);
  const [message, informer] = useState("");
  const [envoi, patienter] = useState(false);
  const verrou = useRef(false);
  const { dossier, travaux } = fiche;
  const disponibles = liste?.filter(a => !a.absentJusquAu) ?? [];
  const absents = liste?.filter(a => a.absentJusquAu) ?? [];
  return <form className="mx-auto grid min-w-0 max-w-lg gap-4 p-4" method="post" data-saisie-confirmee onSubmit={async e => {
    e.preventDefault();
    if (verrou.current) return;
    const saisie = new FormData(e.currentTarget);
    const choix: Travaux = { metier: String(saisie.get("metier")) as Travaux["metier"],
      nature: String(saisie.get("nature")) as Travaux["nature"] };
    preparerSoumission(e.currentTarget,saisie);
    verrou.current = true;
    patienter(true);
    informer("");
    try {
      if (!disponibles.length) {
        const resultats = await envoyer({ action: "chercher", dossier, travaux: choix });
        afficher(resultats);
        if (!resultats.length) informer("Aucun artisan disponible pour ces travaux.");
      } else {
        const artisan = String(saisie.get("artisan"));
        await envoyer({ action: "consulter", dossier, artisan, travaux: choix });
        confirmerSoumission(saisie);
        afficher(null);
        informer("Demande de devis enregistrée.");
      }
    } catch {
      afficher(null);
      informer("La disponibilité a pu changer. Vérifiez les travaux et relancez la recherche.");
    }
    finally { verrou.current = false; patienter(false); }
  }}>
    <h3 className="text-lg font-semibold">Demander un devis</h3>
    <p>{fiche.demandes} en attente de réponse · deux demandes simultanées au maximum.</p>
    <fieldset className="grid min-w-0 gap-4" disabled={envoi}>
      <legend className="sr-only">Travaux à prévoir</legend>
      <label>Métier<select name="metier" className="block min-h-11 w-full rounded-md border p-2"
        defaultValue={travaux?.metier ?? ""} onChange={() => afficher(null)} required>
        <option value="" disabled>Choisir</option>
        {Object.entries(metiers).filter(([id]) => !travaux || travaux.metier === id)
          .map(([id,nom]) => <option key={id} value={id}>{nom}</option>)}
      </select></label>
      <label>Nature des travaux<select name="nature" className="block min-h-11 w-full rounded-md border p-2"
        defaultValue={travaux?.nature ?? ""} onChange={() => afficher(null)} required>
        <option value="" disabled>Choisir</option>
        {Object.entries(natures).filter(([id]) => !travaux || travaux.nature === id)
          .map(([id,nom]) => <option key={id} value={id}>{nom}</option>)}
      </select></label>
      {absents.length > 0 && <ul aria-label="Absences en cours" className="grid gap-2 text-sm [overflow-wrap:anywhere]">
        {absents.map(a => <li key={a.id}>{a.nom} · Absent jusqu’au {a.absentJusquAu} inclus</li>)}
      </ul>}
      {disponibles.length > 0 && <label>Entreprise<select name="artisan" className="block min-h-11 w-full rounded-md border p-2" required defaultValue="">
        <option value="" disabled>Choisir</option>
        {disponibles.map(a => <option key={a.id} value={a.id}>{a.nom}</option>)}
      </select></label>}
    </fieldset>
    {message && <p role="status">{message}</p>}
    <BoutonEnvoi className="min-h-11" enCours={envoi}>{disponibles.length ? "Demander un devis" : "Trouver un artisan"}</BoutonEnvoi>
  </form>;
}

export function Chiffrer({ fiche, envoyer }: { fiche: Demande; envoyer: Envoyer }) {
  const [message, informer] = useState("");
  const [envoi, patienter] = useState(false);
  const verrou = useRef(false);
  const { dossier, demande, jour } = fiche;
  return <form method="post" data-saisie-confirmee className="mx-auto grid max-w-lg gap-4 p-4" onSubmit={async e => {
    e.preventDefault();
    if (verrou.current) return;
    const saisie = new FormData(e.currentTarget);
    const montant = lireMontant(saisie.get("montant"));
    if ("erreur" in montant) return informer(montant.erreur);
    preparerSoumission(e.currentTarget,saisie);
    verrou.current = true;
    patienter(true);
    try {
      await envoyer({ action: "devis", dossier, demande, offre: {
        centimes: Math.round(montant.montant * 100), emisLe: jour, valableJusquAu: String(saisie.get("validite")),
      } });
      confirmerSoumission(saisie);
      informer("Devis enregistré.");
    } catch { informer("Enregistrement impossible. Vérifiez le montant et la date de validité."); }
    finally { verrou.current = false; patienter(false); }
  }}>
    <h3 className="text-lg font-semibold">{metiers[fiche.metier]} · {natures[fiche.nature]}</h3>
    <label>Montant du devis TTC en euros<Input name="montant" inputMode="decimal" type="text" required /></label>
    <label>Valable jusqu’au<Input name="validite" type="date" min={jour} required /></label>
    {message && <p role="status">{message}</p>}
    <BoutonEnvoi className="min-h-11" enCours={envoi}>Envoyer mon devis</BoutonEnvoi>
  </form>;
}
