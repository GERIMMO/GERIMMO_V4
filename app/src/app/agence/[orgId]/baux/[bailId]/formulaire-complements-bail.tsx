"use client";
import { AvertissementClauses } from "./avertissement-clauses";
import { avertissementsCoherenceLoyer } from "@/lib/coherence-loyer";
import { AvertissementsLoyer } from "@/components/avertissements-loyer";
import { useActionStateSuivi } from "@/lib/suivi-enregistrement";

import { EtapeComplementsBail } from "@/lib/etape-complements-bail";
import type { MentionsContrat } from "@/lib/mentions-contrat";
import { MentionsContratFormulaire } from "./mentions-contrat";
import { Fragment, useContext, useState } from "react";
import { modifierComplementsBail, type EtatBail } from "@/app/actions/baux";
import { BoutonEnvoi } from "@/components/ui/bouton-envoi";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { eur, formaterDate } from "@/lib/ged";
import { RENVOI_SANS_TRAVAUX_PREMIERE_LOCATION, RENVOI_TRAVAUX_PREMIERE_LOCATION, travauxBailEtabli } from "@/lib/travaux-dernier-contrat";
import { MARQUE } from "@/lib/marque";

// Valeurs actuelles du bail — la page les lit dans son select `baux` et les
// passe telles quelles.
export type ComplementsBailDefauts = MentionsContrat & {
  fixation_loyer: string | null;
  paiement_echeance: string; // 'echoir' | 'echu'
  lieu_paiement: string | null;
  irl_valeur: number | null;
  duree_reduite_evenement: string | null;
  travaux_recents: string | null;
  travaux_recents_montant: number | null;
  travaux_locataire: string | null;
  honoraires_bailleur: number | null;
  honoraires_locataire: number | null;
  clauses_particulieres: string | null;
  loyer_reference: number | null;
  loyer_reference_majore: number | null;
  complement_loyer: number | null;
  complement_justification: string | null;
  dernier_loyer: number | null;
  dernier_loyer_versement: string | null;
  dernier_loyer_revision: string | null;
  precedente_location?: string | null;
  precedent_loyer_revise?: boolean | null;
  meuble_etudiant: boolean;
};

// Modalités de fixation initiale du loyer (contrat type, décret 2015-587).
const FIXATIONS: Record<string, string> = {
  libre: "Librement fixé",
  plafonnement: "Plafonnement en zone d’encadrement",
  reevaluation: "Réévaluation après travaux",
};

const classeSelect = "h-9 w-full rounded-md border border-input bg-transparent px-2 text-sm";
const classeTextarea =
  "w-full rounded-md border border-input bg-transparent px-2.5 py-1.5 text-sm";

