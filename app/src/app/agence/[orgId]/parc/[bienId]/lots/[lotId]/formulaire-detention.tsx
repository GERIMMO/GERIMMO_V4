"use client";
import { InputDateJour } from "@/components/input-date-jour";

import { useEffect, useRef, useState } from "react";
import { useActionStateProtegee as useActionState } from "@/lib/use-action-state-protegee";
import { useActionFormulaire } from "@/lib/use-action-formulaire";
import {
  ajouterDetention,
  cloreDetention,
  supprimerDetention,
  rouvrirDetention,
  type EtatParc,
} from "@/app/actions/parc";
import { BoutonEnvoi } from "@/components/ui/bouton-envoi";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Modale } from "@/components/ui/modale";
import { nomComplet } from "@/lib/roles-personnes";
import { AIDE_QUALITE, QUALITES_BAILLEUR, estBailleurSociete } from "@/lib/qualite-bailleur";

type Personne = { id: string; nom: string; prenom: string | null };
const FICHE_VIDE = { nom: "", qualite: "", siren: "", prenom: "", email: "", dateNaissance: "", communeNaissance: "", adresse: "", codePostal: "", ville: "" };

export function FormulaireDetention({
  orgId,
  bienId,
  lotId,
  personnes,
  proprietairesIds,
  premierProprietaire,
  estProprietaire = false,
}: {
  orgId: string;
  bienId: string;
  lotId: string;
  personnes: Personne[];
  proprietairesIds: string[];
  premierProprietaire: boolean;
  /** Espace du propriétaire direct : ses fiches vivent dans « Personnes », pas « Personnes ». */
  estProprietaire?: boolean;
}) {
  const actionLiee = ajouterDetention.bind(null, orgId, bienId, lotId);
  const { etat, soumettre: action, enCours } = useActionFormulaire<EtatParc>(actionLiee);
  const formulaire = useRef<HTMLFormElement>(null);
  const [choix, setChoix] = useState("");
  // L'agent déclare l'indivision → la quote-part s'ouvre dès le 1er propriétaire.
  const [indivision, setIndivision] = useState(false);
  // Nouvelle personne : saisie en pop-up (recette 13/08), valeurs reportées
  // dans le formulaire via des champs cachés.
  const [modaleOuverte, setModaleOuverte] = useState(false);
  const [nouveau, setNouveau] = useState(FICHE_VIDE);
  const [personnesAjoutees, setPersonnesAjoutees] = useState<Personne[]>([]);
  const [etatTraite, setEtatTraite] = useState<EtatParc>();
  const refNom = useRef<HTMLInputElement>(null);
  const refEmail = useRef<HTMLInputElement>(null);

  // Consommer le retour une seule fois : après la reprise, un changement
  // manuel de propriétaire doit rester possible. L'option locale couvre
  // aussi le délai de rafraîchissement de la liste venant du serveur.
  if (etat !== etatTraite) {
    setEtatTraite(etat);
    if (etat.personneCreee) {
      const personne = etat.personneCreee;
      setChoix(personne.id);
      setPersonnesAjoutees((precedentes) => precedentes.some((p) => p.id === personne.id)
        ? precedentes : [...precedentes, personne]);
      setModaleOuverte(false);
    }
  }

  const annulerNouveau = () => {
    setModaleOuverte(false);
    setNouveau(FICHE_VIDE);
    setChoix("");
  };

  // Clic sur le fond : on referme sans perdre une saisie déjà commencée —
  // seule une pop-up vide vaut annulation (revue 13/08). « Vide » : aucun champ
  // rempli, pas seulement le nom et l'email (audit #264, TRV-01 : une adresse
  // seule était effacée sans prévenir).
  const fermerModale = () => {
    if (Object.values(nouveau).every((valeur) => !valeur)) {
      annulerNouveau();
      return;
    }
    setModaleOuverte(false);
  };

  // C : les propriétaires existants remontent en tête ; on garde tout le monde.
  const personnesDisponibles = [
    ...personnes,
    ...personnesAjoutees.filter((p) => !personnes.some((existante) => existante.id === p.id)),
  ];
  const dejaProprietaires = personnesDisponibles.filter((p) => proprietairesIds.includes(p.id));
  const autres = personnesDisponibles.filter((p) => !proprietairesIds.includes(p.id));
  // Quote-part visible dès qu'il y a (ou qu'on déclare) plusieurs propriétaires
  const montrerQuotePart = !premierProprietaire || indivision;
  // La qualité se choisit, elle ne se déduit pas d'un prénom vide : la durée du bail nu
  // en dépend (lib/qualite-bailleur.ts). Seule une personne physique porte un prénom (audit #264, FL-04).
  const personnePhysique = nouveau.qualite === "Personne physique";
  const personneMorale = estBailleurSociete(nouveau.qualite);

  useEffect(() => {
    if (!etat.succes) return;
    formulaire.current?.reset();
    // Après le rendu, sinon React enchaîne deux passes pour rien.
    const minuterie = setTimeout(() => {
      setIndivision(false);
      setChoix("");
      setNouveau(FICHE_VIDE);
    }, 0);
    return () => clearTimeout(minuterie);
  }, [etat]);

  return (
    <form data-saisie-confirmee ref={formulaire} onSubmit={action} className="space-y-3 border-t border-border pt-4">
      <fieldset disabled={enCours || Boolean(etat.succes)} className="space-y-3 min-w-0">
      <p className="text-sm font-medium">
        {premierProprietaire
          ? "Le propriétaire du lot"
          : "Ajouter un propriétaire (indivision)"}
      </p>
      <div className="grid gap-3 sm:grid-cols-2">
        <div className="space-y-1.5">
          <Label htmlFor="detention-personne">Propriétaire</Label>
          <select
            id="detention-personne"
            name="person_id"
            required
            value={choix}
            onChange={(e) => {
              setChoix(e.target.value);
              // « Nouvelle personne » : la saisie se fait dans une pop-up
              if (e.target.value === "nouvelle") setModaleOuverte(true);
            }}
            className="h-9 w-full rounded-md border border-input bg-transparent px-2 text-sm"
          >
            <option value="" disabled>
              Choisir
            </option>
            {dejaProprietaires.length > 0 && (
              <optgroup label="Propriétaires existants">
                {dejaProprietaires.map((p) => (
                  <option key={p.id} value={p.id}>
                    {nomComplet(p)}
                  </option>
                ))}
              </optgroup>
            )}
            {autres.length > 0 && (
              <optgroup label="Autres personnes">
                {autres.map((p) => (
                  <option key={p.id} value={p.id}>
                    {nomComplet(p)}
                  </option>
                ))}
              </optgroup>
            )}
            <option value="nouvelle">+ Nouvelle personne…</option>
          </select>
        </div>
        {premierProprietaire && (
          <label className="flex items-center gap-2 text-sm sm:col-span-2">
            <input
              type="checkbox"
              checked={indivision}
              onChange={(e) => setIndivision(e.target.checked)}
              className="h-4 w-4 rounded border-input"
            />
            Indivision — plusieurs propriétaires dont il faut préciser la part
          </label>
        )}
        {montrerQuotePart ? (
          <div className="space-y-1.5">
            <Label htmlFor="detention-quote-part">Part de propriété (%)</Label>
            {/* En erreur, la saisie est reposée via etat.valeurs (recette 22/08) */}
            <Input
              id="detention-quote-part"
              name="quote_part"
              type="text"
              inputMode="decimal"
              required
              placeholder="ex. 50"
              defaultValue={etat.valeurs?.quote_part}
            />
          </div>
        ) : (
          // RM variante V1 : un seul propriétaire → 100 % implicite, champ masqué
          <input type="hidden" name="quote_part" value="100" />
        )}
        {choix === "nouvelle" && (
          <>
            {/* Valeurs saisies dans la pop-up, reportées ici pour l'envoi */}
            <input type="hidden" name="nouveau_nom" value={nouveau.nom} />
            <input type="hidden" name="nouveau_qualite" value={nouveau.qualite} />
            {personneMorale && <input type="hidden" name="nouveau_siren" value={nouveau.siren} />}
            <input type="hidden" name="nouveau_prenom" value={personnePhysique ? nouveau.prenom : ""} />
            <input type="hidden" name="nouveau_email" value={nouveau.email} />
            <input type="hidden" name="nouveau_date_naissance" value={personnePhysique ? nouveau.dateNaissance : ""} />
            <input type="hidden" name="nouveau_commune_naissance" value={personnePhysique ? nouveau.communeNaissance : ""} />
            <input type="hidden" name="nouveau_adresse" value={nouveau.adresse} />
            <input type="hidden" name="nouveau_code_postal" value={nouveau.codePostal} />
            <input type="hidden" name="nouveau_ville" value={nouveau.ville} />
            {!modaleOuverte && (
              <p className="text-xs text-muted-foreground sm:col-span-2">
                Nouveau <b>propriétaire</b> : {nomComplet(personnePhysique ? nouveau : { nom: nouveau.nom }) || "nom à compléter"}{nouveau.qualite ? ` · ${nouveau.qualite}` : ""} — {nouveau.email || "adresse e-mail à compléter"}{" "}
                <button
                  type="button"
                  onClick={() => setModaleOuverte(true)}
                  className="text-[var(--bleu)] underline-offset-2 hover:underline"
                >
                  modifier
                </button>
              </p>
            )}
          </>
        )}
        <div className="space-y-1.5">
          <Label htmlFor="detention-debut">Début de détention</Label>
          <InputDateJour id="detention-debut" name="date_debut" valeurSoumise={etat.valeurs?.date_debut} />
          <p className="text-sm text-muted-foreground">
            Vide = aujourd’hui. La somme active ne peut pas dépasser 100&nbsp;%.
          </p>
        </div>
      </div>
      {etat.erreur && <p className="text-sm text-destructive">{etat.erreur}</p>}
      {etat.succes && (
        <p className="text-sm text-success-soft-foreground">{etat.succes}</p>
      )}
      <BoutonEnvoi enCours={enCours} size="sm" variant="outline" enCoursTexte="Enregistrement…">
        Enregistrer la détention
      </BoutonEnvoi>

      {/* Pop-up « nouveau propriétaire » (recette 13/08) : fiche créée à la
          volée avec le rôle propriétaire mandant — mêmes règles que
          l'assistant (email obligatoire et unique dans l'agence). Modale
          unique de la charte (recette 22/08). */}
      {modaleOuverte && (
        <Modale
          titre="Nouveau propriétaire"
          surtitre={"La fiche complète se retrouve dans Personnes"}
          fermer={fermerModale}
        >
          <div
            className="space-y-3"
            onKeyDown={(e) => {
              // Entrée dans un champ valide la pop-up (sans soumettre la
              // détention) — sur un bouton, elle garde son sens.
              if (e.key === "Enter" && (e.target as HTMLElement).tagName === "INPUT") {
                e.preventDefault();
                if ([...e.currentTarget.querySelectorAll<HTMLInputElement | HTMLSelectElement>("input, select")].every(input => input.reportValidity())) {
                  setModaleOuverte(false);
                }
              }
            }}
          >
              <div className="space-y-1.5">
                <Label htmlFor="detention-nom">Nom ou raison sociale *</Label>
                <Input
                  id="detention-nom"
                  ref={refNom}
                  required
                  maxLength={120}
                  value={nouveau.nom}
                  onChange={(e) => setNouveau({ ...nouveau, nom: e.target.value })}
                />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="detention-qualite">Qualité du propriétaire *</Label>
                {/* Liste fermée, comme sur la fiche de la personne : 3 ans pour une personne
                    physique, une indivision de personnes physiques ou une SCI familiale, 6 ans
                    pour une autre personne morale (art. 10 et 13 de la loi du 6 juillet 1989). */}
                <select
                  id="detention-qualite"
                  required
                  value={nouveau.qualite}
                  onChange={(e) => setNouveau({ ...nouveau, qualite: e.target.value })}
                  className="h-9 w-full rounded-md border border-input bg-transparent px-2 text-sm"
                >
                  <option value="" disabled>Choisir</option>
                  {QUALITES_BAILLEUR.map((q) => (
                    <option key={q} value={q}>
                      {q} — {AIDE_QUALITE[q]}
                    </option>
                  ))}
                </select>
              </div>

              {personneMorale && <div className="space-y-1.5">
                <Label htmlFor="detention-siren">SIREN (facultatif)</Label>
                <Input id="detention-siren" inputMode="numeric" maxLength={16} value={nouveau.siren} onChange={(e) => setNouveau({ ...nouveau, siren: e.target.value })} />
              </div>}
              <div className="space-y-1.5"><Label htmlFor="detention-adresse">Adresse *</Label><Input id="detention-adresse" required value={nouveau.adresse} onChange={(e) => setNouveau({ ...nouveau, adresse: e.target.value })} /></div>
              <div className="grid gap-3 sm:grid-cols-2">
                <div className="space-y-1.5"><Label htmlFor="detention-cp">Code postal *</Label><Input id="detention-cp" required value={nouveau.codePostal} onChange={(e) => setNouveau({ ...nouveau, codePostal: e.target.value })} /></div>
                <div className="space-y-1.5"><Label htmlFor="detention-ville">Ville *</Label><Input id="detention-ville" required value={nouveau.ville} onChange={(e) => setNouveau({ ...nouveau, ville: e.target.value })} /></div>
              </div>
              {personnePhysique && <div className="space-y-1.5">
                <Label htmlFor="detention-prenom">Prénom *</Label>
                <Input
                  id="detention-prenom"
                  required
                  maxLength={120}
                  value={nouveau.prenom}
                  onChange={(e) => setNouveau({ ...nouveau, prenom: e.target.value })}
                />
              </div>}
              {personnePhysique && <div className="grid gap-3 sm:grid-cols-2">
                <div className="space-y-1.5"><Label htmlFor="detention-naissance">Date de naissance *</Label><Input id="detention-naissance" type="date" required value={nouveau.dateNaissance} onChange={(e) => setNouveau({ ...nouveau, dateNaissance: e.target.value })} /></div>
                <div className="space-y-1.5"><Label htmlFor="detention-commune-naissance">Commune de naissance *</Label><Input id="detention-commune-naissance" required value={nouveau.communeNaissance} onChange={(e) => setNouveau({ ...nouveau, communeNaissance: e.target.value })} /></div>
              </div>}
              <div className="space-y-1.5">
                <Label htmlFor="detention-email">Adresse e-mail *</Label>
                <Input
                  id="detention-email"
                  ref={refEmail}
                  type="email"
                  required
                  maxLength={200}
                  value={nouveau.email}
                  onChange={(e) => setNouveau({ ...nouveau, email: e.target.value })}
                />
                <p className="text-sm text-muted-foreground">
                  Une adresse ne peut appartenir qu’à une seule fiche{" "}
                  {estProprietaire ? "de votre espace" : "de l’agence"}.
                </p>
              </div>
              <div className="flex items-center justify-end gap-2">
                <Button type="button" variant="ghost" size="sm" onClick={annulerNouveau}>
                  Annuler
                </Button>
                <Button
                  type="button"
                  size="sm"
                  onClick={(e) => {
                    if (![...e.currentTarget.closest(".space-y-3")!.querySelectorAll<HTMLInputElement | HTMLSelectElement>("input, select")].every(input => input.reportValidity())) return;
                    // Validation native des deux champs obligatoires avant de
                    // refermer — la création réelle part avec la détention.
                    if (!refNom.current?.reportValidity()) return;
                    if (!refEmail.current?.reportValidity()) return;
                    setModaleOuverte(false);
                  }}
                >
                  Valider
                </Button>
              </div>
          </div>
        </Modale>
      )}
      </fieldset>
      {etat.succes && (
        <Button type="button" size="sm" variant="outline" onClick={() => window.location.reload()}>
          Afficher la répartition mise à jour
        </Button>
      )}
    </form>
  );
}

