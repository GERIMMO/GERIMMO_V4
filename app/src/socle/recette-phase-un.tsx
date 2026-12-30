"use client";

import { useState } from "react";
import { ArrowRight, CheckCircle2, FileText, RotateCcw, Wrench } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Comparaison } from "@/domaines/08-artisans/comparaison";
import { verifierChoix, type Choix } from "@/domaines/08-artisans/choix";
import { ExamenFacture } from "@/domaines/08-artisans/decision-facture";
import { deciderFacture } from "@/domaines/08-artisans/facture";
import { lireProposition, plagesCommunes } from "@/domaines/09-rendez-vous/reservation";
import { Arbitrage } from "@/domaines/09-rendez-vous/arbitrage-bailleur";
import { lireAccord } from "@/domaines/09-rendez-vous/arbitrage";
import { Agenda, libelle } from "@/domaines/09-rendez-vous/agenda";
import { suivreIncident, verifierSuite, type Etape } from "@/domaines/07-incidents/suivi";
import { FilIncident } from "@/domaines/07-incidents/fil";
import type { Localisation } from "@/domaines/07-incidents/signalement";
import type { EtatTravaux } from "@/domaines/07-incidents/reponse-travaux";
import type { Plage } from "@/domaines/09-rendez-vous/reservation";
import { FuiteFictive, RetourFictif } from "./recette-incident";
import type { ExemplesRecette } from "./recette-exemples";

type Props = { exemples: ExemplesRecette };

function Loyer({ exemples }: Props) {
  const [etape, afficher] = useState(0);
  return <section className="grid gap-5">
    <h2 className="text-xl font-semibold">Loyer d’avril · 900 €</h2>
    <p>Lou règle son loyer en deux fois. Vérifiez le justificatif disponible après chaque versement.</p>
    {etape === 0 && <Button className="min-h-12" onClick={() => afficher(1)}>Enregistrer 300 € fictifs</Button>}
    {etape > 0 && <div className="grid gap-2 rounded-xl border p-4">
      <h3 className="font-semibold">Reçu partiel · {exemples.recu / 100} €</h3>
      <p>Après ce versement, il restait {exemples.reste / 100} € à régler.</p>
    </div>}
    {etape === 1 && <>
      <p role="status">La quittance sera disponible quand le loyer sera soldé.</p>
      <Button className="min-h-12" onClick={() => afficher(2)}>Enregistrer le solde de 600 €</Button>
    </>}
    {etape >= 2 && <>
      <p role="status" className="font-semibold">Solde de 0 € · Une seule quittance</p>
      <article className="grid gap-3 rounded-xl border bg-card p-5">
        <strong className="text-xs uppercase tracking-wider">Exemple fictif sans valeur</strong>
        <p className="whitespace-pre-line text-sm">{etape === 2 ? exemples.quittance : exemples.reprise}</p>
      </article>
      {etape === 2 ? <Button variant="outline" className="min-h-12" onClick={() => afficher(3)}>
        Rejouer le dernier versement
      </Button> : <p>Le même versement a été reconnu. Le solde et la quittance sont inchangés.</p>}
    </>}
  </section>;
}

type Ecran = "artisan" | "retour" | "fuite" | "choix" | "date" | "arbitrage" | "travaux" | "facture" | "refus" | "panne" | "suivi";
const roles: Record<Ecran, string> = {
  artisan: "Artisan", retour: "Locataire",
  fuite: "Locataire", choix: "Bailleur", date: "Locataire", arbitrage: "Bailleur", travaux: "Artisan",
  facture: "Bailleur", refus: "Artisan", panne: "Bailleur", suivi: "Locataire",
};

