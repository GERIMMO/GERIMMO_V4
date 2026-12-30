"use client";

import { useState } from "react";
import Link from "next/link";
import { ArrowLeft, RotateCcw } from "lucide-react";
import { Button } from "@/components/ui/button";
import { ApercuAnnonce } from "@/domaines/03-mise-en-location/apercu-annonce";
import { ActionsExport } from "@/domaines/03-mise-en-location/actions-export";
import { VisiteCandidat } from "@/domaines/03-mise-en-location/visite-candidat";
import type { DemandeVisite } from "@/domaines/03-mise-en-location/visite";
import { DepotDossier } from "@/domaines/03-mise-en-location/depot-dossier";
import type { ModeDepot, VueDepot } from "@/domaines/03-mise-en-location/dossier";
import { ChoixLocataire } from "@/domaines/03-mise-en-location/choix-locataire";
import type { VueChoix } from "@/domaines/03-mise-en-location/choix";
import type { EnvoiFictif } from "./exemple-location";
import { commencerLocation, commencerDepot, relireSuiviExemple, comparerExemple, essayerVisite, exporterExemple,
  montrerDepot, ouvrirExemple, retenirExemple } from "./essai-location-actions";

type Depart = Awaited<ReturnType<typeof commencerLocation>>;
type Suivi = NonNullable<Awaited<ReturnType<typeof retenirExemple>>>;

const bouton = "min-h-12 h-auto whitespace-normal";
const encart = "grid min-w-0 gap-4 rounded-2xl border bg-card p-5 shadow-sm";
const titre = "font-heading text-2xl";
const etats = { confirmee:"Annonce publiée", a_reprendre:"Réponse perdue",
  export:"Export manuel", incompatible:"Support incompatible" };

function Fin({ suivi, envoi }: { suivi: Suivi; envoi: EnvoiFictif }) {
  const [etat, afficher] = useState(suivi);
  const [attente, patienter] = useState(false);
  const [erreur, alerter] = useState(false);
  async function avancer(phase: "reprise" | "bail") {
    if (attente) return;
    patienter(true);
    alerter(false);
    try {
      const suite = await relireSuiviExemple(envoi,suivi.numero,phase);
      if (suite) afficher(suite);
      else alerter(true);
    } catch { alerter(true); }
    finally { patienter(false); }
  }
  return <section className={encart} aria-live="polite">
    <h2 className={titre}>{etat.cloture ? "Annonce clôturée" : "Votre choix est confirmé"}</h2>
    <p>Dossier n° {suivi.numero} retenu. Les visites et les candidatures sont fermées.</p>
    <p>Visites futures annulées avec avis fictif au visiteur · {suivi.annulations}</p>
    {erreur && <p role="alert">Suivi indisponible. Réessayez.</p>}
    {attente && <p role="status">Vérification en cours…</p>}
    {etat.aConfirmer > 0 ? <>
      <p>Le second site a perdu sa réponse. Le choix reste enregistré.</p>
      <Button className={bouton} disabled={attente} onClick={() => avancer("reprise")}>Réessayer le retrait</Button>
    </> : <>
      <p>Retraits confirmés sans doublon · {etat.retraits}</p>
      <p>Si vous avez publié manuellement sur un autre site, pensez à retirer votre annonce.</p>
      {etat.enAttente && !etat.cloture && <>
        <p>La signature de l’ancien bail laisse cette annonce en attente du nouveau bail.</p>
        <Button className={bouton} disabled={attente} onClick={() => avancer("bail")}>Simuler la réception du bail signé</Button>
      </>}
      {etat.cloture && <p>Le bail signé correspond à cette mise en location. L’essai est terminé.</p>}
    </>}
  </section>;
}

