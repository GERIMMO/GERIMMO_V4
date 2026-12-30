import { aujourdhuiParis } from "@/lib/ged";
import { estBailleurSociete } from "@/lib/qualite-bailleur";
import { dateNaissanceMineure } from "@/lib/validation-fiches";

export function AvertissementLocataireMineur({ nom, dateNaissance, qualite }: {
  nom: string;
  dateNaissance: string | null;
  qualite: string | null;
}) {
  if (estBailleurSociete(qualite) || !dateNaissanceMineure(dateNaissance, aujourdhuiParis())) return null;

  return <p role="status" className="mt-2 rounded-lg border border-warning/30 bg-warning-soft p-3 text-sm text-warning-soft-foreground">
    <strong>{nom} a moins de 18 ans.</strong>{" "}
    Avant de signer le bail, vérifiez si le locataire est émancipé ou si son représentant légal doit signer.
  </p>;
}