// Fin de détention : pose date_fin à aujourd'hui, jamais de suppression
export function BoutonCloreDetention({
  orgId,
  bienId,
  lotId,
  detentionId,
  proprietaire,
  quotePart,
}: {
  orgId: string;
  bienId: string;
  lotId: string;
  detentionId: string;
  /** Nommés dans la confirmation : on sait quelle propriété prend fin. */
  proprietaire: string;
  quotePart: number;
}) {
  const actionLiee = cloreDetention.bind(null, orgId, bienId, lotId, detentionId);
  const [etat, action, enCours] = useActionState<EtatParc, FormData>(actionLiee, {});
  // G-19 (recette du 11/11/2026) : « Fermer », dans un panneau, se lisait « fermer le panneau » et mettait fin
  // à la propriété au premier clic. Le libellé dit maintenant ce qu'il fait et rien ne change sans confirmation.
  const [confirme, setConfirme] = useState(false);
  const formulaire = useRef<HTMLFormElement>(null);
  return (
    <form data-saisie-confirmee ref={formulaire} action={action} className="shrink-0">
      <Button type="button" size="sm" variant="ghost" onClick={() => setConfirme(true)} aria-haspopup="dialog" disabled={enCours}>
        Mettre fin à la détention…
      </Button>
      {etat.erreur && <p role="alert" className="text-sm text-destructive">{etat.erreur}</p>}
      {confirme && (
        <Modale
          titre="Mettre fin à cette détention"
          surtitre="Propriété du lot"
          variante="critique"
          fermer={() => setConfirme(false)}
          pied={
            <div className="flex justify-end gap-2">
              <Button type="button" variant="outline" size="sm" onClick={() => setConfirme(false)}>
                Annuler
              </Button>
              <Button
                type="button"
                variant="destructive"
                size="sm"
                onClick={() => {
                  setConfirme(false);
                  formulaire.current?.requestSubmit();
                }}
              >
                Mettre fin à la détention
              </Button>
            </div>
          }
        >
          <div className="space-y-2 text-sm">
            <p><b>{proprietaire}</b> ({quotePart} %) garde sa part de ce lot jusqu’à la fin de la journée.</p>
            <p>Dès demain, la détention figurera dans « Détentions passées et à venir ». Vous pourrez la rouvrir en cas d’erreur.</p>
            <p>Pour remettre le lot en location, la propriété devra de nouveau être répartie à 100 %.</p>
          </div>
        </Modale>
      )}
    </form>
  );
}

