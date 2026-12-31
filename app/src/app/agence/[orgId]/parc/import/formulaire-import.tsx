"use client";

import Link from "next/link";
import { useId, useState } from "react";
import { useActionStateProtegee as useActionState } from "@/lib/use-action-state-protegee";
import { useFormStatus } from "react-dom";
import { importerParc, type EtatImport } from "@/app/actions/import-parc";
import { COLONNES, lireCsv } from "@/lib/import-parc";
import { Label } from "@/components/ui/label";
import { Spinner } from "@/components/ui/spinner";
import { BoutonEnvoi } from "@/components/ui/bouton-envoi";
import { ChampFichier } from "@/components/champ-fichier";
import { useBaseEspace } from "@/components/racine-espace-contexte";

export function FormulaireImport({ orgId }: { orgId: string }) {
  // Décision D27 : chez le propriétaire direct, les liens de cet espace vivent sous /espace/<id>.
  const baseOrg = useBaseEspace(orgId);
  const [etat, action, enCours] = useActionState<EtatImport, FormData>(
    importerParc.bind(null, orgId),
    {}
  );
  const base = useId();
  const [edition, ouvrirEdition] = useState<{ ligne: number; apercu: EtatImport }>();
  const ligneEnEdition = edition?.apercu === etat ? edition.ligne : undefined;

  const csv = ligneEnEdition && etat.contenu ? lireCsv(etat.contenu) : undefined;
  const ligneEditee = ligneEnEdition && csv && "lignes" in csv ? csv.lignes[ligneEnEdition - 1] : undefined;

  const resultats = etat.resultats ?? [];
  const ok = resultats.filter((r) => r.statut === "ok");
  const erreurs = resultats.filter((r) => r.statut === "erreur");
  const doublons = resultats.filter((r) => r.statut === "doublon").length;
  const baux = ok.filter((r) => r.bail_id).length;
  // Après la bascule, la question n'est plus « est-ce que ça passe » mais
  // « qu'est-ce qui a été créé » : la liste change de sens, pas de forme.
  const apresBascule = resultats.length > 0 && etat.controle === false;

  return (
    <div className="space-y-5">
      <ol className="grid grid-cols-3 gap-2 text-sm" aria-label="Étapes de l’import">
        {["Fichier", "Aperçu", "Résultat"].map((label, i) => <li key={label} aria-current={i === (apresBascule ? 2 : etat.controle ? 1 : 0) ? "step" : undefined} className={`rounded-lg border p-3 ${i === (apresBascule ? 2 : etat.controle ? 1 : 0) ? "border-primary bg-primary text-primary-foreground" : "border-border bg-muted/30"}`}><span className="block text-xs">{i + 1}</span>{label}</li>)}
      </ol>
      <form data-saisie-libre id={`${base}-import`} action={action} className="space-y-4">
        <div className="space-y-2">
          <Label htmlFor={`${base}-fichier`}>Votre fichier (CSV)</Label>
          <ChampFichier id={`${base}-fichier`} name="fichier" accept=".csv,text/csv" />
          {etat.fichier && (
            <p className="text-sm text-muted-foreground">
              Fichier lu : <b>{etat.fichier}</b>
            </p>
          )}
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <EnvoiImport classe="btn-secondaire" enCoursTexte="Lecture…">
            Contrôler le fichier
          </EnvoiImport>
          {/* La bascule n'apparaît qu'APRÈS un contrôle : on ne fait pas
              basculer un parc sur un fichier que personne n'a regardé. */}

        </div>

        {etat.erreur && (
          <p role="alert" className="text-sm text-destructive">
            {etat.erreur}
          </p>
        )}
      </form>

      {(etat.inconnues?.length ?? 0) > 0 && (
        <p className="text-sm text-muted-foreground">
          Colonnes ignorées, faute d’équivalent :{" "}
          {etat.inconnues!.join(", ")}.
        </p>
      )}

      {resultats.length > 0 && (
        <section className="loc-carte" aria-labelledby={`${base}-bilan`}>
          <div className="entete-carte">
            <h3 id={`${base}-bilan`}>
              {apresBascule ? "Ce qui a été créé" : "Ce que dit le contrôle"}
            </h3>
            <span className="mono-discret">
              {ok.length} / {resultats.length}
            </span>
          </div>

          <p className="mt-1 text-sm text-muted-foreground">
            {apresBascule
              ? `${ok.length} lot${ok.length > 1 ? "s" : ""} en place${
                  baux > 0
                    ? `, dont ${baux} avec un bail en brouillon — il reste à l’activer, lot par lot.`
                    : "."
                }`
              : erreurs.length === 0
                ? "Tout est lisible. L’import peut être lancé."
                : `${erreurs.length} ligne${erreurs.length > 1 ? "s" : ""} à corriger avant d’importer — les autres passeront.`}
          </p>

          {etat.correspondancesIndisponibles && (
            <p className="text-sm">Le parc existant n’a pas pu être comparé au fichier. Vérifiez les rattachements après l’import.</p>
          )}
          {doublons > 0 && (
            <p className="text-sm">{doublons} {doublons === 1 ? "ligne identique écartée" : "lignes identiques écartées"}.</p>
          )}

          {/* Une rangée par ligne du fichier, comme les listes de lots. Une
              ligne créée ouvre son lot, et c'est TOUTE la rangée qui mène à
              la fiche (24/09) : dans l'ancien tableau, seul le texte de la
              colonne « Détail » était le lien, « Ligne » et « État » restaient
              des zones mortes. Une ligne sans lot (contrôle, ou refusée)
              reste une phrase, sans l'effet de survol d'un lien. */}
          <ol
            className="colonne-liste mt-3"
            aria-label={`Résultat ligne par ligne de ${apresBascule ? "l'import" : "la lecture du fichier"}`}
          >
            {resultats.map((r) => {
              const contenu = (
                <>
                  <span className={`min-w-0 flex-1 ${apresBascule ? "" : "basis-full sm:basis-auto"}`}>
                    <b className="block break-words">{r.message}</b>
                    <small className="block tabular-nums">Ligne {r.ligne}</small>
                    {r.existant && <small className="block">{r.existant === "lot" ? "Lot existant" : "Bien existant"}</small>}
                  </span>
                  <span className={`puce shrink-0 ${r.statut === "ok" ? "puce-loue" : "puce-rouge"}`}>
                    {r.statut === "ok" ? (apresBascule ? "importée" : "prête") : r.statut === "doublon" ? "doublon" : "à corriger"}
                  </span>
                </>
              );
              return (
                // Le filet entre rangées est porté par le <li> : dans son
                // <li>, chaque `.rang` est aussi le dernier enfant, et
                // `.rang:last-child` lui retire le sien.
                <li key={r.ligne} className="border-b border-[var(--filet)] last:border-b-0">
                  {r.lot_id && r.bien_id ? (
                    <Link href={`${baseOrg}/parc/${r.bien_id}/lots/${r.lot_id}`} className="rang">
                      {contenu}
                    </Link>
                  ) : (
                    <div className="rang flex-wrap hover:border-l-transparent hover:bg-transparent">
                      {contenu}
                      {etat.controle && (
                        <button
                          type="button"
                          className="btn-secondaire"
                          disabled={enCours}
                          aria-expanded={ligneEnEdition === r.ligne}
                          onClick={() => ouvrirEdition(ligneEnEdition === r.ligne ? undefined : { ligne: r.ligne, apercu: etat })}
                        >
                          Modifier la ligne {r.ligne}
                        </button>
                      )}
                    </div>
                  )}
                  {ligneEnEdition === r.ligne && ligneEditee && (
                    <form data-saisie-confirmee action={action}>
                      <input type="hidden" name="corriger" value={r.ligne} />
                      <fieldset className="grid gap-3 p-3 sm:grid-cols-2">
                        <legend>Modifier la ligne {r.ligne}</legend>
                        {COLONNES.map(([cle, libelle]) => (
                          <label key={cle} className="grid gap-1 text-sm">
                            {libelle}
                            <input
                              className="w-full rounded border bg-background p-2"
                              name={`correction-${cle}`}
                              defaultValue={ligneEditee[cle]}
                            />
                          </label>
                        ))}
                        <BoutonEnvoi variant="outline" enCoursTexte="Contrôle…" disabled={enCours}>
                          Contrôler la correction
                        </BoutonEnvoi>
                      </fieldset>
                    </form>
                  )}
                </li>
              );
            })}
          </ol>

          {etat.controle && ok.length > 0 && <div className="mt-4 border-t border-border pt-4"><p className="mb-3 text-sm">Après vérification de cet aperçu, importez les lignes prêtes.</p><button type="submit" form={`${base}-import`} name="bascule" value="1" disabled={enCours || ligneEnEdition !== undefined} className="btn-or disabled:opacity-50">{enCours ? "Import…" : "Importer"} {ok.length} ligne{ok.length > 1 ? "s" : ""}</button></div>}
          {apresBascule && baux > 0 && (
            <p className="mt-3 text-xs text-muted-foreground">
              Un bail en brouillon ne facture rien : il s’active depuis la
              fiche du lot, une fois les diagnostics et l’état des lieux
              déposés. Votre parc en dit la liste, lot par lot.
            </p>
          )}
        </section>
      )}
    </div>
  );
}

