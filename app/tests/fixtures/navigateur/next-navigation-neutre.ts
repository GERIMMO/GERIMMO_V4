// `next/navigation` n'existe pas hors de Next. Le seul appel des composants testés dans le navigateur est
// `unstable_rethrow`, qui relance les redirections et les « introuvable » de Next ; une erreur ordinaire (réponse
// perdue) n'est jamais relancée par lui. Cette version neutre ne relance rien : la réponse perdue du banc suit le même
// chemin que celle du navigateur.
export function unstable_rethrow(): void {}

// Hors de Next, aucun routeur ne fournit l'adresse : `usePathname` rend null, comme le vrai hors de son contexte (le
// rendu serveur du banc et l'hydratation s'accordent donc). Utilisé par l'encart des conditions (SP-03, 02/12/2026).
export function usePathname(): string | null {
  return null;
}