export function EssaiLocation({ initial }: { initial: Depart }) {
  const [etape, afficher] = useState<"vacance" | "annonce" | "visite" | "depot" | "choix">("vacance");
  const [annonce, publier] = useState(initial);
  const [visites, retenirGestes] = useState<DemandeVisite[]>([]);
  const [depot, deposer] = useState<VueDepot>(null);
  const [mode, choisirMode] = useState<ModeDepot | null>(null);
  const [tableau, comparer] = useState<{ envoi:EnvoiFictif; vue:VueChoix } | null>(null);
  const [ouvert, consulter] = useState<number | null>(null);
  const [suivi, confirmer] = useState<Suivi | null>(null);
  const [attente, patienter] = useState(false);
  const [erreur, alerter] = useState("");
  const reservee = visites.length > 0 && visites.at(-1)?.action !== "annuler";

  // Une modification de visite, de partage ou de choix doit se terminer
  // avant que l’on puisse changer d'étape ou simuler une échéance.
  async function attendre<T,>(action: () => Promise<T>) {
    if (attente) throw new Error("Action déjà en cours.");
    patienter(true);
    try { return await action(); }
    finally { patienter(false); }
  }

  async function avancer(action: () => Promise<void>) {
    if (attente) return;
    alerter("");
    try { await attendre(action); }
    catch { alerter("Réponse interrompue. Réessayez ou recommencez l’essai."); }
  }

  async function montrer(envoi: EnvoiFictif) {
    const vue = await comparerExemple(envoi);
    consulter(null);
    comparer({ envoi, vue });
    afficher("choix");
  }

  return <main className="mx-auto grid w-full max-w-3xl gap-5 px-4 py-8 sm:py-12">
    <header className="grid gap-3">
      <Link href="/outils/recette-phase-1" prefetch={false} className="flex min-h-11 items-center gap-2 text-sm underline">
        <ArrowLeft aria-hidden size={16}/>Tous les essais</Link>
      <h1 className="font-heading text-3xl">Mises en location</h1>
      <p className="text-sm text-muted-foreground">Exemple fictif de décembre 2026. Aucune annonce réelle,
        aucune pièce à fournir et aucun envoi à un tiers. Actualiser efface l’essai.</p>
    </header>
    {erreur && <p role="alert">{erreur}</p>}
    {attente && <p role="status">Vérification en cours…</p>}
    {etape === "vacance" && <section className={encart}>
      <h2 className={titre}>Un logement se libère</h2>
      <p>Deux pièces à Paris 15e. Une seule annonce a été préparée malgré un double signalement.
        La surface corrigée sur la fiche du logement a été reprise.</p>
      <Button className={bouton} onClick={() => afficher("annonce")}>Voir l’annonce</Button>
    </section>}
    {etape === "annonce" && <>
      <ApercuAnnonce apercu={annonce.apercu}/>
      <section className={encart} aria-live="polite">
        <h2 className={titre}>Diffusion simulée</h2>
        <ul>{annonce.etats.map((etat,i) => <li key={i}>Site {i+1} · {etats[etat]}</li>)}</ul>
        {annonce.etats.includes("a_reprendre")
          ? <Button className={bouton} disabled={attente} onClick={() => avancer(async () => publier(await commencerLocation(true)))}>
              Réessayer</Button>
          : <p>Publications sans doublon · {annonce.publications}</p>}
        <ActionsExport obtenirAction={exporterExemple}/>
        <Button className={bouton} disabled={attente} onClick={() => afficher("visite")}>Voir les disponibilités</Button>
      </section>
    </>}
    {etape === "visite" && <>
      <p>Côté candidat · Choisissez une place parmi les disponibilités du propriétaire. Votre contact fictif est déjà connu.</p>
      <VisiteCandidat initiale={annonce.visites} reserverAction={async demande => {
        const retour = await attendre(() => essayerVisite(visites,demande));
        if (retour.succes) retenirGestes([...visites,demande]);
        return retour;
      }}/>
      {reservee && <Button className={bouton} disabled={attente} onClick={() => avancer(async () => {
        deposer(await montrerDepot(visites));
        afficher("depot");
      })}>Simuler la fin de la visite</Button>}
    </>}
    {etape === "depot" && <>
      <DepotDossier vue={depot} ouvrirAction={async demande => {
        const ok = await attendre(() => commencerDepot(visites,demande));
        choisirMode(ok ? demande.mode : null);
        return ok;
      }}/>
      {mode && <section className={encart}>
        <h2 className={titre}>{mode === "classique" ? "Dossier classique" : "DossierFacile"}</h2>
        <p>Seul le propriétaire de cette annonce verra les trois rubriques fictives partagées. Le justificatif de domicile manque.</p>
        <Button className={bouton} disabled={attente} onClick={() => avancer(() => montrer({ visites, mode, transmis:true, echu:false }))}>
          Transmettre le dossier fictif</Button>
      </section>}
    </>}
    {etape === "choix" && tableau && (suivi ? <Fin suivi={suivi} envoi={tableau.envoi}/> : <>
      <p>Côté propriétaire · Vous seul choisissez. Aucun dossier n’est présélectionné.</p>
      <ChoixLocataire key={String(tableau.envoi.echu)} vue={tableau.vue} consulterAction={async reference => {
        const ok = await attendre(() => ouvrirExemple(tableau.envoi,reference));
        consulter(ok ? tableau.vue?.lignes.find(l => l.reference === reference)?.numero ?? null : null);
        return ok;
      }} confirmerAction={async demande => {
        const resultat = await attendre(() => retenirExemple(tableau.envoi,demande));
        confirmer(resultat);
        return resultat !== null;
      }}/>
      {ouvert && <p role="status">Dossier n° {ouvert} · Identité, activité et ressources fictives partagées. Domicile à compléter.</p>}
      {tableau.envoi.echu ? <p role="status">Le dossier n° 1 est arrivé à échéance. Il ne peut plus être ouvert ni retenu.</p>
        : <Button variant="outline" className={bouton} disabled={attente}
            onClick={() => avancer(() => montrer({ ...tableau.envoi, echu:true }))}>Simuler l’échéance du dossier n° 1</Button>}
    </>)}
    <Button variant="outline" className={bouton} onClick={() => window.location.reload()}>
      <RotateCcw aria-hidden/>Recommencer l’essai</Button>
  </main>;
}
