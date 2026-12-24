import { verifierCourrielsAcceptes } from "@/lib/rapprochement-courriels";
import { traiterFileFactures } from "@/lib/automatisation-factures";
import { ArretSupervision, verifierAvantEffet } from "@/lib/controle-effets";
// Tâche planifiée : rappeler le rendez-vous à ceux qui doivent s'y trouver
// (RM-10.5 — veille systématique, J-7 si posé assez tôt).
//
// Elle tourne TÔT : un rappel « demain » reçu à 20 h ne sert plus à grand-chose
// pour un rendez-vous de 8 h le lendemain. D'où 6 h UTC, avant les deux autres
// tâches du matin.
//
// PAS DE RÉGLAGE D'AGENCE ICI, contrairement aux quittances et aux avis
// d'échéance. La raison n'est pas l'oubli : ces deux-là écrivent AU NOM de
// l'agence sur des sujets d'argent, et engagent sa parole. Un rappel de
// rendez-vous ne fait que répéter ce que les deux parties ont déjà convenu
// ensemble, sur cette plateforme. Le refuser à une agence reviendrait à laisser
// ses locataires et ses artisans se manquer.
//
// TROIS VERROUS, parce que la route porte la clé de service : secret de tâche
// comparé à temps constant, clé de service qui ne sort pas d'ici, et deux
// fonctions accordées au seul `service_role`.
//
// On envoie, PUIS on trace — un rappel tracé mais jamais reçu ne serait plus
// jamais repris, alors qu'un double rappel n'est que redondant. Il est aussi
// borné côté service d'e-mail : chaque envoi porte une clé d'idempotence stable
// (par intervention, échéance, destinataire et début du rendez-vous, lib/cles-
// idempotence-courriels.ts) ; le service, revoyant la même clé, rend la réponse
// du premier envoi au lieu d'en émettre un second (décision D47). Il la retient
// 24 h seulement (hypothèse, voir lib/email.ts) et cette tâche ne passe qu'une
// fois par jour : la reprise du lendemain n'est pas garantie. L'appel a aussi
// un délai maximal (15 s) : les deux vont ENSEMBLE, un délai seul ferait
// reprendre à la passe suivante un rappel déjà accepté. Les rappels de gestes
// (ci-dessous) portent la leur, avec un texte identique d'un matin à l'autre.
//
// DEPUIS LE 25/09, LA MÊME RONDE RAPPELLE AUSSI LES GESTES QUI N'ONT PAS ÉTÉ
// FAITS : créneau non choisi (locataire, J+3), mission non acceptée (artisan,
// J+2), pièce demandée sans dépôt (locataire, J+7), devis non chiffré
// (artisan, J+3). Une seule relance par objet, tracée dans `tech_log` — voir
// `envoyerRappelsGestes`. Mêmes verrous, même journal, même clé de service.

import { cleRappelRendezVous } from "@/lib/cles-idempotence-courriels";
import { envoyerEmail } from "@/lib/email";
import { suspensionPilote } from "@/lib/perimetre-pilote";
import { envoyerRappelsGestes, type BilanRappelsGestes } from "@/lib/notifications";
import { corpsRappel, sujetRappel } from "@/lib/rappel-email";
import { envoyerRelancesReportsRdv } from "@/lib/relances-reports-rdv";
import { envoyerRelancesInvitations, type BilanRelancesInvitations } from "@/lib/relances-invitations";
import { envoyerAlertesConservation, type BilanAlertesConservation } from "@/lib/alertes-conservation";
import { clientDeService } from "@/lib/supabase/service";
import { envoiAutomatiqueOuvert } from "@/lib/envois-suspendus";
import { consignerTache } from "@/lib/tache";
import { timingSafeEqual } from "node:crypto";
import type { SupabaseClient } from "@supabase/supabase-js";

// DEPUIS LE 15/10 (décision X16, fiche REP-05), LA MÊME RONDE RELANCE AUSSI LES INVITATIONS DE LOCATAIRE restées sans
// réponse, à J+3 puis à J+10 (lib/relances-invitations.ts). Elles passent APRÈS les rendez-vous, qui ne doivent pas
// attendre, avec le même contrôle d'arrêt d'urgence (clé « rappels » ou arrêt global). Un incident des relances
// d'invitation ne prive pas les rendez-vous de leur passe : il est compté dans le bilan, sans texte.
async function relancerInvitations(supabase: SupabaseClient, echeanceMs: number): Promise<BilanRelancesInvitations> {
  try {
    return await envoyerRelancesInvitations(supabase, { echeanceMs, avantEffet: () => verifierAvantEffet(supabase, "rappels") });
  } catch (e) {
    if (e instanceof ArretSupervision) throw e;
    console.error("[cron rappels] relances d'invitation :", e instanceof Error ? e.name : "incident");
    return { envoyees: 0, echecs: 1, incertaines: 0, limitees: 0, ignorees: 0, non_notees: 0, restantes: 0, lecture_impossible: true };
  }
}

