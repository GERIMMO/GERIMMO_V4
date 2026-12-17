"use client";
import { formaterQuotePart, quotePartCumulee } from "@/lib/quote-part";
import {
  AIDE_DEPART_COLOCATAIRE, AIDE_DEPART_EPOUX_PACS, AIDE_GARANTS_COLOCATION, AIDE_GARANTS_EPOUX_PACS, AVERTISSEMENT_AJOUT_EPOUX_PACS,
  OPTION_SANS_REMPLACANT, OPTION_SANS_REMPLACANT_EPOUX_PACS, SOLIDAIRE_SANS_FIN_EPOUX_PACS,
} from "@/lib/solidarite-colocation";
import { useActionStateSuivi } from "@/lib/suivi-enregistrement";

import { useState } from "react";
import {
  ajouterBailPersonne,
  enregistrerDepartColocataire,
  supprimerBailPersonne,
  type EtatBail,
} from "@/app/actions/baux";
import { formaterDate } from "@/lib/ged";
import { BoutonEnvoi } from "@/components/ui/bouton-envoi";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";

export type LigneColoc = {
  id: string;
  person_id: string;
  person_nom: string;
  role: string;
  // numeric en base : un nombre via PostgREST, du texte via l'API du banc local (lib/quote-part).
  quote_part: number | string | null;
  surface_privative: number | null;
  garant_de: string | null;
  garant_de_nom: string | null;
  /** Colocataire parti : date d'effet de son congé (art. 8-1). */
  date_depart?: string | null;
  /** Fin de la solidarité (colocataire parti) ou de l'engagement du garant lié. */
  date_solidarite_fin?: string | null;
  /**
   * Relecture de la fusion (A-01) : ligne ajoutée au bail après sa signature (marque posée par la base). Sur un bail coché
   * « mariés ou pacsés », cette personne garde la règle de la colocation : ses textes sont ceux de la colocation.
   */
  entree_apres_signature?: boolean;
};

type Personne = { id: string; nom: string };

// L'erreur de l'action s'affiche sous la ligne — avant, elle était jetée
// (audit vie du bail 09/09).
function BoutonRetirer({ orgId, bailId, ligneId }: { orgId: string; bailId: string; ligneId: string }) {
  const [etat, formAction] = useActionStateSuivi<EtatBail, FormData>(
    () => supprimerBailPersonne(orgId, bailId, ligneId),
    {}
  );
  return (
    <>
      <form data-saisie-confirmee action={formAction}>
        <BoutonEnvoi size="sm" variant="outline" className="btn-retirer">
          Retirer
        </BoutonEnvoi>
      </form>
      {etat.erreur && <p className="w-full text-sm text-destructive">{etat.erreur}</p>}
    </>
  );
}

