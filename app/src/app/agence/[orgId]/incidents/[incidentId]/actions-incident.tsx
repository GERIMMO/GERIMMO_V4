"use client";

import { useRef, useEffect, useId } from "react";
import { useActionStateProtegee as useActionState } from "@/lib/use-action-state-protegee";
import {
  attribuerIncident,
  cloturerIncident,
  corrigerUrgenceIncident,
  joindrePhotoIncident,
  qualifierIncident,
  rouvrirIncident,
  type EtatIncidentAction,
} from "@/app/actions/incidents";
import { compresserChampFichiers } from "@/lib/compresser-image";
import { RepereJuridique } from "../nouveau/formulaire-incident";
import { IMPUTATIONS_INCIDENT, MOTIF_CORRECTION_URGENCE, MOTIFS_CLOTURE } from "@/lib/incidents";
import { BoutonEnvoi } from "@/components/ui/bouton-envoi";
import { Input } from "@/components/ui/input";
import { ChampFichier } from "@/components/champ-fichier";
import { Label } from "@/components/ui/label";
import { afficherToast } from "@/components/ui/toast";

// min-w-0 : en flex, un select natif refuse sinon de descendre sous sa plus
// longue option et fait déborder la ligne (audit mobile 09/09)
const classeSelect =
  "h-9 w-full min-w-0 rounded-md border border-input bg-transparent px-2 text-sm";
const classeTextarea =
  "w-full rounded-md border border-input bg-transparent px-2.5 py-2 text-sm";

function Retour({ etat }: { etat: EtatIncidentAction }) {
  return (
    <>
      {etat.erreur && <p className="text-sm text-destructive">{etat.erreur}</p>}
      {etat.succes && <p className="text-sm text-success-soft-foreground">{etat.succes}</p>}
    </>
  );
}

// Qualification / imputation (RM-7.2) : l'agent choisit — rien n'est
// pré-sélectionné (RM-7.2.1) — et justifie (opposable, RM-7.2.3).
// `apresSucces` : la pop-up de traitement (recette 22/08) se referme sur le
// geste abouti — la fiche, elle, reste en place.
//
// 24/09 : `imputation` / `justification` rechargent la décision EN PLACE quand
// on requalifie un dossier déjà qualifié. Ce n'est pas une proposition
// automatique (RM-7.2.1 vise un conseil déduit de la catégorie) : c'est la
// décision du gestionnaire lui-même, qu'il maintient ou corrige sans tout
// ressaisir. Un dossier à qualifier n'en passe pas : rien n'y est coché.
export function FormulaireQualification({
  orgId,
  incidentId,
  categorie,
  imputation,
  justification,
  apresSucces,
  estProprietaire = false,
  informeLocataire = true,
  partiesCommunes = false,
}: {
  orgId: string;
  incidentId: string;
  categorie: string;
  imputation?: string | null;
  justification?: string | null;
  apresSucces?: () => void;
  /** Propriétaire direct : le repère juridique lui dit « C'est vous qui décidez qui paie ». */
  estProprietaire?: boolean;
  informeLocataire?: boolean;
  partiesCommunes?: boolean;
}) {
  const actionLiee = qualifierIncident.bind(null, orgId, incidentId);
  const idJustification = useId();
  const [etat, action] = useActionState<EtatIncidentAction, FormData>(actionLiee, {});
  useEffect(() => {
    if (etat.succes) apresSucces?.();
  }, [etat.succes, apresSucces]);

  return (
    <form data-saisie-confirmee action={action} className="incident-formulaire-qualification space-y-3">
      {!partiesCommunes && <RepereJuridique slug={categorie} estProprietaire={estProprietaire} />}
      <fieldset className="space-y-1.5">
        <legend className={estProprietaire ? "sr-only" : "libelle-champ"}>Qui prend en charge *</legend>
        {/* Décision opposable : rangées pleine largeur avec du padding — les
            radios natives de 13px se cochent mal au pouce */}
        {partiesCommunes ? <><input type="hidden" name="imputation" value="proprietaire"/><p className="text-sm">Le propriétaire ou la société mandate l’artisan. La répartition des charges se traite ensuite depuis la facture.</p></> : Object.entries(IMPUTATIONS_INCIDENT).map(([valeur, libelle]) => (
          <label key={valeur} className="incident-choix-charge flex items-center gap-2.5 py-2 text-sm">
            <input
              type="radio"
              name="imputation"
              value={valeur}
              required
              defaultChecked={(etat.valeurs?.imputation ?? imputation) === valeur}
              className="size-4 shrink-0 accent-[var(--encre)]"
            />
            {estProprietaire ? ({proprietaire:"À ma charge", locataire:"À la charge du locataire", degradation_fautive:"Dégradation imputable au locataire"} as Record<string,string>)[valeur] ?? libelle : libelle}
          </label>
        ))}
      </fieldset>
      <div className="space-y-1.5">
        <Label htmlFor={idJustification}>{estProprietaire ? "Pourquoi ce choix ? *" : "Justification *"}</Label>
        <textarea
          id={idJustification}
          name="justification"
          required
          // 24/09 : trois lignes — l'aide tient sur trois lignes au téléphone
          // et la troisième était coupée à mi-hauteur.
          rows={3}
          defaultValue={etat.valeurs?.justification ?? justification ?? undefined}
          placeholder="Décrivez le constat et la raison de votre décision."
          className={classeTextarea}
        />
      </div>
      <Retour etat={etat} />
      <BoutonEnvoi enCoursTexte={estProprietaire ? "Enregistrement…" : "Qualification…"}>
        {estProprietaire ? "Confirmer la prise en charge" : "Qualifier l’incident"}
      </BoutonEnvoi>
      {(!estProprietaire || informeLocataire) && <p className="text-sm text-muted-foreground">
        {estProprietaire ? <>Votre décision et cette justification seront visibles dans l’espace du locataire.</> : <>Le locataire est informé immédiatement — avant toute intervention, pas à la
        facture. <strong>Cette justification lui est montrée telle que vous l’écrivez</strong> : gardez
        vos notes personnelles pour vous.</>}
      </p>}
    </form>
  );
}

