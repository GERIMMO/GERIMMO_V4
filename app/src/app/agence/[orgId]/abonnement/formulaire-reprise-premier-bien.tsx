"use client";

import Link from "next/link";
import { useActionState } from "react";
import { BoutonEnvoi } from "@/components/ui/bouton-envoi";
import { jourEnLettres } from "@/lib/delai-retractation";
import { reprendreEssaiPremierBien } from "./reprise-premier-bien";

export function FormulaireReprisePremierBien({ orgId, base, fin }: { orgId: string; base: string; fin: string | null }) {
  const [etat, action] = useActionState(reprendreEssaiPremierBien.bind(null, orgId), {});
  if (!fin) return <p className="mt-4 text-sm">
    <Link className="lien-discret" href={`/assistance?retour=${encodeURIComponent(`${base}/abonnement`)}#nouvelle`}>Obtenir de l’aide pour ajouter mon premier bien</Link>
  </p>;
  return (
    <form data-saisie-libre action={action} className="mt-4 space-y-3">
      <div className="text-sm">
        <p>Vous pouvez rouvrir votre espace une seule fois, sans carte bancaire. Si vous le rouvrez aujourd’hui, il restera ouvert jusqu’au {jourEnLettres(fin)} inclus.{" "}</p>
        <p className="mt-1">Vous pourrez souscrire après avoir ajouté votre premier bien. Sans abonnement, votre espace repassera en lecture seule après cette date.</p>
      </div>
      <BoutonEnvoi enCoursTexte="Réouverture…" className="min-h-11 max-w-full whitespace-normal text-left">
        Rouvrir mon espace 7 jours pour ajouter mon premier bien
      </BoutonEnvoi>
      {etat.erreur && <p role="alert" className="text-sm text-destructive">{etat.erreur}</p>}
    </form>
  );
}