// DEPUIS LE 24/10 (plan de conformité, lot 1E), LA MÊME RONDE ENVOIE AUSSI LES COURRIELS DES ALERTES DE CONSERVATION
// (J-30 : pièces d'un bail ; J-15 : pièces d'une personne sans bail), posées la nuit par la purge
// (lib/alertes-conservation.ts). Même contrôle d'arrêt ; un incident ne prive pas le reste de la passe.
async function alerterConservation(supabase: SupabaseClient, echeanceMs: number): Promise<BilanAlertesConservation> {
  try {
    return await envoyerAlertesConservation(supabase, { echeanceMs, avantEffet: () => verifierAvantEffet(supabase, "rappels") });
  } catch (e) {
    if (e instanceof ArretSupervision) throw e;
    console.error("[cron rappels] alertes de conservation :", e instanceof Error ? e.name : "incident");
    return { envoyees: 0, echecs: 1, incertaines: 0, sans_destinataire: 0, ignorees: 0, restantes: 0, lecture_impossible: true };
  }
}

type Ligne = {
  intervention_id: string;
  organization_id: string;
  echeance: "veille" | "j7";
  destinataire: "locataire" | "artisan";
  adresse: string;
  prenom: string | null;
  emetteur: string;
  artisan: string;
  lot: string;
  adresse_bien: string;
  debut_prevu: string;
  fin_prevue: string | null;
  incident_numero: string;
  categorie: string;
};

/** Les demandes de report expirées par cette passe ; -1 si la base a refusé (consigné, jamais bloquant). */
async function expirerDemandesRdv(supabase: NonNullable<ReturnType<typeof clientDeService>>): Promise<number> {
  try {
    const r = await supabase.rpc("expirer_demandes_rdv");
    if (r?.error) {
      console.error("[cron rappels] expiration des demandes de report :", r.error.message);
      return -1;
    }
    return typeof r?.data === "number" ? r.data : 0;
  } catch (e) {
    if (e instanceof ArretSupervision) throw e;
    console.error("[cron rappels] expiration des demandes de report :", e instanceof Error ? e.message : e);
    return -1;
  }
}

/** Demandes visibles dans l'espace locataire ; aucun courriel supplémentaire n'est envoyé par cette collecte. */
async function planifierReleves(supabase: SupabaseClient): Promise<{ creees: number; annulees: number; erreur?: string }> {
  await verifierAvantEffet(supabase, "rappels");
  try {
    const resultat = await supabase.rpc("planifier_releves_consommation");
    if (resultat?.error || !resultat?.data) return { creees: 0, annulees: 0, erreur: "Collecte des relevés à reprendre" };
    return { creees: Number(resultat.data.creees) || 0, annulees: Number(resultat.data.annulees) || 0 };
  } catch (e) {
    if (e instanceof ArretSupervision) throw e;
    return { creees: 0, annulees: 0, erreur: "Collecte des relevés à reprendre" };
  }
}

/** Comparaison à temps constant, sans fuir la longueur du secret. */
function memeSecret(fourni: string, attendu: string): boolean {
  const a = Buffer.from(fourni);
  const b = Buffer.from(attendu);
  if (a.length !== b.length) return false;
  return timingSafeEqual(a, b);
}

