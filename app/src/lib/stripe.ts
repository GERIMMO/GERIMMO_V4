import {paiementsInterdits, MESSAGE_PAIEMENT_PILOTE, exigerOperationsPayantesAutorisees} from "./verrou-pilote";
import { ArretSupervision } from "./controle-effets";
// L'adaptateur Stripe — et rien d'autre que l'adaptateur.
//
// CE QUE CE FICHIER NE DÉCIDE PAS. Ni la quantité à facturer (elle vient de
// `abonnement_quantite_cible`, dans la base qui tient le parc), ni ce qu'un
// statut de paiement fait au compte (c'est `abonnement_appliquer`, écrit en
// clair dans la migration). Ce fichier PARLE à Stripe : il traduit nos gestes
// en appels, et les refus de Stripe en phrases qu'un gérant peut lire.
//
// TOUT EST FACULTATIF, ET RIEN NE MARCHE À MOITIÉ. Tant que les clés et le tarif du public concerné
// ne sont pas posés, `configurationStripe()` rend le motif exact et
// AUCUN appel n'est tenté. C'est délibéré : un encaissement qui « fonctionne
// presque » facture mal, et facturer mal coûte plus cher que ne pas facturer.
// Le jour où les clés arrivent, rien d'autre n'est à écrire.
//
// LE PRIX VIT CHEZ STRIPE, LE NOMBRE VIT CHEZ NOUS. `STRIPE_PRIX_BIEN` désigne
// un tarif récurrent mensuel « par unité » (5,99 €, décision humain du 05/09) ;
// on ne lui envoie qu'une quantité. Écrire 5,99 des deux côtés, c'est se
// garantir qu'un jour l'un des deux changera seul.

import Stripe from "stripe";
import { REGIME_TVA } from "@/lib/editeur";
import { adresseDuSite } from "@/lib/site";
import type { RegimeTva } from "@/lib/tarifs";
import { MARQUE } from "./marque";

export type Echec = { ok: false; erreur: string };
export type Reussite<T> = { ok: true } & T;

/** Les deux publics du produit, et leur barème. */
export type PublicTarif = "agence" | "proprietaire_direct";

export type ConfigStripe = {
  cle: string;
  secretWebhook: string;
  /** Un tarif par public : ils n'ont ni la même unité ni le même barème. */
  prix: Partial<Record<PublicTarif, string>>;
};

export type Manque = { pret: false; motif: string };
export type Prete = { pret: true; config: ConfigStripe };

/** La variable d'environnement qui porte le tarif de ce public. */
export function variablePrix(pour: PublicTarif): string {
  return pour === "agence" ? "STRIPE_PRIX_LOT_AGENCE" : "STRIPE_PRIX_BIEN";
}

/**
 * Les réglages, ou la raison précise de leur absence.
 *
 * Le motif est écrit pour être AFFICHÉ (au super admin) et JOURNALISÉ : « la
 * facturation n'est pas configurée » n'aide personne à la configurer.
 *
 * LES TARIFS NE SONT PAS EXIGÉS ICI, et c'est délibéré. La clé et la signature
 * commandent TOUT — sans elles rien ne fonctionne, pour personne. Les tarifs,
 * eux, sont propres à un public : celui du propriétaire direct peut exister
 * quand celui de l'agence n'a pas encore été créé chez Stripe. Refuser
 * l'ensemble ferait attendre un public à cause de l'autre. Le tarif manquant se
 * signale au moment où quelqu'un veut souscrire, en nommant SA variable.
 */
export function configurationStripe(): Prete | Manque {
  if(paiementsInterdits())return {pret:false,motif:MESSAGE_PAIEMENT_PILOTE};
  const cle = process.env.STRIPE_SECRET_KEY?.trim();
  const secretWebhook = process.env.STRIPE_WEBHOOK_SECRET?.trim();
  const manquantes = [
    !cle && "STRIPE_SECRET_KEY",
    !secretWebhook && "STRIPE_WEBHOOK_SECRET",
  ].filter(Boolean) as string[];
  if (manquantes.length > 0) {
    return {
      pret: false,
      motif: `Paiement en ligne non configuré : ${manquantes.join(", ")} ${
        manquantes.length > 1 ? "sont absentes" : "est absente"
      } de l'environnement.`,
    };
  }
  return {
    pret: true,
    config: {
      cle: cle!,
      secretWebhook: secretWebhook!,
      prix: {
        proprietaire_direct: process.env.STRIPE_PRIX_BIEN?.trim() || undefined,
        agence: process.env.STRIPE_PRIX_LOT_AGENCE?.trim() || undefined,
      },
    },
  };
}

/**
 * Ce que l'adresse PUBLIQUE de réception des événements (api/stripe/webhook) répond quand elle ne peut pas les recevoir
 * (TEC-3, 19/11/2026). Le motif de `configurationStripe()` nomme les variables d'environnement absentes : il est écrit
 * pour le super admin et le journal du serveur, jamais pour un appelant anonyme.
 */
