"use server";

import { createHash } from "node:crypto";
import type { SupabaseClient } from "@supabase/supabase-js";
import { revalidatePath } from "next/cache";
import { sansJargon } from "@/lib/erreurs";
import { verifierGerant } from "@/lib/ged-acces";
import { lotsDuPortefeuille, PortefeuilleIndisponible } from "@/lib/portefeuille";
import { eur } from "@/lib/ged";
import { emettreRecusQuittances, libelleEmission } from "@/lib/quittances";
import { compteRenduEncaissement, type EtatAppel } from "@/lib/imputation";
import { envoyerQuittance, type EtatLoyers } from "./loyers";
import { lireToutEnReponse } from "@/lib/lecture-complete";
import { preparerQuittancePourEnvoi } from "@/lib/preparer-envoi-quittance";
import { sujetQuittance } from "@/lib/quittance-email";
import { estReprisAuDecompte } from "@/lib/loyers-parc-mois";

// Vue « Quittancement du mois » (maquette v3) : les gestes en un clic depuis
// la comptabilité — encaisser le reste d'un appel, émettre la quittance d'un
// mois soldé, envoyer d'un coup toutes les quittances non parties.

// Encaisse d'un clic ce qui reste dû sur un appel : montant = le reste,
// date = aujourd'hui, mode virement (le cas neuf fois sur dix) — corrigeable
// ensuite sur la fiche du bail (« Retirer » puis saisie détaillée).
export type EtatEncaissementReste = EtatLoyers & { commandeTerminee?: boolean };
export async function encaisserReste(
  orgId: string, bailId: string, appelId: string,
  demande: { commande: string; reste: number; detteAnterieure: number }
): Promise<EtatEncaissementReste> {
  const { supabase, user } = await verifierGerant(orgId, { geste: "encaissement_reste", cible: bailId });
  if (!user) return { erreur: "Accès refusé." };
  if (!demande?.commande) return { erreur: "Rechargez les loyers avant d’enregistrer ce règlement." };
  const { data, error } = await supabase.rpc("encaisser_reste_atomique", {
    p_org: orgId, p_bail: bailId, p_appel: appelId, p_commande: demande.commande,
    p_reste_attendu: demande.reste, p_dette_anterieure_attendue: demande.detteAnterieure,
  });
  if (error) return { erreur: sansJargon(error.message) };
  const resultat = data as {
    statut: string; montant: number; rejoue: boolean; avant?: EtatAppel[]; apres?: EtatAppel[];
  } | null;
  for (const chemin of ["comptabilite", "loyers", `baux/${bailId}`])
    revalidatePath(`/agence/${orgId}/${chemin}`);
  if (!resultat) return { erreur: "Le résultat doit être vérifié dans les loyers avant de réessayer." };
  if (resultat.statut === "au_decompte")
    return { erreur: "Ce loyer a déjà été pris en compte dans le décompte de départ.", commandeTerminee: true };
  if (resultat.statut === "deja_couvert")
    return { succes: "Cet appel est déjà couvert. Aucun nouvel encaissement ajouté.", commandeTerminee: true };
  if (resultat.statut === "solde_modifie")
    return { erreur: "Un règlement a été enregistré entre-temps. Les montants ont été actualisés : vérifiez-les avant de continuer.", commandeTerminee: true };
  if (resultat.statut === "annule")
    return { succes: "Ce règlement a été annulé. Aucun nouvel encaissement ajouté.", commandeTerminee: true };
  if (resultat.statut !== "enregistre" || !resultat.avant || !resultat.apres)
    return { erreur: "Le résultat doit être vérifié dans les loyers avant de réessayer." };
  const montant = Number(resultat.montant);
  const compteRendu = resultat.rejoue
    ? `${eur(montant)} déjà enregistrés pour cette demande. Aucun doublon ajouté.`
    : compteRenduEncaissement(montant, resultat.avant, resultat.apres);
  const emission = await emettreRecusQuittances(supabase, bailId);
  return {
    succes: emission.erreur ? `${compteRendu} Rattrapage des documents en échec : ${emission.erreur}` : compteRendu,
    commandeTerminee: true,
  };
}

// Émettre la quittance d'un bail dont le mois est soldé (payé sans quittance).
export async function emettreQuittanceBail(orgId: string, bailId: string): Promise<EtatLoyers> {
  const { supabase, user } = await verifierGerant(orgId, { geste: "emission_quittance_bail", cible: bailId });
  if (!user) return { erreur: "Accès refusé." };
  const emission = await emettreRecusQuittances(supabase, bailId);
  if (emission.erreur) return { erreur: emission.erreur };
  revalidatePath(`/agence/${orgId}/comptabilite`);
  revalidatePath(`/agence/${orgId}/loyers`);
  revalidatePath(`/agence/${orgId}/baux/${bailId}`);
  // Le déclencheur d'encaissement tient normalement les documents à jour : ne
  // rien avoir à émettre est le cas NORMAL, et « aucun reçu ni quittance à
  // émettre » se lirait comme un échec.
  if (emission.quittances + emission.recus === 0)
    return { succes: "Reçus et quittances étaient déjà à jour." };
  return { succes: `${libelleEmission(emission.quittances, emission.recus)}.` };
}

type LigneCible = {
  appel_id: string; bail_id: string; lot_id: string; lot_nom: string; statut: string;
  quittance_id: string | null; est_quittance: boolean | null; email_envoye_at: string | null;
};
type DocumentLot = { id: string; sujet: string; logement: string; nom: string; email: string; montant: number };
type DocumentExclu = { id: string; sujet: string; logement: string; motif: string };
type ApercuLot = { empreinte: string; documents: DocumentLot[]; exclus: DocumentExclu[] };
export type EtatEnvoiGroupe = EtatLoyers & { apercu?: ApercuLot };

