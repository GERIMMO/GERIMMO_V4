export const MESSAGE_CLE_SIREN_INVALIDE = "La clé de contrôle de ce SIREN est incorrecte.";

/** Somme de Luhn utilisée pour les identifiants du répertoire Sirene. */
export function sommeLuhn(numero: string): number {
  return Array.from(numero).reduce((somme, chiffre, index) => {
    const valeur = Number(chiffre);
    if ((numero.length - index) % 2 !== 0) return somme + valeur;
    return somme + (valeur > 4 ? valeur * 2 - 9 : valeur * 2);
  }, 0);
}

export function estCleSirenValide(siren: string): boolean {
  return /^\d{9}$/.test(siren) && siren !== "000000000" && sommeLuhn(siren) % 10 === 0;
}
