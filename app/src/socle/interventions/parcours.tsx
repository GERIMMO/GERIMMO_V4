"use client";

import { useRef, useState } from "react";
import { BoutonEnvoi } from "@/components/ui/bouton-envoi";
import { confirmerSoumission, preparerSoumission } from "@/lib/protection-saisie";
import { BotIncident } from "@/domaines/07-incidents/bot";
import { EntretienPersonnel } from "@/domaines/07-incidents/entretien-personnel";
import { QualifierIncident } from "@/domaines/07-incidents/formulaires";
import { Garanties } from "@/domaines/07-incidents/suivi-garanties";
import { AvisTravaux } from "@/domaines/07-incidents/avis-travaux";
import { PriseEnCharge } from "@/domaines/07-incidents/prise-en-charge";
import { FilIncident } from "@/domaines/07-incidents/fil";
import { Comparaison } from "@/domaines/08-artisans/comparaison";
import type { Choix } from "@/domaines/08-artisans/choix";
import { EspaceMission } from "@/domaines/08-artisans/espace-mission";
import { ExamenFacture } from "@/domaines/08-artisans/decision-facture";
import { Agenda, libelle } from "@/domaines/09-rendez-vous/agenda";
import { Arbitrage } from "@/domaines/09-rendez-vous/arbitrage-bailleur";
import { ModifierRendezVous } from "@/domaines/09-rendez-vous/modifier";
import type { Mission } from "../confirmation-intervention";
import type { Calendrier, Demande, DossierBailleur, Vue } from "./lecture";
import type { Action, Envoyer } from "./envoi";
import { Chiffrer, Consulter } from "./devis";

function Disponibilites({ agenda, envoyer, lecture }: { agenda: Calendrier; envoyer: Envoyer; lecture: boolean }) {
  const { mission, role, planning, report } = agenda;
  return <>
    <Agenda key={planning.confirme?.id ?? "libre"} planning={planning}
      deposerAction={proposition => envoyer({ action: "dates", mission, role, proposition })} />
    {!lecture && report?.initial && (role === "locataire" || report.demande) && <details open={!!report.demande} className="mx-auto max-w-lg px-4">
      <summary className="min-h-11 cursor-pointer py-3 underline">
        {report.demande ? "Report en attente" : "Reporter ou annuler"}
      </summary>
      <ModifierRendezVous vue={report} artisan={role === "artisan"}
        demanderAction={demande => envoyer({ action: "report", mission, demande })}
        repondreAction={decision => envoyer({ action: "reponseReport", mission, decision })}
        annulerAction={(initial,motif) => envoyer({ action: "annuler", mission, initial, motif })} />
    </details>}
  </>;
}

function Propriete({ fiche, envoyer }: { fiche: DossierBailleur; envoyer: Envoyer }) {
  const { dossier, offres, mission, alerte, rapport, facture, seuil } = fiche;
  const comparaison = offres && seuil && {
    offres,
    choisirAction: (choix: Choix) => envoyer({ action: "choisir", dossier, choix }),
    delegation: {
      initial: seuil,
      enregistrerAction: (centimes: number, version: number) => envoyer({ action: "seuil", dossier, centimes, version }),
    },
  };
  return <>
    <Garanties suivi={fiche.garanties}
      enregistrerAction={depot => envoyer({ action: "garantie", dossier, depot })}
      lireAction={famille => envoyer({ action: "preuve", dossier, famille })} />
    {fiche.fiche && <QualifierIncident fiche={fiche.fiche}
      qualifierAction={decision => envoyer({ action: "qualifier", dossier, decision })} />}
    {offres && <>
      {offres.length + fiche.demandes < 2 && <Consulter fiche={fiche} envoyer={envoyer} />}
      {comparaison && <Comparaison key={seuil?.version} {...comparaison} />}
    </>}
    {mission && alerte && <Arbitrage alerte={alerte} arbitrerAction={accord => envoyer({ action: "arbitrer", mission, accord })} />}
    {fiche.date && <p className="mx-auto max-w-lg p-4">Rendez-vous · {libelle(fiche.date)} (heure de Paris)</p>}
    {rapport && <div className="mx-auto max-w-lg space-y-2 p-4"><h3 className="font-semibold">Compte rendu</h3>
      <p>{rapport.travaux}</p><p>Cause constatée · {rapport.cause}</p>
      {rapport.alerte && <p role="alert">{rapport.alerte}</p>}</div>}
    {mission && facture && <ExamenFacture facture={facture}
      relireAction={() => envoyer({ action: "relire", mission })}
      traiterAction={decision => envoyer({ action: "decider", mission, decision })} />}
  </>;
}

function Facturer({ mission, envoyer }: { mission: Mission; envoyer: Envoyer }) {
  const [envoi, patienter] = useState(false);
  const [erreur, alerter] = useState(false);
  const cle = useRef("");
  const verrou = useRef(false);
  return <form className="grid gap-3 p-4" method="post" data-saisie-confirmee onSubmit={async e => {
    e.preventDefault();
    if (verrou.current) return;
    const saisie = new FormData(e.currentTarget);
    preparerSoumission(e.currentTarget,saisie);
    verrou.current = true;
    cle.current ||= crypto.randomUUID();
    patienter(true);
    try {
      await envoyer({ action: "facturer", mission, cle: cle.current });
      confirmerSoumission(saisie);
    } catch { alerter(true); }
    finally { verrou.current = false; patienter(false); }
  }}>
    <p>Compte rendu enregistré. Le document d’essai reprend le montant final. Aucun paiement ne sera lancé.</p>
    {erreur && <p role="alert">Dépôt impossible. Vérifiez le dossier avant de réessayer.</p>}
    <BoutonEnvoi className="min-h-11" enCours={envoi}>Déposer la facture fictive</BoutonEnvoi>
  </form>;
}

