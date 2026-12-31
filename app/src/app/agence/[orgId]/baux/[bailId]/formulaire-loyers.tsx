"use client";
import { historiqueDettePropose } from "@/lib/impaye-aide-logement";
import { termeEnRetard } from "@/lib/terme-en-retard";
import { SignalementAideLogement } from "./signalement-aide-logement";
import { InputDateJour } from "@/components/input-date-jour";

import Link from "next/link";
import { useId, useRef, useState } from "react";
import { useActionStateProtegee as useActionState } from "@/lib/use-action-state-protegee";
import {
  genererAppels,
  ajouterEncaissement,
  rattacherVersementCaf,
  supprimerEncaissement,
  emettreQuittances,
  envoyerQuittance,
  reviserLoyer,
  ajouterRelance,
  supprimerRelance,
  regulariserCharges,
  type EtatLoyers,
} from "@/app/actions/loyers";
import { BoutonEnvoi } from "@/components/ui/bouton-envoi";
import { afficherToast } from "@/components/ui/toast";
import { Button } from "@/components/ui/button";
import { BoutonGenererDocument } from "@/components/bouton-generer-document";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { aujourdhuiParis, eur, formaterDate, moisEnFrancais } from "@/lib/ged";
import { deElide } from "@/lib/elision";
import { CONDITION_GEL_DPE, limiteGerimmoBailAncien } from "@/lib/refus-revision-dpe";
import {
  STATUTS_APPEL_LOYER,
  LIBELLE_REPRIS_AU_DECOMPTE,
  COULEURS_STATUT_APPEL_LOYER,
  datesRevisionIrl,
  dateLimiteRevision,
  premierTermeRevise,
  indicePrecedentExige,
  numeroTrimestreIrl,
  exerciceRegularisationParDefaut,
  exerciceNonTermine,
  exerciceDePlusDeTroisAns,
  avertissementExerciceAncien,
  LIBELLE_CONFIRMATION_EXERCICE_ANCIEN,
  avertissementExerciceNonTermine,
  aideSoldeNonAppele,
  LIBELLE_CONFIRMATION_EXERCICE_NON_TERMINE,
  type EtatDecompteSortie,
} from "@/lib/baux";
import { anneeTrimestreIrl, indiceAttendu } from "@/lib/indice-revision";
import { ChampFichier } from "@/components/champ-fichier";
import { relancesSuspenduesDepuis } from "@/lib/paliers-reception-loyer";
import { LIMITES_INFORMATION_CAUTION, TEXTE_ARTICLE_2303, rappelInformationCaution } from "@/lib/information-caution";
import { RACINE_AGENCE, baseDepuisRacine } from "@/lib/racine-espace";
import { CleEnvoi } from "@/components/cle-envoi";
import { ConfirmationEncaissement } from "@/components/confirmation-encaissement";
import { IndicePropose } from "./indice-propose";
import { RegularisationFournitures } from "@/components/regularisation-fournitures";
import { MARQUE } from "@/lib/marque";

// Les modes de règlement qu'une agence rencontre vraiment. « autre » évite de
// bloquer quelqu'un sur un cas rare.
export const MODES_PAIEMENT: Record<string, string> = {
  virement: "Virement",
  cheque: "Chèque",
  prelevement: "Prélèvement",
  especes: "Espèces",
  caf: "Aide au logement (CAF ou MSA)",
  autre: "Autre",
};

import { MontantsDuLoyer } from "@/components/montants-loyer";
import type { CreanceDecompte } from "@/lib/creance-decompte";
import { LienDecompteDepart } from "@/components/lien-decompte-depart";
import { totalEncaissements, ventilerLoyers, ventilerLoyersMensuels } from "@/lib/loyers-parc-mois";

export type LigneEcheance = {
  prorata?: boolean;
  appel_id: string;
  periode: string;
  date_echeance: string;
  montant_du: number;
  montant_couvert: number;
  statut: string;
};
export type Encaissement = {
  id: string;
  montant: number;
  date_paiement: string;
  mode: string | null;
  mois_caf?: string | null;
  note: string | null;
};

function RattacherMoisAide({ orgId, bailId, encaissementId, mois }: {
  orgId: string;
  bailId: string;
  encaissementId: string;
  mois: string[];
}) {
  const [etat, action] = useActionState<EtatLoyers, FormData>(
    async (_etat, formData) => rattacherVersementCaf(orgId, bailId, encaissementId, formData),
    {},
  );
  return (
    <details className="w-full">
      <summary className="min-h-11 cursor-pointer content-center underline">Rattacher ce versement à un mois</summary>
      <form data-saisie-confirmee action={action} className="flex flex-wrap items-end gap-2">
        <p className="w-full text-xs text-muted-foreground">
          Ce choix ne change ni la date ni le montant du règlement. Le choix est définitif. Vérifiez le mois indiqué par votre caisse avant de confirmer.
        </p>
        <label className="grid gap-1">
          Mois couvert
          <select className="min-h-11 rounded-md border bg-background px-2" name="mois_caf" required defaultValue="">
            <option value="" disabled>Choisir un mois</option>
            {mois.map(periode => <option key={periode} value={periode}>{moisEnFrancais(periode)}</option>)}
          </select>
        </label>
        <BoutonEnvoi variant="outline">Confirmer le mois</BoutonEnvoi>
        {etat.erreur && <p role="alert" className="w-full text-destructive">{etat.erreur}</p>}
        {etat.succes && <p role="status" className="w-full">{etat.succes}</p>}
      </form>
    </details>
  );
}
export type Quittance = {
  id: string;
  appel_id: string;
  montant: number;
  date_emission: string;
  email_envoye_at: string | null;
  // Paiement intégral → quittance ; paiement partiel → simple reçu (RM-3.4.2)
  est_quittance: boolean;
};
export type Revision = {
  id: string;
  date_effet: string;
  /** Anniversaire de rattachement et date de la demande (audit 29/09) — null avant. */
  date_echeance?: string | null;
  date_demande?: string | null;
  /** Décision Q43 du 24/11 : premier terme appelé au loyer révisé (1er du mois) — null pour une révision d'avant. */
  premier_terme?: string | null;
  irl_trimestre?: string | null;
  ancien_loyer: number;
  nouveau_loyer: number;
  irl_reference: number;
  irl_nouveau: number;
  /** Reprise D2 : trimestre de l'indice de référence quand c'est celui de l'année précédente (révision d'une année non faite). */
  irl_reference_trimestre?: string | null;
  ancien_forfait?: number | null;
  nouveau_forfait?: number | null;
};
export type RelanceLigne = {
  id: string;
  niveau: string;
  date_envoi: string;
  date_premiere_presentation: string | null;
  numero_recommande: string | null;
  /** « gerant » (saisie ici) ou « automatique » (tâche du matin, e-mail). */
  origine?: string | null;
};
export type RegulLigne = {
  id: string;
  annee: number;
  provisions: number;
  charges_reelles: number;
  ecart: number;
  /** Faite après le 31/12 de l'année suivant l'exercice (art. 23 loi 89-462). */
  tardive?: boolean | null;
  /** Complément étalé sur 12 mois à la demande du locataire. */
  etalement_12_mois?: { rang: number; echeance: string; montant: number }[] | null;
  /** Contrat individuel de colocation : part du logement retenue. */
  quote_part_colocation?: number | null;
};

const NIVEAU_RELANCE: Record<string, string> = {
  relance_1: "Relance 1",
  relance_2: "Relance 2",
  mise_en_demeure: "Mise en demeure",
};

function BoutonEnvoiQuittance({
  orgId,
  bailId,
  quittanceId,
  estQuittance,
}: {
  orgId: string;
  bailId: string;
  quittanceId: string;
  // Le bouton nomme ce qu'il envoie : « Envoyer » seul, en fin de rang, ne
  // disait pas quoi (24/09).
  estQuittance: boolean;
}) {
  const [etat, action] = useActionState<EtatLoyers, FormData>(
    // Un email parti reste un envoi réussi même si sa mémorisation échoue.
    // Un second geste déjà en file ne doit pas le renvoyer dans cette vue.
    async (precedent) => precedent.succes ? precedent : envoyerQuittance(orgId, bailId, quittanceId),
    {}
  );
  return (
    <form data-saisie-confirmee action={action} className="flex flex-wrap items-center gap-1">
      <BoutonEnvoi variant="ghost" size="sm" className="h-6 px-2 text-xs" disabled={Boolean(etat.succes)}>
        {etat.succes
          ? estQuittance ? "Envoyée" : "Envoyé"
          : estQuittance ? "Envoyer la quittance" : "Envoyer le reçu"}
      </BoutonEnvoi>
      {etat.erreur && <span className="text-sm text-destructive">{etat.erreur}</span>}
      {etat.succes && <span className="text-sm text-success-soft-foreground" role="status">{etat.succes}</span>}
    </form>
  );
}