export const MESSAGE_RECEPTION_STRIPE_INDISPONIBLE = "Réception des événements momentanément indisponible.";

/** Le tarif de ce public, ou la variable qu'il faut poser. */
export function prixPour(
  config: ConfigStripe,
  pour: PublicTarif
): { ok: true; prix: string } | Echec {
  const prix = config.prix[pour];
  if (prix) return { ok: true, prix };
  return {
    ok: false,
    erreur: `Le tarif ${
      pour === "agence" ? "agence" : "propriétaire"
    } n'est pas encore configuré (${variablePrix(pour)}). Écrivez-nous : nous l'ouvrons et prolongeons votre accès en attendant.`,
  };
}

let cache: { cle: string; client: Stripe } | null = null;

/**
 * Délai d'un essai d'appel à Stripe (le SDK attend 80 s par défaut). Seconde relecture adverse du 23/10 : avec deux
 * nouvelles tentatives, un seul appel pouvait durer environ 240 s, plus que le bail du verrou des gestes de facturation
 * (lib/verrou-facturation.ts), qui suppose un appel borné. 30 s laissent large une réponse ordinaire de Stripe (quelques
 * secondes, paiement compris) ; un essai coupé est rejoué par le SDK sous la même clé d'idempotence.
 */
export const DELAI_APPEL_STRIPE_MS = 30_000;
/** Nouvelles tentatives du SDK après une coupure ou une erreur passagère (pause de 5 s au plus entre deux essais). */
export const NOUVELLES_TENTATIVES_STRIPE = 2;

export function clientStripe(config: ConfigStripe): Stripe {
  exigerOperationsPayantesAutorisees();
  if (process.env.GERIMMO_MODE === "simulation" && /^(?:sk|rk)_live_/.test(config.cle)) throw new Error("Clé Stripe réelle interdite en simulation.");
  // Un client par clé, gardé entre les requêtes : la construction ouvre un
  // agent HTTP, et en refaire un à chaque appel gaspille une poignée de main
  // TLS par paiement.
  if (cache?.cle === config.cle) return cache.client;
  const client = new Stripe(config.cle, { maxNetworkRetries: NOUVELLES_TENTATIVES_STRIPE, timeout: DELAI_APPEL_STRIPE_MS });
  cache = { cle: config.cle, client };
  return client;
}

const ECRITURE_HORS_DELAI =
  "Notre prestataire de paiement a répondu trop lentement et l'opération a été interrompue avant d'être transmise.";

/**
 * Une écriture chez Stripe refusée AVANT d'être envoyée : le geste de facturation qui la demandait a dépassé le délai
 * d'écriture de son verrou (lib/verrou-facturation.ts). Elle n'a rien fait chez Stripe — c'est un refus net.
 */
export class EcritureStripeHorsDelai extends Error {
  readonly type = "EcritureStripeHorsDelai";
  constructor() {
    super(ECRITURE_HORS_DELAI);
    this.name = "EcritureStripeHorsDelai";
  }
}

/**
 * Traduire un refus de Stripe.
 *
 * Le message brut est en anglais, technique, et parle de ressources (« No such
 * price »). Celui qui le lit est un gérant qui vient de cliquer « S'abonner ».
 * Les cas non reconnus gardent le message d'origine AU JOURNAL : inventer une
 * phrase rassurante sur une erreur qu'on ne comprend pas, c'est empêcher de la
 * comprendre. Le client, lui, ne lit jamais ce message d'origine en anglais :
 * `messageStripePourClient` lui donne une phrase neutre et la référence de
 * Stripe (relecture adverse du 23/10).
 */
/** Les refus de carte les plus courants, dits en français (codes `decline_code` puis `code` de Stripe). */
const MOTIFS_CARTE: Record<string, string> = {
  insufficient_funds: "Votre carte a été refusée : provision insuffisante.",
  expired_card: "Votre carte a expiré.",
  incorrect_cvc: "Le code de sécurité de votre carte est incorrect.",
  invalid_cvc: "Le code de sécurité de votre carte est incorrect.",
  incorrect_number: "Le numéro de votre carte est incorrect.",
  invalid_number: "Le numéro de votre carte est incorrect.",
  invalid_expiry_month: "La date d'expiration de votre carte est invalide.",
  invalid_expiry_year: "La date d'expiration de votre carte est invalide.",
  processing_error: "Une erreur est survenue chez votre banque pendant le paiement. Réessayez dans un instant.",
  lost_card: "Votre carte a été refusée par votre banque.",
  stolen_card: "Votre carte a été refusée par votre banque.",
  card_declined: "Votre carte a été refusée par votre banque.",
};

/**
 * L'authentification forte (3-D Secure) demandée par la banque. Le seul paiement fait côté serveur est la hausse
 * (`subscriptions.update`, `error_if_incomplete`) : aucun écran de validation n'est présenté au client, et la mise à
 * jour est annulée d'un bloc. « Réessayez » échouerait donc à l'identique (relecture adverse du 23/10).
 */
