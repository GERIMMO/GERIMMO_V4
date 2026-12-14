import type { SupabaseClient } from "@supabase/supabase-js";
import { incidentContractuel } from "./contrat-incidents-contexte";
import { empreinteCourriel, type ResultatCourriel } from "./courriels-durables";
import { chiffrerCourriel, dechiffrerCourriel, identiteCourriel, type ChargeCourriel } from "./reprise-courriels";

/**
 * Mission Thira, phase 3 (06/12/2026) : le plafond d'e-mails par espace et par jour (migration 20261207100000).
 *
 * Chaque e-mail envoyé au nom d'un espace (propriétaire ou agence, clic ou tâche automatique) est compté une seule fois,
 * avant toute réservation dans le journal des e-mails. Au-delà du plafond du jour (50 par défaut, réglé par le
 * superviseur), l'e-mail n'est pas envoyé : il est RETENU, contenu chiffré, et repart seul dès que le plafond le permet
 * (le lendemain, ou tout de suite si le superviseur le relève). Le superviseur est alerté au premier dépassement du jour
 * de chaque espace. Rien n'est perdu.
 *
 * Les e-mails de la plateforme elle-même (connexion, mot de passe, alertes au superviseur, courriers de l'abonnement) ne
 * sont jamais comptés ni retenus (`compteAuPlafond`), pour ne jamais bloquer l'accès à un compte ni retarder un courrier
 * de l'abonnement.
 */

export const MESSAGE_PLAFOND =
  "Le nombre d’e-mails prévu par jour pour cet espace est atteint : cet e-mail n’est pas encore parti. Il est gardé et partira automatiquement dès que possible, en général le lendemain. Rien n’est perdu, inutile de le renvoyer.";
export const MESSAGE_PLAFOND_NON_GARDE =
  "Le nombre d’e-mails prévu par jour pour cet espace est atteint : cet e-mail n’est pas parti. Renvoyez-le demain.";
/**
 * Les e-mails que la plateforme elle-même adresse, même quand ils portent l'espace d'un client : liens de connexion et de
 * mot de passe (`acces`, valables quelques minutes), alertes du superviseur, décisions sur un artisan, et tous les
 * courriers de l'abonnement (fin d'essai, inactivité, reconduction, confirmation, accusé de résiliation, impayé,
 * rétractation), dont certains ont un délai légal. Ils ne sont jamais comptés ni retenus : le plafond vise ce qu'un espace
 * envoie, pas ce que la plateforme lui écrit.
 */
const ENVOIS_DE_LA_PLATEFORME = new Set(["acces", "alerte_direction", "decision_artisan", "fin_essai_choisi", "avertissement_inactivite",
  "reconduction", "confirmation_abonnement", "accuse_resiliation"]);
export function compteAuPlafond(charge: Pick<ChargeCourriel, "organisationId" | "contexteMetier">): boolean {
  const type = charge.contexteMetier?.type;
  return !!charge.organisationId && !!type && !ENVOIS_DE_LA_PLATEFORME.has(type) && !incidentContractuel(type);
}
const MESSAGE_PLAFOND_ILLISIBLE =
  "Le nombre d’e-mails envoyés aujourd’hui ne peut pas être vérifié pour le moment. Aucun envoi effectué ; réessayez dans un instant.";

/**
 * Compte l'envoi au plafond du jour de son espace. Rend `null` quand l'e-mail peut partir ; sinon, le résultat à rendre
 * à l'appelant (e-mail retenu, ou refus momentané). `garderContenu` : faux quand l'appelant a demandé que le message ne
 * soit jamais rejoué hors de son action d'origine (`repriseAutonome: false`) ; l'e-mail est alors noté sans son contenu.
 */
