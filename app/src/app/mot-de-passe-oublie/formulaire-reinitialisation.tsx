"use client";

import { useActionState } from "react";
import Link from "next/link";
import {
  demanderReinitialisation,
  type EtatReinitialisation,
} from "@/app/actions/auth";
import { BoutonEnvoi } from "@/components/ui/bouton-envoi";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Card, CardContent } from "@/components/ui/card";
import { AlerteFormulaire } from "@/components/alerte-formulaire";
import { InfoContextuelle } from "@/components/info-contextuelle";

export function FormulaireReinitialisation({ apresConfirmation }: { apresConfirmation: boolean }) {
  const [etat, action] = useActionState<EtatReinitialisation, FormData>(
    demanderReinitialisation,
    {}
  );

  return (
    <Card>
      <CardContent className="pt-6">
        {etat.message ? (
          <div className="space-y-4">
            <p className="auth-message" data-ton="succes">
              {etat.message}
            </p>
            <Button
              variant="outline"
              className="w-full"
              nativeButton={false} render={<Link href="/connexion">Retour à la connexion</Link>}
            />
          </div>
        ) : (
          <form data-saisie-libre action={action} className="space-y-4">
            <div className="space-y-2">
              <div className="flex items-center gap-1">
                <Label htmlFor="email">Adresse e-mail</Label>
                {apresConfirmation && (
                  <InfoContextuelle libelle="Pourquoi demander un nouveau lien ?">
                    Par sécurité, un mot de passe choisi avant la confirmation de votre adresse ne permet plus de vous connecter.
                  </InfoContextuelle>
                )}
              </div>
              <Input
                id="email"
                name="email"
                type="email"
                autoComplete="email"
                required
              />
            </div>
            {etat.erreur && <AlerteFormulaire signal={etat}>{etat.erreur}</AlerteFormulaire>}
            <BoutonEnvoi envoiNatif enCoursTexte="Envoi…" className="w-full">
              Envoyer le lien
            </BoutonEnvoi>
            {/* Cible de 44 px au doigt (24/09), sans changer l'allure du texte. */}
            <p className="-mt-2 text-center text-sm">
              <Link
                href="/connexion"
                className="inline-flex min-h-11 items-center text-muted-foreground underline-offset-4 hover:underline"
              >
                Retour à la connexion
              </Link>
            </p>
          </form>
        )}
      </CardContent>
    </Card>
  );
}
