"use client";
import Link from "next/link";
import { useActionFormulaire } from "@/lib/use-action-formulaire";
import { BoutonGenererDocument } from "@/components/bouton-generer-document";
import { InputDateJour } from "@/components/input-date-jour";

import { useState } from "react";
import { useActionStateProtegee as useActionState } from "@/lib/use-action-state-protegee";
import {
  ajouterEcriture,
  passerContreEcriture,
  cloturerMois,
  ventilerDepense,
  genererRapport,
  envoyerRapport,
  enregistrerVersement,
  type EtatCompta,
} from "@/app/actions/compta";
import { BoutonEnvoi } from "@/components/ui/bouton-envoi";
import { Button } from "@/components/ui/button";
import { CleEnvoi } from "@/components/cle-envoi";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { eur, moisEnFrancais } from "@/lib/ged";
import { useBaseEspace } from "@/components/racine-espace-contexte";
import { CATEGORIES_DEPENSE_SAISIE, categorieDepenseDeSaisie } from "@/lib/fiscal";
import { estTaxeFonciere } from "@/lib/ventilation-teom";

// Le dernier mois RÉVOLU, à partir d'un « AAAA-MM ». C'est le mois que la base
// accepte de clôturer (RM-4.4.1) et donc le seul dont un rapport de gestion
// puisse être généré, puisque la génération est bloquée tant que la période
// n'est pas close (RM-6.1.2). Les deux formulaires de l'écran doivent viser le
// même mois : proposer le mois en cours au rapport menait tout droit au refus
// « Mois non clôturé » dès lors que le mois en cours ne se clôture plus.
function dernierMoisRevolu(moisCourant: string): string {
  const [an, mois] = moisCourant.split("-").map(Number);
  const anPrecedent = mois === 1 ? an - 1 : an;
  const moisPrecedent = mois === 1 ? 12 : mois - 1;
  return `${anPrecedent}-${String(moisPrecedent).padStart(2, "0")}`;
}

export type MandatCompta = { id: string; etat: string; mandant_nom: string };
export type RapportCompta = {
  id: string;
  mandat_id: string;
  mois: string;
  statut: string;
  net: number;
  versement_montant: number | null;
};

export function RapportsGestion({
  orgId,
  mandats,
  rapports,
  moisCourant,
  moisClotures,
  peutCloturer,
}: {
  orgId: string;
  mandats: MandatCompta[];
  rapports: RapportCompta[];
  moisCourant: string;
  // « AAAA-MM » des mois clôturés : un rapport ne se génère que sur l'un d'eux
  moisClotures: string[];
  // L'agent n'a pas le geste de clôture : on lui dit qui peut débloquer
  peutCloturer: boolean;
}) {
  // Décision D27 : chez le propriétaire direct, les liens de cet espace vivent sous /espace/<id>.
  const base = useBaseEspace(orgId);
  // Un mandat en préavis ou résilié ne génère plus de rapport, mais ses
  // rapports non versés restent visibles jusqu'au solde.
  const visibles = mandats
    .map((m) => {
      const actif = m.etat === "actif";
      const rs = rapports.filter(
        (r) => r.mandat_id === m.id && (actif || r.versement_montant == null)
      );
      return { m, actif, rs };
    })
    .filter(({ actif, rs }) => actif || rs.length > 0);
  if (visibles.length === 0)
    return (
      <div className="vide-guide">
        <p className="titre">Aucun mandat de gestion actif</p>
        <p className="explication">
          Un rapport de gestion se rend à un mandant : il se génère par mandat,
          une fois le mois clôturé. Créez un mandat depuis la fiche du
          propriétaire pour voir apparaître ses rapports ici.
        </p>
      </div>
    );
  return (
    <div className="space-y-4">
      {visibles.map(({ m, actif, rs }) => {
        return (
          <div key={m.id} className="space-y-2 rounded-lg border border-border p-3">
            <p className="text-sm font-medium">
              {m.mandant_nom}
              {!actif && (
                <span className="ml-2 puce puce-prep font-normal">
                  {m.etat === "preavis" ? "préavis" : "résilié"}
                </span>
              )}
            </p>
            {rs.length > 0 && (
              <ul className="space-y-1 text-sm">
                {rs.map((r) => (
                  <li key={r.id} id={`rapport-${r.id}`} className="scroll-mt-24 flex flex-wrap items-center gap-2">
                    <span className="sm:w-28 sm:shrink-0">{moisEnFrancais(r.mois)}</span>
                    <span className="montant sm:w-28 sm:shrink-0">net {eur(r.net)}</span>
                    {/* Cycle du rapport : à valider → envoyé → versé */}
                    <span
                      className={
                        r.statut === "a_valider"
                          ? "puce puce-prep"
                          : r.versement_montant == null
                            ? "puce puce-encre"
                            : "puce puce-loue"
                      }
                    >
                      {r.statut === "a_valider"
                        ? "À valider"
                        : r.versement_montant == null
                          ? "Validé"
                          : "Versé"}
                    </span>
                    {r.statut === "a_valider" && <BoutonGenererDocument orgId={orgId} code="rapport_gestion" cibleId={r.id} cheminRetour={`${base}/comptabilite`} libelle="Préparer le PDF pour relecture" size="sm" variant="ghost" />}
                    <BoutonEnvoyerRapport orgId={orgId} rapportId={r.id} valide={r.statut !== "a_valider"} />
                    {r.statut !== "a_valider" && (r.versement_montant == null ? (
                      <FormVersement orgId={orgId} rapportId={r.id} />
                    ) : (
                      <span className="montant text-xs text-muted-foreground">
                        versé {eur(r.versement_montant)}
                      </span>
                    ))}
                  </li>
                ))}
              </ul>
            )}
            {actif && (
              <BoutonGenererRapport
                orgId={orgId}
                mandatId={m.id}
                moisCourant={moisCourant}
                moisClotures={moisClotures}
                peutCloturer={peutCloturer}
              />
            )}
          </div>
        );
      })}
    </div>
  );
}

