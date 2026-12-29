"use client";

import { useEffect, useRef } from "react";
import { useActionStateProtegee as useActionState } from "@/lib/use-action-state-protegee";
import { creerAlerte, type EtatAlerte } from "@/app/actions/alertes";
import { ASSIGNATION_TOUS } from "@/lib/alertes";
import { CRITICITES } from "@/lib/ged";
import { BoutonEnvoi } from "@/components/ui/bouton-envoi";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { LegendeChamps } from "@/components/titre-ecran";
import { normaliserLibelleParc } from "@/lib/parc";
import { libelleRattachement, valeurRattachement, type CibleRappel } from "@/lib/rattachements-rappels";

type Membre = { account_id: string; email: string; role: string };

export function FormulaireAlerte({
  orgId,
  membres,
  estResponsable,
  estProprietaire = false,
  ciblesRappel,
}: {
  orgId: string;
  membres: Membre[];
  // Seul le responsable de l'agence peut confier à tout le monde
  estResponsable: boolean;
  estProprietaire?: boolean;
  ciblesRappel?: CibleRappel[] | null;
}) {
  const actionLiee = creerAlerte.bind(null, orgId);
  const [etat, action] = useActionState<EtatAlerte, FormData>(
    actionLiee,
    {}
  );
  const formulaire = useRef<HTMLFormElement>(null);

  useEffect(() => {
    if (etat.succes) formulaire.current?.reset();
  }, [etat]);

  return (
    <form data-saisie-confirmee ref={formulaire} action={action} className="formulaire-reperes space-y-4">
      <LegendeChamps />
      <div className="space-y-2">
        <Label htmlFor="titre-alerte">{estProprietaire ? "Que devez-vous faire ? *" : "Titre *"}</Label>
        <Input
          id="titre-alerte"
          name="titre"
          required
          maxLength={200}
          defaultValue={etat.valeurs?.titre}
        />
      </div>
      <div className="space-y-2">
        <Label htmlFor="criticite">{estProprietaire ? "Priorité" : "Criticité"}</Label>
        <select
          id="criticite"
          name="criticite"
          defaultValue={etat.valeurs?.criticite ?? "normale"}
          className="h-9 w-full rounded-md border border-input bg-transparent px-2 text-sm"
        >
          {Object.entries(CRITICITES).map(([valeur, libelle]) => (
            <option key={valeur} value={valeur}>
              {libelle}
            </option>
          ))}
        </select>
        {/* « Ne s'escalade jamais » retiré (24/09) : la note sous la liste dit
            déjà que les informatives ne remontent jamais, et le propriétaire
            en gestion directe n'a personne vers qui remonter. */}
      </div>
      <div className="space-y-2">
        <Label htmlFor="echeance">Échéance (facultatif)</Label>
        <Input id="echeance" name="echeance" type="date" defaultValue={etat.valeurs?.echeance} />
      </div>
      {ciblesRappel && ciblesRappel.length > 0 && (
        <div className="space-y-2">
          <Label htmlFor="rattachement-rappel">Bien ou lot (facultatif)</Label>
          <select
            id="rattachement-rappel"
            name="rattachement"
            defaultValue={etat.valeurs?.rattachement ?? ""}
            className="h-9 w-full rounded-md border border-input bg-transparent px-2 text-sm"
            aria-invalid={Boolean(etat.erreurRattachement)}
            aria-describedby={etat.erreurRattachement ? "erreur-rattachement-rappel" : undefined}
          >
            <option value="">Sans rattachement</option>
            {(["bien", "lot"] as const).map((type) => {
              const cibles = ciblesRappel.filter((cible) => cible.type === type);
              const autresLibelles = new Set(ciblesRappel.filter((cible) => cible.type !== type)
                .map((cible) => normaliserLibelleParc(cible.libelle)));
              return cibles.length > 0 && <optgroup key={type} label={type === "bien" ? "Biens" : "Lots"}>
                {cibles.map((cible) => (
                  <option key={cible.id} value={valeurRattachement(cible)}>
                    {autresLibelles.has(normaliserLibelleParc(cible.libelle)) ? libelleRattachement(cible) : cible.libelle}
                  </option>
                ))}
              </optgroup>;
            })}
          </select>
        </div>
      )}
      {ciblesRappel === null && <p className="err" role="status">Impossible de lire les biens et les lots. Rechargez la page pour rattacher le rappel.</p>}
      {etat.erreurRattachement && <p id="erreur-rattachement-rappel" className="err" role="alert">{etat.erreurRattachement}</p>}
      {/* Seul dans l'espace (le propriétaire en gestion directe, le plus
          souvent) : l'alerte lui revient d'office. Choisir son propre e-mail
          dans une liste d'une ligne était un clic en trop à chaque création
          (24/09). « Confier », le verbe du reste de l'écran. */}
      {membres.length === 1 ? (
        <input type="hidden" name="assignee" value={membres[0].account_id} />
      ) : (
        <div className="space-y-2">
          <Label htmlFor="assignee">Confier à *</Label>
          <select
            id="assignee"
            name="assignee"
            required
            defaultValue={etat.valeurs?.assignee ?? ""}
            className="h-9 w-full rounded-md border border-input bg-transparent px-2 text-sm"
          >
            <option value="" disabled>
              Choisir
            </option>
            {/* Seul le responsable de l'agence peut confier à tout le monde */}
            {estResponsable && <option value={ASSIGNATION_TOUS}>{estProprietaire ? "Tous les membres" : "Toute l’agence"}</option>}
            {membres.map((m) => (
              <option key={m.account_id} value={m.account_id}>
                {m.email}
              </option>
            ))}
          </select>
          <p className="text-sm text-muted-foreground">
            Une alerte est toujours confiée à au moins une personne.
          </p>
        </div>
      )}
      {/* Bloc d'erreur de la charte (.err), comme partout ailleurs */}
      {etat.erreur && (
        <p className="err mb-0" role="alert">
          {etat.erreur}
        </p>
      )}
      {etat.succes && (
        <p className="message-formulaire" data-succes role="status">
          {etat.succes}
        </p>
      )}
      <BoutonEnvoi className="w-full" enCoursTexte="Création…">
        {estProprietaire ? "Créer le rappel" : "Créer l’alerte"}
      </BoutonEnvoi>
    </form>
  );
}