export async function traiterRappels(request: Request) {
  // La route est limitée à 180 s : conserver vingt secondes pour les traces et la réponse.
  const echeanceMs = Date.now() + 160_000;
  const attendu = process.env.CRON_SECRET;
  if (!attendu) {
    return Response.json(
      { erreur: "CRON_SECRET absente : la tâche de rappel est désactivée." },
      { status: 503 }
    );
  }
  const entete = request.headers.get("authorization") ?? "";
  if (!memeSecret(entete, `Bearer ${attendu}`)) {
    return Response.json({ erreur: "Non autorisé." }, { status: 401 });
  }

  const supabase = clientDeService();
  if (!supabase) {
    return Response.json(
      { erreur: "SUPABASE_SERVICE_ROLE_KEY absente : la tâche de rappel ne peut pas lire." },
      { status: 503 }
    );
  }
  // 25/09 : la remise des dossiers sur leur prochaine étape a sa propre
  // tâche planifiée (/api/cron/orchestrateur, 05:45) : plus rejouée ici.
  // Pas de contrôle d'adresse de site ici : le rappel se suffit à lui-même, il
  // ne porte pas de lien. Le locataire n'a rien à ouvrir — il a un rendez-vous.

  // Décision D22 : une demande de report du locataire restée sans réponse de l'artisan au-delà de son échéance
  // (48 h, ou la veille du rendez-vous) expire ; le rendez-vous confirmé est maintenu et le gérant reçoit une alerte.
  // Fait AVANT de lire les rendez-vous à rappeler. Une écriture de la tâche : l'arrêt d'urgence l'interdit comme un
  // envoi. Son échec ne prive personne de son rappel : il est compté (-1) et consigné.
  await verifierAvantEffet(supabase, "rappels");
  const rappelsCharges = await supabase.rpc("synchroniser_rappels_echeanciers_charges", { p_org: null });
  if (!rappelsCharges || rappelsCharges.error) {
    await consignerTache(supabase, "rappels", { erreur: "rappels de charges indisponibles" });
    // Un échec des charges ne bloque pas les rappels de rendez-vous et invitations.
  }
  const releves_compteurs = await planifierReleves(supabase);
  await verifierCourrielsAcceptes(supabase).catch(() => consignerTache(supabase,"rappels",{erreur:"Rapprochement des e-mails indisponible"}));
  await traiterFileFactures(supabase,()=>verifierAvantEffet(supabase,"rappels")).catch(async e=>{
    if(e instanceof ArretSupervision)throw e;
    await consignerTache(supabase,"factures",{erreur:"Traitement automatique à reprendre"});
  });
  const demandesExpirees = await expirerDemandesRdv(supabase);
  const reports = await envoyerRelancesReportsRdv(supabase, { echeanceMs }).catch(e => {
    if (e instanceof ArretSupervision) throw e;
    return { envoyees:0, echecs:1, incertaines:0, ignorees:0, non_notees:0, suspendus:0 };
  });

  const { data, error } = await supabase.rpc("rendez_vous_a_rappeler", { p_limite: 200 });
  if (error) {
    console.error("[cron rappels] lecture impossible:", error.message);
    await consignerTache(supabase, "rappels", { erreur: "lecture impossible" });
    return Response.json({ erreur: "Lecture impossible." }, { status: 500 });
  }
  const lignes = (data ?? []) as Ligne[];
  // Les rappels de gestes partent même sans rendez-vous à rappeler. Leur
  // échec ne prive pas les rendez-vous de leur rappel : bilan vide et compté.
  const gestes = await envoyerRappelsGestes(supabase, undefined, () => verifierAvantEffet(supabase, "rappels"), { echeanceMs }).catch((e): BilanRappelsGestes => {
    if (e instanceof ArretSupervision) throw e;
    console.error("[cron rappels] rappels de gestes :", e instanceof Error ? e.message : e);
    return { envoyes: 0, echecs: -1, sans_adresse: 0, non_consignes: 0, par_type: { creneau_non_choisi: 0, mission_non_acceptee: 0, piece_demandee: 0, devis_non_chiffre: 0, releve_attendu: 0 } };
  });
  if (lignes.length === 0) {
    // Une passe sans rien à faire se consigne aussi : c'est le battement de
    // cœur que la ronde du matin attend à cette heure-là.
    const invitations = await relancerInvitations(supabase, echeanceMs);
    const alertes_conservation = await alerterConservation(supabase, echeanceMs);
    const bilan = { releves_compteurs, rappels_charges_echec: Boolean(!rappelsCharges || rappelsCharges.error), rappeles: 0, echecs: 0, suspendus: 0, gestes, demandes_rdv_expirees: demandesExpirees, reports_rdv_relances: reports, invitations, alertes_conservation };
    await consignerTache(supabase, "rappels", bilan);
    return Response.json(bilan);
  }

  const { rappeles, echecs, suspendus } = await expedierRappels(supabase, lignes, echeanceMs);
  const invitations = await relancerInvitations(supabase, echeanceMs);
  const alertes_conservation = await alerterConservation(supabase, echeanceMs);
  const bilan = { releves_compteurs, rappels_charges_echec: Boolean(!rappelsCharges || rappelsCharges.error), rappeles, echecs: echecs.length, suspendus, gestes, demandes_rdv_expirees: demandesExpirees, reports_rdv_relances: reports, invitations, alertes_conservation };
  await consignerTache(supabase, "rappels", bilan);
  return Response.json(bilan);
}

