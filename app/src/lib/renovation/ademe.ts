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
//  · numéro : 13 caractères (quatre chiffres, une lettre, sept chiffres, une lettre), vérifié sur 2 000 DPE.

import { estClasseDpe } from "./regles";
import type { ClasseDpe } from "./parametres";

const BASE = "https://data.ademe.fr/data-fair/api/v1/datasets";
const JEUX = [{ id: "dpe03existant", nature: "existant" }, { id: "dpe02neuf", nature: "neuf" }] as const;
const COLONNES = "numero_dpe,date_etablissement_dpe,date_fin_validite_dpe,etiquette_dpe,etiquette_ges,type_batiment,annee_construction,surface_habitable_logement,adresse_ban,code_postal_ban,numero_dpe_remplace";
const DELAI_MS = 8_000;

export const SOURCE_ADEME = { nom: "ADEME, données ouvertes « DPE Logements »", url: "https://data.ademe.fr/datasets/dpe03existant", licence: "Licence Ouverte / Open Licence version 2.0" } as const;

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
  /** `remplacePar` : numéro d'un DPE plus récent qui remplace celui-ci ; `null` : aucun ; `undefined` : non vérifié (service en défaut). */
  | { etat: "trouve"; dpe: DpeAdeme; remplacePar: string | null | undefined }
  | { etat: "introuvable" }
  | { etat: "indisponible" };

export type Transport = (url: string, init: RequestInit) => Promise<Response>;

const texte = (v: unknown) => (typeof v === "string" && v.trim() ? v.trim() : null);
const jour = (v: unknown) => { const t = texte(v)?.slice(0, 10) ?? ""; return /^\d{4}-\d{2}-\d{2}$/.test(t) ? t : null; };
const nombre = (v: unknown) => (typeof v === "number" && Number.isFinite(v) ? v : null);

/** Les lignes d'une réponse de l'ADEME, ou `null` si la réponse n'a pas la forme attendue (jamais devinée). */
async function lignes(transport: Transport, jeu: string, filtre: string, numero: string): Promise<Record<string, unknown>[] | null> {
  try {
    const reponse = await transport(`${BASE}/${jeu}/lines?size=5&select=${COLONNES}&${filtre}=${encodeURIComponent(numero)}`, {
      method: "GET", redirect: "error", cache: "no-store", signal: AbortSignal.timeout(DELAI_MS), headers: { Accept: "application/json" },
    });
    if (!reponse.ok) return null;
    const corps: unknown = await reponse.json();
    const resultats = corps && typeof corps === "object" ? (corps as { results?: unknown }).results : null;
    if (!Array.isArray(resultats)) return null;
    return resultats.filter((r): r is Record<string, unknown> => Boolean(r) && typeof r === "object");
  } catch {
    return null;
  }
}

/**
 * Le DPE qui porte exactement ce numéro (déjà normalisé), dans les deux jeux ; puis, s'il est trouvé, le numéro d'un DPE plus
 * récent qui le remplace. « indisponible » dès qu'un jeu n'a pas répondu sans que l'autre l'ait trouvé : on ne conclut pas à
 * « introuvable » sur une réponse manquante.
 */
export async function lireDpeAdeme(numero: string, transport: Transport = fetch): Promise<LectureAdeme> {
  if (normaliserNumeroDpe(numero) !== numero) return { etat: "introuvable" };
  const reponses = await Promise.all(JEUX.map(async j => ({ jeu: j, lignes: await lignes(transport, j.id, "numero_dpe_eq", numero) })));
  const trouve = reponses.flatMap(r => (r.lignes ?? []).filter(l => l.numero_dpe === numero).map(l => ({ l, nature: r.jeu.nature })))[0];
  if (!trouve) return reponses.some(r => r.lignes === null) ? { etat: "indisponible" } : { etat: "introuvable" };
  const { l, nature } = trouve;
  const annee = nombre(l.annee_construction);
  const dpe: DpeAdeme = {
    numero, nature,
    classe: estClasseDpe(l.etiquette_dpe) ? l.etiquette_dpe : null,
    classeGes: estClasseDpe(l.etiquette_ges) ? l.etiquette_ges : null,
    etabliLe: jour(l.date_etablissement_dpe), finValidite: jour(l.date_fin_validite_dpe),
    typeBatiment: texte(l.type_batiment), anneeConstruction: annee !== null && Number.isInteger(annee) && annee >= 1000 && annee <= 2100 ? annee : null,
    surface: nombre(l.surface_habitable_logement),
    adresse: texte(l.adresse_ban), codePostal: texte(l.code_postal_ban),
    remplace: normaliserNumeroDpe(l.numero_dpe_remplace),
  };
  const suivants = await Promise.all(JEUX.map(j => lignes(transport, j.id, "numero_dpe_remplace_eq", numero)));
  const remplacant = suivants.flatMap(s => s ?? []).map(s => normaliserNumeroDpe(s.numero_dpe)).find((n): n is string => Boolean(n) && n !== numero);
  return { etat: "trouve", dpe, remplacePar: remplacant ?? (suivants.some(s => s === null) ? undefined : null) };
}