// Bail signé : un colocataire ne se retire plus, son départ s'enregistre
// (audit 29/09, art. 8-1) — la solidarité et le garant qui le couvre courent
// encore six mois, sauf remplacement par un nouveau colocataire au bail.
// Case « mariés ou pacsés » (décision du 24/11/2026) : ni six mois ni remplacement, aucune fin enregistrée ; les textes le disent.
function DepartColocataire({
  orgId,
  bailId,
  ligneId,
  remplacants,
  epouxPacs = false,
}: {
  orgId: string;
  bailId: string;
  ligneId: string;
  remplacants: Personne[];
  epouxPacs?: boolean;
}) {
  const [ouvert, setOuvert] = useState(false);
  const [etat, formAction] = useActionStateSuivi<EtatBail, FormData>(
    enregistrerDepartColocataire.bind(null, orgId, bailId, ligneId),
    {}
  );
  if (!ouvert) {
    return (
      <>
        <Button type="button" variant="ghost" size="sm" onClick={() => setOuvert(true)}>
          Départ du colocataire
        </Button>
        {etat.succes && <p className="w-full text-sm text-success-soft-foreground">{etat.succes}</p>}
      </>
    );
  }
  return (
    <form data-saisie-confirmee action={formAction} className="grid w-full gap-2 rounded-md border border-border p-2 sm:grid-cols-3">
      <div className="space-y-1">
        <Label htmlFor={`depart-${ligneId}`} className="text-xs">
          Date d&apos;effet de son congé
        </Label>
        <Input
          id={`depart-${ligneId}`}
          name="date_effet_conge"
          type="date"
          required
          defaultValue={etat.valeurs?.date_effet_conge}
        />
      </div>
      <div className="space-y-1">
        <Label htmlFor={`remplacant-${ligneId}`} className="text-xs">
          Remplacé par (nouveau colocataire au bail)
        </Label>
        <select
          id={`remplacant-${ligneId}`}
          name="remplacant"
          defaultValue={etat.valeurs?.remplacant ?? ""}
          className="h-9 w-full rounded-md border border-input bg-transparent px-2 text-sm"
        >
          {/* Reprises du lot T2 (T2R-1) : « Personne — solidarité 6 mois » l'affirmait sans condition (lib/solidarite-colocation.ts). */}
          {epouxPacs ? <option value="">{OPTION_SANS_REMPLACANT_EPOUX_PACS}</option> : <option value="">{OPTION_SANS_REMPLACANT}</option>}
          {remplacants.map((p) => (
            <option key={p.id} value={p.id}>
              {p.nom}
            </option>
          ))}
        </select>
      </div>
      <div className="flex items-end gap-2">
        <BoutonEnvoi size="sm" variant="outline" enCoursTexte="Enregistrement…">
          Enregistrer le départ
        </BoutonEnvoi>
        <Button type="button" variant="ghost" size="sm" onClick={() => setOuvert(false)}>
          Annuler
        </Button>
      </div>
      {etat.erreur && <p className="text-sm text-destructive sm:col-span-3">{etat.erreur}</p>}
      <p className="text-xs text-muted-foreground sm:col-span-3" data-aide-depart-colocataire>
        {epouxPacs ? <>{AIDE_DEPART_EPOUX_PACS}</> : <>{AIDE_DEPART_COLOCATAIRE}</>}
      </p>
    </form>
  );
}

