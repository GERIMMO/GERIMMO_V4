// Le choix proposé à l'écran ne vaut jamais autorisation. Le serveur lit
// toutes les valeurs pour refuser une demande ambiguë ou un champ dupliqué.
export function lireVisibiliteInscription(formulaire: FormData) {
  const choix = formulaire.getAll("diffusion_profil");
  const accord = formulaire.getAll("accord_publication");
  if (choix.length !== 1) return null;
  if (choix[0] === "privee" && accord.length === 0) return "privee";
  if (choix[0] === "publique" && accord.length === 1 && accord[0] === "oui") return "publique";
  return null;
}
