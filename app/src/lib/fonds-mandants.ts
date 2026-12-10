import { neutraliserFormule } from "@/lib/csv-sur";
import { chiffreComptable } from "@/lib/comptabilite-generale";

export const TYPES_FONDS = {
  solde_ouverture: "Fonds repris à l’ouverture",
  encaissement_loyer: "Encaissement de loyer",
  versement_proprietaire: "Versement au propriétaire",
  honoraires: "Prélèvement d’honoraires",
  reglement_artisan: "Paiement d’un intervenant",
  provision_travaux: "Provision pour travaux reçue",
  depot_garantie: "Dépôt de garantie reçu",
  restitution_depot: "Restitution d’un dépôt de garantie",
  transfert_entrant: "Transfert reçu d’un compte mandants",
  transfert_sortant: "Transfert vers un compte mandants",
} as const;
export const TITULAIRES_FONDS = { proprietaire: "Propriétaire", locataire: "Locataire", etat: "État", agence: "Agence" } as const;

export type CompteFonds = { id: string; libelle: string; debut_suivi: string };
export type MouvementFonds = {
  id: string; date_mouvement: string; mandat_id: string; mandant_person_id: string;
  type: keyof typeof TYPES_FONDS; sens: "credit" | "debit"; montant: string | number; tva: string | number;
  appartient_a: keyof typeof TITULAIRES_FONDS; piece: string; annule_mouvement: string | null;
};
export type PointageFonds = { mois: string; version: number; ouverture: number | string; cloture: number | string; a_revoir: boolean };
export type MandatFonds = { id: string; person_id: string; mandant: { nom: string; prenom: string | null } | null; date_debut: string | null };
export const montantFonds = (m: MouvementFonds) => Math.round(Number(m.montant) * 100) * (m.sens === "debit" ? -1 : 1);
export const identiteMandant = (m: MandatFonds) => m.mandant ? [m.mandant.prenom, m.mandant.nom].filter(Boolean).join(" ") : "Mandant";

export function journalFonds(mouvements: MouvementFonds[], mois: string) {
  const annulations = new Set(mouvements.flatMap(m => m.annule_mouvement ? [m.annule_mouvement] : []));
  const actifs = mouvements.filter(m => !m.annule_mouvement && !annulations.has(m.id));
  const titulaires = new Map<string, { mandat: string; titulaire: MouvementFonds["appartient_a"]; solde: number }>();
  const jours = new Map<string, { credits: number; solde: number }>();
  let ouverture = 0;
  let mouvementsReels = 0;
  for (const m of actifs) {
    const montant = montantFonds(m);
    if (m.date_mouvement < mois || m.type === "solde_ouverture") ouverture += montant;
    else {
      const jour = jours.get(m.date_mouvement) ?? { credits: 0, solde: 0 };
      jour.credits += Math.max(0, montant);
      jour.solde += montant;
      jours.set(m.date_mouvement, jour);
      mouvementsReels++;
    }
    const cle = `${m.mandat_id}/${m.appartient_a}`;
    const compte = titulaires.get(cle) ?? { mandat: m.mandat_id, titulaire: m.appartient_a, solde: 0 };
    compte.solde += montant;
    titulaires.set(cle, compte);
  }
  let solde = ouverture;
  let pic = ouverture;
  for (const [, j] of [...jours.entries()].sort(([a],[b]) => a.localeCompare(b))) {
    pic = Math.max(pic, solde + j.credits);
    solde += j.solde;
  }
  return {
    ouverture, solde, pic, mouvementsReels, titulaires: [...titulaires.values()],
    journal: mouvements.filter(m => m.date_mouvement >= mois),
    aRapprocher: actifs.filter(m => m.date_mouvement >= mois && m.type !== "solde_ouverture").map(m => ({
      id: m.id, jour: m.date_mouvement, centimes: montantFonds(m), categorie: TYPES_FONDS[m.type], libelle: m.piece,
    })),
    annulations,
  };
}

export function csvFonds(mouvements: MouvementFonds[], mandats: MandatFonds[], mois: string) {
  const noms = new Map(mandats.map(m => [m.id, identiteMandant(m)]));
  const journal = journalFonds(mouvements, mois);
  const lignes: (string | number)[][] = [
    ["Journal des fonds détenus", mois],
    ["Solde d’ouverture", journal.ouverture], ["Solde final", journal.solde], ["Pic prudent", journal.pic],
    ["Date", "Mandant", "Titulaire", "Mouvement", "Justificatif", "Montant signé", "TVA sur honoraires", "État"],
    ...journal.journal.map(m => [m.date_mouvement, noms.get(m.mandat_id) ?? "Mandant", TITULAIRES_FONDS[m.appartient_a],
      TYPES_FONDS[m.type], m.piece, montantFonds(m), Math.round(Number(m.tva) * 100),
      m.annule_mouvement ? "Contre-écriture" : journal.annulations.has(m.id) ? "Corrigé" : "Actif"]),
  ];
  return "\uFEFF" + lignes.map(l => l.map(c => typeof c === "number" ? chiffreComptable(c)
    : `"${neutraliserFormule(c).replaceAll('"', '""')}"`).join(";")).join("\r\n") + "\r\n";
}
