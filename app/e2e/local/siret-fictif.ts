import { randomInt } from "node:crypto";
import { estCleSiretValide } from "../../src/domaines/08-artisans/inscription";

/** Numéro unique pour cette recette, avec les deux clés de contrôle calculées. */
export function siretFictif() {
  const chiffres = String(randomInt(10_000_000_000, 100_000_000_000));
  for (let siren = 0; siren < 10; siren++) {
    for (let siret = 0; siret < 10; siret++) {
      const numero = `7${chiffres.slice(0, 7)}${siren}${chiffres.slice(7)}${siret}`;
      if (estCleSiretValide(numero)) return numero;
    }
  }
  throw new Error("Impossible de préparer le SIRET fictif.");
}