function BoutonGenererRapport({
  orgId,
  mandatId,
  moisCourant,
  moisClotures,
  peutCloturer,
}: {
  orgId: string;
  mandatId: string;
  moisCourant: string;
  moisClotures: string[];
  peutCloturer: boolean;
}) {
  // Décision D27 : chez le propriétaire direct, les liens de cet espace vivent sous /espace/<id>.
  const base = useBaseEspace(orgId);
  const [etat, action] = useActionState<EtatCompta, FormData>(genererRapport.bind(null, orgId, mandatId), {});
  // Le mois choisi est suivi : un mois non clôturé menait À COUP SÛR au refus
  // « Mois non clôturé », que rien n'annonçait (24/09). Le bouton attend donc
  // un mois clos, et la phrase dessous dit qui peut le clore.
  const [mois, setMois] = useState(etat.valeurs?.mois ?? dernierMoisRevolu(moisCourant));
  const clos = moisClotures.includes(mois);
  const nomMois = mois ? moisEnFrancais(mois) : "";
  return (
    <form data-saisie-confirmee action={action} className="flex flex-wrap items-end gap-2">
      {/* En erreur, la saisie est reposée via etat.valeurs (recette 22/08).
          Ces champs en ligne n'ont pas la place d'une étiquette visible : ils
          en portent une pour le lecteur d'écran, jamais rien du tout — un
          formulaire d'ARGENT ne se devine pas au seul texte de son bouton.
          Largeur bornée dès sm : le bouton reste à côté du champ, comme celui
          de la clôture (24/09). */}
      <Input
        aria-label="Mois du rapport de gestion"
        name="mois"
        type="month"
        value={mois}
        onChange={(e) => setMois(e.target.value)}
        className="h-8 w-full text-xs sm:w-44"
      />
      <BoutonEnvoi size="sm" variant="outline" disabled={!clos}>
        Générer le rapport
      </BoutonEnvoi>
      {mois && !clos && (
        <p className="w-full text-xs text-muted-foreground">
          {nomMois.charAt(0).toUpperCase() + nomMois.slice(1)} n’est pas clôturé —{" "}
          {peutCloturer
            ? <Link className="font-medium text-primary underline" href={`${base}/comptabilite?vue=cloture`}>Clôturer ce mois</Link>
            : "la clôture revient au responsable de l’agence."}
        </p>
      )}
      {etat.erreur && <span className="text-sm text-destructive">{etat.erreur}</span>}
      {etat.succes && <span className="text-sm text-success-soft-foreground">{etat.succes}</span>}
    </form>
  );
}

