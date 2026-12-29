/** Le numéro fiscal du local (DGFiP) comprend l'invariant de 12 caractères et, selon le document, sa clé alphabétique. */
export function lireIdentifiantFiscalLogement(saisie: string): { valeur: string } | { erreur: string } {
  const texte = saisie.replace(/\s+/g, "");
  if (!texte) return { erreur: "Renseignez l’identifiant fiscal du logement." };
  // S précède les références provisoires. L'invariant historique corse commence par 2A ou 2B.
  if (!/^(?:(?:[0-9]{12}|S[0-9]{11})[A-Z]?|2[AB][0-9]{10})$/i.test(texte)) {
    return { erreur: "Recopiez les 12 caractères de l’identifiant fiscal du logement, avec la lettre finale si elle figure sur le document." };
  }
  return { valeur: texte.toUpperCase() };
}