const AUTHENTIFICATION_EXIGEE =
  "Votre banque demande d'authentifier ce paiement, ce que ce changement en ligne ne permet pas : un nouvel essai échouerait de la même façon. Vérifiez votre carte depuis « Carte et factures », ou écrivez-nous pour appliquer le changement.";

const reference = (code: string | undefined | null): string => (code ? ` (référence : ${code})` : "");

/**
 * La traduction d'un refus de Stripe, ou `null` si ce refus n'est pas reconnu.
 * Le SDK range TOUT statut 402 parmi les `StripeCardError` (node_modules/stripe/cjs/Error.js), qu'il s'agisse d'un
 * refus de carte ou d'une action demandée au porteur : seul un refus (`card_declined`, ou un `decline_code`) est dit
 * « refusée par votre banque » (relecture adverse du 23/10).
 */
function traduireErreurStripe(e: Error): string | null {
  if (e instanceof EcritureStripeHorsDelai) return e.message;
  const brut = e.message;
  const type = (e as Stripe.errors.StripeError).type;
  if (type === "StripeConnectionError" || type === "StripeAPIError") {
    return "Le service de paiement est momentanément injoignable. Rien n'a été prélevé — réessayez dans un instant.";
  }
  if (type === "StripeAuthenticationError") {
    return "La clé Stripe est refusée. Vérifiez STRIPE_SECRET_KEY (une clé de test ne fonctionne pas en production, et inversement).";
  }
  if (type === "StripeRateLimitError") {
    return "Trop de demandes au service de paiement en même temps. Réessayez dans un instant.";
  }
  // 23/10 : un refus de carte arrivait tel que Stripe l'écrit, en anglais (« Your card was declined. »), au milieu
  // d'une phrase française. Les motifs courants sont dits en français.
  if (type === "StripeCardError") {
    const err = e as Stripe.errors.StripeCardError;
    const code = err.code ?? "";
    const refus = err.decline_code ?? "";
    if (refus === "authentication_required" || code === "authentication_required" || code.endsWith("requires_action")) {
      return AUTHENTIFICATION_EXIGEE;
    }
    const connu = MOTIFS_CARTE[refus] ?? MOTIFS_CARTE[code];
    if (connu) return connu;
    if (code === "card_declined" || refus) return "Votre carte a été refusée par votre banque.";
    return `Le paiement n'a pas abouti chez notre prestataire de paiement${reference(code)}.`;
  }
  if (/no such price/i.test(brut)) {
    return "Le tarif configuré n'existe pas chez Stripe. Vérifiez STRIPE_PRIX_BIEN ou STRIPE_PRIX_LOT_AGENCE — un tarif de test n'existe pas dans le mode réel.";
  }
  if (/no such customer/i.test(brut)) {
    return `Le client Stripe enregistré pour cette organisation n'existe plus chez Stripe. Contactez ${MARQUE.nom} : la souscription doit être recréée.`;
  }
  if (/similar object exists in (test|live) mode/i.test(brut)) {
    return "Les clés Stripe et les données ne sont pas dans le même mode (test / réel). Vérifiez que les clés et les tarifs viennent du même environnement Stripe.";
  }
  return null;
}

/** Le refus de Stripe, traduit s'il est reconnu, sinon tel quel : pour les JOURNAUX et l'administrateur. */
export function lireErreurStripe(e: unknown): string {
  if (!(e instanceof Error)) return "Le service de paiement n'a pas répondu.";
  return traduireErreurStripe(e) ?? e.message;
}

/**
 * Le refus de Stripe tel que le CLIENT le lit : traduit s'il est reconnu, sinon une phrase française neutre avec le
 * code de Stripe en référence — jamais le motif d'origine, en anglais (relecture adverse du 23/10 : « You cannot
 * release a subscription schedule… » arrivait tel quel à l'écran). Le motif d'origine reste au journal
 * (`lireErreurStripe`).
 */
export function messageStripePourClient(e: unknown): string {
  if (!(e instanceof Error)) return "Le service de paiement n'a pas répondu.";
  const traduit = traduireErreurStripe(e);
  if (traduit) return traduit;
  const err = e as Partial<Stripe.errors.StripeError>;
  if (typeof err.type === "string" && err.type.startsWith("Stripe")) {
    return `Notre prestataire de paiement a refusé l'opération${reference(err.code)}.`;
  }
  return "Le service de paiement n'a pas répondu comme prévu.";
}

/** La fin de la période en cours, où qu'elle se trouve selon la version d'API. */
export function finDePeriode(s: Stripe.Subscription): string | null {
  const surLigne = s.items?.data?.[0]?.current_period_end;
  const surAbonnement = (s as unknown as { current_period_end?: number }).current_period_end;
  const secondes = surLigne ?? surAbonnement;
  return typeof secondes === "number" ? new Date(secondes * 1000).toISOString() : null;
}

