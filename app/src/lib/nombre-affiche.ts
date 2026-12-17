// Un nombre affiché à l'écran, à la française (« 1 100 », « 1 234,50 € »).
//
// Audit visuel du 15/12 : Intl sépare les milliers par une espace fine insécable (U+202F), qui ne mesure qu'environ
// 2 px dans la police des écrans — « 1 100 € » se lisait « 1100 € ». Les écrans prennent une espace insécable normale
// (U+00A0) : elle se voit, et elle ne coupe pas non plus le nombre en fin de ligne. Les documents PDF
// (lib/documents, fiches fiscales imprimées) gardent leur propre mise en forme.

const ESPACE_FINE = /\u202F/g;

/** Rend visible l'espace des milliers d'un texte déjà mis en forme par Intl. */
export function milliersVisibles(texte: string): string {
  return texte.replace(ESPACE_FINE, "\u00A0");
}

/** `n.toLocaleString("fr-FR", options)`, avec une espace des milliers visible. */
export function nombreAffiche(n: number, options?: Intl.NumberFormatOptions): string {
  return milliersVisibles(n.toLocaleString("fr-FR", options));
}