function BoutonEnvoyerRapport({ orgId, rapportId, valide }: { orgId: string; rapportId: string; valide: boolean }) {
  // Décision D27 : chez le propriétaire direct, les liens de cet espace vivent sous /espace/<id>.
  const base = useBaseEspace(orgId);
  const { etat, soumettre, enCours } = useActionFormulaire<EtatCompta>(envoyerRapport.bind(null, orgId, rapportId));
  return (
    <form data-saisie-confirmee onSubmit={soumettre} aria-busy={enCours} className="flex flex-wrap items-center gap-1">
      {!valide && <Input
        aria-label="Commentaire joint au rapport"
        name="commentaire"
        placeholder="commentaire"
        className="h-8 w-32 text-xs"
      />}
      <BoutonEnvoi size="sm" variant="ghost" enCours={enCours} enCoursTexte="Envoi…">{valide ? "Renvoyer le compte rendu" : "Valider et envoyer le PDF"}</BoutonEnvoi>
      {etat.documentId && <a className="text-xs underline" href={`${base}/documents/${etat.documentId}/fichier`} target="_blank" rel="noopener noreferrer">Consulter le PDF</a>}
      {etat.erreur && <span className="text-sm text-destructive">{etat.erreur}</span>}
      {/* Le succès peut porter une réserve (mandant sans email, envoi manqué) */}
      {etat.succes && <span className="text-sm text-success-soft-foreground">{etat.succes}</span>}
    </form>
  );
}

function FormVersement({ orgId, rapportId }: { orgId: string; rapportId: string }) {
  const [etat, action] = useActionState<EtatCompta, FormData>(enregistrerVersement.bind(null, orgId, rapportId), {});
  // InputDateJour ne prend pas d'aria-label : son étiquette passe par un
  // <label> masqué visuellement. Les identifiants portent le rapport — un
  // écran en aligne autant qu'il y a de mois à verser.
  const idDate = `vers-date-${rapportId}`;
  return (
    <form data-saisie-confirmee action={action} className="flex flex-wrap items-center gap-1">
      <Input
        aria-label="Montant versé, en euros"
        name="montant"
        type="text"
        inputMode="decimal"
        placeholder="versé €"
        defaultValue={etat.valeurs?.montant}
        className="h-8 w-24 text-xs"
      />
      <Label htmlFor={idDate} className="sr-only">
        Date du versement
      </Label>
      <InputDateJour id={idDate} className="h-8 text-xs" name="date" />
      <BoutonEnvoi size="sm" variant="ghost">Versement</BoutonEnvoi>
      {etat.erreur && <span className="text-sm text-destructive">{etat.erreur}</span>}
    </form>
  );
}

function attributsErreur(id: string, erreur?: string) {
  return erreur ? { "aria-invalid": true, "aria-describedby": `${id}-erreur` } : {};
}

function ErreurChamp({ champ, erreur }: { champ: string; erreur?: string }) {
  return erreur && <p id={`${champ}-erreur`} role="alert" className="text-sm text-destructive">{erreur}</p>;
}

function ChampCategorie({ id, recette = false, valeur, erreur, surChangement }: {
  id: string;
  recette?: boolean;
  valeur?: string;
  erreur?: string;
  surChangement?: (valeur: string) => void;
}) {
  return (
    <div className="w-full space-y-1 sm:w-72">
      <Label htmlFor={id} className="text-sm">Catégorie <span aria-hidden="true">*</span></Label>
      {recette ? (
        <Input id={id} name="categorie" required defaultValue={valeur} {...attributsErreur(id, erreur)} className="h-9 w-full" />
      ) : (
        // Reposer le choix renvoyé par le serveur après la réinitialisation du formulaire.
        <select key={surChangement ? undefined : valeur} id={id} name="categorie" required
          defaultValue={surChangement ? undefined : valeur && categorieDepenseDeSaisie(valeur) ? valeur : ""}
          value={surChangement ? valeur : undefined} onChange={surChangement ? (e) => surChangement(e.target.value) : undefined} {...attributsErreur(id, erreur)} className="h-9 w-full rounded-md border border-input bg-transparent px-2 text-sm">
          <option value="">Choisir une catégorie</option>
          {CATEGORIES_DEPENSE_SAISIE.map(({ valeur, libelle }) => (
            <option key={valeur} value={valeur}>{libelle}</option>
          ))}
        </select>
      )}
      <ErreurChamp champ={id} erreur={erreur} />
    </div>
  );
}