/**
 * Une fin est-elle programmée pour cette souscription ? Résiliation à l'échéance (`cancel_at_period_end`) ou date d'arrêt
 * (`cancel_at`, posée par la fermeture d'un compte à quatorze jours ou au tableau de bord). Finitions du 24/10
 * (relecture transverse, I1) : la base n'en voyait que la première ; avis de reconduction, courrier du premier
 * prélèvement, non-reconduction et « Mon abonnement » croyaient alors l'abonnement reconduit.
 */
export function finProgrammee(s: Stripe.Subscription): boolean {
  const brute = s as unknown as { cancel_at_period_end?: boolean | null; cancel_at?: number | null };
  return brute.cancel_at_period_end === true || typeof brute.cancel_at === "number";
}

/**
 * La métadonnée que la non-reconduction faute d'accord (lib/non-reconduction-conditions.ts) pose avec la résiliation à
 * l'échéance (finitions du 24/10, relecture transverse 3, M1) : le webhook n'envoie pas d'accusé d'une résiliation que
 * le client n'a pas notifiée. Retirée (valeur vide) par tout geste du client sur sa résiliation.
 */
export const MARQUE_NON_RECONDUCTION_STRIPE = "gerimmo_non_reconduction";

/** La quantité réellement facturée chez Stripe pour cette souscription. */
export function quantiteFacturee(s: Stripe.Subscription): number {
  return s.items?.data?.[0]?.quantity ?? 0;
}

/**
 * La mention de facture exigée par le régime (franchise en base). Écart R29-A1 du 24/11/2026 : le libellé est celui de
 * l'article 293 E du CGI tel que le donne le recueil fourni par le dirigeant (« TVA non applicable, article 293 B du
 * CGI »), « article » en toutes lettres ; l'ancien pied écrivait « art. ». Un client Stripe qui porte l'ancien pied
 * reçoit le nouveau à sa prochaine opération (`appliquerPiedDeFacture`).
 */
export function piedDeFacturePour(regime: RegimeTva): string | undefined {
  return regime.nature === "franchise" ? "TVA non applicable, article 293 B du CGI." : undefined;
}

/**
 * Poser — ou RETIRER — la mention de TVA sur les factures du client.
 *
 * Audit 29/09, point 6 : la mention n'était posée que sur le chemin de la
 * nouvelle grille, et jamais retirée. Un éditeur qui sort de la franchise
 * aurait continué d'imprimer « TVA non applicable » sur des factures qui en
 * portent. Régime inconnu (`null`) : on ne touche à rien — une mention ne
 * s'invente pas plus qu'un taux. `actuel` (le pied déjà posé, s'il est connu)
 * évite un appel inutile.
 */
export async function appliquerPiedDeFacture(
  stripe: Stripe,
  customer: string,
  regime: RegimeTva | null = REGIME_TVA,
  actuel?: string | null
): Promise<void> {
  if (!regime) return;
  const voulu = piedDeFacturePour(regime) ?? "";
  if (actuel !== undefined && (actuel ?? "") === voulu) return;
  await stripe.customers.update(customer, { invoice_settings: { footer: voulu } });
}

/**
 * Retrouver ou créer le client Stripe d'une organisation.
 *
 * `idempotencyKey` sur l'organisation ET l'identifiant déjà connu : deux clics
 * sur « S'abonner » ne créent pas deux clients. Sans elle, le second clic
 * fabrique un doublon qui portera sa propre facture et son propre moyen de
 * paiement. L'identifiant connu en fait partie (audit 29/09, point 12) : après
 * la suppression d'un client chez Stripe, la même clé rendait pendant 24 h la
 * réponse mémorisée — le client SUPPRIMÉ.
 *
 * `remplace` dit à l'appelant que l'ancien client n'existe plus : il doit
 * enregistrer le nouveau par le chemin de service (`abonnement_client_remplace`),
 * `abonnement_client_pose` ne remplaçant jamais un client existant.
 */
export async function assurerClientStripe(
  stripe: Stripe,
  params: {
    orgId: string;
    nom: string;
    email: string | null;
    existant: string | null;
    regime?: RegimeTva | null;
  }
): Promise<Reussite<{ customer: string; remplace: boolean }> | Echec> {
  const regime = params.regime === undefined ? REGIME_TVA : params.regime;
  try {
    if (params.existant) {
      let trouve: Stripe.Customer | Stripe.DeletedCustomer | null = null;
      try {
        trouve = await stripe.customers.retrieve(params.existant);
      } catch (e) {
    if (e instanceof ArretSupervision) throw e;
        // « No such customer » : purgé, ou d'un autre mode. Même traitement
        // qu'un client supprimé ; toute autre erreur remonte.
        if ((e as { code?: string }).code !== "resource_missing") throw e;
      }
      if (trouve && !trouve.deleted) {
        await appliquerPiedDeFacture(stripe, trouve.id, regime, trouve.invoice_settings?.footer ?? null);
        return { ok: true, customer: trouve.id, remplace: false };
      }
      // Client supprimé chez Stripe : on en refait un plutôt que d'échouer.
      // Le cas est rare et vient toujours d'un geste manuel côté Stripe.
    }
    const pied = regime ? piedDeFacturePour(regime) : undefined;
    const cree = await stripe.customers.create(
      {
        name: params.nom,
        email: params.email ?? undefined,
        metadata: { organization_id: params.orgId },
        ...(pied ? { invoice_settings: { footer: pied } } : {}),
      },
      { idempotencyKey: `client:${params.orgId}:${params.existant ?? "nouveau"}` }
    );
    return { ok: true, customer: cree.id, remplace: Boolean(params.existant) };
  } catch (e) {
    if (e instanceof ArretSupervision) throw e;
    return { ok: false, erreur: messageStripePourClient(e) };
  }
}