// Erreur de saisie : supprime la détention (refusé en base si le lot a un bail).
export function BoutonSupprimerDetention({
  orgId,
  bienId,
  lotId,
  detentionId,
  proprietaire,
  quotePart,
}: {
  orgId: string;
  bienId: string;
  lotId: string;
  detentionId: string;
  /** Nommés dans la confirmation : on sait ce qu'on efface. */
  proprietaire: string;
  quotePart: number;
}) {
  const actionLiee = supprimerDetention.bind(null, orgId, bienId, lotId, detentionId);
  const [etat, action] = useActionState<EtatParc, FormData>(actionLiee, {});
  // Ce bouton SUPPRIME la ligne (à la différence de « Mettre fin à la détention », qui la clôt en
  // gardant l'historique) : il le dit dans son libellé — « Corriger » ne
  // l'annonçait pas. Au doigt, un tap raté ne doit pas effacer une
  // détention — confirmation d'abord (audit mobile 10/09).
  const [confirme, setConfirme] = useState(false);
  const formulaire = useRef<HTMLFormElement>(null);
  return (
    <form data-saisie-confirmee ref={formulaire} action={action} className="shrink-0">
      <Button type="button" size="sm" onClick={() => setConfirme(true)} variant="outline" className="btn-retirer">
        Supprimer (erreur de saisie)
      </Button>
      {etat.erreur && <p className="text-sm text-destructive">{etat.erreur}</p>}
      {confirme && (
        <Modale
          titre="Supprimer cette ligne de détention"
          surtitre="Correction de saisie"
          variante="critique"
          fermer={() => setConfirme(false)}
          pied={
            <div className="flex justify-end gap-2">
              <Button type="button" variant="outline" size="sm" onClick={() => setConfirme(false)}>
                Annuler
              </Button>
              <Button
                type="button"
                variant="destructive"
                size="sm"
                onClick={() => {
                  setConfirme(false);
                  formulaire.current?.requestSubmit();
                }}
              >
                Supprimer
              </Button>
            </div>
          }
        >
          <div className="space-y-2 text-sm">
            <p>Supprimer la détention de <b>{proprietaire}</b> ({quotePart} %) ? Cette action efface la ligne de l’historique. Elle est réservée aux erreurs de saisie.</p>
            <p>Pour garder la trace d’une détention qui prend fin, utilisez « Mettre fin à la détention ».</p>
          </div>
        </Modale>
      )}
    </form>
  );
}

// Rouvrir une détention close par erreur (garde-fou 100 % + trace horodatée).
export function BoutonRouvrirDetention({
  orgId,
  bienId,
  lotId,
  detentionId,
}: {
  orgId: string;
  bienId: string;
  lotId: string;
  detentionId: string;
}) {
  const actionLiee = rouvrirDetention.bind(null, orgId, bienId, lotId, detentionId);
  const [etat, action] = useActionState<EtatParc, FormData>(actionLiee, {});
  return (
    <form data-saisie-confirmee action={action} className="shrink-0">
      <BoutonEnvoi size="sm" variant="ghost" enCoursTexte="…">
        Rouvrir
      </BoutonEnvoi>
      {etat.erreur && <p className="text-sm text-destructive">{etat.erreur}</p>}
    </form>
  );
}
