import { randomInt } from "node:crypto";

// Les dossiers fictifs apparaissent aussi dans les autres parcours. Leur repère
// doit pouvoir se lire à l’écran et servir dans une adresse @example.invalid.
export function repereFictif() {
  const noms = ["Tilleuls", "Cerisiers", "Lilas", "Acacias", "Charmes", "Pins", "Iris", "Ormes"];
  return noms[randomInt(noms.length)] + "-" + randomInt(1, 10000);
}