/**
 * Le client Stripe appartient-il bien à CETTE organisation ?
 *
 * Audit sécurité du 29/09 : avant d'enregistrer un identifiant client pour
 * une organisation, le serveur le relit chez Stripe et compare la métadonnée
 * `organization_id` que `assurerClientStripe` pose à la création. Un
 * identifiant qui désigne le client d'une autre organisation — quelle qu'en
 * soit l'origine — est refusé : rattaché, il ferait appliquer à l'une les
 * paiements (et les résiliations) de l'autre.
 */
export async function verifierClientDeLOrganisation(
  stripe: Stripe,
  customer: string,
  orgId: string
): Promise<Reussite<object> | Echec> {
  try {
    const c = await stripe.customers.retrieve(customer);
    if (c.deleted) {
      return { ok: false, erreur: "Ce dossier de paiement a été supprimé chez notre prestataire. Rechargez la page." };
    }
    if (c.metadata?.organization_id !== orgId) {
      return {
        ok: false,
        erreur:
          "Ce dossier de paiement n'appartient pas à votre organisation : rien n'a été enregistré. Écrivez-nous pour le rattacher.",
      };
    }
    return { ok: true };
  } catch (e) {
    if (e instanceof ArretSupervision) throw e;
    return { ok: false, erreur: messageStripePourClient(e) };
  }
}

/** Les statuts d'une souscription qui ne facture plus et ne facturera plus. */
const SOUSCRIPTION_TERMINEE = new Set(["canceled", "incomplete_expired"]);

const ABONNEMENT_DEJA_OUVERT =
  "Un abonnement existe déjà pour ce compte chez notre prestataire de paiement : rechargez la page dans quelques secondes. S'il n'apparaît pas, écrivez-nous — rien ne sera prélevé deux fois.";

/**
 * Avant toute page de paiement : aucune souscription vivante chez Stripe.
 *
 * Audit 29/09, point 1. La base peut ignorer une souscription (webhook en
 * retard, deux onglets, deux clics) ; Stripe, lui, la connaît. Une seconde
 * page de paiement ouverte à côté d'une souscription vivante, c'est deux
 * prélèvements. Les pages de paiement restées ouvertes pour ce client sont
 * expirées : une ancienne page validée plus tard ferait la même chose.
 *
 * `garder` (défaut A01, audit du 23/10/2026) : l'intention de souscription
 * réservée en base pour cette demande. Sa propre page — reconnue à la
 * métadonnée `gerimmo_intention` — n'est PAS expirée : deux onglets qui
 * partagent la même réservation partagent la même page. Toute autre page
 * ouverte (ancienne intention, page d'avant ce correctif) l'est.
 *
 * `vivante` dit à l'appelant que le refus vient d'une souscription déjà née
 * (la réservation peut alors être close comme aboutie).
 */
export async function verifierAucuneSouscriptionVivante(
  stripe: Stripe,
  customer: string,
  garder?: string
): Promise<Reussite<object> | (Echec & { vivante?: true })> {
  try {
    const souscriptions = await stripe.subscriptions.list({ customer, status: "all", limit: 100 });
    const vivante = souscriptions.data.find((s) => !SOUSCRIPTION_TERMINEE.has(s.status));
    if (vivante) return { ok: false, vivante: true, erreur: ABONNEMENT_DEJA_OUVERT };
    const ouvertes = await stripe.checkout.sessions.list({ customer, status: "open", limit: 100 });
    for (const session of ouvertes.data) {
      if (garder && session.metadata?.gerimmo_intention === garder) continue;
      if ((await expirerPageDePaiement(stripe, session.id)) === "complete") {
        // Payée entre la liste et l'expiration : la souscription vient de naître.
        return { ok: false, vivante: true, erreur: ABONNEMENT_DEJA_OUVERT };
      }
    }
    return { ok: true };
  } catch (e) {
    if (e instanceof ArretSupervision) throw e;
    return { ok: false, erreur: messageStripePourClient(e) };
  }
}

/**
 * Expirer une page de paiement et dire où elle en est. Une page déjà expirée
 * (par Stripe, ou par une demande concurrente) n'est pas une erreur ; une page
 * PAYÉE entre-temps rend « complete » — l'appelant ne doit alors rien ouvrir
 * de plus. Une page restée ouverte malgré l'appel fait remonter l'erreur.
 */
