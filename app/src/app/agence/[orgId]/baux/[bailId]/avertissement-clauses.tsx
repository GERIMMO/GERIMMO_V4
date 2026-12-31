export function AvertissementClauses({ id }: { id: string }) {
  return (
    <div id={id} className="text-xs text-muted-foreground">
      <p>Les frais de relance et d’envoi des quittances restent à la charge du bailleur.</p>
      <p className="mt-1">Le bail ne peut imposer le prélèvement automatique ni prévoir de pénalité en cas de manquement du locataire.{" "}
      <a className="underline" href="https://www.legifrance.gouv.fr/codes/article_lc/LEGIARTI000047900082" target="_blank" rel="noreferrer">
        Consulter les clauses interdites (article 4)
      </a></p>
    </div>
  );
}