export function FormulaireEcriture({
  orgId,
  lots,
  estProprietaire = false,
  estAgent = false,
}: {
  estProprietaire?: boolean;
  // L'agent lit un journal filtré sur son portefeuille : une écriture sans
  // lot y disparaîtrait aussitôt (24/09). Pour lui, le lot est obligatoire.
  estAgent?: boolean;
  orgId: string;
  lots: { id: string; nom: string }[];
}) {
  const [etat, action] = useActionState<EtatCompta, FormData>(
    ajouterEcriture.bind(null, orgId),
    {}
  );
  const [sens, setSens] = useState("depense");
  const [choixDepense, setChoixDepense] = useState({ categorie: "", retour: etat });
  const categorieDepense = etat.succes && choixDepense.retour !== etat ? "" : choixDepense.categorie;
  const erreurLot = etat.champErreur === "lot_id" ? etat.erreur : undefined;
  const erreurMontant = etat.champErreur === "montant" ? etat.erreur : undefined;
  const erreurTeom = etat.champErreur === "teom" ? etat.erreur : undefined;
  return (
    <form data-saisie-confirmee action={action} noValidate className="formulaire-finances flex flex-wrap items-end gap-2">
      {/* D05 : la clé de CET envoi, rejouée telle quelle tant que le serveur n'a pas confirmé l'enregistrement. */}
      <CleEnvoi etat={etat} />
      {/* En erreur, la saisie est reposée via etat.valeurs (recette 22/08).
          Sous sm, chaque champ prend sa pleine largeur : une colonne lisible
          plutôt que des rangées irrégulières. */}
      {/* « Sens » et « Imputation » parlaient comptable : l'étiquette dit
          ce qu'on choisit (24/09). */}
      <div className="w-full space-y-1 sm:w-auto">
        <Label htmlFor="ec-sens" className="text-sm">Recette ou dépense <span aria-hidden="true">*</span></Label>
        <select id="ec-sens" name="sens" required value={sens} onChange={(e) => { setSens(e.target.value); setChoixDepense({ categorie: "", retour: etat }); }} className="h-9 w-full rounded-md border border-input bg-transparent px-2 text-sm sm:w-auto">
          <option value="recette">Recette</option>
          <option value="depense">Dépense</option>
        </select>
      </div>
      <div className="w-full space-y-1 sm:w-auto">
        <Label htmlFor="ec-lot" className="text-sm">{estAgent ? <>Lot <span aria-hidden="true">*</span></> : "Lot (recommandé)"}</Label>
        <select key={etat.valeurs?.lot_id} id="ec-lot" name="lot_id" required={estAgent} defaultValue={etat.valeurs?.lot_id ?? ""} {...attributsErreur("ec-lot", erreurLot)} className="h-9 w-full rounded-md border border-input bg-transparent px-2 text-sm sm:w-auto sm:max-w-48">
          {estAgent ? (
            <option value="" disabled>
              Choisir un lot
            </option>
          ) : (
            <option value="">Aucun lot</option>
          )}
          {lots.map((l) => (
            <option key={l.id} value={l.id}>{l.nom}</option>
          ))}
        </select>
        <ErreurChamp champ="ec-lot" erreur={erreurLot} />
      </div>
      <ChampCategorie
        key={sens}
        id="ec-cat"
        recette={sens === "recette"}
        valeur={sens === "depense" ? categorieDepense : etat.valeurs?.sens === sens ? etat.valeurs?.categorie : undefined}
        surChangement={sens === "depense" ? (categorie) => setChoixDepense({ categorie, retour: etat }) : undefined}
        erreur={etat.champErreur === "categorie" && etat.valeurs?.sens === sens ? etat.erreur : undefined}
      />
      <div className="w-full space-y-1 sm:w-auto">
        <Label htmlFor="ec-montant" className="text-sm">Montant (€) <span aria-hidden="true">*</span></Label>
        <Input id="ec-montant" name="montant" required type="text" inputMode="decimal" defaultValue={etat.valeurs?.montant} {...attributsErreur("ec-montant", erreurMontant)} className="h-9 w-full sm:w-28" />
        <ErreurChamp champ="ec-montant" erreur={erreurMontant} />
      </div>
      {estProprietaire && sens === "depense" && estTaxeFonciere(categorieDepense) && <div className="w-full space-y-1">
        <Label htmlFor="ec-teom">Dont enlèvement des ordures ménagères (€)</Label>
        <Input id="ec-teom" name="teom" type="text" inputMode="decimal" defaultValue={etat.valeurs?.teom ?? "0"} className="h-9 sm:max-w-48" {...attributsErreur("ec-teom", erreurTeom)} />
        <ErreurChamp champ="ec-teom" erreur={erreurTeom} />
        <details className="text-sm text-muted-foreground">
          <summary className="cursor-pointer">En savoir plus</summary>
          <p>Indiquez le total de votre taxe foncière dans « Montant ». La part des ordures ménagères sera enregistrée séparément.</p>
        </details>
      </div>}
      <div className="w-full space-y-1 sm:w-auto">
        <Label htmlFor="ec-piece" className="text-sm">{sens === "recette" ? "Date de la recette" : "Date de la dépense"}</Label>
        <InputDateJour id="ec-piece" className="h-9 w-full sm:w-auto" name="date_piece" valeurSoumise={etat.valeurs?.date_piece} />
      </div>
      <div className="w-full space-y-1 sm:w-auto">
        <Label htmlFor="ec-imput" className="text-sm">Mois concerné</Label>
        <InputDateJour id="ec-imput" className="h-9 w-full sm:w-auto" name="date_imputation" valeurSoumise={etat.valeurs?.date_imputation} />
      </div>
      {/* Seul champ du formulaire à n'avoir eu qu'un placeholder : il porte
          désormais la même étiquette que ses six voisins. */}
      <div className="w-full space-y-1 sm:w-auto">
        <Label htmlFor="ec-libelle" className="text-sm">Libellé (facultatif)</Label>
        <Input id="ec-libelle" name="libelle" defaultValue={etat.valeurs?.libelle} className="h-9 w-full sm:w-40" />
      </div>
      {/* L'action propre de la carte est le bouton plein ; le contour reste
          aux gestes secondaires (24/09). */}
      <BoutonEnvoi size="sm">
        {sens === "recette" ? "Enregistrer la recette" : "Enregistrer la dépense"}
      </BoutonEnvoi>
      <p className="w-full text-xs text-muted-foreground">
        {estProprietaire
          ? "Choisissez un lot pour retrouver ce montant dans son suivi."
          : estAgent
            ? "Choisissez le lot auquel rattacher ce montant."
            : "Choisissez un lot pour inclure ce montant dans les rapports de gestion."}
      </p>
      {etat.erreur && !etat.champErreur && <p role="alert" className="w-full text-sm text-destructive">{etat.erreur}</p>}
      {/* « Écriture enregistrée. » ou « … est déjà enregistrée » (D05) : l'écran le dit, au lieu de se taire. */}
      {!etat.erreur && etat.succes && (
        <p role="status" className="w-full text-sm text-success-soft-foreground">{etat.succes === "Écriture enregistrée." ? (sens === "recette" ? "Recette enregistrée." : "Dépense enregistrée.") : etat.succes}</p>
      )}
    </form>
  );
}

