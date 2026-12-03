import { RACINE_AGENCE } from "@/lib/racine-espace";
import type { SupabaseClient } from "@supabase/supabase-js";

// ALLER-RETOUR ENTRE UN BAIL EN PRÉPARATION ET LA CRÉATION D'UNE FICHE (audit « concurrent hostile » du 01/12/2026).
//
// Le passage entre le lot et son bail porte déjà son retour (`retourBail`, `retourEtape` : lib/parcours-lot.ts). La
// création d'une fiche dans « Personnes » reprend les mêmes paramètres, plus le rôle attendu : la fiche créée revient
// d'elle-même à l'étape du bail d'où l'on est parti, et le bail propose la personne au lieu de la faire rechercher.
//
//  · Le contexte ne transporte que des identifiants : jamais une adresse libre. La page qui le lit vérifie que le bail est
//    un brouillon de l'espace avant de s'en servir ; une valeur inattendue est ignorée (création ordinaire).
//  · Au retour, le bail reçoit `personne` et `role` : il ouvre le choix du locataire (ou du garant) sur cette fiche,
//    et la personne confirme d'un clic. Rien n'est écrit dans le bail sans ce geste.
//  · La saisie de la fiche reste conservée sur l'appareil pendant sept jours (components/reprise-locale) : rouvrir le
//    même lien depuis le bail reprend la saisie, avec son retour.

export type RolePersonneBail = "locataire" | "garant";
export type RetourBailPersonne = { bailId: string; etape: number; role: RolePersonneBail };

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
/** Étape des personnes dans l'assistant du bail (lib/champs-etape-bail.ts, ETAPES_BAIL). */
export const ETAPE_PERSONNES_BAIL = 2;
export const ETAPE_RECAPITULATIF_BAIL = 7;
const NUMEROS_ETAPES = ["1", "2", "3", "4", "5", "6", "7"];

const texte = (valeur: unknown) => (Array.isArray(valeur) ? undefined : typeof valeur === "string" ? valeur : undefined);
const role = (valeur: unknown): RolePersonneBail | null => {
  const brut = texte(valeur);
  return brut === "locataire" || brut === "garant" ? brut : null;
};

/** Transporte l’étape d’origine sur un lien de correction du dossier, avant son éventuelle ancre. */
export function joindreRetourBail(destination: string, bailId: string, etape = ETAPE_PERSONNES_BAIL): string {
  const [chemin, ancre] = destination.split("#", 2);
  const parametres = new URLSearchParams({ retourBail: bailId, retourEtape: String(etape) });
  return `${chemin}${chemin.includes("?") ? "&" : "?"}${parametres}${ancre ? `#${ancre}` : ""}`;
}

/** Le compte en cours doit encore pouvoir lire le brouillon dans le même espace. */
export async function lireBailBrouillonDeRetour(supabase: SupabaseClient, orgId: string, params: { retourBail?: unknown; retourEtape?: unknown }) {
  const retour = lireRetourBailPersonne({ retourBail: params.retourBail, retourEtape: params.retourEtape });
  if (!retour) return null;
  const { data, error } = await supabase.from("baux").select("id, lot_id")
    .eq("id", retour.bailId).eq("organization_id", orgId).eq("etat", "brouillon").maybeSingle();
  return error || !data ? null : { bailId: data.id as string, etape: retour.etape, lotId: data.lot_id as string };
}

/** Le justificatif de la société ne ramène au brouillon que pour un lot qu'elle détient. */
export function lienRetourBailApresSociete(
  orgId: string, racine: string, bail: { bailId: string; lotId: string; etape: number } | null,
  detentions: { lot_id: string }[] | null,
) {
  return bail && detentions?.some(d => d.lot_id === bail.lotId)
    ? lienRetourBailApresPersonne(orgId, bail.bailId, bail.etape, null, racine) : null;
}

/** Lien vers la création d'une fiche dans « Personnes », depuis l'étape d'un bail en préparation. */
export function lienCreationPersonneDepuisBail(orgId: string, bailId: string, roleAttendu: RolePersonneBail = "locataire", etape = ETAPE_PERSONNES_BAIL, racine: string = RACINE_AGENCE) {
  const query = new URLSearchParams({ retourBail: bailId, retourEtape: String(etape), role: roleAttendu });
  return `${racine}/${orgId}/personnes?${query}#creer-fiche`;
}

/** Lit le contexte de retour de la page « Personnes ». Un identifiant mal formé ou un rôle inconnu annule le retour ;
 * une étape absente ou invalide vaut celle des personnes. */
