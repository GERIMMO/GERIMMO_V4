import { ecranDomaine } from "../../socle/navigateur";

export function assemblerEcran(entree: string) {
  return ecranDomaine("01-location", entree);
}
