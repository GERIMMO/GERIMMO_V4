"use client";

import { useState, useTransition } from "react";
import { useActionStateProtegee as useActionState } from "@/lib/use-action-state-protegee";
import {
  enregistrerSignature,
  retirerSignature,
  type EtatSignature,
} from "@/app/actions/signature";
import { Button } from "@/components/ui/button";
import { BoutonEnvoi } from "@/components/ui/bouton-envoi";
import { Spinner } from "@/components/ui/spinner";
import { Label } from "@/components/ui/label";
import { Modale } from "@/components/ui/modale";
import { afficherToast } from "@/components/ui/toast";
import { ChampFichier } from "@/components/champ-fichier";

export function FormulaireSignature({
  orgId,
  // La signature actuelle, en data-URI (préparée côté serveur) — null : aucune
  apercu,
  lectureSeule,
}: {
  orgId: string;
  apercu: string | null;
  lectureSeule: boolean;
}) {
  const [etat, action] = useActionState<EtatSignature, FormData>(
    enregistrerSignature.bind(null, orgId),
    {}
  );
  const [retraitEnCours, demarrerRetrait] = useTransition();
  // Relevé 11/09 : « Retirer » partait au premier tap — un geste qui vide la
  // zone de signature de TOUS les documents à venir — et son `res.erreur`
  // était jeté : quand le retrait échouait, l'écran ne bougeait pas et la
  // signature semblait retirée. Confirmation d'abord, échec dit ensuite.
  const [confirmeRetrait, setConfirmeRetrait] = useState(false);
  const [erreurRetrait, setErreurRetrait] = useState<string | null>(null);

  const retirer = () => {
    setConfirmeRetrait(false);
    setErreurRetrait(null);
    demarrerRetrait(async () => {
      const res = await retirerSignature(orgId);
      if (res.erreur) setErreurRetrait(res.erreur);
      else if (res.succes) afficherToast(res.succes);
    });
  };

  return (
    <div className="space-y-3">
      {apercu ? (
        <div className="flex flex-wrap items-center gap-4">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img
            src={apercu}
            alt="Signature enregistrée"
            className="max-h-16 rounded border border-border bg-[var(--ivoire)] p-2"
          />
          {!lectureSeule && (
            <Button
              type="button"
              variant="outline"
              size="sm"
              disabled={retraitEnCours}
              onClick={() => setConfirmeRetrait(true)}
            >
              {retraitEnCours ? (
                <>
                  <Spinner /> Retrait…
                </>
              ) : (
                "Retirer"
              )}
            </Button>
          )}
        </div>
      ) : (
        <p className="text-sm text-muted-foreground">
          Aucune signature enregistrée — la zone de signature reste vierge sur
          les documents générés.
          {/* 24/09 : en lecture seule, l'état vide disait le manque sans dire
              à qui s'adresser — la carte Identité, elle, le dit. */}
          {lectureSeule &&
            " Un responsable de l’organisation peut en déposer une depuis cette page."}
        </p>
      )}

      {erreurRetrait && (
        <p role="alert" className="text-sm text-destructive">
          {erreurRetrait}
        </p>
      )}

      {confirmeRetrait && (
        <Modale
          titre="Retirer la signature"
          surtitre="Tous les documents à venir"
          variante="critique"
          fermer={() => setConfirmeRetrait(false)}
          pied={
            <div className="flex justify-end gap-2">
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={() => setConfirmeRetrait(false)}
              >
                Annuler
              </Button>
              <Button type="button" variant="destructive" size="sm" onClick={retirer}>
                Retirer
              </Button>
            </div>
          }
        >
          <div>
            <p className="text-sm">Les prochains documents seront émis avec une zone de signature vierge.</p>
            <details className="text-sm">
              <summary className="min-h-11 cursor-pointer py-3 font-semibold">En savoir plus</summary>
              <p className="text-sm">
              La zone de signature restera vierge sur TOUS les documents émis
              ensuite — quittances, reçus, courriers. Les documents déjà générés
              ne changent pas, et vous pourrez déposer une nouvelle signature à
              tout moment.
            </p>
            </details>
          </div>
        </Modale>
      )}

      {!lectureSeule && (
        <form data-saisie-confirmee action={action} className="space-y-2">
          <div className="space-y-1.5">
            <Label htmlFor="sig-fichier">
              {apercu ? "Remplacer la signature" : "Déposer une signature"} (PNG/JPEG, 1 Mo max)
            </Label>
            <ChampFichier id="sig-fichier" name="fichier" accept=".png,.jpg,.jpeg" required />
          </div>
          {/* 24/09 : même bouton que la carte Identité — petit et en contour,
              le seul geste du formulaire se lisait comme une action secondaire.
              Audit visuel du 15/12/2026 : « Zoho » seul ne disait pas ce que c'est. Seule la case cochée est contrôlée
              (actions/signature.ts) : le texte n'est ni enregistré ni versionné. */}
          <label className="flex items-start gap-2 text-sm"><input type="checkbox" name="autorisation_signature" required className="mt-1 size-4 accent-primary"/><span>Cette signature est la mienne. J’autorise son utilisation sur les quittances, reçus, attestations et courriers que je génère. Les accords à signer passent par Zoho Sign, un service de signature électronique, avec un code SMS.</span></label>
          <BoutonEnvoi enCoursTexte="Enregistrement…">Enregistrer</BoutonEnvoi>
          {etat.erreur && (
            <p role="alert" className="text-sm text-destructive">
              {etat.erreur}
            </p>
          )}
          {etat.succes && (
            <p role="status" className="text-sm text-success-soft-foreground">
              {etat.succes}
            </p>
          )}
        </form>
      )}
    </div>
  );
}