export function FormulaireCloture({
  orgId,
  incidentId,
  motifs,
  apresSucces,
  avertissements,
}: {
  orgId: string;
  incidentId: string;
  motifs: string[];
  apresSucces?: () => void;
  /**
   * Audit du 10/12 (INC-08) : ce que le gérant doit savoir avant de clore (facture de l'artisan en attente de décision,
   * travaux déclarés avant le rendez-vous). Calculé là où les données sont déjà lues (le dossier) ; absent ailleurs.
   */
  avertissements?: string[];
}) {
  const actionLiee = cloturerIncident.bind(null, orgId, incidentId);
  const idMotif = useId();
  const idCommentaire = useId();
  const [etat, action] = useActionState<EtatIncidentAction, FormData>(async (avant, donnees) => {
    const resultat = await actionLiee(avant, donnees);
    if (resultat.succes) afficherToast(resultat.succes);
    return resultat;
  }, {});
  useEffect(() => {
    if (etat.succes) apresSucces?.();
  }, [etat.succes, apresSucces]);

  return (
    <form data-saisie-confirmee action={action} className="space-y-3">
      <div className="space-y-1.5">
        <Label htmlFor={idMotif}>Motif *</Label>
        <select
          id={idMotif}
          name="motif"
          required
          defaultValue={etat.valeurs?.motif ?? ""}
          className={classeSelect}
        >
          <option value="" disabled>
            Choisir
          </option>
          {motifs.map((m) => (
            <option key={m} value={m}>
              {MOTIFS_CLOTURE[m]}
            </option>
          ))}
        </select>
      </div>
      <div className="space-y-1.5">
        <Label htmlFor={idCommentaire}>Ce qui a été fait</Label>
        <textarea
          id={idCommentaire}
          name="commentaire"
          rows={2}
          defaultValue={etat.valeurs?.commentaire}
          placeholder="« Conseil téléphonique : purge du radiateur, chauffe rétablie. »"
          className={classeTextarea}
        />
      </div>
      {/* Audit du 10/12 (INC-08) : un avertissement, jamais un blocage — la clôture reste possible. */}
      {avertissements && avertissements.length > 0 && (
        <div
          role="note"
          data-avertissements-cloture
          className="space-y-1 rounded-lg border-l-4 border-[var(--warning)] bg-[var(--warning-soft)] px-3.5 py-3 text-sm text-[var(--warning-soft-foreground)]"
        >
          <p className="font-medium">Avant de clôturer :</p>
          <ul className="list-disc space-y-1 pl-5">
            {avertissements.map((a) => (
              <li key={a}>{a}</li>
            ))}
          </ul>
          <p>Vous pouvez tout de même clôturer l’incident.</p>
        </div>
      )}
      <Retour etat={etat} />
      {/* Lot C du visuel (17/12) : l’action finale de la carte est le bouton principal. */}
      <BoutonEnvoi enCoursTexte="Clôture…">
        Clôturer l’incident
      </BoutonEnvoi>
    </form>
  );
}

