import { baseEspace } from "@/lib/racine-espace";
import { formaterDate } from "@/lib/ged";
import { LANCEMENT_GRATUIT } from "@/lib/lancement";
// LES CLIENTS, VUS DE LA SUPERVISION — le classement, sans écran ni réseau.
//
// POURQUOI (demande du porteur du projet, 19/09). La console n'avait pas de
// vue « clients » : les agences et les propriétaires vivaient en bas de la page
// de supervision, les artisans dans un écran de file d'attente nommé
// « Inscriptions artisan », et rien ne réunissait les trois. On ne pouvait pas
// répondre à « qui sont nos clients, et où en est chacun ? » sans ouvrir trois
// écrans.
//
// Trois familles, trois natures de relation :
//  · agence — cliente payante, ouverte après contrat par la supervision ;
//  · propriétaire bailleur — client direct, qui ouvre son espace lui-même ;
//  · artisan — inscrit libre, dont l'inscription se VALIDE (SIRET, assurances).
// Seuls les artisans ont une file d'attente : c'est elle qu'on met en évidence.

export type FamilleClient = "agence" | "proprietaire" | "artisan";

export const LIBELLES_FAMILLE: Record<FamilleClient, string> = {
  agence: "Agences",
  proprietaire: "Propriétaires bailleurs",
  artisan: "Artisans",
};

/** Une organisation est soit une agence, soit un propriétaire en direct. */
export function familleOrganisation(
  type: string | null | undefined
): "agence" | "proprietaire" {
  return type === "proprietaire_direct" ? "proprietaire" : "agence";
}

/**
 * La ligne de détail d'une organisation dans l'annuaire de la console (/admin/clients?vue=espaces).
 *
 * Lot A du visuel (15/12/2026) : pendant le lancement gratuit, la ligne écrivait « Essai jusqu’au 29/12/2026 » à côté
 * de la pastille « Lancement gratuit », quand l'accueil de la console dit « Sans date de fin pendant le lancement ».
 * La fin d'essai ne ferme rien pendant le lancement (lib/lancement.ts) : elle n'est plus écrite. Affichage seulement,
 * la date reste en base et sur la fiche de l'organisation.
 */
export function detailOrganisation(
  o: { city?: string | null; email_contact?: string | null; status: string; essai_fin?: string | null; created_at: string },
  lancement: boolean = LANCEMENT_GRATUIT
): string {
  const finEssai = o.status === "essai" && o.essai_fin && !lancement ? `Essai jusqu’au ${formaterDate(o.essai_fin)}` : null;
  return [o.city, o.email_contact, finEssai].filter(Boolean).join(" · ") || `Inscrit le ${formaterDate(o.created_at)}`;
}

export const LIBELLES_STATUT_ARTISAN: Record<string, string> = {
  en_attente: "En attente de validation",
  valide: "Validé",
  refuse: "Refusé",
};

/**
 * Les décisions de l'historique (`artisan_validations.decision`), qui ne sont
 * PAS des statuts : « validation » s'affichait tel qu'en base, en minuscules,
 * faute de clé dans la table des statuts (24/09).
 */
export const LIBELLES_DECISION_ARTISAN: Record<string, string> = {
  validation: "Inscription validée",
  refus: "Inscription refusée",
  remise_en_attente: "Remise en attente",
  suspension: "Validation suspendue",
  blacklist_globale: "Écarté de la plateforme",
  levee_blacklist: "Réintégré",
};

export const LIBELLES_SIRET: Record<string, string> = {
  verifie: "SIRET vérifié",
  non_verifie: "SIRET non vérifié",
  invalide: "SIRET invalide",
};

export const LIBELLES_VISIBILITE: Record<string, string> = {
  privee: "Visible des seules agences qui l'ont sollicité",
  publique: "Visible de toutes les agences",
};

/**
 * L'ordre de lecture de la liste des artisans : ce qui attend une décision
 * passe devant. Un refus se réexamine, donc il reste au-dessus des validés.
 */
export function rangArtisan(statut: string | null | undefined): number {
  if (statut === "en_attente") return 0;
  if (statut === "refuse") return 1;
  return 2;
}

export function trierArtisans<T extends { statut_plateforme?: string | null; raison_sociale?: string | null }>(
  artisans: T[]
): T[] {
  return [...artisans].sort(
    (a, b) =>
      rangArtisan(a.statut_plateforme) - rangArtisan(b.statut_plateforme) ||
      (a.raison_sociale ?? "").localeCompare(b.raison_sociale ?? "", "fr")
  );
}

/**
 * ENTRER DANS L'ESPACE D'UN CLIENT — les deux portes, qui ne se ressemblent
 * pas.
 *
 * Une organisation (agence, propriétaire) s'ouvre par un simple LIEN : ses
 * écrans sont adressés par `orgId`, la RLS laisse passer la supervision, et la
 * traversée est journalisée (RM-A1.11, `log_sa_access`).
 *
 * Un artisan, non : son portail n'est pas adressé par une organisation, il se
 * lit depuis `mon_artisan_id()`. Y entrer demande d'OUVRIR une traversée
 * (`ouvrir_session_artisan`, réservée à la supervision, bornée à trente
 * minutes, journalisée) — un geste, pas un lien. D'où le `null` ici : la fiche
 * de l'artisan porte un formulaire, pas une ancre.
 */
export function cheminEspaceClient(client: {
  famille: FamilleClient;
  id: string;
}): string | null {
  // Décision D27 : l'espace d'un propriétaire direct vit sous /espace/<id>.
  return client.famille === "artisan" ? null : baseEspace(client.id, client.famille === "proprietaire");
}

// Les mots qui ne font pas un nom : sans eux, « Parc de Claire Moreau »
// donnait « PD », comme tous les parcs de propriétaires bailleurs (24/09).
const MOTS_OUTILS = new Set(["de", "du", "des", "d", "la", "le", "les", "l", "et"]);

/** Les initiales d'une pastille, à partir d'un nom d'entreprise ou de personne. */
export function initiales(nom: string | null | undefined): string {
  const tous = (nom ?? "").trim().replace(/^parc\s+(de|du|des|d['’])\s*/i, "").split(/[\s'’]+/).filter(Boolean);
  const mots = tous.filter((m) => !MOTS_OUTILS.has(m.toLowerCase()));
  const retenus = mots.length > 0 ? mots : tous;
  if (retenus.length === 0) return "◇";
  return retenus
    .slice(0, 2)
    .map((m) => m[0])
    .join("")
    .toUpperCase();
}