export function lireRetourBailPersonne(params: { retourBail?: unknown; retourEtape?: unknown; role?: unknown } | null | undefined): RetourBailPersonne | null {
  const bailId = texte(params?.retourBail);
  if (!bailId || !UUID.test(bailId)) return null;
  const roleAttendu = params?.role === undefined ? "locataire" : role(params.role);
  if (!roleAttendu) return null;
  // Une des sept étapes de l'assistant, lue dans une liste fermée (pas de conversion d'une saisie libre).
  const position = NUMEROS_ETAPES.indexOf(texte(params?.retourEtape) ?? "");
  return { bailId, etape: position >= 0 ? position + 1 : ETAPE_PERSONNES_BAIL, role: roleAttendu };
}

/** L'adresse de retour au bail : l'étape d'origine et, si une fiche vient d'être créée, la personne à proposer. */
export function lienRetourBailApresPersonne(orgId: string, bailId: string, etape: number = ETAPE_PERSONNES_BAIL, personne?: { id: string; role: RolePersonneBail } | null, racine: string = RACINE_AGENCE) {
  const numero = Number.isInteger(etape) && etape >= 1 && etape <= 7 ? etape : ETAPE_PERSONNES_BAIL;
  const query = personne && UUID.test(personne.id) ? `?${new URLSearchParams({ personne: personne.id, role: personne.role })}` : "";
  return `${racine}/${orgId}/baux/${bailId}${query}#etape-bail-${numero}`;
}

/** La personne que le bail propose au retour de sa création (`?personne=…&role=…`). */
export function lirePersonneProposee(params: { personne?: unknown; role?: unknown } | null | undefined): { id: string; role: RolePersonneBail } | null {
  const id = texte(params?.personne);
  if (!id || !UUID.test(id)) return null;
  const roleAttendu = params?.role === undefined ? "locataire" : role(params.role);
  return roleAttendu ? { id, role: roleAttendu } : null;
}

/** Ce que propose la fin de la création d'une fiche, quand elle peut servir un bail :
 *  - `retour` : la création vient d'un bail en préparation (contexte vérifié) — on y revient d'office ;
 *  - `brouillon` : sans contexte, l'espace a UN bail en préparation sans locataire — proposé, pas imposé ;
 *  - `lot` : sans contexte ni bail en préparation, l'espace a UN logement détenu et libre de tout contrat —
 *    « Préparer son bail » ouvre le parcours avec la fiche proposée (premier bail d'un propriétaire).
 * Une lecture en échec ne devine rien : aucune suite. */
export type SuiteBailPersonne =
  | { type: "retour"; bailId: string; etape: number; role: RolePersonneBail; lot: string | null }
  | { type: "brouillon"; bailId: string; lot: string | null }
  | { type: "lot"; lotId: string; bienId: string; lot: string };

export function suiteCreationPersonne({ retour, baux, lots, detentions, aujourdhui }: {
  retour: RetourBailPersonne | null;
  baux: { id: string; etat: string; lot_id: string | null; locataire_principal: string | null }[] | null;
  lots: { id: string; nom: string; bien_id: string }[] | null;
  detentions: { lot_id: string | null; date_fin: string | null }[] | null;
  aujourdhui: string;
}): SuiteBailPersonne | null {
  if (!baux) return null;
  const nomLot = (id: string | null) => lots?.find(l => l.id === id)?.nom ?? null;
  const demande = retour ? baux.find(b => b.id === retour.bailId && b.etat === "brouillon") : undefined;
  if (retour && demande) return { type: "retour", bailId: demande.id, etape: retour.etape, role: retour.role, lot: nomLot(demande.lot_id) };
  const sansLocataire = baux.filter(b => b.etat === "brouillon" && !b.locataire_principal);
  if (sansLocataire.length === 1) return { type: "brouillon", bailId: sansLocataire[0].id, lot: nomLot(sansLocataire[0].lot_id) };
  if (sansLocataire.length || !lots || lots.length !== 1 || !detentions) return null;
  const [lot] = lots;
  const detenu = detentions.some(d => d.lot_id === lot.id && (d.date_fin === null || d.date_fin >= aujourdhui));
  const occupe = baux.some(b => b.lot_id === lot.id && ["brouillon", "actif", "preavis"].includes(b.etat));
  return detenu && !occupe ? { type: "lot", lotId: lot.id, bienId: lot.bien_id, lot: lot.nom } : null;
}

/** Le choix que l'étape des personnes ouvre pour la fiche proposée : le locataire principal s'il manque, un colocataire
 * dans un bail commun, un garant une fois le locataire désigné. Rien quand le bail a déjà son locataire et n'en accepte
 * pas d'autre : on ne remplace pas une personne déjà choisie à sa place. */
export function choixPourPersonneProposee(roleAttendu: RolePersonneBail, bail: { principalId: string | null; colocation: boolean }): "principal" | "colocataire" | "garant" | null {
  if (roleAttendu === "garant") return bail.principalId ? "garant" : null;
  if (!bail.principalId) return "principal";
  return bail.colocation ? "colocataire" : null;
}
