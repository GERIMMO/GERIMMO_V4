"use client";

import { useContext } from "react";
import { useActionStateProtegee as useActionState } from "@/lib/use-action-state-protegee";
import { BoutonEnvoi } from "@/components/ui/bouton-envoi";
import { traiterInscriptionArtisan } from "@/app/actions/supervision-artisans";
import { SignalerDecisionArtisan } from "./retour-decisions";

export function DecisionArtisan({ artisanId, operation, siretVerifie = false, piecesManquantes = [] }: {
  artisanId: string;
  operation: "verifier_siret" | "reexaminer_siret" | "validation" | "refus" | "remise_en_attente" | "suspension";
  siretVerifie?: boolean;
  piecesManquantes?: string[];
}) {
  const signaler = useContext(SignalerDecisionArtisan);
  const [etat, action] = useActionState(async (precedent: { erreur?: string; succes?: string }, fd: FormData) => {
    const resultat = await traiterInscriptionArtisan(artisanId, precedent, fd);
    if (resultat.succes) signaler(resultat.succes);
    return resultat;
  }, {});
  const libelles = { verifier_siret: "Vérifier le SIRET dans l’Annuaire", reexaminer_siret: "Recontrôler le SIRET dans l’Annuaire", validation: "Valider l’inscription", refus: "Refuser avec ce motif", remise_en_attente: "Réexaminer l’inscription", suspension: "Suspendre la validation" };
  const validationIndisponible = operation === "validation" && (!siretVerifie || piecesManquantes.length > 0);
  return (
    <form data-saisie-confirmee action={action} onReset={(event) => event.preventDefault()} className="space-y-3">
      <input type="hidden" name="operation" value={operation} />
      {operation === "verifier_siret" && <label className="flex items-start gap-2 text-sm"><input type="checkbox" name="verification_effectuee" value="oui" required className="mt-1 size-4 accent-[var(--encre)]" />J’ai comparé le SIRET et l’identité du dossier. L’établissement sera contrôlé dans l’Annuaire des Entreprises.</label>}
      {operation === "validation" && <>
        {!siretVerifie && <p className="text-sm text-[var(--texte-secondaire)]">Vérifiez le SIRET dans l’Annuaire des Entreprises.</p>}
        {piecesManquantes.length > 0 && <p className="text-sm text-[var(--texte-secondaire)]">Pièces manquantes ou échues : {piecesManquantes.join(" et ")}.</p>}
        <label className="flex items-start gap-2 text-sm"><input type="checkbox" name="pieces_relues" value="oui" required disabled={validationIndisponible} className="mt-1 size-4 accent-[var(--encre)]" />J’ai relu les justificatifs et contrôlé leur conformité pour cette inscription.</label>
      </>}
      {/* Audit console 27/09 : la suspension se motive (le motif est communiqué) et se confirme. */}
      {operation === "suspension" && <>
        <label className="block space-y-1 text-sm"><span>Motif communiqué à l’artisan</span><textarea name="motif" required minLength={5} maxLength={1500} rows={3} className="w-full rounded border border-[var(--filet)] bg-[var(--ivoire)] p-2" /></label>
        <label className="flex items-start gap-2 text-sm"><input type="checkbox" name="confirmation" value="oui" required className="mt-1 size-4 accent-[var(--encre)]" />Je confirme : l’inscription redevient « à examiner » et n’est plus proposée aux agences. Les interventions en cours ne sont pas interrompues.</label>
      </>}
      {operation === "refus" && <label className="block space-y-1 text-sm"><span>Motif communiqué à l’artisan</span><textarea name="motif" required maxLength={1500} rows={3} className="w-full rounded border border-[var(--filet)] bg-[var(--ivoire)] p-2" /></label>}
      {/* Audit palier 1 (P1-16) : le motif part aussi par e-mail, comme les conditions de l'espace artisan le disent. */}
      {(operation === "refus" || operation === "suspension") && <p className="text-sm text-[var(--texte-secondaire)]">Ce motif est envoyé à l’artisan par e-mail et reste visible dans son espace.</p>}
      <BoutonEnvoi variant={operation === "validation" || operation === "verifier_siret" ? "default" : "outline"} disabled={validationIndisponible}>{libelles[operation]}</BoutonEnvoi>
      {etat.erreur && <p role="alert" className="text-sm text-[var(--destructive)]">{etat.erreur}</p>}
      {etat.succes && <p role="status" className="text-sm text-[var(--success)]">{etat.succes}</p>}
    </form>
  );
}