// Les champs restent montés dans un seul formulaire : changer d’étape
// conserve la saisie et l’enregistrement transmet toutes les valeurs.
export function FormulaireComplementsBail({
  orgId,
  bailId,
  defauts,
  zoneTendue,
  meuble,
  agence,
  modifiable,
  surfaceHabitable,
  loyerHc,
  individuel = false,
}: {
  orgId: string;
  bailId: string;
  defauts: ComplementsBailDefauts;
  zoneTendue: boolean;
  meuble: boolean;
  agence: boolean;
  modifiable: boolean;
  surfaceHabitable?: number | null;
  loyerHc?: number | null;
  individuel?: boolean;
}) {
  const [saisieLoyer, setSaisieLoyer] = useState<Record<string, string>>({});
  const [modifie, setModifie] = useState(false);
  const action = async (precedent: EtatBail, formulaire: FormData) => {
    const resultat = await modifierComplementsBail(orgId, bailId, precedent, formulaire);
    if (resultat.succes) setModifie(false);
    return resultat;
  };
  const [etat, formAction] = useActionStateSuivi<EtatBail, FormData>(action, {});
  const [encadrement, setEncadrement] = useState(defauts.encadrement_loyer === true);

  const [situation, setSituation] = useState(defauts.precedente_location ?? (defauts.dernier_loyer != null ? "recente" : ""));
  const [revisionPrecedente, setRevisionPrecedente] = useState(defauts.precedent_loyer_revise == null ? (defauts.dernier_loyer_revision ? "true" : "") : String(defauts.precedent_loyer_revise));
  const parcours = useContext(EtapeComplementsBail);
  const etape = parcours?.etape ?? "tous";

  // Le contrat signé fige ses conditions : passé le brouillon, lecture seule.
  if (!modifiable) {
    const montant = (v: number | null) => (v == null ? "—" : eur(v));
    // Phase 3, lot 45 (T16) : la rubrique des travaux dit ce que le contrat imprime (« Sans objet — première location »,
    // « Néant »), sans les travaux ni le montant saisis qu'il n'imprime pas. Reprise (T16) : le contrat de ce bail a pu être
    // préparé avant les modèles actuels, qui imprimaient les travaux saisis (ou « Néant ») même pour une première location ;
    // pour une première location, où les deux versions diffèrent, l'écran montre la saisie et renvoie au contrat signé
    // (travauxBailEtabli ; lot 48, U03 : aussi sans travaux saisis).
    const travaux = travauxBailEtabli(defauts);
    // [libellé, valeur, précision affichée sous la rangée]
    const lignes: [string, string, string?][] = [
      [
        "Fixation initiale du loyer",
        defauts.fixation_loyer ? FIXATIONS[defauts.fixation_loyer] ?? defauts.fixation_loyer : "—",
      ],
      ["Paiement du loyer", defauts.paiement_echeance === "echu" ? "À terme échu" : "À échoir"],
      ["Lieu de paiement", defauts.lieu_paiement ?? "—"],
      ["Valeur de l’IRL de référence", defauts.irl_valeur == null ? "—" : String(defauts.irl_valeur)],
      // Lot T2 (R20-A1) : pas de durée réduite en location meublée.
      ...(meuble ? [] : ([["Événement justifiant une durée réduite", defauts.duree_reduite_evenement ?? "—"]] as [string, string, string?][])),
      // Lot 48 (U03) : une première location sans travaux saisis renvoie aussi au contrat signé, sous la rubrique elle-même.
      ["Travaux récents du bailleur", travaux.travaux, travaux.renvoiContrat && !travaux.avecMontant ? RENVOI_SANS_TRAVAUX_PREMIERE_LOCATION : undefined],
      ...(travaux.avecMontant ? ([["Montant des travaux récents", montant(defauts.travaux_recents_montant), travaux.renvoiContrat ? RENVOI_TRAVAUX_PREMIERE_LOCATION : undefined]] as [string, string, string?][]) : []),
      ["Travaux à la charge du locataire", defauts.travaux_locataire ?? "—"],
      ...(agence
        ? ([
            ["Honoraires à la charge du bailleur", montant(defauts.honoraires_bailleur)],
            ["Honoraires à la charge du locataire", montant(defauts.honoraires_locataire)],
          ] as [string, string][])
        : []),
      ["Clauses particulières", defauts.clauses_particulieres ?? "—"],
      ...(defauts.encadrement_loyer === true || zoneTendue
        ? ([
            ["Loyer de référence", montant(defauts.loyer_reference)],
            ["Loyer de référence majoré", montant(defauts.loyer_reference_majore)],
            ["Complément de loyer", montant(defauts.complement_loyer)],
            ["Justification du complément", defauts.complement_justification ?? "—"],
            ["Dernier loyer de l’ancien locataire", montant(defauts.dernier_loyer)],
            ["Dernier versement", formaterDate(defauts.dernier_loyer_versement)],
            ["Dernière révision", formaterDate(defauts.dernier_loyer_revision)],
          ] as [string, string][])
        : []),
      ...(meuble
        ? ([["Bail étudiant (9 mois)", defauts.meuble_etudiant ? "Oui" : "Non"]] as [
            string,
            string,
          ][])
        : []),
    ];
    return (
      <div>
        <MentionsContratFormulaire defauts={defauts} agence={agence} modifiable={false} />
        <p className="text-sm text-muted-foreground">
          Le contrat a avancé — ces conditions sont figées.
        </p>
        <div className="mt-2">
          {lignes.map(([libelle, valeur, precision]) => (
            <Fragment key={libelle}>
              <div className="ligne-info">
                <span>{libelle}</span>
                <span className="min-w-0 text-right">{valeur}</span>
              </div>
              {precision ? <p data-renvoi-contrat-signe className="py-2 text-xs text-muted-foreground">{precision}</p> : null}
            </Fragment>
          ))}
        </div>
      </div>
    );
  }

  // Repose de la saisie en erreur (recette 22/08) : etat.valeurs prime sur les
  // défauts du brouillon — y compris un champ volontairement vidé ("").
  const d = (nom: string, defaut: string | number | null) =>
    etat.valeurs?.[nom] ?? (defaut == null ? "" : String(defaut));

  return (
    <form data-saisie-confirmee onChangeCapture={event => {
      setModifie(true);
      const champ = event.target;
      if ("value" in champ && typeof champ.value === "string" && ["loyer_reference", "loyer_reference_majore", "complement_loyer", "complement_justification"].includes(champ.name)) {
        setSaisieLoyer(v => ({ ...v, [champ.name]: champ.value }));
      }
    }} onReset={event => event.preventDefault()} action={formAction} className="space-y-5" onInvalidCapture={event => {
      const groupe = (event.target as HTMLElement).closest<HTMLElement>("[data-complement]");
      if (groupe?.dataset.complement) parcours?.ouvrir(groupe.dataset.complement);
    }}>
      <MentionsContratFormulaire defauts={defauts} valeurs={etat.valeurs} agence={agence} modifiable etape={etape === "tous" ? undefined : etape} onEncadrementChange={setEncadrement} />
      <div className="grid gap-3 sm:grid-cols-2">
        <div hidden={etape !== "tous" && etape !== "paiement"} data-complement="paiement" className="space-y-1.5">
          <Label htmlFor="comp-fixation">Fixation initiale du loyer</Label>
          <select
            id="comp-fixation"
            name="fixation_loyer"
            defaultValue={d("fixation_loyer", defauts.fixation_loyer)}
            className={classeSelect}
          >
            <option value="">Choisir</option>
            <option value="libre">Librement fixé</option>
            <option value="plafonnement">Plafonnement en zone d’encadrement</option>
            <option value="reevaluation">Réévaluation après travaux</option>
          </select>
        </div>
        <div hidden={etape !== "tous" && etape !== "paiement"} data-complement="paiement" className="space-y-1.5">
          <Label htmlFor="comp-echeance">Paiement du loyer</Label>
          <select
            id="comp-echeance"
            name="paiement_echeance"
            defaultValue={d("paiement_echeance", defauts.paiement_echeance || "echoir")}
            className={classeSelect}
          >
            <option value="echoir">À échoir (d’avance)</option>
            <option value="echu">À terme échu</option>
          </select>
        </div>
        <div hidden={etape !== "tous" && etape !== "paiement"} data-complement="paiement" className="space-y-1.5">
          <Label htmlFor="comp-lieu">Lieu de paiement</Label>
          <Input
            id="comp-lieu"
            name="lieu_paiement"
            maxLength={200}
            placeholder="Virement au bailleur, au siège de l’agence…"
            defaultValue={d("lieu_paiement", defauts.lieu_paiement)}
          />
        </div>
        <div hidden={etape !== "tous" && etape !== "paiement"} data-complement="paiement" className="space-y-1.5">
          <Label htmlFor="comp-irl-valeur">Valeur de l’IRL (facultatif sans révision annuelle)</Label>
          <Input
            id="comp-irl-valeur"
            name="irl_valeur"
            type="text"
            inputMode="decimal"
            placeholder="ex. 145,17"
            defaultValue={d("irl_valeur", defauts.irl_valeur)}
          />
        </div>
        {/* Textes officiels, lot T2 (R20-A1, R17-A2) : pas de durée réduite en location meublée (champ absent : la valeur
            enregistrée s'efface à l'enregistrement) ; en location nue, Gerimmo ne prépare pas encore ce contrat et le dit. */}
        {!meuble && <div hidden={etape !== "tous" && etape !== "conditions"} data-complement="conditions" className="space-y-1.5 sm:col-span-2">
          <Label htmlFor="comp-duree-reduite">
            Événement justifiant une durée réduite — À laisser vide pour un bail de la durée normale
          </Label>
          <Input
            id="comp-duree-reduite"
            name="duree_reduite_evenement"
            maxLength={500}
            aria-describedby="comp-duree-reduite-aide"
            defaultValue={d("duree_reduite_evenement", defauts.duree_reduite_evenement)}
          />
          <p id="comp-duree-reduite-aide" className="text-xs text-muted-foreground">
            {MARQUE.nom} ne sait pas encore préparer un bail à durée réduite : si ce champ est rempli, le contrat n’est pas produit.
          </p>
        </div>}
        <div hidden={etape !== "tous" && etape !== "travaux"} data-complement="travaux" className="space-y-1.5 sm:col-span-2">
          <Label htmlFor="comp-travaux">Travaux récents du bailleur (nature) (facultatif)</Label>
          <textarea
            id="comp-travaux"
            name="travaux_recents"
            rows={2}
            maxLength={2000}
            placeholder="Travaux d’amélioration depuis le dernier contrat ou les 6 derniers mois"
            defaultValue={d("travaux_recents", defauts.travaux_recents)}
            className={classeTextarea}
          />
          {/* Phase 3 (C08) : pour une première location, le contrat n'imprime pas ces travaux (il n'y a pas de dernier
              contrat) : l'écran le dit, plutôt que de perdre la saisie sans prévenir. */}
          {situation === "premiere" && <div>
            <p className="text-sm">Pour une première location, le bail affiche « Sans objet » pour les travaux réalisés depuis le bail précédent.</p>
            <details className="text-sm">
              <summary className="min-h-11 cursor-pointer py-3 font-semibold">En savoir plus</summary>
              <p data-travaux-premiere-location className="text-xs text-muted-foreground">Vous avez indiqué une première location : le contrat imprime « Sans objet — première location » pour cette rubrique, qui porte sur les travaux faits depuis la fin du dernier contrat. Ce que vous saisissez ici n’y figure pas.</p>
            </details>
          </div>}
        </div>
        <div hidden={etape !== "tous" && etape !== "travaux"} data-complement="travaux" className="space-y-1.5">
          {/* Phase 3, reprise du lot 40 (C08) : en première location, le contrat n'imprime ni les travaux ni leur montant. */}
          <Label htmlFor="comp-travaux-montant">Montant des travaux récents (€) — {situation === "premiere" ? "Sans objet pour une première location" : "Obligatoire si travaux renseignés"}</Label>
          <Input
            id="comp-travaux-montant"
            name="travaux_recents_montant"
            type="text"
            inputMode="decimal"
            defaultValue={d("travaux_recents_montant", defauts.travaux_recents_montant)}
          />
        </div>
        <div hidden={etape !== "tous" && etape !== "travaux"} data-complement="travaux" className="space-y-1.5 sm:col-span-2">
          <Label htmlFor="comp-travaux-locataire">Travaux à la charge du locataire (facultatif)</Label>
          <textarea
            id="comp-travaux-locataire"
            name="travaux_locataire"
            rows={2}
            maxLength={2000}
            placeholder="Travaux que le locataire s’engage à réaliser (contrepartie éventuelle)"
            defaultValue={d("travaux_locataire", defauts.travaux_locataire)}
            className={classeTextarea}
          />
        </div>
        {agence && (
          <>
            <div hidden={etape !== "tous" && etape !== "honoraires"} data-complement="honoraires" className="space-y-1.5">
              <Label htmlFor="comp-hono-bailleur">Visite, dossier et bail — part du bailleur (€ TTC)</Label>
              <Input
                id="comp-hono-bailleur"
                name="honoraires_bailleur"
                type="text"
                inputMode="decimal"
                defaultValue={d("honoraires_bailleur", defauts.honoraires_bailleur)}
              />
            </div>
            <div hidden={etape !== "tous" && etape !== "honoraires"} data-complement="honoraires" className="space-y-1.5">
              <Label htmlFor="comp-hono-locataire">Visite, dossier et bail — part du locataire (€ TTC)</Label>
              <Input
                id="comp-hono-locataire"
                name="honoraires_locataire"
                type="text"
                inputMode="decimal"
                defaultValue={d("honoraires_locataire", defauts.honoraires_locataire)}
              />
            </div>
          </>
        )}
        <div hidden={etape !== "tous" && etape !== "travaux"} data-complement="travaux" className="space-y-1.5 sm:col-span-2">
          <Label htmlFor="comp-clauses">Clauses particulières (facultatif)</Label>
          <textarea
            id="comp-clauses"
            aria-describedby="comp-clauses-aide"
            name="clauses_particulieres"
            rows={3}
            maxLength={4000}
            placeholder="Clauses ajoutées d’un commun accord — vide : « Néant » au contrat"
            defaultValue={d("clauses_particulieres", defauts.clauses_particulieres)}
            className={classeTextarea}
          />
          <AvertissementClauses id="comp-clauses-aide" />
        </div>
        {(
          <>
            <p hidden={etape !== "tous" && etape !== "precedent"} className="text-sm font-medium sm:col-span-2">
              Informations sur la précédente location
            </p>
            <fieldset disabled={!encadrement} hidden={!encadrement} className="contents">
            <div hidden={etape !== "tous" && etape !== "precedent"} data-complement="precedent" className="space-y-1.5">
              <Label htmlFor="comp-loyer-ref">Loyer de référence (€/m²)</Label>
              <Input
                id="comp-loyer-ref"
                name="loyer_reference"
                type="text"
                inputMode="decimal"
                defaultValue={d("loyer_reference", defauts.loyer_reference)}
              />
            </div>
            <div hidden={etape !== "tous" && etape !== "precedent"} data-complement="precedent" className="space-y-1.5">
              <Label htmlFor="comp-loyer-ref-majore">Loyer de référence majoré (€/m²)</Label>
              <Input
                id="comp-loyer-ref-majore"
                name="loyer_reference_majore"
                type="text"
                inputMode="decimal"
                defaultValue={d("loyer_reference_majore", defauts.loyer_reference_majore)}
              />
            </div>
            <div hidden={etape !== "tous" && etape !== "precedent"} data-complement="precedent" className="space-y-1.5">
              <Label htmlFor="comp-complement">Complément de loyer (€) (facultatif)</Label>
              <Input
                id="comp-complement"
                name="complement_loyer"
                type="text"
                inputMode="decimal"
                defaultValue={d("complement_loyer", defauts.complement_loyer)}
              />
            </div>
            <div hidden={etape !== "tous" && etape !== "precedent"} data-complement="precedent" className="space-y-1.5">
              <Label htmlFor="comp-complement-justif">Justification (obligatoire si complément de loyer)</Label>
              <Input
                id="comp-complement-justif"
                name="complement_justification"
                maxLength={500}
                placeholder="Caractéristiques exceptionnelles du logement"
                defaultValue={d("complement_justification", defauts.complement_justification)}
              />
            </div>
            </fieldset>
            <div hidden={etape !== "tous" && etape !== "precedent"} data-complement="precedent" className="space-y-1.5 sm:col-span-2">
              <Label htmlFor="comp-situation">Précédente location</Label>
              <select id="comp-situation" name="precedente_location" value={situation} onChange={e=>setSituation(e.target.value)} className={classeSelect}>
                <option value="">À confirmer</option><option value="premiere">Première location</option><option value="ancienne">Ancien locataire parti depuis au moins 18 mois</option><option value="recente">Ancien locataire parti depuis moins de 18 mois</option>
              </select>
            </div>
            <fieldset disabled={situation !== "recente"} hidden={situation !== "recente"} className="contents">
            <div hidden={etape !== "tous" && etape !== "precedent"} data-complement="precedent" className="space-y-1.5">
              <Label htmlFor="comp-dernier-loyer">
                Dernier loyer de l’ancien locataire (€)
              </Label>
              <Input
                id="comp-dernier-loyer"
                name="dernier_loyer"
                type="text"
                inputMode="decimal"
                defaultValue={d("dernier_loyer", defauts.dernier_loyer)}
              />
            </div>
            <div hidden={etape !== "tous" && etape !== "precedent"} data-complement="precedent" className="space-y-1.5">
              <Label htmlFor="comp-dernier-versement">Date du dernier versement</Label>
              <Input
                id="comp-dernier-versement"
                name="dernier_loyer_versement"
                type="date"
                defaultValue={d("dernier_loyer_versement", defauts.dernier_loyer_versement)}
              />
            </div>
            <div hidden={etape !== "tous" && etape !== "precedent"} data-complement="precedent" className="space-y-1.5">
              <Label htmlFor="comp-revise">Ce précédent loyer a-t-il été révisé ?</Label>
              <select id="comp-revise" name="precedent_loyer_revise" value={revisionPrecedente} onChange={e=>setRevisionPrecedente(e.target.value)} className={classeSelect}>
                <option value="">À confirmer</option><option value="true">Oui</option><option value="false">Non, aucune révision</option>
              </select>
            </div>
            <fieldset disabled={revisionPrecedente !== "true"} hidden={revisionPrecedente !== "true"} className="contents">
            <div hidden={etape !== "tous" && etape !== "precedent"} data-complement="precedent" className="space-y-1.5">
              <Label htmlFor="comp-derniere-revision">Date de la dernière révision</Label>
              <Input
                id="comp-derniere-revision"
                name="dernier_loyer_revision"
                type="date"
                defaultValue={d("dernier_loyer_revision", defauts.dernier_loyer_revision)}
              />
            </div>
            </fieldset></fieldset>
          </>
        )}
        {meuble && (
          <div hidden={etape !== "tous" && etape !== "conditions"} data-complement="conditions" className="flex items-center gap-2 pt-1 sm:col-span-2">
            <input
              id="comp-etudiant"
              name="meuble_etudiant"
              type="checkbox"
              value="on"
              defaultChecked={
                etat.valeurs ? etat.valeurs.meuble_etudiant === "on" : defauts.meuble_etudiant
              }
              className="size-4"
            />
            <Label htmlFor="comp-etudiant">
              Bail étudiant (facultatif) · 9 mois, non reconduit tacitement
            </Label>
          </div>
        )}
      </div>
      <AvertissementsLoyer avertissements={!modifie && etat.avertissements ? etat.avertissements : avertissementsCoherenceLoyer({
        ...defauts, ...etat.valeurs, ...saisieLoyer, encadrement_loyer: encadrement, loyer_hc: loyerHc,
        type: individuel ? "colocation_individuelle" : undefined,
      }, surfaceHabitable)} enregistre={!modifie && Boolean(etat.succes)} />
      {etat.erreur && <p className="text-sm text-destructive">{etat.erreur}</p>}
      {etat.succes && <p className="text-sm text-success-soft-foreground">{etat.succes}</p>}
      <BoutonEnvoi enCoursTexte="Enregistrement…" size="sm" variant="outline">Enregistrer</BoutonEnvoi>
    </form>
  );
}
