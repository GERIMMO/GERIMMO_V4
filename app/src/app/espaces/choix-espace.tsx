"use client";

import Link from "next/link";
import { useActionState, useState } from "react";
import { ouvrirEspaceProprietaire, type EtatOuvertureEspace } from "@/app/actions/auth";
import { BoutonEnvoi } from "@/components/ui/bouton-envoi";
import { AdresseOuverture } from "@/components/adresse-ouverture";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { MENTION_LANCEMENT } from "@/lib/lancement";
import { CASE_CONDITIONS_CLIENTS } from "@/lib/conditions-acceptation";
import { estBailleurSociete } from "@/lib/qualite-bailleur";
import { LegendeChamps } from "@/components/titre-ecran";

/**
 * « Que voulez-vous faire ? » — l'écran d'un compte connecté sans aucun espace.
 *
 * Trois situations, trois cartes, dans l'ordre de fréquence : je gère mes
 * propres biens (on ouvre l'espace ici, en une étape) ; je suis artisan (on
 * inscrit l'entreprise) ; je suis locataire (c'est le bailleur qui invite — on
 * le dit, sans bouton). Avant le 24/09, la page ne disait que « rapprochez-vous
 * de votre agence » : une impasse. V1 (13/10) : plus d'offre agence au public.
 */
