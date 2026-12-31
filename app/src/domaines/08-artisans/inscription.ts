export const PIECES_ADMINISTRATIVES = ["kbis", "urssaf"] as const;

/** Les deux pièces administratives exigent une date valable, dernier jour inclus. */
export function piecesAdministrativesManquantes(
  pieces: { type: string; expire_le: string | null }[],
  jour: string,
) {
  return PIECES_ADMINISTRATIVES.filter(type =>
    !pieces.some(piece => piece.type === type && piece.expire_le !== null && piece.expire_le >= jour),
  );
}

function sommeLuhn(numero: string): number {
  return Array.from(numero).reduce((somme, chiffre, index) => {
    const valeur = Number(chiffre);
    if ((numero.length - index) % 2 !== 0) return somme + valeur;
    return somme + (valeur > 4 ? valeur * 2 - 9 : valeur * 2);
  }, 0);
}

/** Un contrôle de saisie INSEE. L’existence se vérifie séparément dans le registre. */
export function estCleSiretValide(siret: string): boolean {
  if (!/^\d{14}$/.test(siret)) return false;
  const siren = siret.slice(0, 9);
  if (siren === "000000000" || sommeLuhn(siren) % 10 !== 0) return false;
  if (sommeLuhn(siret) % 10 === 0) return true;
  // Formule complémentaire de l’INSEE pour les établissements de La Poste.
  return siren === "356000000" && Array.from(siret).reduce((somme, chiffre) => somme + Number(chiffre), 0) % 5 === 0;
}