async function preparerLotQuittances(supabase: SupabaseClient, orgId: string, mois: string, role: string, acteur: string) {
  const portefeuille = await lotsDuPortefeuille(supabase, orgId, role, acteur);
  if (portefeuille instanceof PortefeuilleIndisponible) return null;
  const { data, error } = await lireToutEnReponse<LigneCible>(
    (debut, fin) => supabase.rpc("quittancement_mois", { p_org: orgId, p_mois: `${mois}-01` }, { count: "exact" })
      .order("appel_id").range(debut, fin),
    (l) => l.appel_id,
  );
  if (error || !data) return null;
  // Le lot reprend les gestes de l’écran du mois. Un terme repris au décompte ne porte aucun envoi groupé.
  const candidats = data.filter((l): l is LigneCible & { quittance_id: string; est_quittance: boolean } =>
    l.quittance_id !== null && l.est_quittance !== null && !l.email_envoye_at
    && l.statut !== "non_du" && !estReprisAuDecompte(l) && (!portefeuille || portefeuille.has(l.lot_id)),
  );
  const cibles: { document: DocumentLot; bail: string; quittance: boolean; empreinte: string }[] = [];
  const exclus: DocumentExclu[] = [];
  // Borner les lectures simultanées lors d’un aperçu de grand portefeuille.
  for (let i = 0; i < candidats.length; i += 8) {
    const lectures = await Promise.all(candidats.slice(i, i + 8).map(async (l) => ({
      l, p: await preparerQuittancePourEnvoi(supabase, orgId, l.bail_id, l.quittance_id, l.est_quittance, true),
    })));
    for (const { l, p } of lectures) {
      const commun = { id: l.quittance_id, logement: l.lot_nom };
      if ("erreur" in p) {
        if (p.indisponible) return null;
        exclus.push({ ...commun, sujet: sujetQuittance({ estQuittance: l.est_quittance, periode: `${mois}-01` }), motif: p.erreur });
      } else if ("empreinte" in p) {
        cibles.push({ document: { ...commun, sujet: sujetQuittance(p.message), nom: p.nom, email: p.email, montant: p.message.montant },
          bail: l.bail_id, quittance: l.est_quittance, empreinte: p.empreinte });
      }
    }
  }
  cibles.sort((a, b) => a.document.id.localeCompare(b.document.id));
  exclus.sort((a, b) => a.id.localeCompare(b.id));
  const empreinte = createHash("sha256").update(JSON.stringify([orgId, mois, acteur, cibles, exclus])).digest("hex");
  const apercu: ApercuLot = { empreinte, documents: cibles.map((c) => c.document), exclus };
  return { apercu, cibles };
}

// Le premier clic ne fait que lire. Au second, relire exactement le même lot avant tout effet externe.
export async function envoyerQuittancesMois(orgId: string, mois: string, confirmation?: string): Promise<EtatEnvoiGroupe> {
  const { supabase, user, role } = await verifierGerant(orgId, { geste: "envoi_quittances_mois" });
  if (!user) return { erreur: "Accès refusé." };
  if (!/^\d{4}-(0[1-9]|1[0-2])$/.test(mois)) return { erreur: "Le mois des documents est invalide." };
  const lireLot = () => preparerLotQuittances(supabase, orgId, mois, role ?? "", user.id);
  const lot = await lireLot();
  if (!lot) return { erreur: "Impossible de vérifier la liste complète. Aucun envoi effectué." };
  if (confirmation === undefined) return { apercu: lot.apercu };
  if (confirmation !== lot.apercu.empreinte) {
    return { erreur: "La liste d’envoi a changé. Vérifiez la nouvelle liste avant de confirmer.", apercu: lot.apercu };
  }
  if (lot.cibles.length === 0) {
    const exclus = lot.apercu.exclus.length;
    return { erreur: exclus ? `0 document envoyé, ${exclus} non envoyé${exclus > 1 ? "s" : ""}.` : "Aucun document ne peut être envoyé.", apercu: lot.apercu };
  }

  let envoyes = 0;
  let listeModifiee = false;
  let interruption: string | undefined;
  const echecs: string[] = [];
  for (const cible of lot.cibles) {
    const resultat = await envoyerQuittance(orgId, cible.bail, cible.document.id, cible.quittance, cible.empreinte);
    if (resultat.lotModifie) { listeModifiee = true; break; }
    if (resultat.envoiInterrompu) { interruption = resultat.erreur; break; }
    if (resultat.erreur) echecs.push(resultat.erreur);
    else envoyes += 1;
  }
  revalidatePath(`/agence/${orgId}/comptabilite`);
  revalidatePath(`/agence/${orgId}/loyers`);
  const nonEnvoyes = lot.cibles.length - envoyes + lot.apercu.exclus.length;
  const bilan = `${envoyes} document${envoyes <= 1 ? " envoyé" : "s envoyés"}${nonEnvoyes ? `, ${nonEnvoyes} non envoyé${nonEnvoyes > 1 ? "s" : ""}` : ""}`;
  if (interruption) return { erreur: `${bilan}. ${interruption}` };
  if (listeModifiee) {
    const restant = await lireLot();
    return { erreur: `${bilan}. La liste a changé pendant l’envoi. Vérifiez les documents restants avant de confirmer.`, apercu: restant?.apercu };
  }
  if (echecs.length > 0)
    return {
      erreur: `${bilan}, ${echecs.length} en échec — ${[...new Set(echecs)].join(" · ")}`,
    };
  return { succes: `${bilan}.` };
}
