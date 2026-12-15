"use client";

import { useActionState, useState } from "react";
import Link from "next/link";
import { inscrireProprietaire, type EtatInscription } from "@/app/actions/auth";
import { Button } from "@/components/ui/button";
import { BoutonEnvoi } from "@/components/ui/bouton-envoi";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Card, CardContent } from "@/components/ui/card";
import { AlerteFormulaire } from "@/components/alerte-formulaire";
import { InfoContextuelle } from "@/components/info-contextuelle";
import { CHAMP_ATTRIBUTION_PROMOTION } from "@/lib/promotions/contenu";

export function FormulaireInscription({
  codeParrain,
  promotion,
}: {
  codeParrain?: string | null;
  promotion?: string;
}) {
  const [etat, action] = useActionState<EtatInscription, FormData>(
    inscrireProprietaire,
    {}
  );

  // Relecture du 23/10 (même défaut que PRO-4) : React remet le formulaire à zéro après chaque action, et un <select>
  // déjà monté ne reprend pas un nouveau `defaultValue`. Après un refus, la liste revenait à « Personne physique » et un
  // second envoi enregistrait une autre qualité que celle choisie. La clé, égale à la valeur à reposer, remonte la
  // liste quand cette valeur change : elle part de la qualité envoyée. Sans script, le HTML du serveur la porte déjà.
  const [choix, setChoix] = useState<{ pour: typeof etat; qualite: string } | null>(null);
  const qualiteInitiale = etat.valeurs?.qualite ?? "Personne physique";
  const qualite = choix?.pour === etat ? choix.qualite : qualiteInitiale;
  const societe = ["SCI", "SCI familiale", "Personne morale"].includes(qualite);

  if (etat.message) {
    return (
      <Card>
        <CardContent className="space-y-4 pt-6">
          <p className="auth-message" data-ton="succes">
            {etat.message}
          </p>
          <Button
            variant="outline"
            className="w-full"
            nativeButton={false}
            render={<Link href="/connexion">Retour à la connexion</Link>}
          />
        </CardContent>
      </Card>
    );
  }

  return (
    <Card>
      <CardContent className="pt-4 sm:pt-6">
        <form data-saisie-libre action={action} className="space-y-3 sm:space-y-4">
          {promotion && <input type="hidden" name={CHAMP_ATTRIBUTION_PROMOTION} value={promotion} />}
          <div className="space-y-2">
            <Label htmlFor="nom">Votre nom</Label>
            <Input id="nom" name="nom" maxLength={100} autoComplete="family-name" required defaultValue={etat.valeurs?.nom} className="min-h-11" />
          </div>
          <div className="space-y-2">
            <Label htmlFor="email">Adresse e-mail</Label>
            <Input
              className="min-h-11"
              id="email"
              name="email"
              type="email"
              autoComplete="email"
              required
              defaultValue={etat.valeurs?.email}
            />
          </div>
          <div className="space-y-2">
            <Label htmlFor="ins-qualite">Vous louez en tant que</Label>
            <select key={`qualite-${qualiteInitiale}`} id="ins-qualite" name="qualite" defaultValue={qualiteInitiale} onChange={e => setChoix({ pour: etat, qualite: e.target.value })} className="min-h-11 w-full rounded-lg border border-input bg-transparent px-3 text-base outline-none focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/50 md:text-sm">
              <option value="Personne physique">Particulier</option>
              <option value="SCI">SCI</option>
              <option value="SCI familiale">SCI familiale</option>
              <option value="Indivision (personnes physiques)">Indivision entre particuliers</option>
              <option value="Personne morale">Autre société</option>
            </select>
          </div>
          {/* SCI-4 (audit du 19/11) : le prénom de la personne qui gère la société se demande ici, à côté du nom de la
              société, comme à l'écran de confirmation ; un particulier ne le voit pas et n'a rien de plus à saisir. */}
          {societe && <div className="space-y-4">
            <div className="space-y-2">
              <Label htmlFor="raison-sociale">Nom de la société</Label>
              <Input id="raison-sociale" name="raison_sociale" required maxLength={100} autoComplete="organization" defaultValue={etat.valeurs?.raison_sociale} />
            </div>
            <div className="space-y-2">
              <Label htmlFor="prenom">Votre prénom</Label>
              <Input id="prenom" name="prenom" required maxLength={100} autoComplete="given-name" aria-describedby="aide-societe" defaultValue={etat.valeurs?.prenom} className="min-h-11" />
            </div>
            <p id="aide-societe" className="text-xs text-muted-foreground">La société détiendra les biens. Votre prénom et votre nom identifient la personne qui gère la société et son espace ; le pouvoir de signer sera vérifié pour chaque bail.</p>
          </div>}
          <details key={`parrain-${etat.valeurs?.code_parrainage ?? codeParrain ?? ""}`} open={!!(etat.valeurs?.code_parrainage ?? codeParrain)} className="rounded-[var(--rayon-bouton)] border border-[var(--filet)] px-3 text-sm">
            <summary className="flex min-h-11 cursor-pointer items-center text-muted-foreground">Vous avez un code de parrainage ?</summary>
            <div className="space-y-2 pb-3">
              <div className="flex items-center gap-1">
                <Label htmlFor="code-parrainage">Code de parrainage (facultatif)</Label>
                <InfoContextuelle libelle="À propos du code de parrainage">
                  Le code identifie votre parrain. Il ne change rien à la gratuité du lancement : aucune carte n&apos;est demandée.
                </InfoContextuelle>
              </div>
              <Input id="code-parrainage" name="code_parrainage" autoComplete="off" autoCapitalize="characters" placeholder="Ex. : ABCD1234" maxLength={12} className="min-h-11" defaultValue={etat.valeurs?.code_parrainage ?? codeParrain ?? ""} />
            </div>
          </details>
          <p className="text-sm text-muted-foreground">
            Confirmez votre e-mail, puis choisissez votre mot de passe et acceptez les{" "}
            <Link href="/conditions" target="_blank" rel="noopener" className="lien-texte">conditions générales d&apos;utilisation et de vente</Link>.
          </p>
          {etat.erreur && <AlerteFormulaire signal={etat}>{etat.erreur}</AlerteFormulaire>}
          {/* Information RGPD au moment de la collecte (art. 13) : une phrase
              et le lien, au plus près du bouton qui envoie les données. */}
          <p className="text-xs text-muted-foreground">
            Vos données servent à gérer votre compte. Vos droits : consultez la{" "}
            <Link href="/confidentialite" target="_blank" rel="noopener" className="lien-texte">
              page confidentialité
            </Link>
            .
          </p>
          <BoutonEnvoi envoiNatif enCoursTexte="Ouverture…" className="min-h-11 w-full">
            Ouvrir mon espace
          </BoutonEnvoi>
          {/* Cible de 44 px au doigt (24/09), sans changer l'allure du texte. */}
          <p className="text-center text-sm">
            <Link
              href="/connexion"
              className="inline-flex min-h-11 items-center text-muted-foreground underline-offset-4 hover:underline"
            >
              J&apos;ai déjà un compte
            </Link>
          </p>
        </form>
      </CardContent>
    </Card>
  );
}