const mois = (d: string) =>
  new Date(d).toLocaleDateString("fr-FR", { month: "long", year: "numeric", timeZone: "UTC" });

// Les suppressions passent aussi par useActionState : un refus du serveur
// (mois clôturé, quittance émise…) doit se lire, pas se perdre.
function BoutonRetirerEncaissement({
  orgId,
  bailId,
  encaissementId,
}: {
  orgId: string;
  bailId: string;
  encaissementId: string;
}) {
  const [etat, action] = useActionState<EtatLoyers, FormData>(
    async (_etat, formData) => supprimerEncaissement(orgId, bailId, encaissementId, formData),
    {}
  );
  // Retirer un encaissement contre-passe le journal : la correction porte le
  // motif de son auteur (RM-A6.6). Même patron que l'annulation d'une
  // écriture en comptabilité, EN DEUX TEMPS (24/09) : au repos, le rang ne
  // porte que « Retirer l'encaissement » — un champ « motif » vide sur chaque
  // ligne d'argent passait pour une note modifiable.
  const [ouvert, setOuvert] = useState(false);
  if (!ouvert && !etat.erreur)
    return (
      <Button type="button" size="sm" onClick={() => setOuvert(true)} variant="ghost" className="text-muted-foreground">
        Retirer l’encaissement
      </Button>
    );
  return (
    <form data-saisie-confirmee action={action} className="flex flex-wrap items-center gap-1">
      <Input
        name="motif"
        placeholder="Motif du retrait"
        aria-label="Motif du retrait"
        autoFocus
        required
        className="h-7 w-40 text-xs"
      />
      <BoutonEnvoi variant="outline" size="sm">
        Confirmer
      </BoutonEnvoi>
      <Button type="button" variant="ghost" size="sm" onClick={() => setOuvert(false)}>
        Renoncer
      </Button>
      {etat.erreur && <span className="w-full text-sm text-destructive">{etat.erreur}</span>}
    </form>
  );
}

function BoutonRetirerRelance({
  orgId,
  bailId,
  relanceId,
}: {
  orgId: string;
  bailId: string;
  relanceId: string;
}) {
  const [etat, action] = useActionState<EtatLoyers, FormData>(
    async () => supprimerRelance(orgId, bailId, relanceId),
    {}
  );
  return (
    <form data-saisie-confirmee action={action} className="flex items-center gap-1">
      <BoutonEnvoi size="sm" variant="outline" className="btn-retirer">
        Retirer
      </BoutonEnvoi>
      {etat.erreur && <span className="text-sm text-destructive">{etat.erreur}</span>}
    </form>
  );
}