function Atelier({ fiche, envoyer }: { fiche: Demande; envoyer: Envoyer }) {
  const cle = useRef("");
  if (!fiche.devis) return <Chiffrer fiche={fiche} envoyer={envoyer} />;
  if (!fiche.details) return <p>Devis envoyé.</p>;
  const { mission, reponse, agenda, commence, termine, depot } = fiche.details;
  if (reponse === "refusee") return <p>Mission refusée.</p>;
  const date = agenda?.planning.confirme;
  const etat = !reponse ? "proposee" : commence ? "en_cours" : date ? "confirmee" : null;
  return <>
    {agenda && <Disponibilites agenda={agenda} envoyer={envoyer} lecture={commence} />}
    {/* Le formulaire passe lui-même au compte rendu après démarrage.
        La mise à jour serveur de la même mission doit préserver la saisie. */}
    {!termine && etat && <EspaceMission key={etat === "proposee" ? "proposee" : mission.interventionId} etat={etat}
      repondreAction={decision => envoyer({ action: "repondre", mission, decision })}
      demarrerAction={() => {
        if (!date) throw new Error("Rendez-vous requis.");
        return envoyer({ action: "commencer", mission, date: date.id });
      }}
      photoAction={fichier => envoyer({ action: "apres", mission, cle: cle.current ||= crypto.randomUUID(), fichier })}
      terminerAction={rapport => envoyer({ action: "terminer", mission, rapport })} />}
    {depot?.statut === "refusee" && <p>Facture refusée · {depot.motif}</p>}
    {depot && (depot.statut === "attendue" || depot.statut === "refusee"
      ? <Facturer key={depot.revision} mission={mission} envoyer={envoyer} />
      : <p role="status">{depot.statut === "validee" ? "Facture validée" : "Facture déposée"} · version {depot.revision}</p>)}
  </>;
}

export function Parcours({ vue, envoyerAction }: { vue: Vue; envoyerAction: Action }) {
  const envoyer = envoyerAction as Envoyer;
  return <section aria-label="Interventions d’essai" className="mx-auto my-5 grid w-full min-w-0 max-w-2xl gap-4 break-words rounded-xl border bg-card p-3 sm:p-5">
    <header>
      <h2 className="text-xl font-semibold">Interventions d’essai</h2>
      <p className="text-sm text-muted-foreground">Données fictives uniquement. Actualisez pour voir la réponse de l’autre personne.</p>
    </header>
    {vue.role === "artisan" ? <>
      {!vue.demandes.length && <p>Aucune demande pour le moment.</p>}
      {vue.demandes.map(d => <article key={d.demande} className="min-w-0 rounded-lg border p-3">
        <h3 className="font-medium">Demande · {d.demande.slice(0,8)}</h3>
        <Atelier fiche={d} envoyer={envoyer} />
      </article>)}
    </> : <>
      {vue.role === "locataire" && vue.logements.map(({ logement, cle, nom, dossiers, reprise }) =>
        <details key={logement.bailId} open={!!reprise || !dossiers.length} className="mx-auto w-full max-w-lg">
          <summary className="min-h-11 cursor-pointer py-3 font-medium">{reprise ? "Reprendre le signalement" : "Nouveau signalement"} · {nom}</summary>
          <BotIncident key={cle} contexte={{ ...logement, cle }} nom={nom} reprise={reprise}
            deposerAction={(fichier,identifiant) => envoyer({ action: "photo", logement, cle: identifiant, fichier })}
            declarerAction={saisie => envoyer({ action: "signaler", saisie })} />
        </details>)}
      {!vue.dossiers.length && <p>Aucun incident en cours.</p>}
      {vue.dossiers.map(d => <article id={"incident-"+d.dossier.incidentId} key={d.dossier.incidentId} className="min-w-0 rounded-lg border p-2">
        <h3 className="font-medium">{d.nom} · {d.dossier.incidentId.slice(0,8)}</h3>
        <FilIncident suivi={d.suivi} repere={d.repere}
          changerAction={d.role === "bailleur" ? choix => envoyer({ action: "cloture", dossier: d.dossier, choix }) : undefined} />
        {d.avis && <AvisTravaux avis={d.avis}
          repondreAction={choix => envoyer({ action: "avisTravaux", dossier: d.dossier, choix })} />}
        {d.decision && <PriseEnCharge etat={d.decision}
          contesterAction={(version,motif) => envoyer({ action: "contester", dossier: d.dossier, version, motif })}
          reviserAction={decision => envoyer({ action: "reviser", dossier: d.dossier, decision })} />}
        {d.entretien && <EntretienPersonnel vue={d.entretien}
          enregistrerAction={geste => envoyer({ ...geste, action: "entretien", dossier: d.dossier })}
          preuveAction={() => envoyer({ action: "preuveEntretien", dossier: d.dossier, role: d.role })} />}
        {d.role === "bailleur" ? <Propriete fiche={d} envoyer={envoyer} />
          : d.agenda && <Disponibilites agenda={d.agenda} envoyer={envoyer} lecture={d.suivi.situation === "Facture validée"} />}
      </article>)}
    </>}
  </section>;
}