function Intervention({ exemples }: Props) {
  const [etape, aller] = useState<Ecran>("fuite");
  const [complet, modeComplet] = useState(false);
  const [lieu, situer] = useState<Localisation>();
  const [retour, conserver] = useState<EtatTravaux["etat"]>("attente");
  const [horaires, proposer] = useState<Plage[]>(exemples.dates);
  const [offre, choisir] = useState(exemples.offres[0]);
  // Recette guidée, sans appel au serveur. Fermer l’essai efface le seuil.
  const [seuil, regler] = useState<{ centimes: number | null; version: number }>({ centimes: null, version: 0 });
  const comparaison = {
    offres: exemples.offres,
    delegation: {
      initial: seuil,
      enregistrerAction: async (centimes: number, version: number) => {
        if (version !== seuil.version || !Number.isSafeInteger(centimes) || centimes < 0) throw new Error("Seuil invalide.");
        const suivant = centimes === seuil.centimes ? seuil : { centimes, version: version + 1 };
        regler(suivant);
        return suivant;
      },
    },
    choisirAction: async (choix: Choix) => {
      const devis = exemples.offres.find(o => o.devisId === choix.devisId);
      if (!devis) throw new Error("Devis absent.");
      const relu = seuil.centimes === null ? devis : { ...devis, seuilCentimes: seuil.centimes, versionSeuil: seuil.version };
      verifierChoix(choix, relu);
      choisir(devis);
      aller(complet ? "artisan" : "date");
    },
  };
  const [date, reserver] = useState(exemples.dates[0]);
  const [revision, modifier] = useState(1);
  const [motif, preciser] = useState("");
  const facture = { revision, factureId: "facture-" + revision, centimes: offre.centimes,
    montantFinal: offre.centimes, statut: "deposee", aRevoir: false };

  // Le banc PostgreSQL vérifie la livraison. Ici, on rejoue uniquement
  // les transitions d’affichage, dans la mémoire de cet onglet.
  const intervention = offre.artisanId;
  const fil: Etape[] = [
    { nature: "artisan.choisi", intervention, reference: intervention },
    { nature: "intervention.acceptee", intervention, reference: intervention },
    { nature: "intervention.planifiee", intervention, reference: date.id },
    { nature: "facture.validee", intervention, reference: facture.factureId },
  ];
  return <section className="grid gap-4">
    <p className="text-sm font-semibold text-muted-foreground">Rôle simulé · {roles[etape]}</p>
    {etape === "fuite" && <FuiteFictive ouvrir={(avecAssistant, localisation) => {
      modeComplet(avecAssistant);
      situer(localisation);
      aller("choix");
    }} />}
    {etape === "choix" && <>
      <p role="status">Signalement de Lou reçu avec l’image d’essai.</p>
      {lieu && <p className="break-words">Pièce · {lieu.piece} — Élément · {lieu.element}</p>}
      <p>Pour cet essai, le bailleur a constaté l’usure du joint. Les deux entreprises fictives ont répondu.</p>
      <Comparaison {...comparaison} />
    </>}
    {etape === "artisan" && <>
      <p>{offre.entreprise} a accepté la mission. Proposez un horaire en tant qu’artisan. La réservation attend aussi la réponse de Lou.</p>
      <Agenda planning={{ confirme: null, depose: false, desaccord: false }}
        exemple={{ debut: exemples.disponibilite.debut.slice(0,10) + "T10:00", fin: exemples.disponibilite.fin.slice(0,10) + "T12:00" }}
        deposerAction={async p => {
          proposer(lireProposition(p).dates);
          aller("date");
          return { confirme: null, depose: true, desaccord: false };
        }} />
    </>}
    {etape === "date" && <>
      <p>{complet ? "L’artisan a donné ses horaires. Rien n’est encore réservé."
        : offre.entreprise + " a accepté la mission. L’artisan est disponible de 10 h à 12 h."} Indiquez quand Lou peut être présente.</p>
      <Agenda planning={{ confirme: null, depose: false, desaccord: false }} exemple={exemples.disponibilite} deposerAction={async p => {
        const [commun] = plagesCommunes(horaires,lireProposition(p).dates);
        if (!commun) {
          aller("arbitrage");
          return { confirme: null, depose: true, desaccord: true };
        }
        const horaire = { ...commun, id: "date-0" };
        reserver(horaire);
        aller("travaux");
        return { confirme: horaire, depose: false, desaccord: false };
      }} />
    </>}
    {etape === "arbitrage" && <Arbitrage
      alerte={{ id: "00000000-0000-4000-8000-000000000002", revision: 1 }}
      arbitrerAction={async accord => {
        const { debut, fin } = lireAccord(accord);
        if (Date.parse(debut) <= Date.now()) throw new Error("Date passée.");
        const horaire = { debut, fin, id: "date-0" };
        reserver(horaire);
        aller("travaux");
        return horaire;
      }} />}
    {etape === "travaux" && <>
      <h2 className="text-xl font-semibold">Rendez-vous confirmé</h2>
      <p>{offre.entreprise} · {libelle(date)} (Paris)</p>
      <p>Passez au jour du rendez-vous. L’artisan remplace le joint, joint sa photo et dépose une facture de {offre.centimes / 100} €.</p>
      <Button className="min-h-12" onClick={() => aller(complet ? "retour" : "facture")}>Simuler la fin des travaux</Button>
    </>}
    {etape === "retour" && <RetourFictif fin={date.fin} examiner={etat => {
      conserver(etat);
      aller("facture");
    }} />}
    {complet && (etape === "facture" || etape === "suivi") && <p className="rounded-xl border bg-card p-4">
      {retour === "tacite" && "Travaux validés dans l’essai après sept jours sans réponse."}
      {retour === "reserves" && "Réserves du locataire maintenues. La facture ne les efface pas."}
      {retour === "accord" && "Le locataire a confirmé les travaux."}
      {retour === "attente" && "Le locataire n’a pas encore répondu."}
    </p>}
    {etape === "facture" && <ExamenFacture facture={facture} relireAction={async () => ({ ...facture,pdf: offre.pdf })}
      traiterAction={async d => {
        const reponse = deciderFacture(d,facture,offre.centimes);
        preciser(reponse.motif ?? "");
        aller(reponse.statut === "validee" ? "panne" : "refus");
        return reponse.statut;
      }} />}
    {etape === "refus" && <>
      <h2 className="text-xl font-semibold">Facture refusée</h2>
      <p className="break-words">Motif fictif — {motif}</p>
      <Button className="min-h-12" onClick={() => { modifier(revision+1); aller("facture"); }}>Simuler un nouveau dépôt</Button>
    </>}
    {etape === "panne" && <>
      <h2 className="text-xl font-semibold">Facture validée</h2>
      <p>Une seule dépense de {offre.centimes / 100} € est référencée. Aucun paiement effectué.</p>
      <p role="alert" className="rounded-xl border border-amber-400 bg-amber-50 p-4 text-amber-950">
        Panne simulée. La confirmation du rendez-vous arrive en retard dans le suivi de l’incident.
      </p>
      <Button className="min-h-12" onClick={() => {
        verifierSuite(fil.slice(0,3),fil[3]);
        aller("suivi");
      }}>Reprendre le suivi</Button>
    </>}
    {etape === "suivi" && <>
      <p className="flex items-center gap-2 font-semibold"><CheckCircle2 aria-hidden />Suivi rétabli</p>
      <p>La validation apparaît une seule fois après la reprise.</p>
      <FilIncident suivi={suivreIncident(true,fil)} repere={{ localisation: lieu ?? null, precedent: null, clos: false, action: null }} />
    </>}
  </section>;
}

