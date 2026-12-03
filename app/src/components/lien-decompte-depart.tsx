/** Le lien passe toujours par le lecteur de documents, qui contrôle l’accès et le journalise. */
export function LienDecompteDepart({ base, documentId }: { base: string; documentId?: string }) {
  if (!documentId) return null;
  return (
    <a className="relative z-10 inline-flex min-h-11 items-center text-sm underline underline-offset-2" href={`${base}/documents/${documentId}/fichier`}>
      Voir le décompte
    </a>
  );
}