export function ChoixEspace({
  nomInitial,
  prenomInitial,
  adresseInitiale,
  qualiteInitiale,
  raisonSocialeInitiale,
  reprendre = false,
}: {
  nomInitial?: string;
  prenomInitial?: string;
  adresseInitiale?: { adresse?: string; code_postal?: string; ville?: string };
  qualiteInitiale?: string;
  raisonSocialeInitiale?: string;
  reprendre?: boolean;
}) {
  const [ouvert, setOuvert] = useState(reprendre);
  const [etat, action] = useActionState<EtatOuvertureEspace, FormData>(ouvrirEspaceProprietaire, {});
  const v = etat.valeurs ?? {};
  const qualiteEnvoyee = v.qualite ?? qualiteInitiale ?? "Personne physique";
  const [choix, setChoix] = useState<{ pour: typeof etat; qualite: string } | null>(null);
  const societe = estBailleurSociete(choix?.pour === etat ? choix.qualite : qualiteEnvoyee);

  return (
    <div className="space-y-3">
      <p className="text-muted-foreground">
        Votre compte est créé, mais il n’est encore rattaché à aucun espace.
      </p>

      {/* 1. Je gère mes propres biens — l'espace s'ouvre ici, en une étape. */}
      <div className="carte-espace flex-col items-stretch gap-3">
        <button
          type="button"
          onClick={() => setOuvert(true)}
          aria-expanded={ouvert}
          className="flex w-full items-center gap-3 text-left"
        >
          <span className="pastille-marque flex size-9.5 shrink-0 items-center justify-center rounded-full text-[length:var(--pas-mention)]">
            PR
          </span>
          <span className="min-w-0 flex-1">
            <span className="block font-medium">Je gère mes propres biens</span>
            <span className="block text-xs text-muted-foreground">
              Pour les biens que vous gérez vous-même — espace et abonnement distincts de ceux de votre agence ; {MENTION_LANCEMENT.toLowerCase()}
            </span>
          </span>
          {!ouvert && <span className="text-sm font-medium text-[var(--marque-sombre)]">Ouvrir →</span>}
        </button>
        {ouvert && (
          <form data-saisie-libre action={action} className="space-y-3 border-t border-[var(--filet)] pt-3">
            <LegendeChamps />
            <div className="grid gap-3 sm:grid-cols-2">
              <div className="space-y-1.5">
                <Label htmlFor="ouv-prenom">Prénom{societe ? " *" : ""}</Label>
                <Input id="ouv-prenom" name="prenom" required={societe} maxLength={100} autoComplete="given-name" defaultValue={v.prenom ?? prenomInitial} />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="ouv-nom">Nom *</Label>
                <Input id="ouv-nom" name="nom" required maxLength={100} autoComplete="family-name" defaultValue={v.nom ?? nomInitial} />
              </div>
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="ouv-qualite">Vous êtes</Label>
              <select
                id="ouv-qualite"
                name="qualite"
                key={qualiteEnvoyee}
                defaultValue={qualiteEnvoyee}
                onChange={event => setChoix({ pour: etat, qualite: event.target.value })}
                className="h-11 w-full rounded-lg border border-input bg-transparent px-3 text-sm"
              >
                {/* Liste fermée (audit 29/09) : la durée du bail nu en dépend. */}
                <option value="Personne physique">Personne physique</option>
                <option value="Indivision (personnes physiques)">Indivision (personnes physiques)</option>
                <option value="SCI familiale">SCI familiale (entre parents et alliés)</option>
                <option value="SCI">SCI (non familiale)</option>
                <option value="Personne morale">Autre personne morale (société…)</option>
              </select>
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="ouv-societe">Nom de la société{societe ? " *" : " (si concerné)"}</Label>
              <Input id="ouv-societe" name="raison_sociale" required={societe} maxLength={100} autoComplete="organization" defaultValue={v.raison_sociale ?? raisonSocialeInitiale} />
              <p className="text-xs text-muted-foreground">Pour une SCI, indiquez sa raison sociale : les biens lui seront attribués, et non à son gérant.</p>
            </div>
            <AdresseOuverture prefixe="ouv" valeurs={{ ...adresseInitiale, ...v }} />
            <p className="text-xs text-muted-foreground">L’e-mail de votre compte sert de contact sur vos courriers.</p>
            <label className="flex items-start gap-2 text-sm">
              <input type="checkbox" name="cgu" required className="mt-1" />
              {/* Nouvel onglet (24/09), comme à l'inscription : dans le même
                  onglet, lire les conditions coûtait la saisie en cours, et
                  « ← Retour » ramenait sur la vitrine, pas sur ce formulaire. */}
              {/* Plan de conformité du 23/10 (R60) : le libellé unique de la case des conditions clients, le même qu'au premier
                  mot de passe (CASE_CONDITIONS_CLIENTS). « Mon abonnement » fait accepter, avant le paiement, une version
                  précise (« J'ai lu et j'accepte la version du … des conditions générales ») : autre geste, autre libellé. */}
              <span>
                {CASE_CONDITIONS_CLIENTS.avant}
                <Link href={CASE_CONDITIONS_CLIENTS.href} target="_blank" rel="noopener" className="underline underline-offset-4">
                  {CASE_CONDITIONS_CLIENTS.lien}
                </Link>
                {CASE_CONDITIONS_CLIENTS.apres}
              </span>
            </label>
            <div className="flex flex-wrap items-center gap-3">
              <BoutonEnvoi>Ouvrir mon espace</BoutonEnvoi>
              {etat.erreur && (
                <p role="alert" className="text-sm text-destructive">
                  {etat.erreur}
                </p>
              )}
            </div>
          </form>
        )}
      </div>

      {/* 2. Je suis artisan — l'entreprise s'inscrit depuis ce même compte. */}
      <Link href="/artisan/inscription" className="carte-espace">
        <span className="pastille-marque flex size-9.5 shrink-0 items-center justify-center rounded-full text-[length:var(--pas-mention)]">
          AR
        </span>
        <span className="min-w-0 flex-1">
          <span className="block font-medium">Je suis artisan</span>
          <span className="block text-xs text-muted-foreground">
            Inscrire mon entreprise pour recevoir des demandes de devis et des missions
          </span>
        </span>
        <span className="text-sm font-medium text-[var(--marque-sombre)]">Inscrire →</span>
      </Link>

      {/* 3. Locataire : rien à faire ici, c'est le bailleur (ou son gestionnaire)
          qui invite. Pas de bouton, donc pas de fausse promesse. */}
      <div className="carte-espace indisponible cursor-default">
        <span className="pastille-marque flex size-9.5 shrink-0 items-center justify-center rounded-full text-[length:var(--pas-mention)]">
          LO
        </span>
        <span className="min-w-0 flex-1">
          <span className="block font-medium">Je suis locataire</span>
          <span className="block text-xs text-muted-foreground">
            C’est votre bailleur, ou son gestionnaire, qui vous envoie l’invitation, à cette adresse
            e-mail. Vérifiez vos courriers, ou demandez-la-lui.
          </span>
        </span>
      </div>

    </div>
  );
}
