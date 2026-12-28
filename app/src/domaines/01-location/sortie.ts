import "server-only";
import { ETATS_ELEMENT } from "@/lib/etats-elements-edl";
import type { GrilleVisite } from "./visite";

type Ligne = { id: string; rubrique: string; detail: string; photo: string | null };

function lignes(grille: GrilleVisite): Ligne[] {
  return [
    ...grille.pieces.flatMap(p => p.elements.map(e => ({
      id: e.id, rubrique: p.nom + " · " + e.element,
      detail: [ETATS_ELEMENT[e.etat], e.observation].filter(Boolean).join(" · "), photo: e.photo,
    }))),
    ...grille.compteurs.map(c => ({ id: c.id, rubrique: "Compteur · " + c.designation, detail: c.index, photo: null })),
    ...grille.cles.map(c => ({ id: c.id, rubrique: "Clés · " + c.designation, detail: c.quantite + " clé(s)", photo: null })),
  ];
}

// Comparer par repère stable de la visite, jamais par position ou seul
// libellé. Une différence (même de photo) ne justifie aucune retenue.
export function comparerConstats(entree: GrilleVisite | null, sortie: GrilleVisite) {
  const avant = new Map((entree ? lignes(entree) : []).map(l => [l.id, l]));
  const apres = new Map(lignes(sortie).map(l => [l.id, l]));
  return [...new Set([...avant.keys(), ...apres.keys()])].map(id => {
    const a = avant.get(id);
    const b = apres.get(id);
    if (a && b && a.rubrique !== b.rubrique) throw new Error("Repère de visite contradictoire.");
    return {
      id, rubrique: (a ?? b)!.rubrique,
      entree: a ? { detail: a.detail, photo: a.photo } : null,
      sortie: b ? { detail: b.detail, photo: b.photo } : null,
      evolution: !entree ? "Sans entrée" : !a ? "Ajout à la sortie" : !b ? "Non repris à la sortie"
        : a.detail !== b.detail || a.photo !== b.photo ? "Différence à examiner" : "Inchangé",
    };
  });
}