export function FormulaireVentilation({
  orgId,
  biens,
}: {
  orgId: string;
  biens: { id: string; nom: string }[];
}) {
  const [etat, action] = useActionState<EtatCompta, FormData>(
    ventilerDepense.bind(null, orgId),
    {}
  );
  const erreurBien = etat.champErreur === "bien_id" ? etat.erreur : undefined;
  const erreurMontant = etat.champErreur === "montant" ? etat.erreur : undefined;
  return (
    <form data-saisie-confirmee action={action} noValidate className="formulaire-finances flex flex-wrap items-end gap-2">
      {/* En erreur, la saisie est reposée via etat.valeurs (recette 22/08).
          Même recette que la saisie d'une écriture, juste au-dessus (24/09) :
          sous sm, chaque champ prend sa pleine largeur — une colonne lisible
          plutôt que des rangées irrégulières. */}
      <div className="w-full space-y-1 sm:w-auto">
        <Label htmlFor="v-bien" className="text-sm">Bien <span aria-hidden="true">*</span></Label>
        {/* max-w : un nom de bien long ne doit pas élargir la page (le select
            natif prend sinon la largeur de sa plus longue option) */}
        <select key={etat.valeurs?.bien_id} id="v-bien" name="bien_id" required defaultValue={etat.valeurs?.bien_id ?? ""} {...attributsErreur("v-bien", erreurBien)} className="h-9 w-full rounded-md border border-input bg-transparent px-2 text-sm sm:w-auto sm:max-w-48">
          <option value="" disabled>Choisir</option>
          {biens.map((b) => (
            <option key={b.id} value={b.id}>{b.nom}</option>
          ))}
        </select>
        <ErreurChamp champ="v-bien" erreur={erreurBien} />
      </div>
      {/* Trois champs sur cinq n'avaient qu'un placeholder — qui disparaît dès
          la première frappe et n'est pas une étiquette. Le formulaire de
          ventilation étiquette maintenant comme celui de l'écriture. */}
      <ChampCategorie id="v-cat" valeur={etat.valeurs?.categorie} erreur={etat.champErreur === "categorie" ? etat.erreur : undefined} />
      <div className="w-full space-y-1 sm:w-auto">
        <Label htmlFor="v-montant" className="text-sm">Montant (€) <span aria-hidden="true">*</span></Label>
        <Input id="v-montant" name="montant" required type="text" inputMode="decimal" defaultValue={etat.valeurs?.montant} {...attributsErreur("v-montant", erreurMontant)} className="h-9 w-full sm:w-28" />
        <ErreurChamp champ="v-montant" erreur={erreurMontant} />
      </div>
      <div className="w-full space-y-1 sm:w-auto">
        <Label htmlFor="v-piece" className="text-sm">Date de la dépense</Label>
        <InputDateJour id="v-piece" className="h-9 w-full sm:w-auto" name="date_piece" valeurSoumise={etat.valeurs?.date_piece} />
      </div>
      <div className="w-full space-y-1 sm:w-auto">
        <Label htmlFor="v-libelle" className="text-sm">Libellé (facultatif)</Label>
        <Input id="v-libelle" name="libelle" defaultValue={etat.valeurs?.libelle} className="h-9 w-full sm:w-36" />
      </div>
      {/* « Ventiler » est du vocabulaire de comptable (24/09). */}
      <BoutonEnvoi size="sm">
        Répartir la dépense
      </BoutonEnvoi>
      {etat.erreur && !etat.champErreur && <p role="alert" className="w-full text-sm text-destructive">{etat.erreur}</p>}
      {etat.succes && <p className="w-full text-sm text-success-soft-foreground">{etat.succes}</p>}
    </form>
  );
}

