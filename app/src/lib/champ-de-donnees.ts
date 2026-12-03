/**
 * Audit Codex du 02/12/2026 (PA-PROFIL-10) : le profil marquait « Modifications non enregistrées » dès qu'on changeait
 * d'étape sur téléphone. Le formulaire écoutait toutes les saisies, y compris celle du sélecteur « Aller à une étape »
 * (components/navigation-parcours.tsx), qui ne porte aucune donnée.
 *
 * Un champ de données est un contrôle NOMMÉ : c'est son nom qui l'envoie avec le formulaire. Les contrôles de
 * navigation (étapes, onglets, filtres d'affichage) n'en ont pas et ne marquent donc rien comme modifié.
 */
export function estChampDeDonnees(cible: EventTarget | null): boolean {
  if (!cible || typeof cible !== "object") return false;
  const nom = (cible as { name?: unknown }).name;
  return typeof nom === "string" && nom.trim() !== "";
}