export function FormulaireReouverture({
  orgId,
  incidentId,
}: {
  orgId: string;
  incidentId: string;
}) {
  const actionLiee = rouvrirIncident.bind(null, orgId, incidentId);
  const [etat, action] = useActionState<EtatIncidentAction, FormData>(actionLiee, {});

  return (
    <form data-saisie-confirmee action={action} className="space-y-3">
      <div className="space-y-1.5">
        <Label htmlFor="motif-reouverture">Pourquoi rouvrir ? *</Label>
        <Input
          id="motif-reouverture"
          name="motif"
          required
          defaultValue={etat.valeurs?.motif}
          placeholder="Le désordre est réapparu…"
        />
      </div>
      <Retour etat={etat} />
      <BoutonEnvoi variant="outline" enCoursTexte="Réouverture…">
        Rouvrir l’incident
      </BoutonEnvoi>
      <p className="text-sm text-muted-foreground">
        L’incident repasse par la qualification ; l’historique de clôture est
        conservé dans la chronologie.
      </p>
    </form>
  );
}

// Attribution : le responsable choisit dans la liste ; un agent se saisit
// d'un dossier libre d'un clic (les règles fines sont défendues en base).
//
// 24/09 : un seul mot pour un dossier sans responsable, celui de la liste —
// « non attribué ». « Personne — pot commun » se lisait comme un nom de plus
// parmi les gestionnaires. Et le responsable a lui aussi son geste en un clic
// (« Me l'attribuer ») : se saisir d'un dossier ne doit pas demander d'ouvrir
// le sélecteur pour y chercher sa propre adresse.
export function FormulaireAttribution({
  orgId,
  incidentId,
  responsable,
  membres,
  monCompte,
  estResponsable,
}: {
  orgId: string;
  incidentId: string;
  responsable: string | null;
  membres: { account_id: string; email: string }[];
  monCompte: string;
  estResponsable: boolean;
}) {
  const actionLiee = attribuerIncident.bind(null, orgId, incidentId);
  const [etat, action] = useActionState<EtatIncidentAction, FormData>(actionLiee, {});

  if (!estResponsable) {
    // Agent : se saisir d'un dossier libre, ou rendre le sien
    if (responsable && responsable !== monCompte) return <Retour etat={etat} />;
    return (
      <form data-saisie-confirmee action={action} className="space-y-2">
        <input type="hidden" name="responsable" value={responsable ? "" : monCompte} />
        <Retour etat={etat} />
        <BoutonEnvoi variant="outline" size="sm">
          {responsable ? "Rendre le dossier" : "Je le prends en charge"}
        </BoutonEnvoi>
      </form>
    );
  }

  return (
    <div className="space-y-2">
      <div className="flex flex-wrap items-center gap-2">
        {responsable !== monCompte && (
          <form data-saisie-confirmee action={action}>
            <input type="hidden" name="responsable" value={monCompte} />
            <BoutonEnvoi variant="outline" size="sm" enCoursTexte="…">
              Me l’attribuer
            </BoutonEnvoi>
          </form>
        )}
        {/* `key` : le sélecteur est non contrôlé — sans remontage, il
            garderait l'ancien choix affiché après « Me l'attribuer ». */}
        <form data-saisie-confirmee
          key={responsable ?? ""}
          action={action}
          className="flex min-w-0 flex-1 basis-[240px] flex-wrap items-center gap-2"
        >
          {/* 24/09 : `flex-1 basis-[180px]` — en `w-full` seul, le sélecteur
              prenait toute la rangée et renvoyait « Attribuer » seul à la
              ligne, même sur bureau. */}
          <select
            name="responsable"
            defaultValue={responsable ?? ""}
            className={`${classeSelect} flex-1 basis-[180px]`}
            aria-label="Attribuer à"
          >
            <option value="">Non attribué</option>
            {membres.map((m) => (
              <option key={m.account_id} value={m.account_id}>
                {m.email}
              </option>
            ))}
          </select>
          <BoutonEnvoi variant="outline" size="sm" enCoursTexte="…">
            Attribuer
          </BoutonEnvoi>
        </form>
      </div>
      <Retour etat={etat} />
    </div>
  );
}

