import "server-only";
import { appliquerFait } from "@/domaines/03-mise-en-location/vacance";
import { actualiserFiche } from "@/domaines/03-mise-en-location/fiche";
import { preparerAnnonce, type SourceAnnonce } from "@/domaines/03-mise-en-location/annonce";
import { simulerCanaux, type Suivi } from "@/domaines/03-mise-en-location/canaux";
import { simulerFermeture } from "@/domaines/03-mise-en-location/fermeture";
import { simulerVisite, type DemandeVisite, type Visiteur } from "@/domaines/03-mise-en-location/visite";
import type { AgendaVisites } from "@/domaines/03-mise-en-location/disponibilites";
import { orienterDepot, voirDepot, type DemandeDepot, type ModeDepot } from "@/domaines/03-mise-en-location/dossier";
import { confirmerChoix, voirChoix, voirJustificatifs, type Confirmation,
  type LectureChoix, type ReferenceChoix } from "@/domaines/03-mise-en-location/choix";

// Uniquement le jeu de recette. Pas de compte, de pièce, d’adresse ni de
// référence de la base. Les mêmes gestes rejouent les mêmes faits fictifs.
const id = (n: number) => "00000000-0000-4000-8000-" + String(n).padStart(12,"0");
const lot = { organisationId:id(1), lotId:id(2) };
const commun = { version:1, organization_id:lot.organisationId } as const;
const vacance = { ...commun, type:"lot.vacant", id:id(3), donnees:{ lot_id:lot.lotId } } as const;
const cycle = { ...lot, evenementVacanceId:vacance.id, revision:2 };
const cible = { ...cycle, offreId:id(4), usage:"essai" } as const;
const visiteur = { ...cible, candidatId:id(5), acteur:"candidat" } as const;
const jour = "2026-12-01", dateBail = "2026-12-15";
const maintenant = new Date(jour + "T09:00:00Z");
const offre = { ...cible, etat:"ouverte", revisionOffre:2 } as const;
export const origineFictive = "https://visites.example.invalid";

export function annonceFictive() {
  const offres = appliquerFait(lot,appliquerFait(lot,[],vacance),vacance);
  if (offres.length !== 1 || offres[0].etat !== "brouillon") throw new Error("Vérifiez la vacance.");
  const ancienne = { ...cycle, revision:1, dateSource:"2026-11-12", commune:"Paris",
    arrondissement:15, meuble:false, pieces:2, surfaceHabitableM2:null };
  const initiale = actualiserFiche(offres[0],null,ancienne);
  const correction = actualiserFiche(offres[0],initiale,{ ...ancienne, revision:2, surfaceHabitableM2:"40" });
  const fiche = actualiserFiche(offres[0],correction,ancienne);
  const source: SourceAnnonce = {
    fiche, dateBail,
    diagnostic:{ ...cycle, territoire:"metropole", rapport:"verifie", classe:"D", climat:"B",
      realiseLe:"2026-06-01", valableJusquAu:"2036-05-31" },
    conditions:{ ...cycle, dateBail, classe:"D", baseCentimes:76000, complementCentimes:0, complementQualifie:null,
      relocation:"sans_plafond", gel:"non_applicable", reference:{ majoreCentimesM2:2000,
        debut:"2026-07-01", fin:"2027-06-30", verifiee:true, sourceOfficielle:"Exemple fictif" } },
    mentions:{ ...cycle, chargesCentimes:6000, reglement:"provisions", depotCentimes:76000,
      etatDesLieuxCentimesTTC:8500, depensesMinCentimes:91000, depensesMaxCentimes:123000,
      anneesPrix:[2021,2022,2023], risques:true },
  };
  const apercu = preparerAnnonce(source,jour);
  if (!apercu.annonce) throw new Error("Annonce fictive à vérifier.");
  const canaux = [6,7,8].map(n => ({ organisationId:lot.organisationId, destinationId:id(n),
    active:true, contratActif:n !== 8, sansDepenseNouvelle:true, deduplication:true, mentionsCompatibles:true }));
  const lecture = { source, aujourdHui:jour, etat:offre.etat, supportCompatible:true,
    visite:{ ...cycle, active:true, codePublic:"essai-location" }, photos:[], canaux, version:1 };
  return { apercu, lecture, total:apercu.annonce.totalCentimes };
}

// Le partenaire a bien publié avant de perdre sa première réponse.
export async function publierExemple(reprendre: boolean) {
  const { apercu, lecture } = annonceFictive();
  const publications = new Set<string>();
  const envoyer = (precedents: Suivi[]) => simulerCanaux({ ...cycle, version:1 },
    origineFictive,async () => lecture,precedents,async intention => {
      const nouvelle = !publications.has(intention.cle);
      publications.add(intention.cle);
      if (nouvelle && intention.destinationId === id(7)) throw new Error("Réponse perdue.");
      return intention.destinationId;
    });
  const avant = (await envoyer([])).canaux;
  const canaux = reprendre ? (await envoyer(avant.filter((c): c is Suivi => "cle" in c))).canaux : avant;
  return { apercu, etats:canaux.map(c => c.etat), publications:publications.size };
}

