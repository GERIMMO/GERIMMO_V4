import "server-only";
import { adresseDuBanc, baseDuBanc } from "./banc";
import { lireEspace } from "./lecture";
import { interventionAction } from "./actions";
import { Parcours } from "./parcours";
import type { Espace } from "./acces";

export async function chargerInterventions(espace: Espace) {
  if (!adresseDuBanc()) return null;
  const vue = await lireEspace(baseDuBanc(),espace).catch(() => null);
  if (!vue) return <p role="alert">Interventions d’essai indisponibles. Actualisez votre espace.</p>;
  return <Parcours vue={vue} envoyerAction={interventionAction} />;
}