export function FormulaireColocation({
  orgId,
  bailId,
  personnes,
  lignes,
  principal,
  colocation,
  etatBail = "brouillon",
  epouxPacs = false,
}: {
  orgId: string;
  bailId: string;
  personnes: Personne[];
  lignes: LigneColoc[];
  principal: Personne;
  // Hors colocation (bail nu/meublé), seule la partie Garants est rendue :
  // tout bail peut porter des garants, seuls les colocataires sont propres
  // au bail unique de colocation.
  colocation: boolean;
  /** État du bail : hors brouillon, on n'efface plus une personne, on enregistre son départ. */
  etatBail?: string;
  /** Case « mariés ou pacsés » cochée à la préparation du bail (décision du 24/11/2026). */
  epouxPacs?: boolean;
}) {
  const brouillon = etatBail === "brouillon";
  const colocataires = lignes.filter((l) => l.role === "colocataire");
  const garants = lignes.filter((l) => l.role === "garant");

  const dejaIds = new Set<string>([principal.id, ...lignes.map((l) => l.person_id)]);
  const dispo = personnes.filter((p) => !dejaIds.has(p.id));
  // Un garant couvre le principal ou l'un des colocataires (nominatif)
  const couvrables: Personne[] = [
    principal,
    ...colocataires.map((c) => ({ id: c.person_id, nom: c.person_nom })),
  ];

  const actionColoc = ajouterBailPersonne.bind(null, orgId, bailId);
  const [etatC, formColoc] = useActionStateSuivi<EtatBail, FormData>(actionColoc, {});
  const actionGarant = ajouterBailPersonne.bind(null, orgId, bailId);
  const [etatG, formGarant] = useActionStateSuivi<EtatBail, FormData>(actionGarant, {});

  // Audit des écrans du 05/12/2026 : total et parts en nombres, écrits à la française (lib/quote-part).
  const totalQp = quotePartCumulee(colocataires.map((c) => c.quote_part));

  return (
    <div className="space-y-5">
      {colocation && (
        <p className="text-sm text-muted-foreground">
          Bail unique : un seul appel de loyer, jamais fractionné. Les
          quotes-parts servent à la répartition interne et aux attestations CAF.
          Locataire principal (référent) : <span className="font-medium">{principal.nom}</span>.
          {epouxPacs && " Bail consenti à deux époux ou partenaires de PACS (case cochée à sa préparation) : ce n’est pas une colocation au sens de l’art. 8-1 de la loi du 6 juillet 1989."}
        </p>
      )}

      {/* Colocataires — propres au bail unique de colocation */}
      {colocation && (
      <div className="space-y-2">
        <p className="text-sm font-medium">
          Colocataires{" "}
          {colocataires.length > 0 && (
            <span className="text-xs text-muted-foreground">
              — quote-part cumulée {formaterQuotePart(totalQp)}
            </span>
          )}
        </p>
        {colocataires.length === 0 ? (
          <p className="text-sm text-muted-foreground">Aucun colocataire ajouté pour l&apos;instant — seul le locataire principal figure au bail.</p>
        ) : (
          <ul className="divide-y divide-border">
            {colocataires.map((c) => (
              <li key={c.id} className="flex flex-wrap items-center gap-2 py-2 text-sm">
                <span className="min-w-0 flex-1 truncate">{c.person_nom}</span>
                {c.quote_part != null && (
                  <span className="shrink-0 text-xs text-muted-foreground">{formaterQuotePart(c.quote_part)}</span>
                )}
                {c.surface_privative != null && (
                  <span className="shrink-0 text-xs text-muted-foreground">
                    {c.surface_privative} m²
                  </span>
                )}
                {c.date_depart ? (
                  <span className="w-full text-xs text-muted-foreground sm:w-auto">
                    parti le {formaterDate(c.date_depart)}
                    {c.date_solidarite_fin && ` · solidaire jusqu'au ${formaterDate(c.date_solidarite_fin)}`}
                    {!c.date_solidarite_fin && epouxPacs && !c.entree_apres_signature && ` · ${SOLIDAIRE_SANS_FIN_EPOUX_PACS}`}
                  </span>
                ) : brouillon ? (
                  <BoutonRetirer orgId={orgId} bailId={bailId} ligneId={c.id} />
                ) : (
                  <DepartColocataire
                    orgId={orgId}
                    bailId={bailId}
                    ligneId={c.id}
                    remplacants={colocataires
                      .filter((r) => r.id !== c.id && !r.date_depart)
                      .map((r) => ({ id: r.person_id, nom: r.person_nom }))}
                    epouxPacs={epouxPacs && !c.entree_apres_signature}
                  />
                )}
              </li>
            ))}
          </ul>
        )}
        {/* Relecture de la fusion (A-01) : sur un bail signé coché, la personne ajoutée garde la règle de la colocation. */}
        {epouxPacs && !brouillon && (
          <p className="text-xs text-muted-foreground" data-avertissement-ajout-epoux-pacs>{AVERTISSEMENT_AJOUT_EPOUX_PACS}</p>
        )}
        <form data-saisie-confirmee action={formColoc} className="grid gap-2 sm:grid-cols-4">
          <input type="hidden" name="role" value="colocataire" />
          <div className="space-y-1 sm:col-span-2">
            <Label htmlFor="coloc-person" className="text-sm">
              Personne
            </Label>
            {/* En erreur, la saisie est reposée via etatC.valeurs (recette 22/08) */}
            <select
              id="coloc-person"
              name="person_id"
              defaultValue={etatC.valeurs?.person_id ?? ""}
              className="h-9 w-full rounded-md border border-input bg-transparent px-2 text-sm"
            >
              <option value="" disabled>
                Choisir…
              </option>
              {dispo.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.nom}
                </option>
              ))}
            </select>
          </div>
          <div className="space-y-1">
            <Label htmlFor="coloc-qp" className="text-sm">
              Quote-part %
            </Label>
            {/* Texte décimal, jamais type="number" : un navigateur non francophone lit « 33,5 » comme 335
                (VER-TS-02) ; l'action lit le texte tapé et borne la quote-part entre 0 et 100. */}
            <Input id="coloc-qp" name="quote_part" type="text" inputMode="decimal" defaultValue={etatC.valeurs?.quote_part} />
          </div>
          <div className="space-y-1">
            <Label htmlFor="coloc-surf" className="text-sm">
              Surface privée (m²)
            </Label>
            <Input id="coloc-surf" name="surface_privative" type="text" inputMode="decimal" defaultValue={etatC.valeurs?.surface_privative} />
          </div>
          <div className="sm:col-span-4">
            <BoutonEnvoi enCoursTexte="Ajout…" size="sm" variant="outline">
              Ajouter le colocataire
            </BoutonEnvoi>
            {etatC.erreur && <p className="mt-1 text-sm text-destructive">{etatC.erreur}</p>}
          </div>
        </form>
      </div>
      )}

      {/* Garants */}
      <div className={colocation ? "space-y-2 border-t border-border pt-4" : "space-y-2"}>
        <p className="text-sm font-medium">Garants</p>
        {garants.length === 0 ? (
          <p className="text-sm text-muted-foreground">Aucun garant.</p>
        ) : (
          <ul className="divide-y divide-border">
            {garants.map((g) => (
              <li key={g.id} className="flex flex-wrap items-center gap-2 py-2 text-sm">
                <span className="min-w-0 flex-1 truncate">
                  {g.person_nom}
                  {g.garant_de_nom && (
                    <span className="text-muted-foreground"> — couvre {g.garant_de_nom}</span>
                  )}
                </span>
                {g.date_solidarite_fin && (
                  <span className="w-full text-xs text-muted-foreground sm:w-auto">
                    engagé jusqu&apos;au {formaterDate(g.date_solidarite_fin)}
                  </span>
                )}
                {brouillon && <BoutonRetirer orgId={orgId} bailId={bailId} ligneId={g.id} />}
              </li>
            ))}
          </ul>
        )}
        <form data-saisie-confirmee action={formGarant} className="grid gap-2 sm:grid-cols-2">
          <input type="hidden" name="role" value="garant" />
          <div className="space-y-1">
            <Label htmlFor="garant-person" className="text-sm">
              Garant
            </Label>
            {/* En erreur, la saisie est reposée via etatG.valeurs (recette 22/08) */}
            <select
              id="garant-person"
              required
              name="person_id"
              defaultValue={etatG.valeurs?.person_id ?? ""}
              className="h-9 w-full rounded-md border border-input bg-transparent px-2 text-sm"
            >
              <option value="" disabled>
                Choisir…
              </option>
              {dispo.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.nom}
                </option>
              ))}
            </select>
          </div>
          <div className="space-y-1">
            <Label htmlFor="garant-de" className="text-sm">
              {colocation ? "Couvre le colocataire" : "Couvre le locataire"}
            </Label>
            {/* Hors colocation, un seul couvrable (le locataire principal) :
                pré-sélectionné plutôt que de forcer un choix évident */}
            <select
              id="garant-de"
              required
              name="garant_de"
              defaultValue={
                etatG.valeurs?.garant_de ??
                (!colocation && couvrables.length === 1 ? couvrables[0].id : "")
              }
              className="h-9 w-full rounded-md border border-input bg-transparent px-2 text-sm"
            >
              <option value="" disabled>
                Choisir…
              </option>
              {couvrables.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.nom}
                </option>
              ))}
            </select>
          </div>
          <div className="sm:col-span-2">
            <BoutonEnvoi enCoursTexte="Ajout…" size="sm" variant="outline">
              Ajouter le garant
            </BoutonEnvoi>
            {etatG.erreur && <p className="mt-1 text-sm text-destructive">{etatG.erreur}</p>}
          </div>
        </form>
        {colocation ? (
          <p className="text-sm text-muted-foreground">
            {epouxPacs ? AIDE_GARANTS_EPOUX_PACS : AIDE_GARANTS_COLOCATION}
          </p>
        ) : (
          <p className="text-sm text-muted-foreground">
            Le garant s&apos;engage par un acte de cautionnement, à générer depuis la
            carte « Cautionnement » une fois le garant rattaché au bail.
          </p>
        )}
      </div>
    </div>
  );
}
