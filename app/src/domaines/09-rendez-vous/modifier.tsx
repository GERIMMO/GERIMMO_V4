"use client";

import { useRef, useState } from "react";
import { BoutonEnvoi } from "@/components/ui/bouton-envoi";
import { confirmerSoumission, preparerSoumission } from "@/lib/protection-saisie";
import { NOTE_FUSEAU, formaterDateHeureParis } from "@/lib/heure-paris";
import { ChampsHoraires, libelle, lireDates } from "./agenda";
import { lireDemande, type DemandeReport, type DecisionReport, type EtatReport, type VueReport } from "./report";

const resultat: Record<EtatReport, string> = {
  attente: "Demande enregistrée. Le rendez-vous initial reste réservé.",
  accepte: "Report accepté. Consultez la nouvelle date.",
  retire: "Demande retirée. Le rendez-vous initial est maintenu.",
  refuse: "Report refusé. Le rendez-vous initial est maintenu.",
  expire: "Demande expirée. Le rendez-vous initial est maintenu.",
  conflit: "Créneau indisponible. Le rendez-vous initial est maintenu.",
  annule: "Rendez-vous annulé. En attente de nouvelles dates.",
};

export function ModifierRendezVous({ vue, artisan, demanderAction, repondreAction, annulerAction }: {
  vue: VueReport;
  artisan: boolean;
  demanderAction: (d: DemandeReport) => Promise<EtatReport>;
  repondreAction: (d: DecisionReport) => Promise<EtatReport>;
  annulerAction: (initial: string, motif: string) => Promise<{ tardive: boolean }>;
}) {
  const { initial, demande } = vue;
  const [choix, choisir] = useState("");
  const [message, afficher] = useState("");
  const [erreur, alerter] = useState(false);
  const [enCours, patienter] = useState(false);
  const verrou = useRef(false);
  const cle = useRef("");
  if (message) return <p className="p-4" role="status">{message}</p>;
  if (!initial) return <p>Aucun rendez-vous à modifier.</p>;
  const possible = artisan ? !!demande : true;
  return <form className="mx-auto grid max-w-lg gap-4 p-4" method="post" data-saisie-confirmee onSubmit={async e => {
    e.preventDefault();
    if (verrou.current || !choix) return;
    const donnees = new FormData(e.currentTarget);
    if (donnees.get("choix") !== choix) return;
    preparerSoumission(e.currentTarget, donnees);
    verrou.current = true;
    patienter(true);
    alerter(false);
    try {
      const motif = String(donnees.get("motif") ?? "");
      if (choix === "reporter") {
        cle.current ||= crypto.randomUUID();
        const d = { cle: cle.current, dates: lireDates(donnees), motif, initial: initial.id };
        lireDemande(d);
        afficher(resultat[await demanderAction(d)]);
      } else if (choix === "annuler" && donnees.has("accord")) {
        const { tardive } = await annulerAction(initial.id,motif);
        afficher(resultat.annule + (tardive ? " Annulation tardive enregistrée sans pénalité." : ""));
      } else if (demande) {
        const decision: DecisionReport = choix === "retirer" || choix === "refuser"
          ? { action: choix, demande: demande.id }
          : { action: "accepter", demande: demande.id, choix };
        afficher(resultat[await repondreAction(decision)]);
      } else throw new Error();
      confirmerSoumission(donnees);
    } catch { alerter(true); }
    finally { verrou.current = false; patienter(false); }
  }}>
    <h1 className="text-xl font-semibold">Modifier le rendez-vous</h1>
    <p className="rounded-xl border p-3 font-semibold">{libelle(initial)}</p>
    <p>{NOTE_FUSEAU}</p>
    {!demande && vue.statut && <p>{resultat[vue.statut]}</p>}
    {demande && <div className="grid gap-2">
      <p className="break-words">Motif du report — {demande.motif}</p>
      <p>Le rendez-vous reste réservé jusqu’à l’accord de l’artisan. Réponse attendue avant le {formaterDateHeureParis(demande.expire)}.</p>
      {!artisan && <ul>{demande.dates.map(c => <li key={c.id}>{libelle(c)}</li>)}</ul>}
    </div>}
    {possible && <fieldset className="grid min-w-0 gap-3" disabled={enCours}>
      <legend>Votre décision</legend>
      {(artisan && demande ? [...demande.dates.map(c => [c.id,libelle(c)]),["refuser","Refuser le report"]]
        : [...(vue.reportPossible ? [["reporter","Demander un report"]] : []),
          ...(demande?.retrait ? [["retirer","Retirer ma demande"]] : []),
          ["annuler","Annuler le rendez-vous"]]).map(([valeur,nom]) =>
        <label key={valeur} className="flex min-h-11 items-center gap-2 rounded-xl border p-3">
          <input type="radio" name="choix" value={valeur} required onChange={() => choisir(valeur)} />{nom}
        </label>)}
      {choix === "reporter" && <>
        <p>Proposez trois autres disponibilités. Le rendez-vous initial est maintenu jusqu’à l’accord de l’artisan.</p>
        <ChampsHoraires report />
      </>}
      {(choix === "reporter" || choix === "annuler") && <label className="grid gap-2">Motif
        <textarea className="min-h-24 rounded-md border p-2" name="motif" maxLength={1000} required />
      </label>}
      {choix === "annuler" && <label className="flex min-h-11 items-center gap-2">
        <input type="checkbox" name="accord" required />Je confirme la libération immédiate du créneau.
        {vue.tardive && " L’annulation tardive sera tracée sans pénalité."}
      </label>}
    </fieldset>}
    {erreur && <p role="alert">Modification non confirmée. Vérifiez le motif, les dates et le rendez-vous avant de réessayer.</p>}
    {possible && <BoutonEnvoi className="min-h-11" enCours={enCours} disabled={!choix}>Confirmer la décision</BoutonEnvoi>}
  </form>;
}