export function planningExemple(gestes: readonly DemandeVisite[]) {
  // Deux places connues et une autre visite, ultérieure, à annuler au choix.
  let agenda: AgendaVisites = { ...cible, version:1, fuseau:"Europe/Paris",
    plages:[2,3,8].map(n => ({ id:id(10+n), etat:n === 8 ? "reservee" : "libre",
      debut:"2026-12-0" + n + "T09:00:00.000Z", fin:"2026-12-0" + n + "T09:30:00.000Z" })) };
  let personne: Visiteur = { ...visiteur, reservation:null, contactConnu:true, accueil:"hall" };
  if (!Array.isArray(gestes) || gestes.length > 32) throw new Error("Recommencez la visite fictive.");
  for (const demande of gestes) {
    const essai = simulerVisite(offre,agenda,personne,demande,maintenant);
    if (!essai.retour.succes) throw new Error("Visite fictive à actualiser.");
    agenda = essai.agenda;
    personne = essai.visiteur;
  }
  return { offre, agenda, personne, maintenant };
}

export function apresVisite(gestes: DemandeVisite[]) {
  const { agenda, personne } = planningExemple(gestes);
  if (!personne.reservation) throw new Error("Réservez une visite.");
  const depot = { ...visiteur, version:1, offreOuverte:true, autorise:true, visiteEffectuee:true,
    piecesProposees:["I-A","I-C-1","I-D-1"], partage:null };
  return {
    agenda,
    ouvrir: () => voirDepot(visiteur,async () => depot),
    preparer: (demande: DemandeDepot) => orienterDepot(visiteur,demande,async () => depot,async () => {}),
    depot,
  };
}

export type EnvoiFictif = { visites: DemandeVisite[]; mode: ModeDepot; transmis:true; echu:boolean };

export async function comparaisonExemple(envoi: EnvoiFictif) {
  const { preparer, depot, agenda } = apresVisite(envoi.visites);
  if (envoi.transmis !== true || typeof envoi.echu !== "boolean"
      || !await preparer({ mode:envoi.mode, version:1 })) throw new Error("Dossier fictif indisponible.");
  const source: LectureChoix = { ...cible, proprietaireAutorise:true, logement:"Deux pièces · Paris 15e",
    revisionOffre:offre.revisionOffre, ouverte:true, totalChargesComprisesCentimes:annonceFictive().total,
    candidatures:(envoi.echu ? [2] : [1,2]).map(numero => ({
      ...cible, numero, etat:"active", revision:1, candidatureId:id(20+numero), partageId:id(30+numero),
      candidatId:numero === 1 ? visiteur.candidatId : id(9), necessaires:["A","B","C","D"], satisfaites:["A","C","D"],
      ressourcesJustifiees:[{ id:id(40+numero), mensuelCentimes:246000 }],
    })) };
  const relire = async () => source;
  const consulter = (reference: ReferenceChoix) => voirJustificatifs(cible,reference,relire,async candidatId => {
    const ligne = source.candidatures.find(c => c.candidatId === candidatId);
    return ligne?.partageId ? { ...depot, candidatId, partage:{ id:ligne.partageId,
      mode:ligne.numero === 1 ? envoi.mode : "classique" as const, etat:"actif" as const, accord:true } } : null;
  },async () => {});
  async function retenir(demande: Confirmation) {
    let numero: number | undefined;
    await confirmerChoix(cible,demande,relire,async confirmation => {
      numero = source.candidatures.find(c => c.candidatureId === confirmation.candidatureId)?.numero;
    });
    if (!numero) return null;
    return suivre(numero,"choix");
  }
  // Reconstituer la projection fictive sans redemander une confirmation.
  // Ni la reprise du retrait ni le bail ne passent par confirmerChoix.
  function suivre(numero: number, phase: "choix" | "reprise" | "bail") {
    const dossier = source.candidatures.find(c => c.numero === numero);
    if (!dossier || !["choix","reprise","bail"].includes(phase)) return null;
    const choix = { ...offre, candidatureId:dossier.candidatureId, auteurId:id(50), selectionId:id(51),
      confirmeLe:"2026-12-04T10:00:00.000Z" };
    const suivi = simulerFermeture(offre,choix,agenda,annonceFictive().lecture.canaux.map(c => ({
      ...cible, destinationId:c.destinationId, version:1, ...(c.contratActif
        ? { canal:"partenaire" as const, etat:"confirmee" as const }
        : { canal:"manuel" as const, site:"Petites annonces", etat:"export" as const }),
    })));
    // Le dernier retrait perd sa réponse. Le partenaire mémorise son
    // effet et renvoie le même résultat à la reprise.
    const retraits = new Set<string>();
    const accepter = (cle: string) => {
      const reprise = retraits.has(cle);
      retraits.add(cle);
      return reprise || suivi.retraitsPartenaires[1]?.cle !== cle;
    };
    const enEchec = suivi.retraitsPartenaires.filter(r => !accepter(r.cle));
    const aConfirmer = enEchec.filter(r => phase === "choix" || !accepter(r.cle)).length;
    const bail = { ...commun, type:"bail.signe", id:id(52), donnees:{ lot_id:lot.lotId, bail_id:id(53) } } as const;
    const precedent = { ...lot, evenementVacanceId:id(54), etat:"cloturee" } as const;
    const ancien = { ...bail, id:id(55), donnees:{ ...bail.donnees, bail_id:id(56) } };
    const attente = appliquerFait(lot,[precedent,suivi.offre],ancien,{ ...precedent, bailId:id(56) });
    const fin = phase === "bail" && !aConfirmer
      ? appliquerFait(lot,attente,bail,{ ...cycle, bailId:id(53) }) : attente;
    return { numero, annulations:suivi.annulations.length, retraits:retraits.size, aConfirmer,
      enAttente:attente[1].etat === "retenue", cloture:fin[1].etat === "cloturee" };
  }
  return { vue:voirChoix(cible,source), consulter, retenir, suivre };
}