/**
 * Le bouton d'envoi de cette page, sur les classes de la page (24/09).
 *
 * « Télécharger le gabarit » est un `.btn-or` (40 px, rayon 10 px) ; les deux
 * envois passaient par BoutonEnvoi, donc par <Button> (32 px, rayon 8 px) :
 * trois styles de bouton d'une carte à l'autre. Poser `.btn-or` sur <Button>
 * ne suffit pas — ses utilitaires (`h-8`, `rounded-lg`, `px-2.5`) l'emportent
 * sur les composants de globals.css. On garde donc le comportement de
 * BoutonEnvoi (désactivé et roue pendant l'envoi, libellé d'attente) sur un
 * <button> natif, qui monte en outre à 44 px au doigt comme tout bouton.
 */
function EnvoiImport({
  classe,
  enCoursTexte,
  children,
  ...props
}: Omit<React.ComponentProps<"button">, "className" | "type"> & {
  classe: "btn-or" | "btn-secondaire";
  enCoursTexte: string;
}) {
  const { pending } = useFormStatus();
  return (
    <button
      type="submit"
      disabled={pending}
      // `.btn-secondaire` est en 14 px, `.btn-or` en 13 px : deux pixels de
      // hauteur d'écart entre deux boutons posés côte à côte. Même corps ici.
      className={`${classe} text-[length:var(--pas-mention)] disabled:pointer-events-none disabled:opacity-50`}
      {...props}
    >
      {pending && <Spinner />}
      {pending ? enCoursTexte : children}
    </button>
  );
}
