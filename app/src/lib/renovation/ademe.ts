// RÉNOVATION — lecture d'un DPE auprès de l'ADEME (29/11/2026, décision du dirigeant).
//
// À la demande de l'utilisateur, le serveur de Gerimmo interroge les données ouvertes de l'ADEME pour retrouver un diagnostic
// à partir de son numéro. Seul le numéro est transmis. Service déclaré dans les pages légales (lib/editeur.ts, PRESTATAIRES ;
// tests/prestataires-declares.test.ts).
//
// Faits lus sur le service le 29/11/2026 (livrables/aides-20261129/MEMO-AIDES-RENOVATION.md, § 10) :
//  · jeux « DPE Logements existants (depuis juillet 2021) » (dpe03existant) et « DPE Logements neufs » (dpe02neuf), producteur
//    ADEME, Licence Ouverte / Open Licence version 2.0 ; les DPE d'avant juillet 2021 n'y sont pas (ils ne sont plus valables) ;
//  · sans clé ; 600 requêtes par minute et 20 secondes de traitement cumulé par minute pour un appel anonyme, puis code 429 ;
//  · recherche : GET …/lines?numero_dpe_eq=<numéro> → { total, results } ;
//  · numéro : 13 caractères (quatre chiffres, une lettre, sept chiffres, une lettre), vérifié sur 2 000 DPE ;
//  · les jeux ne publient que les DPE actifs (filtre « dpe_desactive = 0 ») : un DPE REMPLACÉ n'y figure plus. Seul le DPE
//    qui le remplace le cite, dans « numero_dpe_remplace » (relecture du 29/11 : 2575E2183562F absent des deux jeux,
//    cité par 2675E0004081B). La recherche du remplaçant se fait donc même quand le numéro est absent ;
//  · mise à jour hebdomadaire (métadonnée « frequency: weekly ») ; l'en-tête Last-Modified des réponses porte la date de
//    la dernière (25/11/2026 le jour de la lecture) : un DPE établi depuis peut ne pas être encore publié.

import { estClasseDpe } from "./regles";
import type { ClasseDpe } from "./parametres";

const BASE = "https://data.ademe.fr/data-fair/api/v1/datasets";
const JEUX = [{ id: "dpe03existant", nature: "existant" }, { id: "dpe02neuf", nature: "neuf" }] as const;
const COLONNES = "numero_dpe,date_etablissement_dpe,date_fin_validite_dpe,etiquette_dpe,etiquette_ges,type_batiment,annee_construction,surface_habitable_logement,adresse_ban,code_postal_ban,numero_dpe_remplace";
const DELAI_MS = 8_000;

export const SOURCE_ADEME = { nom: "ADEME, données ouvertes « DPE Logements »", url: "https://data.ademe.fr/datasets/dpe03existant", licence: "Licence Ouverte / Open Licence version 2.0" } as const;

/**
 * Vérifications par compte et par heure (relecture du 29/11). Chaque vérification envoie quatre requêtes à l'ADEME, qui en admet
 * 600 par minute pour tous les utilisateurs de Gerimmo réunis : un envoi en boucle depuis un seul compte rendrait le service
 * « indisponible » pour tous. Même mécanique que les invitations (`autoriser_lien_mot_de_passe_cle` : empreinte de la clé, heure
 * glissante, lignes effacées après un jour).
 */
export const LIMITE_VERIFICATIONS_DPE_PAR_HEURE = 60;

/** Le numéro d'un DPE tel que l'ADEME l'enregistre, ou `null` : espaces et tirets retirés, majuscules, 13 caractères au bon format. */
export function normaliserNumeroDpe(brut: unknown): string | null {
  if (typeof brut !== "string") return null;
  const numero = brut.replace(/[\s  .-]/g, "").toUpperCase();
  return /^\d{4}[A-Z]\d{7}[A-Z]$/.test(numero) ? numero : null;
}

export type DpeAdeme = {
  numero: string; nature: "existant" | "neuf";
  classe: ClasseDpe | null; classeGes: string | null;
  etabliLe: string | null; finValidite: string | null;
  typeBatiment: string | null; anneeConstruction: number | null; surface: number | null;
  adresse: string | null; codePostal: string | null;
  /** Le numéro du DPE que celui-ci remplace, s'il en remplace un. */
  remplace: string | null;
};

export type LectureAdeme =
  /**
   * `remplacePar` : numéro d'un DPE plus récent qui remplace celui-ci ; `null` : aucun ; `undefined` : non vérifié (service en
   * défaut). `donneesAu` : jour (Paris) de la dernière mise à jour des données de l'ADEME, `null` si le service ne le dit pas.
   */
  | { etat: "trouve"; dpe: DpeAdeme; remplacePar: string | null | undefined; donneesAu: string | null }
  /** Le numéro demandé n'est plus publié : `par` est le DPE, plus récent, qui déclare le remplacer. */
  | { etat: "remplace"; par: DpeAdeme; donneesAu: string | null }
  | { etat: "introuvable"; donneesAu: string | null }
  | { etat: "indisponible" };

export type Transport = (url: string, init: RequestInit) => Promise<Response>;

const texte = (v: unknown) => (typeof v === "string" && v.trim() ? v.trim() : null);
const jour = (v: unknown) => { const t = texte(v)?.slice(0, 10) ?? ""; return /^\d{4}-\d{2}-\d{2}$/.test(t) ? t : null; };
const nombre = (v: unknown) => (typeof v === "number" && Number.isFinite(v) ? v : null);