export async function expirerPageDePaiement(stripe: Stripe, id: string): Promise<"expired" | "complete"> {
  try {
    const s = await stripe.checkout.sessions.expire(id);
    return s?.status === "complete" ? "complete" : "expired";
  } catch (e) {
    if (e instanceof ArretSupervision) throw e;
    const s = await stripe.checkout.sessions.retrieve(id);
    if (s.status === "open") throw e;
    return s.status === "complete" ? "complete" : "expired";
  }
}

/** Stripe Checkout refuse un `trial_end` à moins de 48 h de la demande. */
export const DELAI_MINIMAL_ESSAI_STRIPE_S = 48 * 3600;

/**
 * La fin d'essai à passer à Stripe — ou rien.
 *
 * SOUSCRIRE PENDANT L'ESSAI NE FAIT PAS PAYER PLUS TÔT (décision du 24/09). La
 * page de paiement enregistre la carte, et le premier prélèvement part à la
 * fin de l'essai que la base connaît, pas avant. C'est une promesse que
 * l'écran fait ; elle se calcule donc ICI, une fois, et l'écran appelle la
 * même fonction pour savoir s'il a le droit de la faire.
 *
 * Deux règles, lisibles dans le résultat :
 * - `essai_fin` est une DATE (« AAAA-MM-JJ », colonne `date`) : l'essai court
 *   jusqu'à ce jour INCLUS — c'est ainsi que la base compte les jours
 *   restants. La fin envoyée est donc minuit (UTC) du lendemain ; débiter au
 *   matin du dernier jour, ce serait raccourcir l'essai d'un jour. Un instant
 *   complet, avec heure, est pris tel quel.
 * - Stripe Checkout refuse un `trial_end` à moins de 48 h. En deçà — ou
 *   l'essai passé — on ne pose rien : la carte est débitée à la validation,
 *   et l'écran le dit tel quel. Mieux vaut un prélèvement immédiat annoncé
 *   qu'une page de paiement qui ne s'ouvre pas.
 *
 * En secondes Unix, l'unité de Stripe. `maintenantMs` n'existe que pour les
 * tests : une règle qui dépend de l'heure se vérifie à heure fixe.
 */
export function finEssaiPourStripe(
  essaiFin: string | null | undefined,
  maintenantMs: number = Date.now()
): number | undefined {
  if (!essaiFin) return undefined;
  const debutMs = new Date(essaiFin).getTime();
  if (Number.isNaN(debutMs)) return undefined;
  const fin = Math.floor(debutMs / 1000) + (essaiFin.length === 10 ? 86_400 : 0);
  const plancher = Math.floor(maintenantMs / 1000) + DELAI_MINIMAL_ESSAI_STRIPE_S;
  return fin > plancher ? fin : undefined;
}

/**
 * La page de paiement hébergée par Stripe.
 *
 * Hébergée, et c'est un choix : le formulaire de carte ne touche jamais nos
 * serveurs. Rien à stocker, rien à sécuriser, rien à mettre en conformité.
 *
 * `essaiFin` (24/09) : la fin d'essai de l'organisation, quand elle est encore
 * en essai. Passée à Stripe en `trial_end`, elle fait naître la souscription
 * en `trialing` — que la base tient déjà pour payée (migrations
 * 20260911300000 et 20260912090000) — et retient le premier prélèvement
 * jusqu'à cette date.
 */
export async function creerSessionPaiement(
  stripe: Stripe,
  params: {
    prix: string;
    customer: string;
    quantite: number;
    orgId: string;
    retourOk: string;
    retourAnnule: string;
    /** Fin de l'essai en cours (« AAAA-MM-JJ » ou instant complet), sinon rien. */
    essaiFin?: string | null;
  }
): Promise<Reussite<{ url: string }> | Echec> {
  if (params.quantite < 1) {
    return {
      ok: false,
      erreur: "Il n'y a rien à payer pour l'instant.",
    };
  }
  // Posée seulement quand Stripe l'acceptera (voir `finEssaiPourStripe`) ;
  // sinon la clé n'apparaît pas du tout dans ce qu'on envoie.
  const trialEnd = finEssaiPourStripe(params.essaiFin);
  const libre = await verifierAucuneSouscriptionVivante(stripe, params.customer);
  if (!libre.ok) return libre;
  try {
    await appliquerPiedDeFacture(stripe, params.customer);
    const session = await stripe.checkout.sessions.create({
      mode: "subscription",
      customer: params.customer,
      line_items: [{ price: params.prix, quantity: params.quantite }],
      success_url: params.retourOk,
      cancel_url: params.retourAnnule,
      // Sans cela, une agence ne peut pas récupérer sa TVA ni justifier la
      // dépense : l'adresse de facturation est obligatoire sur une facture.
      billing_address_collection: "required",
      subscription_data: {
        metadata: { organization_id: params.orgId },
        ...(trialEnd ? { trial_end: trialEnd } : {}),
      },
      client_reference_id: params.orgId,
    });
    if (!session.url) {
      return { ok: false, erreur: "Stripe n'a pas rendu d'adresse de paiement." };
    }
    return { ok: true, url: session.url };
  } catch (e) {
    if (e instanceof ArretSupervision) throw e;
    return { ok: false, erreur: messageStripePourClient(e) };
  }
}