export function FormulaireLoyers({
  orgId,
  bailId,
  racine = RACINE_AGENCE,
  proprietaire = false,
  echeancier,
  echeancierIndisponible = false,
  encaissements,
  encaissementsIndisponibles = false,
  quittances,
  revisionIrl,
  irlReference,
  irlTrimestre,
  revisions,
  relances,
  regularisations,
  chargesForfait,
  forfaitRevisable = false,
  dateDebut = null,
  dateFin = null,
  loyersSuivisDepuis = null,
  premierExerciceRegularisable = null,
  copropriete = false,
  aujourdhui = aujourdhuiParis(),
  decompteSortie = "non_finalise",
  decompteDocumentId,
  creanceDecompte = null,
  planApurement = null,
  avertissementDpe = null,
  cautionAuBail = false,
}: {
  /** Décision du 24/11/2026 (Q28) : avertissement « plusieurs DPE », affiché près de la révision (refusée en classe F ou G). */
  avertissementDpe?: React.ReactNode;
  /** Lot T3 (R24-A1) : vrai quand le bail a au moins une caution (garant rattaché, non parti). */
  cautionAuBail?: boolean;
  orgId: string;
  bailId: string;
  proprietaire?: boolean;
  echeancier: LigneEcheance[];
  echeancierIndisponible?: boolean;
  encaissementsIndisponibles?: boolean;
  encaissements: Encaissement[];
  quittances: Quittance[];
  revisionIrl: boolean;
  // Indice de référence figé au bail à sa signature (RM-3.8.2) : affiché, jamais saisi ici
  irlReference: number | null;
  irlTrimestre: string | null;
  revisions: Revision[];
  relances: RelanceLigne[];
  regularisations: RegulLigne[];
  chargesForfait: boolean;
  forfaitRevisable?: boolean;
  dateDebut?: string | null;
  dateFin?: string | null;
  /** Date de bascule (20/11/2026) : premier mois suivi d'un bail repris en cours, déjà en clair (« novembre 2026 »). */
  loyersSuivisDepuis?: string | null;
  /** Premier exercice de charges régularisable dans Gerimmo pour un bail repris en cours ; rien sinon. */
  premierExerciceRegularisable?: number | null;
  /** Copropriété : les charges réelles se lisent sur les appels du syndic. */
  copropriete?: boolean;
  /** Jour de Paris (AAAA-MM-JJ), fourni par la page serveur. */
  aujourdhui?: string;
  /** État du décompte de sortie du bail (D40) : « repris au décompte de sortie » ne se dit que s'il n'est pas finalisé. */
  decompteSortie?: EtatDecompteSortie;
  decompteDocumentId?: string;
  /**
   * Audit du 10/12 (FIN-03) : la créance d'un décompte de sortie finalisé et ce qu'il en reste (lib/creance-decompte.ts),
   * calculés par la page ; null quand le décompte n'est pas finalisé ou n'a pas pu être lu en entier.
   */
  creanceDecompte?: CreanceDecompte | null;
  /**
   * Phase 3, lot 44 (reprise, C65) : le plan d'apurement en cours du bail (actif ou en défaut), `depuis` étant le jour de son
   * activation ; null s'il n'y en a pas (ou s'il n'a pas pu être lu : l'action le relit et refuse alors d'enregistrer).
   */
  planApurement?: { depuis: string | null } | null;
  /** « /espace » chez le propriétaire direct, « /agence » sinon (décision D27) ; la page du bail la transmet. */
  racine?: string;
}) {
  const base = baseDepuisRacine(orgId, racine);
  const [etatEnc, formEnc] = useActionState<EtatLoyers, FormData>(
    async (avant, donnees) => {
      const resultat = await ajouterEncaissement(orgId, bailId, avant, donnees);
      if (resultat.succes) afficherToast(resultat.succes);
      return resultat;
    },
    {}
  );
  const [modeEncaissement, choisirModeEncaissement] = useState("virement");
  const [etatRev, formRev] = useActionState<EtatLoyers, FormData>(
    reviserLoyer.bind(null, orgId, bailId),
    {}
  );
  const [etatRel, formRel] = useActionState<EtatLoyers, FormData>(
    ajouterRelance.bind(null, orgId, bailId),
    {}
  );
  const [etatReg, formReg] = useActionState<EtatLoyers, FormData>(
    regulariserCharges.bind(null, orgId, bailId),
    {}
  );
  const idNumeroRecommande = useId();
  const recouvrementOuvert = decompteSortie === "non_finalise";
  // Audit du 10/12 (FIN-03) : un décompte de sortie finalisé qui laisse une créance sur le locataire garde la saisie
  // d'un encaissement, pour son règlement, tant qu'il en reste. Le serveur plafonne au reste (ajouterEncaissement).
  const creanceOuverte = decompteSortie === "finalise" && creanceDecompte !== null && creanceDecompte.reste > 0;
  // Un terme payé en partie dont l'échéance est passée est en retard lui aussi (audit de cohérence du 30/11/2026).
  const impaye = recouvrementOuvert && echeancier.some((l) => termeEnRetard(l, aujourdhui));
  const rappelCaution = rappelInformationCaution(echeancier, cautionAuBail, aujourdhui);
  // Audit du 27/09 : l'exercice proposé est couvert par le bail.
  // Date de bascule (20/11/2026) : pour un bail repris en cours, on ne propose pas un exercice que la base refusera
  // (commencé avant le premier mois suivi) dès lors qu'un exercice régularisable a commencé.
  const exerciceParDefaut = exerciceRegularisationParDefaut(dateDebut, dateFin, aujourdhui);
  const anneeDefaut = premierExerciceRegularisable !== null && premierExerciceRegularisable <= Number(aujourdhui.slice(0, 4))
    ? Math.max(exerciceParDefaut, premierExerciceRegularisable)
    : exerciceParDefaut;
  // D38 : l'année choisie pilote l'avertissement « exercice non terminé » et la case de confirmation (le serveur revérifie).
  const [anneeReg, setAnneeReg] = useState(String(anneeDefaut));
  const exerciceReg = Number(anneeReg);
  const exerciceEnCours = /^\d{4}$/.test(anneeReg) && exerciceNonTermine(exerciceReg, aujourdhui);
  const exerciceAncien = /^\d{4}$/.test(anneeReg) && exerciceDePlusDeTroisAns(exerciceReg, aujourdhui);
  // Révision IRL : l'indice de référence est celui de la dernière révision,
  // à défaut celui figé au bail (RM-3.8.7). Décisions du 24/11/2026 : le loyer révisé s'applique au premier terme
  // qui suit la demande (Q43) ; la révision d'une année se demande au plus tard un an après sa date (Q23).
  const derniereRevision = [...revisions].sort((a, b) => b.date_effet.localeCompare(a.date_effet))[0];
  // Audit palier 1, P1-13 : l'indice cherché chez l'Insee est reporté dans ces trois champs, où il reste modifiable.
  // L'événement « input » prévient la protection de saisie qu'un champ a changé, comme une frappe au clavier.
  const champIndice = useRef<HTMLInputElement>(null);
  const champTrimestre = useRef<HTMLSelectElement>(null);
  const champAnnee = useRef<HTMLInputElement>(null);
  // L'année de l'indice en cours de saisie ; tant que rien n'a été tapé, celle d'une saisie refusée et reposée.
  const [anneeIndice, setAnneeIndice] = useState<string | null>(null);
  const anneeTapee = anneeIndice ?? etatRev.valeurs?.irl_trimestre_annee ?? "";
  const anneeSaisie = /^\d{4}$/.test(anneeTapee) ? Number(anneeTapee) : NaN;
  const anneeReference = anneeTrimestreIrl(derniereRevision ? derniereRevision.irl_trimestre : irlTrimestre);
  // L'indice de l'année précédente proposé par l'Insee : le champ se réaffiche avec lui (il reste modifiable).
  const [precedentPropose, setPrecedentPropose] = useState<string | null>(null);
  // Aperçu : la date de la demande en cours de saisie (posée à aujourd'hui par défaut).
  const [dateDemandeSaisie, setDateDemandeSaisie] = useState("");
  const demandeApercu = /^\d{4}-\d{2}-\d{2}$/.test(dateDemandeSaisie) ? dateDemandeSaisie : aujourdhui;
  // Reprise du lot D2 (24/11/2026) : quand la révision d'une année n'a pas été faite, elle n'est pas rattrapée : la base
  // calcule sur un an et exige l'indice du même trimestre de l'année précédente. Le champ de cet indice n'apparaît que
  // dans ce cas. Seconde reprise : ce cas se reconnaît comme dans la base (`reviser_loyer`, migration 20261124150000) —
  // d'abord à l'année de bail (aucune révision pour l'année de bail précédente, d'après la date de la demande saisie),
  // ou à l'année de l'indice saisi quand elle dépasse de plus d'un an celle, lisible, de l'indice de référence.
  // Troisième reprise (migration 20261124170000) : l'indice attendu est celui de la date de révision à laquelle la
  // demande est rattachée (`indiceAttendu`, règle B). Quand le bail porte son indice d'origine, la base n'accepte que
  // cette année-là : c'est elle qui dit si l'indice précédent sera exigé, quelle que soit l'année saisie. Sinon, c'est
  // l'année saisie, et à défaut l'année attendue. L'indice précédent n'est pas exigé quand l'indice du bail est déjà
  // celui de l'année précédente (bail repris en cours, révisé ailleurs l'an dernier : règle C3).
  const attendu = indiceAttendu({ dateDebut, irlTrimestreBail: irlTrimestre, revisions, dateDemande: demandeApercu });
  const anneeIndiceRetenue = attendu?.exact ? attendu.annee : Number.isFinite(anneeSaisie) ? anneeSaisie : attendu?.annee ?? NaN;
  const anneeSautee =
    indicePrecedentExige(dateDebut, demandeApercu, revisions, {
      anneeIndice: Number.isFinite(anneeIndiceRetenue) ? anneeIndiceRetenue : null,
      anneeIndiceBail: anneeTrimestreIrl(irlTrimestre),
    }) ||
    (anneeReference !== null && Number.isFinite(anneeIndiceRetenue) && anneeIndiceRetenue > anneeReference + 1);
  const reporterIndice = (p: { valeur: number; trimestre: number; annee: number; precedent: number | null }) => {
    const poser = (champ: HTMLInputElement | HTMLSelectElement | null, valeur: string) => {
      if (!champ) return;
      champ.value = valeur;
      champ.dispatchEvent(new Event("input", { bubbles: true }));
    };
    poser(champIndice.current, String(p.valeur).replace(".", ","));
    poser(champTrimestre.current, String(p.trimestre));
    poser(champAnnee.current, String(p.annee));
    setAnneeIndice(String(p.annee));
    setPrecedentPropose(p.precedent === null ? "" : String(p.precedent).replace(".", ","));
  };
  const irlReferenceCourante = derniereRevision ? Number(derniereRevision.irl_nouveau) : irlReference;
  // Reprise du lot D2 : l'aperçu suit la date de demande saisie et calcule comme la base — date de révision et date limite
  // d'après la date de la demande ; premier terme révisé d'après le plus tardif entre cette date et aujourd'hui, et après
  // le dernier terme déjà appelé (`premierTermeRevise`).
  const datesDuJour = aujourdhui ? datesRevisionIrl(dateDebut, demandeApercu) : null;
  const limiteDuJour = datesDuJour ? dateLimiteRevision(dateDebut, datesDuJour.echeance) : null;
  const dernierTermeAppele = echeancier.reduce<string | null>((max, l) => (max === null || l.periode > max ? l.periode : max), null);
  const premierTermeApercu = premierTermeRevise(demandeApercu, aujourdhui, dernierTermeAppele);
  const moisDuTerme = (terme: string) =>
    new Date(`${terme.slice(0, 10)}T12:00:00Z`).toLocaleDateString("fr-FR", { month: "long", year: "numeric", timeZone: "UTC" });
  const trimestreReference =
    numeroTrimestreIrl(irlTrimestre) ??
    numeroTrimestreIrl([...revisions].sort((a, b) => a.date_effet.localeCompare(b.date_effet))[0]?.irl_trimestre);

  const ventiler = (termes: readonly LigneEcheance[]) => decompteSortie === "finalise"
    ? ventilerLoyersMensuels(termes.map(terme => ({ ...terme, statut: "au_decompte" })))
    : ventilerLoyers(termes);
  const ventilation = !echeancierIndisponible && echeancier.length < 1000 ? ventiler(echeancier) : null;
  const totalVerse = proprietaire && !encaissementsIndisponibles ? totalEncaissements(encaissements) : null;
  const avance = recouvrementOuvert && ventilation && totalVerse !== null
    ? (Math.round(totalVerse * 100) - Math.round(ventilation.attendu * 100)) / 100
    : 0;
  const totalDu = echeancier.reduce((s, l) => s + Number(l.montant_du), 0);
  const totalEncaisse = encaissements.reduce((s, e) => s + Number(e.montant), 0);
  const solde = totalDu - totalEncaisse;
  const quittanceParAppel = new Map(quittances.map((q) => [q.appel_id, q]));

  return (
    <div className="space-y-5">
      {proprietaire && recouvrementOuvert && !encaissementsIndisponibles && !echeancierIndisponible &&
        encaissements.some((e) => e.mode === "caf") && echeancier.some((l) =>
        l.date_echeance < aujourdhui && Number(l.montant_du) > Number(l.montant_couvert)) && (
        <SignalementAideLogement jour={aujourdhui} soldesProposes={historiqueDettePropose(aujourdhui, echeancier, encaissements)} />
      )}
      {/* Résumé + actions */}
      {/* TROIS CHIFFRES, PAS UNE PHRASE. « Dû 1 859,76 € · Encaissé 920,00 € ·
          Solde 939,76 € » se lisait d'un bout à l'autre pour trouver le seul
          nombre qui compte — le solde. Les trois prennent la forme des tuiles
          de la charte, et le solde porte sa couleur : rouge s'il reste dû,
          vert si le bail est à jour (relevé du 19/09). */}
      {proprietaire || decompteSortie === "finalise" ? (ventilation ? <div className="space-y-2">
        <MontantsDuLoyer montants={ventilation} enDecompte={!recouvrementOuvert} hrefDecompte={decompteDocumentId ? undefined : "#restitution"} />
        {avance > 0 && <p className="text-sm font-medium">Versé d’avance : {eur(avance)}</p>}
        <p className="text-xs text-muted-foreground">
          {echeancier.length} terme{echeancier.length > 1 ? "s" : ""} appelé{echeancier.length > 1 ? "s" : ""} sur ce bail.
          {" "}Les avances non imputées sont visibles dans les règlements.
        </p>
        <a className="inline-flex min-h-11 items-center text-sm underline" href="#versements-loyers">D’où vient ce total ?</a>
      </div> : <p role="alert" className="err">Les montants du bail n’ont pas pu être vérifiés.</p>) : <div className="grille-kpi">
        <div className="kpi">
          <span className="eyebrow">Dû</span>
          <span className="chiffre block">{eur(totalDu)}</span>
          <span className="block text-xs text-muted-foreground">
            {echeancier.length} terme{echeancier.length > 1 ? "s" : ""} appelé
            {echeancier.length > 1 ? "s" : ""}
          </span>
        </div>
        <div className="kpi vert">
          <span className="eyebrow">Encaissé</span>
          <span className="chiffre block">{eur(totalEncaisse)}</span>
          <span className="block text-xs text-muted-foreground">
            {encaissements.length} encaissement{encaissements.length > 1 ? "s" : ""}
          </span>
        </div>
        {/* « Reste dû », le mot de la carte du dépôt de garantie et de
            l'écran Loyers & charges ; « En avance » quand le locataire a
            versé plus que dû (24/09). */}
        <div className={`kpi ${solde > 0 ? "rouge" : "vert"}`}>
          <span className="eyebrow">{!recouvrementOuvert ? "Écart appels / encaissements" : solde < 0 ? "En avance" : "Reste dû"}</span>
          <span className="chiffre block">{eur(Math.abs(solde))}</span>
          <span className="block text-xs text-muted-foreground">
            {!recouvrementOuvert ? "Décompte à vérifier" : solde > 0
              ? "à régler par le locataire"
              : solde < 0
                ? "versé d’avance par le locataire"
                : "à jour"}
          </span>
        </div>
      </div>}

      {/* LE GESTE DU QUOTIDIEN D'ABORD (24/09) : saisir un encaissement,
          juste sous les tuiles. « Générer l'échéancier » ne s'affiche ici que
          si l'échéancier est vide ; sinon, avec « Régénérer les
          reçus/quittances », il rejoint les outils de rattrapage en pied de
          carte — deux actions de maintenance ne passent plus devant.
          Les deux boutons gardent leur propre retour : une erreur avalée ici
          a déjà caché un vrai blocage (« Le bail n'a pas de date de début »)
          pendant la recette. */}
      {/* Date de bascule (20/11/2026) : un bail repris en cours n'est suivi qu'à partir du mois de son activation.
          Dit ici, sous les trois chiffres, pour que « Dû » et « Reste dû » se lisent sans se demander où sont passés
          les loyers d'avant — et pour mener au premier geste utile : enregistrer le loyer du mois, déjà payé. */}
      {loyersSuivisDepuis && (
        <p className="text-sm" data-loyers-suivis-depuis>
          {MARQUE.nom} suit les loyers de ce bail depuis {loyersSuivisDepuis}. Ceux d’avant n’y figurent pas : ils ne sont pas réclamés.
        </p>
      )}

      {echeancier.length === 0 && (
        <div className="space-y-2">
          <BoutonEcheancier orgId={orgId} bailId={bailId} />
          <p className="text-sm text-muted-foreground">
            {loyersSuivisDepuis
              ? `Aucun appel pour l’instant : générez l’échéancier, il commencera en ${loyersSuivisDepuis}. Si ce loyer est déjà payé, enregistrez-le ensuite pour obtenir la quittance.`
              : "Aucun appel pour l’instant : générez l’échéancier du bail."}
          </p>
        </div>
      )}

      {/* Audit du 10/12 (FIN-03) : la créance du décompte se dit à son montant restant, pas au montant figé. */}
      {decompteSortie === "finalise" && creanceDecompte !== null && creanceDecompte.creance > 0 && (
        <p className="text-sm" data-creance-decompte>
          {creanceOuverte
            ? <>Décompte de sortie finalisé : le locataire doit encore <strong>{eur(creanceDecompte.reste)}</strong> (créance
              de {eur(creanceDecompte.creance)} au décompte{creanceDecompte.recuDepuis > 0 ? `, ${eur(creanceDecompte.recuDepuis)} reçus depuis` : ""}).
              Enregistrez ici son règlement, dans la limite de ce reste.</>
            : <>Décompte de sortie finalisé : la créance de {eur(creanceDecompte.creance)} est réglée.</>}
        </p>
      )}

      {/* Saisir un encaissement.
          En erreur, la saisie est reposée via etatEnc.valeurs (recette 22/08) */}
      {(recouvrementOuvert || creanceOuverte) && <div className="space-y-2">
        <p className="text-sm font-medium">{creanceOuverte ? "Saisir un règlement de la créance" : "Saisir un encaissement"}</p>
        <form data-saisie-confirmee action={formEnc} className="flex flex-wrap items-end gap-2">
          {/* D05 : la clé de CET envoi, rejouée telle quelle tant que le serveur n'a pas confirmé l'enregistrement. */}
          <CleEnvoi etat={etatEnc} />
          <div className="space-y-1">
            <Label htmlFor="enc-montant" className="text-sm">Montant (€)</Label>
            <Input id="enc-montant" name="montant" type="text" inputMode="decimal" defaultValue={etatEnc.valeurs?.montant} className="h-9 w-28" />
          </div>
          <div className="space-y-1">
            <Label htmlFor="enc-date" className="text-sm">Date</Label>
            {/* La date lue sur le relevé revient après un refus : la banque fait
                foi sur les montants ET les dates (RM-A6.7), et un champ vide se
                fait dater du jour par la base. */}
            <InputDateJour
              id="enc-date"
              className="h-9"
              name="date_paiement"
              pasDansLeFutur
              valeurSoumise={etatEnc.valeurs?.date_paiement}
            />
          </div>
          {/* Champ libre auparavant : chacun écrivait « cheque », « Chèque »,
              « CHQ ». Une liste courte suffit et rend le journal lisible. */}
          <div className="space-y-1">
            <Label htmlFor="enc-mode" className="text-sm">Payé par</Label>
            <select
              id="enc-mode"
              name="mode"
              value={modeEncaissement}
              onChange={(e) => choisirModeEncaissement(e.target.value)}
              className="h-9 w-36 rounded-md border border-input bg-transparent px-2 text-sm"
            >
              {Object.entries(MODES_PAIEMENT).map(([valeur, libelle]) => (
                <option key={valeur} value={valeur}>
                  {libelle}
                </option>
              ))}
            </select>
          </div>
          {modeEncaissement === "caf" && <div className="space-y-1">
            <Label htmlFor="enc-mois-caf" className="text-sm">Mois concerné</Label>
            <select id="enc-mois-caf" name="mois_caf" required className="min-h-11 rounded-md border border-input bg-transparent px-2 text-sm"
              defaultValue={etatEnc.valeurs?.mois_caf ?? ""}>
              <option value="">Choisir une échéance</option>
              {echeancier.filter(l => Number(l.montant_du) > 0).map(l => (
                <option key={l.appel_id} value={l.periode}>{moisDuTerme(l.periode)}</option>
              ))}
            </select>
          </div>}
          {/* L'action principale de la carte, en plein — comme « Encaisser »
              dans la carte du dépôt de garantie (24/09). */}
          <BoutonEnvoi size="sm">
            Encaisser
          </BoutonEnvoi>
          {/* D04 (2) : un montant très supérieur au dû n'est pas enregistré tant qu'il n'est pas confirmé. */}
          <ConfirmationEncaissement confirmation={etatEnc.confirmation} idChampMontant="enc-montant" />
          {etatEnc.erreur && <p className="w-full text-sm text-destructive">{etatEnc.erreur}</p>}
          {/* Le compte rendu : sur quel terme l'argent est allé (le plus ancien
              d'abord, RM-3.3.2) et ce que chacun a produit — quittance au solde,
              reçu sur un partiel (RM-3.4.1/3.4.2). */}
          {!etatEnc.erreur && etatEnc.succes && (
            <p className="w-full text-sm text-success-soft-foreground">{etatEnc.succes}</p>
          )}
        </form>
      </div>}

      {/* Échéancier */}
      {decompteSortie === "finalise" && echeancier.some(l => l.montant_couvert < l.montant_du) && (
        <LienDecompteDepart base={base} documentId={decompteDocumentId} />
      )}
      {echeancier.length > 0 && (
        <ul className="echeancier">
          {echeancier.map((l) => {
            const montants = proprietaire || decompteSortie === "finalise" ? ventiler([l]) : null;
            const repriseDejaAffichee = montants && "reprisAuDecompte" in montants
              && typeof montants.reprisAuDecompte === "number" && montants.reprisAuDecompte > 0;
            return (
              <li
                key={l.appel_id}
                className={`rang-echeance text-sm ${montants ? "avec-montants " : ""}${
                  l.statut === "paye"
                    ? "terme-paye"
                    : l.statut === "impaye"
                      ? "terme-impaye"
                      : l.statut === "partiel"
                        ? "terme-partiel"
                        : ""
                }`}
              >
                <span className="min-w-0">
                  <span className="periode">{mois(l.periode)}</span>
                  <span className="detail-terme">
                    échéance {formaterDate(l.date_echeance)}
                    {!proprietaire && <> · couvert {eur(l.montant_couvert)}</>}
                  </span>
                </span>
                {montants ? <div className="montants-terme min-w-0"><MontantsDuLoyer montants={montants} enDecompte={!recouvrementOuvert} /></div> : <span className="montant-terme">{eur(l.montant_du)}</span>}
                {!repriseDejaAffichee && <span className={`max-w-full !whitespace-normal ${decompteSortie === "finalise" && l.montant_couvert < l.montant_du ? "puce puce-grise" : COULEURS_STATUT_APPEL_LOYER[l.statut] ?? COULEURS_STATUT_APPEL_LOYER.attendu}`}>
                  {decompteSortie === "finalise" && l.montant_couvert < l.montant_du ? LIBELLE_REPRIS_AU_DECOMPTE : STATUTS_APPEL_LOYER[l.statut] ?? "État du paiement à vérifier"}
                </span>}
                {(() => {
                  const q = quittanceParAppel.get(l.appel_id);
                  return (
                    <span className="actions-terme">
                      {q && (
                        <>
                          {/* Au tactile, le lien texte garde une cible ~40px
                              (le socle ne couvre que boutons/inputs/selects) */}
                          <Link
                            href={`/quittance/${q.id}`}
                            target="_blank"
                            className={`text-xs underline-offset-2 hover:underline pointer-coarse:py-3.5 ${
                              q.est_quittance ? "text-success" : "text-muted-foreground"
                            }`}
                          >
                            {/* Chaque libellé dit de quel document il s'agit :
                                « reçu (partiel) · Envoyer · PDF · Avis PDF » se
                                lisait comme une phrase sans sens (24/09). */}
                            {q.est_quittance ? "Quittance" : "Reçu partiel"}
                          </Link>
                          {q.email_envoye_at ? (
                            <span className="text-xs text-muted-foreground">
                              ✉ {q.est_quittance ? "envoyée" : "envoyé"}
                            </span>
                          ) : (
                            <BoutonEnvoiQuittance
                              orgId={orgId}
                              bailId={bailId}
                              quittanceId={q.id}
                              estQuittance={q.est_quittance}
                            />
                          )}
                          {/* Documents-0 : le PDF (18/19), rangé en GED */}
                          <BoutonGenererDocument
                            orgId={orgId}
                            code="quittance"
                            cibleId={q.id}
                            cheminRetour={`${base}/baux/${bailId}`}
                            libelle={q.est_quittance ? "Quittance (PDF)" : "Reçu (PDF)"}
                            variant="ghost"
                          />
                        </>
                      )}
                      {/* Documents-0 : avis d'échéance (17), prorata (21). Phase 3 (C49) : l'avis réclame le terme ; il n'est
                          proposé que pour un terme restant à régler (le document d'un terme soldé est sa quittance). */}
                      {Number(l.montant_couvert) < Number(l.montant_du) && decompteSortie !== "finalise" && (
                        <BoutonGenererDocument
                          orgId={orgId}
                          code="avis_echeance"
                          cibleId={l.appel_id}
                          cheminRetour={`${base}/baux/${bailId}`}
                          libelle="Avis d’échéance (PDF)"
                          variant="ghost"
                        />
                      )}
                      {Number(l.montant_du) > 0 && l.prorata && (
                        <BoutonGenererDocument
                          orgId={orgId}
                          code="prorata"
                          cibleId={l.appel_id}
                          cheminRetour={`${base}/baux/${bailId}`}
                          libelle="Prorata (PDF)"
                          variant="ghost"
                        />
                      )}
                    </span>
                  );
                })()}
              </li>
            );
          })}
        </ul>
      )}

      {/* Encaissements — la règle d'imputation est dite une fois, dans la
          description de la carte (24/09). */}
      {(proprietaire || encaissements.length > 0) && (
        <div id="versements-loyers" className="scroll-mt-24 space-y-2 border-t border-border pt-4">
          <p className="text-sm font-medium">Encaissements</p>
          {encaissementsIndisponibles ? <p role="alert" className="err">La liste des règlements n’a pas pu être lue.</p>
            : encaissements.length === 0 ? <p className="text-sm text-muted-foreground">Aucun règlement enregistré sur ce bail.</p>
            : <p className="text-xs text-muted-foreground">L’aide au logement couvre d’abord le mois indiqué. Les autres sommes couvrent les échéances les plus anciennes. Les reçus et quittances suivent cette répartition.</p>}
          {encaissements.some(e => e.mode === "caf") && quittances.some(q => q.email_envoye_at) && (
            <p className="text-xs text-muted-foreground">Après un changement de répartition, vérifiez les reçus et quittances déjà envoyés avant de communiquer un document rectifié.</p>
          )}
          <ul className="divide-y divide-border">
            {encaissements.map((e) => (
              <li key={e.id} className="flex flex-wrap items-center gap-2 py-1.5 text-sm">
                <span className="w-24 shrink-0 font-medium">{eur(e.montant)}</span>
                <span className="text-xs text-muted-foreground">{formaterDate(e.date_paiement)}</span>
                {/* En étroit, mode + note passent en pleine largeur, À LEUR
                    PLACE : montant · date, puis la note, puis le retrait
                    (24/09 — rejetée sous les commandes, la note semblait
                    commenter le retrait). */}
                <span className="w-full text-xs text-muted-foreground sm:w-auto sm:min-w-0 sm:flex-1 sm:truncate">
                  {[e.mode ? (MODES_PAIEMENT[e.mode] ?? e.mode) : null, e.mois_caf ? moisDuTerme(e.mois_caf) : null, e.note]
                    .filter(Boolean)
                    .join(" · ")}
                </span>
                <BoutonRetirerEncaissement orgId={orgId} bailId={bailId} encaissementId={e.id} />
                {e.mode === "caf" && !e.mois_caf && echeancier.some(l => Number(l.montant_du) > 0) && (
                  <RattacherMoisAide orgId={orgId} bailId={bailId} encaissementId={e.id}
                    mois={echeancier.filter(l => Number(l.montant_du) > 0).map(l => l.periode)} />
                )}
              </li>
            ))}
          </ul>
        </div>
      )}

      {/* Révision IRL */}
      {revisionIrl && (
        <div id="revision-loyer" className="scroll-mt-24 space-y-2 border-t border-border pt-4">
          <p className="text-sm font-medium">Révision annuelle du loyer (IRL)</p>
          {avertissementDpe}
          {revisions.length > 0 && (
            <ul className="text-xs text-muted-foreground">
              {revisions.map((r) => (
                <li key={r.id} className="flex flex-wrap items-center gap-2">
                  {formaterDate(r.date_effet)} : {eur(r.ancien_loyer)} → {eur(r.nouveau_loyer)} (IRL{" "}
                  {r.irl_reference} → {r.irl_nouveau}
                  {r.irl_trimestre ? `, ${r.irl_trimestre}` : ""})
                  {r.date_demande && r.date_echeance && r.date_demande > r.date_echeance
                    ? ` · demandée le ${formaterDate(r.date_demande)}, après l’échéance du ${formaterDate(r.date_echeance)}`
                    : ""}
                  {/* Seconde reprise du lot D2 : la ligne ne dit plus « révision de l'année précédente non faite ». Cet indice est
                      aussi demandé quand aucune révision n'est ENREGISTRÉE pour l'année précédente (bail repris en cours) : on
                      dit seulement ce qui a servi au calcul. */}
                  {r.irl_reference_trimestre ? ` · calcul sur un an, avec l’indice du ${r.irl_reference_trimestre} (même trimestre, année précédente)` : ""}
                  {r.premier_terme ? ` · loyer révisé appliqué à partir du terme ${deElide(moisDuTerme(r.premier_terme))}` : ""}
                  {r.ancien_forfait != null && r.nouveau_forfait != null ? ` · Forfait de charges : ${eur(r.ancien_forfait)} → ${eur(r.nouveau_forfait)}` : ""}
                  {/* Documents-0 : la lettre de révision (23) */}
                  <BoutonGenererDocument
                    orgId={orgId}
                    code="revision_irl"
                    cibleId={r.id}
                    cheminRetour={`${base}/baux/${bailId}`}
                    libelle="Lettre PDF"
                    variant="ghost"
                  />
                </li>
              ))}
            </ul>
          )}
          {/* En erreur, la saisie est reposée via etatRev.valeurs (recette 22/08) */}
          <form data-saisie-confirmee action={formRev} className="flex flex-wrap items-end gap-2">
            <IndicePropose orgId={orgId} bailId={bailId} dateDemande={demandeApercu} surProposition={reporterIndice} />
            <div className="space-y-1">
              <p className="text-xs">
                {derniereRevision ? "IRL de référence (dernière révision)" : "IRL de référence (figé au bail)"}
              </p>
              <p className="flex h-9 items-center text-sm font-medium">
                {irlReferenceCourante ?? "à renseigner sur le bail"}
                {!derniereRevision && irlTrimestre && (
                  <span className="ml-1 text-xs font-normal text-muted-foreground">
                    ({irlTrimestre})
                  </span>
                )}
              </p>
            </div>
            <div className="space-y-1">
              <Label htmlFor="irl-nouv" className="text-sm">IRL nouveau</Label>
              <Input ref={champIndice} id="irl-nouv" name="irl_nouveau" type="text" inputMode="decimal" placeholder="ex. 145,17" defaultValue={etatRev.valeurs?.irl_nouveau} className="h-9 w-28" />
            </div>
            {/* Constat 21 : l'indice nouveau est celui du MÊME trimestre que
                l'indice de référence du bail, publié pour l'année suivante. */}
            <div className="space-y-1">
              <Label htmlFor="irl-trim" className="text-sm">Trimestre</Label>
              <select
                ref={champTrimestre}
                id="irl-trim"
                name="irl_trimestre_numero"
                defaultValue={etatRev.valeurs?.irl_trimestre_numero ?? (trimestreReference ? String(trimestreReference) : "")}
                className="h-9 rounded-md border border-input bg-transparent px-2 text-sm"
              >
                <option value="" disabled>
                  Choisir
                </option>
                {[1, 2, 3, 4].map((t) => (
                  <option key={t} value={t}>
                    T{t}
                  </option>
                ))}
              </select>
            </div>
            <div className="space-y-1">
              <Label htmlFor="irl-annee" className="text-sm">Année de l’indice</Label>
              <Input
                ref={champAnnee}
                id="irl-annee"
                name="irl_trimestre_annee"
                type="number"
                min="2000"
                max="2100"
                step="1"
                defaultValue={etatRev.valeurs?.irl_trimestre_annee}
                onChange={(e) => setAnneeIndice(e.target.value)}
                className="h-9 w-24"
              />
            </div>
            {anneeSautee && (
              <div className="space-y-1" data-irl-precedent>
                <Label htmlFor="irl-precedent" className="text-sm">
                  {/* Seconde reprise du lot D2 : le champ peut paraître avant que l'année de l'indice soit saisie. */}
                  IRL du {trimestreReference ? `T${trimestreReference} ` : "même trimestre "}
                  {Number.isFinite(anneeIndiceRetenue) ? anneeIndiceRetenue - 1 : "de l’année précédente"}
                </Label>
                <Input key={precedentPropose ?? "saisie"} id="irl-precedent" name="irl_precedent" type="text" inputMode="decimal" placeholder="ex. 144,05" defaultValue={precedentPropose ?? etatRev.valeurs?.irl_precedent} className="h-9 w-28" />
              </div>
            )}
            {/* Audit 29/09 : on date la DEMANDE (par défaut aujourd'hui) ; la
                date d'effet s'en déduit, jamais avant la demande. */}
            <div className="space-y-1">
              <Label htmlFor="irl-demande" className="text-sm">Demandée le</Label>
              <InputDateJour id="irl-demande" name="date_demande" className="h-9" valeurSoumise={etatRev.valeurs?.date_demande} surChangement={setDateDemandeSaisie} />
            </div>
            {forfaitRevisable && (
              <label className="flex min-h-11 w-full items-start gap-3 rounded-lg border border-border p-3 text-sm">
                <input type="checkbox" name="confirmer_clause_forfait" value="oui" className="mt-0.5 size-4 shrink-0" defaultChecked={etatRev.valeurs?.confirmer_clause_forfait === "oui"} />
                <span>
                  Le bail signé prévoit aussi la révision du forfait de charges.
                  <span className="mt-1 block text-muted-foreground">Si vous cochez cette case, le forfait sera révisé avec le loyer, avec le même indice et à partir du même terme.</span>
                </span>
              </label>
            )}
            <BoutonEnvoi size="sm" variant="outline">
              Réviser le loyer
            </BoutonEnvoi>
            {anneeSautee && (
              <div>
                <p className="text-sm">Si la dernière révision date de plus d’un an, indiquez l’indice du même trimestre de l’année précédente.</p>
                <details className="text-sm">
                  <summary className="min-h-11 cursor-pointer py-3 font-semibold">En savoir plus</summary>
                  <p className="w-full text-sm text-warning-soft-foreground" data-revision-annee-sautee>
                  Aucune révision n’est enregistrée pour l’année de bail précédente, ou l’indice de référence de ce
                  bail est plus ancien. Une révision qui n’a pas été faite n’est pas rattrapée : le loyer se révise sur un an, avec l’indice du même trimestre de
                  l’année précédente{Number.isFinite(anneeIndiceRetenue) ? ` (${anneeIndiceRetenue - 1})` : ""}, à saisir ci-dessus.
                  {Number.isFinite(anneeIndiceRetenue) ? ` Le calcul devient : loyer actuel × IRL ${anneeIndiceRetenue} / IRL ${anneeIndiceRetenue - 1}.` : ""}
                </p>
                </details>
              </div>
            )}
            {/* Troisième reprise du lot D2 : l'indice attendu pour la date de révision, dit avant la saisie. La base
                n'accepte que lui quand le bail porte son indice d'origine (`attendu.exact`). Rien n'est dit quand le
                loyer porte déjà cet indice (révision de cette date déjà enregistrée). */}
            {attendu?.exact && (anneeReference === null || attendu.annee > anneeReference) && (
              <p className="w-full text-sm text-muted-foreground" data-indice-attendu>
                Pour la révision prévue le {formaterDate(attendu.echeance)}, l’indice attendu est celui du{" "}
                <span className="font-medium text-foreground">T{attendu.trimestre} {attendu.annee}</span> : le trimestre de
                l’indice du bail, une année de plus par année de bail écoulée. Un indice d’une autre année est refusé.
              </p>
            )}
            {etatRev.erreur && <p className="w-full text-sm text-destructive">{etatRev.erreur}</p>}
            {etatRev.succes && <p className="w-full text-sm text-success-soft-foreground">{etatRev.succes}</p>}
          </form>
          <div>
            <p className="text-sm">Le calcul compare les deux indices du même trimestre. Vérifiez les conditions d’application avant d’enregistrer la révision.</p>
            <details className="text-sm">
              <summary className="min-h-11 cursor-pointer py-3 font-semibold">En savoir plus</summary>
              <p className="text-sm text-muted-foreground">
              Nouveau loyer = loyer actuel × IRL nouveau / IRL de référence. L’indice de
              référence est celui de la dernière révision, à défaut celui figé au bail à sa
              signature {/* RM-3.8.2, RM-3.8.7 */} ; il ne se saisit pas ici. Le nouvel indice est
              celui du même trimestre{trimestreReference ? ` (T${trimestreReference})` : ""}. Si la révision d’une
              année n’a pas été faite, elle n’est pas rattrapée : le calcul se fait sur un an, avec l’indice du
              même trimestre de l’année précédente, qui vous est alors demandé. Le
              loyer révisé ne s’applique jamais à des jours antérieurs à la demande : il s’applique au
              premier terme dont la période commence après la date de la demande et après le jour où vous
              l’enregistrez ici ; un terme déjà appelé n’est pas modifié. La révision d’une année se demande au plus tard un an après sa date
              de révision ; passé ce délai, elle est refusée (selon la fiche officielle Service-Public
              consultée le 24/11/2026). Une seule
              révision par année de bail ; le dépôt et les provisions ne changent pas. {MARQUE.nom} refuse la révision si le
              dernier DPE classe le logement F ou G : la loi l’interdit {CONDITION_GEL_DPE}. {limiteGerimmoBailAncien("de la révision")}
            </p>
            </details>
          </div>
          {datesDuJour && (
            <p className="text-sm text-muted-foreground" data-revision-dates>
              {demandeApercu > aujourdhui ? (
                <>Une demande datée du {formaterDate(demandeApercu)} n’a pas encore eu lieu : elle serait refusée.</>
              ) : limiteDuJour && aujourdhui > limiteDuJour ? (
                <>
                  La révision prévue le {formaterDate(datesDuJour.echeance)} pouvait être demandée jusqu&apos;au{" "}
                  <span className="font-medium text-foreground" data-revision-limite>{formaterDate(limiteDuJour)}</span> : ce délai
                  est passé, elle serait refusée.
                </>
              ) : (
                <>
                  {demandeApercu === aujourdhui ? "Demandée aujourd’hui" : `Demandée le ${formaterDate(demandeApercu)} et enregistrée aujourd’hui`},
                  la révision prévue le {formaterDate(datesDuJour.echeance)} s’appliquerait à partir du{" "}
                  <span className="font-medium text-foreground">terme {deElide(moisDuTerme(premierTermeApercu))}</span>.
                  {limiteDuJour && (
                    <>
                      {" "}Date limite pour la demander :{" "}
                      <span className="font-medium text-foreground" data-revision-limite>{formaterDate(limiteDuJour)}</span>.
                    </>
                  )}
                </>
              )}
            </p>
          )}
        </div>
      )}

      {/* Impayés & relances */}
      <div id="relances" className="scroll-mt-24 space-y-2 border-t border-border pt-4">
        <p className="text-sm font-medium">
          Relances{impaye && <span className="ml-2 text-sm text-destructive">impayé en cours</span>}
        </p>
        {/* Lot T3 (R24-A1) : bail avec caution et terme échu impayé — la date à ne pas dépasser pour informer la caution
            (article 2303 du code civil), et ce que Gerimmo ne fait pas. Affichage seul : aucun envoi, aucun calcul d'argent. */}
        {recouvrementOuvert && rappelCaution && (
          <div role="note" data-information-caution className="space-y-1 rounded-lg border border-[var(--or-filet)] bg-[var(--or-clair)] p-3 text-sm">
            <p className="font-medium">
              {rappelCaution.depassee
                ? `Ce bail a une caution : le loyer exigible le ${formaterDate(rappelCaution.echeance)} est impayé depuis plus d’un mois. Si elle n’a pas été informée, informez-la sans attendre.`
                : `Ce bail a une caution : par prudence, informez-la du loyer impayé exigible le ${formaterDate(rappelCaution.echeance)} au plus tard le ${formaterDate(rappelCaution.limite)} (un mois après l’échéance).`}
            </p>
            <p className="text-xs text-muted-foreground">{TEXTE_ARTICLE_2303} {LIMITES_INFORMATION_CAUTION}</p>
          </div>
        )}
        {relances.length > 0 && (
          <ul className="divide-y divide-border">
            {relances.map((r) => (
              <li key={r.id} className="flex items-center gap-2 py-1.5 text-sm">
                <span className="w-32 shrink-0">{NIVEAU_RELANCE[r.niveau] ?? r.niveau}</span>
                <span className="min-w-0 flex-1 text-xs text-muted-foreground">
                  envoyée {formaterDate(r.date_envoi)}
                  {r.origine === "automatique" && " · automatique (e-mail)"}
                  {r.date_premiere_presentation && ` · 1re prés. ${formaterDate(r.date_premiere_presentation)}`}
                  {r.numero_recommande && ` · R${r.numero_recommande}`}
                </span>
                <BoutonRetirerRelance orgId={orgId} bailId={bailId} relanceId={r.id} />
              </li>
            ))}
          </ul>
        )}
        {/* Phase 3, lot 44 (reprise, C65) : sous plan d'apurement, le formulaire proposait toujours d'enregistrer une relance ou
            une mise en demeure, que le serveur refusait ensuite à chaque fois — même envoyée avant le plan. Il reste, pour
            consigner un envoi ANTÉRIEUR à l'activation (seul moyen de saisir le numéro et la date de première présentation
            d'une mise en demeure), et dit ce que le serveur accepte. */}
        {recouvrementOuvert && planApurement && (
          <p className="text-sm text-muted-foreground" data-relances-sous-plan>
            {relancesSuspenduesDepuis(planApurement.depuis)}
          </p>
        )}
        {/* En erreur, la saisie est reposée via etatRel.valeurs (recette 22/08) */}
        {recouvrementOuvert && <form data-saisie-confirmee action={formRel} className="flex flex-wrap items-end gap-2">
          <select name="niveau" aria-label="Niveau de relance" defaultValue={etatRel.valeurs?.niveau ?? "relance_1"} className="h-9 rounded-md border border-input bg-transparent px-2 text-sm">
            <option value="relance_1">Relance 1</option>
            <option value="relance_2">Relance 2</option>
            <option value="mise_en_demeure">Mise en demeure (recommandé)</option>
          </select>
          <div className="space-y-1">
            <Label htmlFor="rel-date" className="text-sm">Envoyée le</Label>
            <InputDateJour id="rel-date" className="h-9" name="date_envoi" valeurSoumise={etatRel.valeurs?.date_envoi} />
          </div>
          <div className="space-y-1">
            <Label htmlFor="rel-pres" className="text-sm">1re présentation (si recommandé)</Label>
            {/* La date de présentation se relève sur le suivi postal : elle
                reste vide tant que la présentation n'est pas confirmée. */}
            <Input id="rel-pres" type="date" className="h-9" name="date_premiere_presentation" defaultValue={etatRel.valeurs?.date_premiere_presentation} />
          </div>
          {/* En étroit, le champ prend sa ligne et le bouton passe dessous :
              comprimé à côté, son placeholder se coupait (« N° recommanc »,
              24/09). */}
          <div className="w-full space-y-1 sm:w-auto">
            <Label htmlFor={idNumeroRecommande} className="text-sm">Numéro de suivi</Label>
            <Input id={idNumeroRecommande} name="numero_recommande" placeholder="N° recommandé" defaultValue={etatRel.valeurs?.numero_recommande} className="h-9 w-full sm:w-32" />
          </div>
          <BoutonEnvoi size="sm" variant="outline">
            {planApurement ? "Enregistrer une relance antérieure au plan" : "Enregistrer la relance"}
          </BoutonEnvoi>
          {etatRel.erreur && <p className="w-full text-sm text-destructive">{etatRel.erreur}</p>}
          {etatRel.succes && <p className="w-full text-sm text-success-soft-foreground" role="status">{etatRel.succes}</p>}
        </form>}
        <p className="text-sm text-muted-foreground">
          La mise en demeure part en lettre recommandée avec accusé de réception, hors de la plateforme ; saisissez la date de première présentation
          (le délai court de là).
        </p>
      </div>

      {/* Régularisation des charges — impossible au forfait (RM-3.9.8) */}
      <div className="space-y-2 border-t border-border pt-4">
        <p className="text-sm font-medium">Régularisation annuelle des charges</p>
        {/* Date de bascule (20/11/2026) : la régularisation compare aux provisions appelées ICI. Les exercices
            commencés avant le premier mois suivi sont refusés par la base ; on le dit avant la saisie. */}
        {!chargesForfait && loyersSuivisDepuis && premierExerciceRegularisable !== null && (
          <div>
            <p className="text-sm">Vérifiez à partir de quel exercice vous pouvez régulariser les charges dans cet espace.</p>
            <details className="text-sm">
              <summary className="min-h-11 cursor-pointer py-3 font-semibold">En savoir plus</summary>
              <p className="text-sm text-muted-foreground" data-regularisation-apres-bascule>
              Les loyers de ce bail sont suivis ici depuis {loyersSuivisDepuis} : le premier exercice de charges régularisable dans {MARQUE.nom} est {premierExerciceRegularisable}.
              Les exercices commencés avant se régularisent en dehors de {MARQUE.nom}, qui ne connaît pas les provisions versées jusque-là.
            </p>
            </details>
          </div>
        )}
        {/* Audit palier 1 du 22/11/2026, P1-10 (relevé C14) : l'écran citait « loi 89-462, art. 23-1 », référence
            relevée comme fausse et que je n'ai pas pu vérifier à la source. Aucun numéro d'article n'est affiché tant
            que le texte n'a pas été relu (JURISTE.md) ; la règle, elle, vient du cahier (RM-3.9.8). */}
        {chargesForfait && (
          <div>
            <p className="text-sm">Les charges au forfait suivent les règles de révision prévues au bail.</p>
            <details className="text-sm">
              <summary className="min-h-11 cursor-pointer py-3 font-semibold">En savoir plus</summary>
              <p className="text-sm text-muted-foreground" data-charges-forfait>
              {/* Audit Codex du 02/12/2026 (LA-02) : « le forfait est définitif » effaçait la révision annuelle (loi du
                  6 juillet 1989, art. 25-10 et 8-1 V, lus sur Légifrance le 03/12/2026 ; contrat type, note 10). */}
              Charges au forfait : aucune régularisation sur les dépenses réelles (ni complément ni remboursement). Le
              montant peut être révisé chaque année, aux mêmes conditions que le loyer, si le bail le prévoit.
            </p>
            </details>
          </div>
        )}
        {regularisations.length > 0 && (
          <ul className="text-xs text-muted-foreground">
            {regularisations.map((r) => (
              <li key={r.id}>
                {r.annee} : provisions {eur(r.provisions)} vs réel {eur(r.charges_reelles)} ={" "}
                <span className={r.ecart >= 0 ? "text-success-soft-foreground" : "text-destructive"}>
                  {r.ecart >= 0 ? `trop-perçu ${eur(r.ecart)}` : `complément ${eur(-r.ecart)}`}
                </span>
                {r.quote_part_colocation != null &&
                  ` · part de la chambre : ${Math.round(Number(r.quote_part_colocation) * 1000) / 10} % du logement`}
                {r.etalement_12_mois?.length
                  ? ` · étalé sur 12 mois (${eur(Number(r.etalement_12_mois[0].montant))}/mois à partir de ${formaterDate(r.etalement_12_mois[0].echeance)})`
                  : r.tardive && r.ecart < 0
                    ? " · régularisation tardive : le locataire peut demander un paiement en 12 mensualités (art. 23)"
                    : ""}
              </li>
            ))}
          </ul>
        )}
        {!chargesForfait && (
          <RegularisationFournitures orgId={orgId} bailId={bailId} annee={exerciceReg} aujourdhui={aujourdhui ?? aujourdhuiParis()} base={base} onAnneeChange={setAnneeReg} />
        )}
        {!chargesForfait && (
        <form data-saisie-confirmee action={formReg} className="flex flex-wrap items-end gap-2">
          {/* En erreur, la saisie est reposée via etatReg.valeurs (recette 22/08) */}
          <div className="space-y-1">
            <Label htmlFor="reg-annee" className="text-sm">Année</Label>
            <Input id="reg-annee" name="annee" type="number" required value={anneeReg} onChange={(e) => setAnneeReg(e.target.value)} className="h-9 w-24" />
          </div>
          <div className="space-y-1">
            {copropriete ? (
              <>
                {/* Copropriété : la base lit la part récupérable sur les appels
                    du syndic (RM-3.9.2) — la saisie serait ignorée. */}
                <p className="text-sm">Charges réelles</p>
                <input type="hidden" name="charges_reelles" value="0" />
                <p className="flex h-9 items-center text-xs text-muted-foreground">
                  lues sur les appels de charges du syndic
                </p>
              </>
            ) : (
              <>
                <Label htmlFor="reg-reel" className="text-sm">
                  Charges réelles de l’exercice, logement entier (€)
                </Label>
                <Input id="reg-reel" name="charges_reelles" type="text" inputMode="decimal" required defaultValue={etatReg.valeurs?.charges_reelles} className="h-9 w-32" />
              </>
            )}
          </div>
          <div className="space-y-1">
            <Label htmlFor="reg-just" className="text-sm">Justificatif</Label>
            <ChampFichier depotDirect id="reg-just" name="justificatif" accept=".pdf,.jpg,.jpeg,.png" required />
          </div>
          {/* Audit gestion du 29/09 — art. 23 loi 89-462 : une régularisation
              faite après le 31/12 de l'année suivant l'exercice se paie par
              douzièmes si le locataire le demande. La base refuse l'option
              hors de ce cas. */}
          <label className="flex items-center gap-2 text-sm">
            <input type="checkbox" name="etaler" className="size-4" defaultChecked={etatReg.valeurs?.etaler === "on"} />
            Régularisation tardive : le locataire demande l’étalement sur 12 mois
          </label>
          {/* D38 (CHF-02, option A) : exercice non terminé = avertissement fort + confirmation explicite. Le serveur refuse sans elle. */}
          {exerciceEnCours && (
            <div role="alert" className="w-full space-y-2 rounded-lg border border-[var(--or-filet)] bg-[var(--or-clair)] p-3 text-sm">
              <p className="font-medium">{avertissementExerciceNonTermine(exerciceReg, decompteSortie)}</p>
              <label className="flex items-start gap-2">
                <input
                  type="checkbox"
                  name="confirmer_exercice_en_cours"
                  value="oui"
                  required
                  className="mt-0.5 size-4"
                  defaultChecked={etatReg.valeurs?.confirmer_exercice_en_cours === "oui"}
                />
                <span>{LIBELLE_CONFIRMATION_EXERCICE_NON_TERMINE}</span>
              </label>
            </div>
          )}
          {/* Lot T3 (R16-A1) : exercice clos depuis plus de trois ans = avertissement + confirmation explicite ; la base ne
              refuse plus (elle disait « prescrit » en comptant depuis la fin de l'exercice). Le serveur refuse sans la case. */}
          {exerciceAncien && (
            <div role="alert" data-exercice-ancien className="w-full space-y-2 rounded-lg border border-[var(--or-filet)] bg-[var(--or-clair)] p-3 text-sm">
              <p className="font-medium">{avertissementExerciceAncien(exerciceReg)}</p>
              <label className="flex items-start gap-2">
                <input
                  type="checkbox"
                  name="confirmer_exercice_ancien"
                  value="oui"
                  required
                  className="mt-0.5 size-4"
                  defaultChecked={etatReg.valeurs?.confirmer_exercice_ancien === "oui"}
                />
                <span>{LIBELLE_CONFIRMATION_EXERCICE_ANCIEN}</span>
              </label>
            </div>
          )}
          <BoutonEnvoi size="sm" variant="outline">
            Régulariser
          </BoutonEnvoi>
          {etatReg.erreur && <p className="w-full text-sm text-destructive">{etatReg.erreur}</p>}
          {etatReg.succes && <p className="w-full text-sm text-success-soft-foreground">{etatReg.succes}</p>}
        </form>
        )}
        {!chargesForfait && (
          <div>
            <p className="text-sm">Saisissez les charges de l’année entière et joignez le justificatif.</p>
            <details className="text-sm">
              <summary className="min-h-11 cursor-pointer py-3 font-semibold">En savoir plus</summary>
              <p className="text-sm text-muted-foreground">
              Saisissez les charges de l’année entière : la quote-part du locataire est
              ensuite calculée au prorata de ses jours d’occupation (ne saisissez pas une
              part déjà proratisée). Provisions calculées depuis les appels de l’année ;
              justificatif obligatoire, joint au décompte du locataire. Contrat individuel de
              colocation : seule la part de la chambre (sa surface sur celle des chambres) est
              imputée. Un complément se prescrit par trois ans à compter du jour où le bailleur a connu
              les dépenses (art. 7-1) : pour un exercice de plus de trois ans, {MARQUE.nom} avertit et demande
              une confirmation.
              {aideSoldeNonAppele(decompteSortie)}
            </p>
            </details>
          </div>
        )}
      </div>

      {/* Outils de rattrapage (24/09) : utiles pour resynchroniser un bail
          dont l'historique a dérivé, jamais au quotidien — l'encaissement
          émet lui-même reçus et quittances. Repliés en pied de carte. */}
      {echeancier.length > 0 && (
        <details className="information-depliable border-t border-border pt-2">
          <summary className="justify-start gap-1.5 text-sm">
            Outils de rattrapage
            <span aria-hidden className="information-chevron">⌄</span>
          </summary>
          <div className="mt-1 space-y-2">
            <p className="text-sm text-muted-foreground">
              À n’utiliser que si l’échéancier ou les documents ne
              reflètent plus les encaissements du bail.
            </p>
            <div className="flex flex-wrap gap-2">
              <BoutonEcheancier orgId={orgId} bailId={bailId} />
              <BoutonQuittances orgId={orgId} bailId={bailId} />
            </div>
          </div>
        </details>
      )}
    </div>
  );
}