export function RecettePhaseUn({ exemples }: Props) {
  const [choix, ouvrir] = useState<"loyer" | "incident" | null>(null);
  return <main className="mx-auto grid w-full max-w-2xl gap-6 px-4 py-8 sm:py-14">
    <header className="grid gap-3">
      <p className="text-xs font-semibold uppercase tracking-widest text-muted-foreground">Essai guidé · Phase 1</p>
      <h1 className="text-3xl font-semibold tracking-tight">{choix ? "Dossier fictif" : "Tester les parcours"}</h1>
      <p className="text-sm text-muted-foreground">Simulation avec données fictives. Ne saisissez aucune information réelle.
        Aucun paiement, message ou changement de dossier. Actualiser efface l’essai.</p>
    </header>
    {!choix ? <div className="grid gap-4 sm:grid-cols-2">
      {(["loyer","incident"] as const).map(type => <button key={type} type="button" onClick={() => ouvrir(type)}
        className="grid min-w-0 gap-4 rounded-2xl border bg-card p-5 text-left shadow-sm hover:border-primary focus-visible:ring-2">
        {type === "loyer" ? <FileText aria-hidden /> : <Wrench aria-hidden />}
        <span className="text-lg font-semibold">{type === "loyer" ? "Loyer et quittance" : "Incident et facture"}</span>
        <span>{type === "loyer" ? "Du premier versement à la quittance." : "Du signalement à la reprise après une panne."}</span>
        <ArrowRight aria-hidden />
      </button>)}
      <a href="?parcours=location" className="flex min-h-12 items-center justify-between gap-3 rounded-2xl border bg-card p-5 font-semibold shadow-sm hover:border-primary focus-visible:ring-2 sm:col-span-2">
        Mises en location <ArrowRight aria-hidden />
      </a>
    </div> : <>
      {choix === "loyer" ? <Loyer exemples={exemples} /> : <Intervention exemples={exemples} />}
      <Button variant="outline" className="min-h-12" onClick={() => ouvrir(null)}><RotateCcw aria-hidden />Revenir aux deux essais</Button>
    </>}
  </main>;
}