/**
 * Repère de la configuration du portail tenue par Gerimmo (à changer si les règles changent). 24/10/2026 (plan de
 * conformité du 23/10, R04) : la résiliation quitte le portail — une nouvelle marque fait créer une nouvelle
 * configuration au premier passage ; l'ancienne (« portail-2026-09-28 ») n'est plus jamais ouverte par Gerimmo.
 */
export const MARQUE_PORTAIL = "portail-2026-10-24";

/**
 * La configuration du portail client, créée une fois puis retrouvée par sa
 * marque. Règles (décision du 28/09/2026, résiliation retirée le 24/10/2026) :
 * - AUCUNE résiliation dans le portail (plan du 23/10, R04) : un seul chemin, la page « Résilier votre contrat » de
 *   Gerimmo, qui récapitule le contrat et sa date de fin, et qui accuse réception par courriel ;
 * - AUCUN changement de formule, de quantité ou de périodicité dans le
 *   portail : ils passent par Gerimmo, qui montre montant, date d'effet et
 *   prorata avant toute hausse ;
 * - carte, adresse, e-mail et historique des factures modifiables/consultables.
 *
 * Les liens des conditions et de la politique de confidentialité suivent
 * l'adresse PUBLIQUE du site (`adresseDuSite`), pas l'origine de la requête
 * (audit 29/09, point 12) : la configuration est partagée par tous les
 * clients, et une première ouverture depuis une préproduction y inscrivait
 * pour toujours des liens de préproduction. Une configuration existante dont
 * les liens diffèrent est mise à jour.
 *
 * Relecture adverse du 24/10 (point 9) : les configurations Gerimmo d'une marque ANCIENNE (« portail-2026-09-28 »,
 * résiliation ouverte) sont désactivées au passage — une session ouverte ailleurs avec leur identifiant ne doit plus
 * offrir de résiliation. Stripe refuse de désactiver la configuration PAR DÉFAUT (celle des liens « gérer
 * l'abonnement » de ses propres courriels et du lien de connexion sans code) : elle reste un geste humain à vérifier dans
 * le tableau de bord (Paramètres → Portail client : résiliation désactivée).
 */
export async function assurerConfigurationPortail(stripe: Stripe, site: string): Promise<string> {
  const profil = {
    privacy_policy_url: `${site}/confidentialite`,
    terms_of_service_url: `${site}/conditions`,
  };
  let actuelle: string | null = null;
  for await (const c of stripe.billingPortal.configurations.list({ active: true, limit: 100 })) {
    const marque = c.metadata?.gerimmo;
    if (!marque) continue;
    if (marque !== MARQUE_PORTAIL) {
      if (!c.is_default) {
        try {
          await stripe.billingPortal.configurations.update(c.id, { active: false });
        } catch (e) {
          if (e instanceof ArretSupervision) throw e;
          console.error("[stripe][portail] ancienne configuration non désactivée :", c.id, lireErreurStripe(e).slice(0, 200));
        }
      }
      continue;
    }
    if (actuelle) continue;
    if (
      c.business_profile?.privacy_policy_url !== profil.privacy_policy_url ||
      c.business_profile?.terms_of_service_url !== profil.terms_of_service_url
    ) {
      await stripe.billingPortal.configurations.update(c.id, { business_profile: profil });
    }
    actuelle = c.id;
  }
  if (actuelle) return actuelle;
  const cree = await stripe.billingPortal.configurations.create({
    business_profile: profil,
    features: {
      customer_update: { enabled: true, allowed_updates: ["email", "address", "name"] },
      invoice_history: { enabled: true },
      payment_method_update: { enabled: true },
      subscription_cancel: { enabled: false },
      subscription_update: { enabled: false },
    },
    metadata: { gerimmo: MARQUE_PORTAIL },
  });
  return cree.id;
}

/**
 * L'espace de facturation hébergé par Stripe.
 *
 * Il porte la carte, les factures, le changement d'adresse et la résiliation.
 * Les réécrire ici prendrait des semaines pour un résultat moins fiable — et
 * une résiliation qu'on code soi-même est une résiliation qu'on peut rater.
 *
 * Le portail ouvert est TOUJOURS celui que Gerimmo configure lui-même
 * (`assurerConfigurationPortail`), jamais le réglage par défaut du tableau de
 * bord : les règles commerciales ne dépendent pas d'un clic dans Stripe.
 */
