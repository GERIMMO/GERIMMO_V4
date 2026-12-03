/** Le lien passe toujours par le lecteur de documents, qui contrôle l’accès et le journalise. */
function lienDecompteDepart(base: string, documentId?: string) {
  if (!documentId) return null;
  return (
    <a className="relative z-10 inline-flex min-h-11 items-center text-sm underline underline-offset-2" href={`${base}/documents/${documentId}/fichier`}>
      Voir le décompte
    </a>
  );
}

export function LienDecompteDepart({ base, documentId }: { base: string; documentId?: string }) {
  return lienDecompteDepart(base, documentId);
}

/** Dans l’espace locataire, le document s’ouvre avec les droits de l’occupant. */
export function LienDecompteDepartLocataire({ orgId, documentId }: { orgId: string; documentId?: string }) {
  return lienDecompteDepart(`/locataire/${orgId}`, documentId);
}
