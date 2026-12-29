import "server-only";
import { lireToutEnReponse } from "@/lib/lecture-complete";
import { verifierAccesEspace } from "@/lib/espace";
import { normaliserQualiteBailleur, estQualiteBailleur } from "@/lib/qualite-bailleur";
import { rapprocherSci, type PieceSci, type Exercice } from "@/domaines/06-sci/rapprochement";
import type { LigneLivre } from "./controle-livre";

type Reference = {
  organization_id: string; evenement_id: string; type: string; piece_id: string; lot_id: string;
};
type Ligne = Omit<LigneLivre, "hors_charges" | "charges" | "reste" | "date_piece">;
type Personne = { id: string; organization_id: string; nom: string; qualite: string | null };
type DetentionLue = {
  id: string; organization_id: string; lot_id: string; person_id: string;
  date_debut: string; date_fin: string | null; quote_part: number | string;
  person: Personne | Personne[] | null;
};

function mouvement(ligne: Ligne) {
  if (!ligne.lot_id || ligne.categorie !== "loyer" || !/^\d+(?:\.0+)?$/.test(ligne.centimes)) {
    throw new Error("Écriture à vérifier.");
  }
  return {
    organisationId: ligne.organization_id, ecritureId: ligne.id, lotId: ligne.lot_id,
    montantCentimes: Number(ligne.centimes), dateImputation: ligne.date_imputation,
  };
}

// Une référence validée par la livraison de 06 et une seule recette par loyer.
// Une lecture incomplète ou décalée entre les deux requêtes invalide le relevé.
function preparerPieces(org: string, references: Reference[], lignes: Ligne[]): PieceSci[] {
  const sources = new Map(references.map(r => [r.piece_id, r]));
  const inverses = new Map<string, Ligne>();
  const recettes: Ligne[] = [];
  if (sources.size !== references.length) throw new Error("Référence en double.");
  for (const l of lignes) {
    if (l.organization_id !== org) throw new Error("Accès refusé.");
    if (l.contre_ecriture_de === null) {
      recettes.push(l);
    } else {
      if (inverses.has(l.contre_ecriture_de)) throw new Error("Annulation en double.");
      inverses.set(l.contre_ecriture_de, l);
    }
  }
  const pieces = recettes.map(l => {
    const r = sources.get(l.id);
    if (!r || r.organization_id !== org || r.lot_id !== l.lot_id || r.type !== "ecriture.creee"
      || !l.bail_id || !l.encaissement_id || l.sens !== "recette") throw new Error("Recette non confirmée.");
    sources.delete(l.id);
    const inverse = inverses.get(l.id);
    if (inverse && (inverse.bail_id !== l.bail_id || inverse.encaissement_id !== null
      || inverse.sens !== "depense" || inverse.date_imputation < l.date_imputation)) {
      throw new Error("Annulation à vérifier.");
    }
    inverses.delete(l.id);
    return {
      fait: { id: r.evenement_id, organization_id: r.organization_id, type: r.type, version: 1,
        donnees: { ecriture_id: r.piece_id } },
      origine: mouvement(l),
      annulation: inverse ? { ...mouvement(inverse), inverseDe: l.id } : null,
    };
  });
  if (sources.size || inverses.size) throw new Error("Rapprochement incomplet.");
  return pieces;
}

export function assemblerSci(org: string, references: Reference[], lignes: Ligne[],
  detentions: DetentionLue[], exercices: Exercice[]) {
  const pieces = preparerPieces(org, references, lignes);
  const noms = new Map<string, string>();
  const titulaires = detentions.map(d => {
    const p = Array.isArray(d.person) && d.person.length === 1 ? d.person[0] : d.person;
    if (!p || Array.isArray(p) || p.id !== d.person_id || p.organization_id !== org || d.organization_id !== org) {
      throw new Error("Détention à vérifier.");
    }
    const qualite = normaliserQualiteBailleur(p.qualite);
    noms.set(p.id, p.nom);
    return { organisationId: org, lotId: d.lot_id, titulaireId: p.id, debut: d.date_debut,
      fin: d.date_fin, pourcentage: Number(d.quote_part),
      sci: estQualiteBailleur(qualite) ? qualite === "SCI" || qualite === "SCI familiale" : null };
  });
  const { totaux, aVerifier } = rapprocherSci(org, pieces, titulaires, exercices);
  // Ne jamais afficher l'une des deux moitiés d'une annulation si l'autre
  // tombe dans un trou ou un chevauchement d'exercices.
  const alertes = new Set(aVerifier.map(a => a.ecritureId));
  const sures = pieces.filter(p => !p.annulation ||
    (!alertes.has(p.origine.ecritureId) && !alertes.has(p.annulation.ecritureId)));
  const retenus = sures.length === pieces.length ? totaux : rapprocherSci(org, sures, titulaires, exercices).totaux;
  return { aVerifier, totaux: retenus.map(t => ({ ...t, nom: noms.get(t.sciId) })) };
}

export async function lireControlesSci(org: string) {
  const { supabase, estProprietaire, role, traverseeLectureSeule } = await verifierAccesEspace(org);
  if (!estProprietaire || role !== "proprietaire_direct" || traverseeLectureSeule) throw new Error("Accès refusé.");
  const [refs, lignes, detentions, exercices] = await Promise.all([
    lireToutEnReponse<Reference>((debut, fin) =>
      supabase.from("sci_references").select("organization_id,evenement_id,type,piece_id,lot_id", { count: "exact" })
        .eq("organization_id", org).eq("type", "ecriture.creee").order("evenement_id").range(debut, fin), r => r.evenement_id),
    lireToutEnReponse<Ligne>((debut, fin) =>
      supabase.from("fiscal_controles_livre")
        .select("organization_id,id,lot_id,bail_id,encaissement_id,sens,categorie,contre_ecriture_de,date_imputation,centimes",
          { count: "exact" }).eq("organization_id", org).order("id").range(debut, fin), l => l.id),
    lireToutEnReponse<DetentionLue>((debut, fin) =>
      supabase.from("detentions")
        .select("id,organization_id,lot_id,person_id,date_debut,date_fin,quote_part,person:persons!detentions_person_id_fkey(id,organization_id,nom,qualite)",
          { count: "exact" }).eq("organization_id", org).order("id").range(debut, fin), d => d.id),
    lireToutEnReponse<Exercice>((debut, fin) =>
      supabase.from("compta_exercices").select("id,organisationId:organization_id,sciId:person_id,debut,fin", { count: "exact" })
        .eq("organization_id", org).not("person_id", "is", null).order("id").range(debut, fin), e => e.id),
  ]);
  if (!refs.data || !lignes.data || !detentions.data || !exercices.data) throw new Error("Lecture des SCI incomplète.");
  return assemblerSci(org, refs.data, lignes.data, detentions.data, exercices.data);
}
