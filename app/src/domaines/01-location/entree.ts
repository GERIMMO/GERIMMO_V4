import "server-only";
import { dateCivile } from "./calendrier";
import { verifierGrille, type GrilleVisite } from "./visite";

// Seule la source vérifiée du banc identifie les équipements de chauffage
// et les relevés nécessaires au logement.
export function verifierEntree(
  grille: GrilleVisite, equipements: string[], releves: string[], chauffage: string[],
) {
  verifierConstat("entree", grille, equipements, releves, chauffage);
}

export function verifierConstat(
  type: "entree" | "sortie", grille: GrilleVisite, equipements: string[], releves: string[], chauffage: string[],
) {
  verifierGrille(grille, equipements);
  if (!grille.pieces.length || grille.pieces.some(p => !p.nom.trim()
    || ["Sol", "Murs", "Plafond"].some(nom => !p.elements.some(e => e.element === nom))
    || p.elements.some(e => !e.etat))) {
    throw new Error("Complétez la description de chaque pièce.");
  }
  // À la sortie, zéro clé rendue est un constat, une case vide ne l'est pas.
  if (!grille.cles.length || grille.cles.some(c => !c.designation.trim() || !c.quantite
    || (type === "entree" && Number(c.quantite) < 1))) {
    throw new Error("Précisez les clés remises.");
  }
  if (grille.compteurs.some(c => !c.designation.trim() || !c.index)
    || releves.some(nom => !grille.compteurs.some(c => c.designation === nom))) {
    throw new Error("Vérifiez les relevés de compteurs.");
  }
  const elements = grille.pieces.flatMap(p => p.elements);
  if (chauffage.some(id => !elements.some(e => e.id === id && equipements.includes(e.element)))) {
    throw new Error("Élément de chauffage absent.");
  }
}

// Article 3-2. Les dix jours suivent l'établissement, même si les preuves
// parviennent plus tard. Le premier mois de chauffe est attesté pour ce lot.
// https://www.service-public.gouv.fr/particuliers/vosdroits/F31270
export function verifierComplement(
  etablieLe: string, jour: string, chauffage: boolean, premierMois: { du: string; au: string } | null,
) {
  const borne = dateCivile(etablieLe);
  const demande = dateCivile(jour);
  if (demande < borne) throw new Error("Demande antérieure au constat.");
  borne.setUTCDate(borne.getUTCDate() + 10);
  if (demande <= borne) return;
  if (chauffage && premierMois) {
    const debut = dateCivile(premierMois.du);
    const fin = dateCivile(premierMois.au);
    const duree = (fin.getTime() - debut.getTime()) / 86_400_000 + 1;
    if (duree >= 28 && duree <= 31 && debut <= demande && demande <= fin) return;
  }
  throw new Error("Délai dépassé ou premier mois de chauffe à vérifier.");
}