/** Le jour de Paris (AAAA-MM-JJ) de l'en-tête Last-Modified d'une réponse, ou `null`. */
function jourDeMiseAJour(reponse: Response): string | null {
  const instant = new Date(reponse.headers.get("last-modified") ?? "");
  if (Number.isNaN(instant.getTime())) return null;
  return new Intl.DateTimeFormat("en-CA", { timeZone: "Europe/Paris", year: "numeric", month: "2-digit", day: "2-digit" }).format(instant);
}

type Jeu = (typeof JEUX)[number];
type Reponse = { jeu: Jeu; lignes: Record<string, unknown>[]; donneesAu: string | null };

/** La réponse d'un jeu de l'ADEME, ou `null` si elle manque ou n'a pas la forme attendue (jamais devinée). */
async function interroger(transport: Transport, jeu: Jeu, filtre: string, numero: string): Promise<Reponse | null> {
  try {
    const reponse = await transport(`${BASE}/${jeu.id}/lines?size=5&select=${COLONNES}&${filtre}=${encodeURIComponent(numero)}`, {
      method: "GET", redirect: "error", cache: "no-store", signal: AbortSignal.timeout(DELAI_MS), headers: { Accept: "application/json" },
    });
    if (!reponse.ok) return null;
    const corps: unknown = await reponse.json();
    const resultats = corps && typeof corps === "object" ? (corps as { results?: unknown }).results : null;
    if (!Array.isArray(resultats)) return null;
    return { jeu, lignes: resultats.filter((r): r is Record<string, unknown> => Boolean(r) && typeof r === "object"), donneesAu: jourDeMiseAJour(reponse) };
  } catch {
    return null;
  }
}

function versDpe(l: Record<string, unknown>, numero: string, nature: Jeu["nature"]): DpeAdeme {
  const annee = nombre(l.annee_construction);
  return {
    numero, nature,
    classe: estClasseDpe(l.etiquette_dpe) ? l.etiquette_dpe : null,
    classeGes: estClasseDpe(l.etiquette_ges) ? l.etiquette_ges : null,
    etabliLe: jour(l.date_etablissement_dpe), finValidite: jour(l.date_fin_validite_dpe),
    typeBatiment: texte(l.type_batiment), anneeConstruction: annee !== null && Number.isInteger(annee) && annee >= 1000 && annee <= 2100 ? annee : null,
    surface: nombre(l.surface_habitable_logement),
    adresse: texte(l.adresse_ban), codePostal: texte(l.code_postal_ban),
    remplace: normaliserNumeroDpe(l.numero_dpe_remplace),
  };
}

/** Le jour le plus ancien parmi ceux rendus : la date jusqu'à laquelle TOUS les jeux interrogés sont à jour. */
const plusAncien = (jours: (string | null)[]) => jours.filter((j): j is string => Boolean(j)).sort()[0] ?? null;

/**
 * Le DPE qui porte exactement ce numéro (déjà normalisé), dans les deux jeux, et le DPE plus récent qui déclare le remplacer.
 * Les quatre recherches partent ensemble : un DPE remplacé n'est plus publié, seul son remplaçant le cite (relecture du 29/11 :
 * il était dit « introuvable »). « indisponible » dès qu'une réponse manque sans qu'une autre permette de conclure : on ne
 * conclut jamais à « introuvable » sur une réponse manquante.
 */
export async function lireDpeAdeme(numero: string, transport: Transport = fetch): Promise<LectureAdeme> {
  if (normaliserNumeroDpe(numero) !== numero) return { etat: "introuvable", donneesAu: null };
  const [directes, suivantes] = await Promise.all([
    Promise.all(JEUX.map(j => interroger(transport, j, "numero_dpe_eq", numero))),
    Promise.all(JEUX.map(j => interroger(transport, j, "numero_dpe_remplace_eq", numero))),
  ]);
  // Le remplaçant : une ligne qui cite exactement ce numéro et porte un autre numéro valable ; la plus récente s'il y en a plusieurs.
  const remplacant = suivantes.flatMap(r => (r?.lignes ?? []).map(l => ({ l, r: r! })))
    .filter(({ l }) => normaliserNumeroDpe(l.numero_dpe_remplace) === numero)
    .map(({ l, r }) => ({ numero: normaliserNumeroDpe(l.numero_dpe), l, r }))
    .filter((x): x is typeof x & { numero: string } => Boolean(x.numero) && x.numero !== numero)
    .sort((a, b) => (jour(b.l.date_etablissement_dpe) ?? "").localeCompare(jour(a.l.date_etablissement_dpe) ?? "") || a.numero.localeCompare(b.numero))[0];
  const remplacementVerifie = suivantes.every(r => r !== null);

  const trouve = directes.flatMap(r => (r?.lignes ?? []).filter(l => l.numero_dpe === numero).map(l => ({ l, r: r! })))[0];
  if (trouve) return { etat: "trouve", dpe: versDpe(trouve.l, numero, trouve.r.jeu.nature), remplacePar: remplacant?.numero ?? (remplacementVerifie ? null : undefined), donneesAu: trouve.r.donneesAu };
  if (directes.some(r => r === null)) return { etat: "indisponible" };
  if (remplacant) return { etat: "remplace", par: versDpe(remplacant.l, remplacant.numero, remplacant.r.jeu.nature), donneesAu: remplacant.r.donneesAu };
  if (!remplacementVerifie) return { etat: "indisponible" };
  return { etat: "introuvable", donneesAu: plusAncien([...directes, ...suivantes].map(r => r!.donneesAu)) };
}