export async function appliquerPlafondCourriels(
  db: SupabaseClient,
  charge: ChargeCourriel,
  options: { garderContenu: boolean; alerter: (organisationId: string) => Promise<void> }
): Promise<ResultatCourriel | null> {
  const organisationId = charge.organisationId;
  if (!organisationId || !compteAuPlafond(charge)) return null;
  const { id, contenu } = identiteCourriel(charge);
  const reservation = await db.rpc("reserver_envoi_courriel", { p_id: id, p_org: organisationId });
  if (reservation.error || (reservation.data !== "ok" && reservation.data !== "plafond")) {
    return { erreur: MESSAGE_PLAFOND_ILLISIBLE, recuperable: true };
  }
  if (reservation.data === "ok") return null;
  let chargeChiffree: string | null = null;
  if (options.garderContenu) {
    try {
      chargeChiffree = chiffrerCourriel(id, charge);
    } catch {
      chargeChiffree = null;
    }
  }
  const garde = await db.rpc("garder_courriel_plafond", {
    p_id: id,
    p_org: organisationId,
    p_empreinte: empreinteCourriel(contenu),
    p_charge: chargeChiffree,
  });
  if (garde.error) return { erreur: MESSAGE_PLAFOND_NON_GARDE, recuperable: true, plafond: true };
  if (garde.data === true) {
    // L'alerte ne doit jamais empêcher de garder le message : son échec reste visible dans la console.
    await options.alerter(organisationId).catch(() => undefined);
  }
  return chargeChiffree
    ? { erreur: MESSAGE_PLAFOND, recuperable: true, plafond: true }
    : { erreur: MESSAGE_PLAFOND_NON_GARDE, recuperable: true, plafond: true };
}

type Retenu = { courrier_id: string; organization_id: string; charge_chiffree: string; expire_le: string };

/**
 * Fait repartir les e-mails retenus (tâche planifiée de chaque minute) : dix au plus par passage, du plus ancien, pour
 * les espaces revenus sous leur plafond. `envoyer` repasse par le point d'entrée unique des e-mails : la base revérifie
 * la preuve métier et l'adresse du destinataire, et le plafond est recompté. Un message remis au journal des e-mails y
 * suit son cours habituel (envoi, nouvel essai ou refus) ; un message encore bloqué attend le passage suivant.
 */
export async function reprendreCourrielsPlafond(
  db: SupabaseClient,
  envoyer: (p: ChargeCourriel) => Promise<ResultatCourriel>,
  avantEffet: () => Promise<void>,
  budgetMs = 10_000
): Promise<{ traites: number }> {
  const debut = Date.now();
  let traites = 0;
  const file = await db.rpc("courriels_plafond_a_reprendre");
  if (file.error) throw new Error("E-mails retenus indisponibles");
  const bloques = new Set<string>();
  for (const m of (file.data ?? []) as Retenu[]) {
    if (Date.now() - debut >= budgetMs) break;
    if (bloques.has(m.organization_id)) continue;
    await avantEffet();
    let p: ChargeCourriel;
    try {
      p = dechiffrerCourriel(m.courrier_id, m.charge_chiffree);
    } catch {
      throw new Error("E-mails retenus illisibles : vérifier la clé");
    }
    if (identiteCourriel(p).id !== m.courrier_id || p.organisationId !== m.organization_id) throw new Error("Identité incohérente");
    if (Date.parse(m.expire_le) <= Date.now()) continue;
    const r = await envoyer(p);
    if (r.plafond) {
      bloques.add(m.organization_id);
      await db.rpc("finir_courriel_plafond", { p_id: m.courrier_id, p_etat: "en_attente", p_motif: "Plafond du jour atteint" });
      continue;
    }
    const journal = await db.from("courriels_durables").select("etat").eq("id", m.courrier_id).maybeSingle();
    const transmis = !journal.error && !!journal.data;
    await db.rpc("finir_courriel_plafond", {
      p_id: m.courrier_id,
      p_etat: transmis ? "transmis" : "en_attente",
      p_motif: r.erreur ?? null,
    });
    traites++;
  }
  return { traites };
}