function BoutonEcheancier({ orgId, bailId }: { orgId: string; bailId: string }) {
  const [etat, action] = useActionState<EtatLoyers, FormData>(
    async () => genererAppels(orgId, bailId),
    {}
  );
  return (
    <form data-saisie-confirmee action={action} className="flex flex-wrap items-center gap-2">
      <BoutonEnvoi size="sm" variant="outline">
        {"Générer l’échéancier"}
      </BoutonEnvoi>
      {etat.erreur && <span className="text-sm text-destructive">{etat.erreur}</span>}
      {etat.succes && <span className="text-sm text-success-soft-foreground">{etat.succes}</span>}
    </form>
  );
}

// Rattrapage manuel : l'encaissement émet normalement les documents tout seul,
// ce bouton ne sert qu'à resynchroniser un bail dont l'historique a dérivé.
function BoutonQuittances({ orgId, bailId }: { orgId: string; bailId: string }) {
  const [etat, action] = useActionState<EtatLoyers, FormData>(
    async () => emettreQuittances(orgId, bailId),
    {}
  );
  return (
    <form data-saisie-confirmee action={action} className="flex flex-wrap items-center gap-2">
      <BoutonEnvoi size="sm" variant="outline">
        Régénérer les reçus/quittances
      </BoutonEnvoi>
      {etat.erreur && <span className="text-sm text-destructive">{etat.erreur}</span>}
      {etat.succes && <span className="text-sm text-success-soft-foreground">{etat.succes}</span>}
    </form>
  );
}