export async function ouvrirPortailFacturation(
  stripe: Stripe,
  params: { customer: string; retour: string }
): Promise<Reussite<{ url: string }> | Echec> {
  try {
    // L'adresse publique d'abord ; l'origine du retour ne sert que si aucune
    // adresse n'est configurée (développement local).
    const site = adresseDuSite() ?? new URL(params.retour).origin;
    const configuration = await assurerConfigurationPortail(stripe, site);
    const session = await stripe.billingPortal.sessions.create({
      customer: params.customer,
      return_url: params.retour,
      configuration,
    });
    return { ok: true, url: session.url };
  } catch (e) {
    if (e instanceof ArretSupervision) throw e;
    const erreur = lireErreurStripe(e);
    if (/no configuration provided|default configuration has not been created/i.test(erreur)) {
      return {
        ok: false,
        erreur:
          "L'espace de facturation Stripe n'est pas encore activé. À faire une fois, dans Stripe : Paramètres → Portail client → Activer.",
      };
    }
    return { ok: false, erreur: messageStripePourClient(e) };
  }
}

/**
 * Aligner la quantité facturée sur le parc réel.
 *
 * `proration_behavior: 'create_prorations'` : un bien ajouté le 12 est facturé
 * au prorata des jours restants, pas un mois plein. C'est ce que le client
 * attend, et c'est ce que dit la page — « un bien retiré n'est plus compté le
 * mois suivant ».
 *
 * QUANTITÉ NULLE = RÉSILIATION EN FIN DE PÉRIODE, pas une ligne à zéro. Une
 * agence retombée à un seul bien ne doit plus rien : on ne lui laisse pas une
 * souscription active à 0 € qui réapparaîtra sur son relevé bancaire. Le mois
 * déjà payé court jusqu'à son terme.
 */
export async function synchroniserQuantite(
  stripe: Stripe,
  params: { subscription: string; quantite: number }
): Promise<Reussite<{ quantite: number; resiliee: boolean }> | Echec> {
  try {
    const s = await stripe.subscriptions.retrieve(params.subscription);
    const ligne = s.items.data[0];
    if (!ligne) return { ok: false, erreur: "Souscription Stripe sans ligne de facturation." };

    if (params.quantite < 1) {
      if (s.cancel_at_period_end) return { ok: true, quantite: 0, resiliee: true };
      await stripe.subscriptions.update(params.subscription, { cancel_at_period_end: true });
      return { ok: true, quantite: 0, resiliee: true };
    }

    // Le parc est remonté après une résiliation programmée : on la lève, plutôt
    // que de laisser mourir une souscription que le client vient de rejustifier.
    if (s.cancel_at_period_end) {
      await stripe.subscriptions.update(params.subscription, { cancel_at_period_end: false });
    }
    if (ligne.quantity === params.quantite) {
      return { ok: true, quantite: params.quantite, resiliee: false };
    }
    await stripe.subscriptions.update(params.subscription, {
      items: [{ id: ligne.id, quantity: params.quantite }],
      proration_behavior: "create_prorations",
    });
    return { ok: true, quantite: params.quantite, resiliee: false };
  } catch (e) {
    if (e instanceof ArretSupervision) throw e;
    return { ok: false, erreur: lireErreurStripe(e) };
  }
}

/**
 * Porter un avoir au solde du client — l'avantage du parrainage, côté argent.
 *
 * `createBalanceTransaction` avec un montant NÉGATIF crédite le client :
 * Stripe déduit ce solde des prochaines factures, tout seul, sans toucher à la
 * souscription ni à sa quantité. C'est exactement ce qu'on veut d'« un mois
 * offert » — pas une remise permanente, pas une ligne à zéro, une fois.
 *
 * L'IDEMPOTENCE N'EST PAS DÉCORATIVE ICI. La tâche planifiée peut expirer
 * APRÈS que Stripe a enregistré l'avoir mais AVANT que la base le sache : la
 * ligne resterait « à appliquer » et repasserait le lendemain. Avec la clé
 * d'idempotence — l'identifiant de l'avantage, qui ne bouge pas — Stripe rend
 * la même transaction au lieu d'en créer une seconde. Sans elle, on offrirait
 * deux mois pour un seul filleul, silencieusement.
 */
export async function crediterClientStripe(
  stripe: Stripe,
  params: { customer: string; montantCents: number; avantageId: string; libelle: string }
): Promise<Reussite<{ reference: string }> | Echec> {
  if (!params.customer) return { ok: false, erreur: "Client Stripe inconnu pour cette organisation." };
  if (!Number.isSafeInteger(params.montantCents) || params.montantCents <= 0) {
    return { ok: false, erreur: "Montant d'avoir invalide." };
  }
  try {
    const transaction = await stripe.customers.createBalanceTransaction(
      params.customer,
      {
        amount: -params.montantCents,
        currency: "eur",
        description: params.libelle.slice(0, 350),
      },
      { idempotencyKey: `avantage-parrainage-${params.avantageId}` }
    );
    return { ok: true, reference: transaction.id };
  } catch (e) {
    if (e instanceof ArretSupervision) throw e;
    return { ok: false, erreur: lireErreurStripe(e) };
  }
}