// Même circuit pour les anciennes interventions et les créneaux du domaine 09.
// L’échéance est relue par le service durable avant d’appeler le fournisseur.
export async function expedierRappels(supabase: SupabaseClient, lignes: Ligne[], echeanceMs: number) {
  // Audit palier 1 (P1-08) : l'interrupteur du superviseur, lu une fois par passe. Fermé (le défaut) : aucun contexte
  // n'est joint, le rappel reste suspendu par la liste fermée, exactement comme avant. Ouvert : le contexte désigne le
  // rendez-vous, l'échéance et le destinataire, et la base refait la preuve avant l'envoi (migration 20261122200000).
  const rappelsOuverts = await envoiAutomatiqueOuvert(supabase, "rappel_rendez_vous");
  let rappeles = 0;
  const echecs: string[] = [];
  // Audit du 10/12 (CON-02) : interrupteur fermé, chaque rappel est retenu par la liste du pilote, à dessein. Compté
  // à part (`suspendus`), il ne fait plus passer la mission « en échec » chaque matin. Seule la réponse exacte de la
  // suspension compte ainsi, et seulement interrupteur fermé : journal indisponible, état incertain ou vraie erreur
  // restent des échecs (lib/perimetre-pilote.ts, `suspensionPilote`).
  let suspendus = 0;
  for (const l of lignes) {
    if (Date.now() >= echeanceMs) break;
    const rappel = {
      echeance: l.echeance,
      destinataire: l.destinataire,
      prenom: l.prenom,
      emetteur: l.emetteur,
      artisan: l.artisan,
      lot: l.lot,
      adresseBien: l.adresse_bien,
      debutPrevu: l.debut_prevu,
      finPrevue: l.fin_prevue,
      incidentNumero: l.incident_numero,
      categorie: l.categorie,
    };
    await verifierAvantEffet(supabase, "rappels");
    if (Date.now() >= echeanceMs) break;
    let delaiDepasse = false;
    const envoi = await envoyerEmail({ circuit:"lib/missions-planifiees/rappels",
      get delaiMaxMs() { return Math.max(1, Math.floor(Math.min(15_000, echeanceMs - Date.now()))); },
      avantEnvoi: async () => {
        await verifierAvantEffet(supabase, "rappels");
        if (Date.now() >= echeanceMs) {
          delaiDepasse = true;
          throw new Error("Le temps disponible pour les rappels est écoulé.");
        }
      },
      organisation: { db: supabase, id: l.organization_id },
      to: l.adresse,
      ...(rappelsOuverts ? { contexteMetier: { type: "rappel_rendez_vous" as const, id: l.intervention_id, echeance: l.echeance, role: l.destinataire } } : {}),
      cleIdempotence: cleRappelRendezVous({
        interventionId: l.intervention_id,
        echeance: l.echeance,
        destinataire: l.destinataire,
        debutPrevu: l.debut_prevu,
      }),
      subject: sujetRappel(rappel),
      html: corpsRappel(rappel),
    });
    if (delaiDepasse) break;
    if (!rappelsOuverts && suspensionPilote(envoi)) {
      suspendus += 1;
      continue;
    }
    if (envoi.erreur) {
      echecs.push(envoi.erreur);
      continue;
    }
    const { error: erreurTrace, data: trace } = await supabase.rpc("marquer_rappel_envoye", {
      p_intervention: l.intervention_id,
      p_echeance: l.echeance,
      p_destinataire: l.destinataire,
      p_adresse: l.adresse,
    });
    if (erreurTrace || trace === false) {
      echecs.push("La confirmation du rappel doit être vérifiée.");
      // Parti mais non tracé : la prochaine passe le renverra, le même jour au
      // pire. On le dit au journal plutôt que de le taire.
      console.error("[cron rappels] confirmation à vérifier");
    }
    rappeles += 1;
  }

  if (echecs.length > 0) {
    console.error("[cron rappels] nombre d’échecs", echecs.length);
  }
  return { rappeles, echecs, suspendus };
}