/**
 * Audit palier 1 du 22/11/2026, P1-04 : le gestionnaire corrige l'urgence d'un incident non clos. Replié par défaut :
 * c'est une correction, pas une étape du dossier. Le motif est obligatoire et reste à l'historique.
 */
export function FormulaireUrgence({
  orgId,
  incidentId,
  urgente,
}: {
  orgId: string;
  incidentId: string;
  urgente: boolean;
}) {
  const actionLiee = corrigerUrgenceIncident.bind(null, orgId, incidentId);
  const [etat, action] = useActionState<EtatIncidentAction, FormData>(actionLiee, {});
  const idMotif = useId();
  return (
    <details className="incident-urgence-correction rounded-lg border border-[var(--filet)] bg-[var(--carte)] p-3 text-sm" data-correction-urgence={urgente ? "urgente" : "normale"}>
      <summary className="min-h-11 cursor-pointer content-center font-medium">Corriger l’urgence</summary>
      <form data-saisie-confirmee action={action} className="mt-2 space-y-3">
        <p className="text-[var(--texte-secondaire)]">
          {urgente
            ? "Ce dossier est classé urgent. S’il ne l’est pas, repassez-le en urgence normale."
            : "Ce dossier est classé en urgence normale. S’il ne peut pas attendre, marquez-le urgent."}
        </p>
        <input type="hidden" name="urgence" value={urgente ? "normale" : "urgente"} />
        <div className="space-y-1.5">
          <Label htmlFor={idMotif}>Motif de la correction</Label>
          <textarea id={idMotif} name="motif" required minLength={MOTIF_CORRECTION_URGENCE.min} maxLength={MOTIF_CORRECTION_URGENCE.max} rows={2}
            defaultValue={etat.valeurs?.motif}
            placeholder={urgente ? "Ex. : la fuite est arrêtée, le logement reste utilisable." : "Ex. : plus d’eau chaude depuis deux jours."}
            className="w-full rounded-md border border-input bg-transparent p-2 text-sm" />
          <p className="text-xs text-[var(--texte-secondaire)]">Le motif reste dans l’historique du dossier, avec votre nom. Le locataire n’est pas prévenu de cette correction.</p>
        </div>
        <BoutonEnvoi size="sm" variant="outline" enCoursTexte="Enregistrement…">{urgente ? "Repasser en urgence normale" : "Marquer urgent"}</BoutonEnvoi>
        {etat.erreur && <p role="alert" className="text-sm text-destructive">{etat.erreur}</p>}
        {etat.succes && <p role="status" className="text-sm">{etat.succes}</p>}
      </form>
    </details>
  );
}

export function FormulairePhotoIncident({
  orgId,
  incidentId,
}: {
  orgId: string;
  incidentId: string;
}) {
  const actionLiee = joindrePhotoIncident.bind(null, orgId, incidentId);
  const [etat, action] = useActionState<EtatIncidentAction, FormData>(actionLiee, {});
  const formulaire = useRef<HTMLFormElement>(null);
  const idPhotos = useId();
  useEffect(() => {
    if (etat.succes) formulaire.current?.reset();
  }, [etat]);

  return (
    <form data-saisie-confirmee ref={formulaire} action={action} className="space-y-2">
      {/* Audit 27/09 : en ligne, dans cette carte étroite, « Joindre »
          recouvrait « Choisir des fichiers » (le champ prend toute la
          largeur) et « Aucune photo choisie » était tronqué. Champ puis
          bouton, l'un sous l'autre. */}
      <div className="flex flex-col items-start gap-2">
        {/* Champ + bouton : libellé pour la seule synthèse vocale */}
        <Label htmlFor={idPhotos} className="sr-only">
          Photos à joindre
        </Label>
        {/* Champ fichier en français (nuit du 25 au 26/09) : le natif rendait
            « Choose Files / No file chosen ». */}
        <ChampFichier depotDirect id={idPhotos} name="photos" accept="image/jpeg,image/png" multiple vide="Aucune photo choisie" onChange={(e) => void compresserChampFichiers(e.currentTarget)} required />
        <BoutonEnvoi variant="outline" size="sm" enCoursTexte="…">
          Joindre
        </BoutonEnvoi>
      </div>
      <Retour etat={etat} />
    </form>
  );
}