export function FormulaireCloture({ orgId, moisCourant }: { orgId: string; moisCourant: string }) {
  const [etat, action] = useActionState<EtatCompta, FormData>(
    cloturerMois.bind(null, orgId),
    {}
  );
  // On ne clôture qu'un mois révolu (RM-4.4.1) : le champ propose — et n'accepte
  // pas au-delà de — le dernier mois terminé. Proposer le mois en cours menait
  // droit au refus de la base, et surtout invitait à figer un mois incomplet.
  const dernierRevolu = dernierMoisRevolu(moisCourant);
  return (
    <form data-saisie-confirmee action={action} className="flex items-end gap-2">
      <div className="space-y-1">
        <Label htmlFor="clot-mois" className="text-sm">Mois</Label>
        <Input
          id="clot-mois"
          name="mois"
          type="month"
          max={dernierRevolu}
          defaultValue={etat.valeurs?.mois ?? dernierRevolu}
          className="h-9"
        />
      </div>
      <BoutonEnvoi size="sm">
        Clôturer le mois
      </BoutonEnvoi>
      {etat.erreur && <p className="w-full text-sm text-destructive">{etat.erreur}</p>}
      {etat.succes && <p className="w-full text-sm text-success-soft-foreground">{etat.succes}</p>}
    </form>
  );
}

export function BoutonContre({ orgId, ecritureId }: { orgId: string; ecritureId: string }) {
  const [etat, action] = useActionState<EtatCompta, FormData>(
    passerContreEcriture.bind(null, orgId, ecritureId),
    {}
  );
  // EN DEUX TEMPS (24/09). Un champ « motif » vide sur chaque ligne faisait
  // du livre un formulaire, et « Annuler » seul se lisait « annuler la
  // saisie ». Au repos, la ligne ne porte que « Annuler l'écriture » ; le
  // motif et la confirmation n'apparaissent qu'une fois ce geste choisi.
  // L'étiquette de la ligne produite, elle, dit « annulation ».
  const [ouvert, setOuvert] = useState(false);
  if (!ouvert && !etat.erreur)
    return (
      <Button type="button" size="sm" variant="ghost" onClick={() => setOuvert(true)}>
        Annuler cette ligne
      </Button>
    );
  return (
    <form data-saisie-confirmee action={action} className="flex flex-wrap items-center justify-end gap-1">
      <Input
        aria-label="Motif de l’annulation"
        name="motif"
        placeholder="Motif de l’annulation"
        defaultValue={etat.valeurs?.motif}
        autoFocus
        required
        className="h-8 w-44 text-xs"
      />
      <BoutonEnvoi size="sm" variant="outline">
        Confirmer
      </BoutonEnvoi>
      <Button type="button" size="sm" variant="ghost" onClick={() => setOuvert(false)}>
        Renoncer
      </Button>
      {etat.erreur && <span className="w-full text-sm text-destructive">{etat.erreur}</span>}
    </form>
  );
}
