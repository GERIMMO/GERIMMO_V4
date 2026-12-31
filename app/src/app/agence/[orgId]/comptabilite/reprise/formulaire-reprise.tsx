"use client";

import { useId, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { useActionStateProtegee as useActionState } from "@/lib/use-action-state-protegee";
import { abandonnerReprise, reprendreSoldes, type EtatReprise } from "@/app/actions/reprise-comptable";
import { Button } from "@/components/ui/button";
import { BoutonEnvoi } from "@/components/ui/bouton-envoi";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { aujourdhuiParis, eur, formaterDate } from "@/lib/ged";
import { ChampFichier } from "@/components/champ-fichier";
import { libelleTypeSolde } from "@/lib/reprise-soldes";

// Le jour de Paris, pas le jour UTC : entre minuit et 2 h à Paris (heure d'été), `toISOString()` donne la
// veille et la date de bascule proposée par défaut serait celle d'hier (VFL-05).
/** La reprise déjà ouverte pour cet espace, lue par la page (audit palier 1, P1-02). */
export type RepriseOuverte = { id: string; dateBascule: string | null; tresorerie: number | null };

export function FormulaireReprise({ orgId, ouverte = null }: { orgId: string; ouverte?: RepriseOuverte | null }) {
  const [etat, action] = useActionState<EtatReprise, FormData>(
    reprendreSoldes.bind(null, orgId),
    {}
  );
  const base = useId();
  // L'abandon se confirme ICI : la page, relue aussitôt, ne transmet plus de reprise ouverte, et le message
  // disparaîtrait avec le bandeau qui le portait.
  const [abandonnee, setAbandonnee] = useState(false);

  const resultats = etat.resultats ?? [];
  const erreurs = resultats.filter((r) => r.statut === "erreur");
  const alertes = resultats.filter((r) => r.statut === "alerte");
  const tresorerieDetail = resultats
    .filter((r) => r.tresorerie && r.statut !== "erreur")
    .reduce((t, r) => t + r.montant, 0);
  const ecart =
    etat.tresorerieAnnoncee === undefined
      ? null
      : Math.round((etat.tresorerieAnnoncee - tresorerieDetail) * 100) / 100;
  const juste = ecart !== null && ecart === 0 && erreurs.length === 0;

  return (
    <div className="space-y-5">
      {/* Tant que rien n'est basculé, la reprise en cours se dit et s'abandonne (P1-02). */}
      {abandonnee && !etat.reprise
        ? <p role="status" className="rounded-lg bg-[var(--filet-leger)] p-3 text-sm">Reprise abandonnée. Vous pouvez repartir d’un nouveau contrôle.</p>
        : ouverte && !abandonnee && !etat.basculee && <RepriseEnCours orgId={orgId} ouverte={ouverte} onAbandon={() => setAbandonnee(true)} />}
      <form data-saisie-confirmee action={action} className="space-y-4">
        <div className="grid gap-4 sm:grid-cols-2">
          <div className="space-y-2">
            <Label htmlFor={`${base}-date`}>Date de bascule</Label>
            <Input
              id={`${base}-date`}
              name="date_bascule"
              type="date"
              required
              defaultValue={etat.dateBascule ?? ouverte?.dateBascule ?? aujourdhuiParis()}
            />
            <p className="text-sm text-muted-foreground">
              Le jour où les comptes passent chez vous. Les dépôts et les
              avances seront datés de ce jour.
            </p>
          </div>
          <div className="space-y-2">
            <Label htmlFor={`${base}-tresorerie`}>Trésorerie reprise (€)</Label>
            <Input
              id={`${base}-tresorerie`}
              name="tresorerie"
              inputMode="decimal"
              required
              defaultValue={etat.tresorerieAnnoncee ?? ouverte?.tresorerie ?? ""}
              // Un exemple se dit exemple : « 42000 » seul passait pour une
              // valeur déjà saisie (24/09).
              placeholder="ex. 42000"
            />
            <p className="text-sm text-muted-foreground">
              Ce que vous recevez réellement. Le détail du fichier devra le
              justifier à l’euro près.
            </p>
          </div>
        </div>

        <div className="space-y-2">
          <Label htmlFor={`${base}-fichier`}>Votre balance (CSV)</Label>
          <ChampFichier id={`${base}-fichier`} name="fichier" accept=".csv,text/csv" />
          {etat.fichier && (
            <p className="text-sm text-muted-foreground">
              Fichier lu : <b>{etat.fichier}</b>
            </p>
          )}
        </div>

        {/* Le contenu et la reprise voyagent avec le formulaire : « Basculer »
            ne doit ni redemander le fichier, ni ouvrir une seconde reprise. */}
        {etat.contenu && <input type="hidden" name="contenu" value={etat.contenu} />}
        {etat.fichier && <input type="hidden" name="nom_fichier" value={etat.fichier} />}
        {etat.reprise && <input type="hidden" name="reprise" value={etat.reprise} />}

        {/* L'irréversibilité se lit LÀ où l'on clique « Basculer », pas
            seulement dans les notes du bas de page (24/09). */}
        <p className="text-sm">
          <b>La bascule est définitive</b> : après elle, on corrige par écritures
          rectificatives, pas par une seconde reprise — c’est ce qu’exige
          une comptabilité, et ce qui vous protège.
        </p>
        <div className="flex flex-wrap items-center gap-2">
          {/* « Contrôler » est le geste qui fait avancer le parcours : bouton
              plein. Dès que « Basculer » (plein) apparaît à côté, il repasse
              en contour — un seul bouton plein à la fois (24/09). */}
          <BoutonEnvoi
            variant={etat.controle && juste ? "outline" : "default"}
            enCoursTexte="Lecture…"
          >
            Contrôler la balance
          </BoutonEnvoi>
          {/* La bascule n'apparaît que si le compte tombe juste : proposer un
              bouton que la base refusera n'aide personne. */}
          {etat.controle && juste && (
            <BoutonEnvoi name="bascule" value="1" enCoursTexte="Bascule…">
              Basculer {resultats.length} ligne{resultats.length > 1 ? "s" : ""}
            </BoutonEnvoi>
          )}
        </div>

        {etat.erreur && (
          <p role="alert" className="text-sm text-destructive">
            {etat.erreur}
          </p>
        )}
      </form>

      {(etat.inconnues?.length ?? 0) > 0 && (
        <p className="text-sm text-muted-foreground">
          Colonnes ignorées, faute d’équivalent : {etat.inconnues!.join(", ")}.
        </p>
      )}

      {etat.basculee && resultats.length > 0 && (
        <p role="status" className="rounded-lg bg-[var(--success-soft)] p-3 text-sm text-[var(--success-soft-foreground)]">
          Balance d’ouverture enregistrée. Les dépôts détenus rejoignent les
          dépôts de garantie de chaque bail, les avances s’imputeront sur le
          prochain appel, et les fonds mandants sont au compte mandant.
        </p>
      )}

      {resultats.length > 0 && (
        <section className="loc-carte" aria-labelledby={`${base}-bilan`}>
          <div className="entete-carte">
            <h3 id={`${base}-bilan`}>
              {etat.basculee ? "Ce qui a été repris" : "Ce que dit le contrôle"}
            </h3>
            <span className="mono-discret">{resultats.length} lignes</span>
          </div>

          {/* L'écart, en premier et en grand : c'est la seule question qui
              décide si la bascule est possible. */}
          {ecart !== null && (
            <div
              className={`mt-3 rounded-lg border p-3 ${
                ecart === 0
                  ? "border-[var(--success)] bg-[var(--success-soft)]"
                  : "border-[var(--destructive)] bg-[var(--destructive-soft)]"
              }`}
            >
              <div className="flex flex-wrap items-baseline justify-between gap-2">
                <span className="libelle-champ">Écart</span>
                <span className="montant font-heading text-lg">{eur(ecart)}</span>
              </div>
              <p className="mt-1 text-xs">
                Vous annoncez {eur(etat.tresorerieAnnoncee ?? 0)}, le détail en
                justifie {eur(tresorerieDetail)}.
                {ecart === 0
                  ? " Le compte tombe juste."
                  : " La bascule reste fermée tant que l’écart n’est pas nul."}
              </p>
            </div>
          )}

          <p className="mt-3 text-sm text-muted-foreground">
            {erreurs.length > 0
              ? `${erreurs.length} ligne${erreurs.length > 1 ? "s" : ""} à corriger avant de basculer.`
              : alertes.length > 0
                ? `Rien ne bloque. ${alertes.length} ligne${alertes.length > 1 ? "s méritent" : " mérite"} votre attention.`
                : "Tout est lisible."}
          </p>

          <div className="mt-3 overflow-x-auto">
            <table className="w-full min-w-[32rem] text-sm">
              <caption className="sr-only">
                Résultat ligne par ligne de {etat.basculee ? "la bascule" : "la lecture de la balance"}
              </caption>
              <thead>
                <tr className="text-left text-xs text-muted-foreground">
                  <th scope="col" className="py-1.5 pr-3 font-normal">Ligne</th>
                  <th scope="col" className="py-1.5 pr-3 font-normal">Nature</th>
                  <th scope="col" className="py-1.5 pr-3 text-right font-normal">Montant</th>
                  <th scope="col" className="py-1.5 pr-3 font-normal">État</th>
                  <th scope="col" className="py-1.5 font-normal">Détail</th>
                </tr>
              </thead>
              <tbody>
                {resultats.map((r) => (
                  <tr key={r.ligne} className="border-t border-[var(--filet)] align-top">
                    <td className="py-2 pr-3 tabular-nums">{r.ligne}</td>
                    <td className="py-2 pr-3 text-[length:var(--pas-mention)]">{libelleTypeSolde(r.type)}</td>
                    <td className="montant py-2 pr-3 text-right tabular-nums">{eur(r.montant)}</td>
                    <td className="py-2 pr-3">
                      <span
                        className={`puce ${
                          r.statut === "erreur"
                            ? "puce-rouge"
                            : r.statut === "alerte"
                              ? "puce-prep"
                              : "puce-loue"
                        }`}
                      >
                        {r.statut === "erreur"
                          ? "à corriger"
                          : r.statut === "alerte"
                            ? "à lire"
                            : etat.basculee
                              ? "reprise"
                              : "prête"}
                      </span>
                    </td>
                    <td className="py-2 text-[length:var(--pas-mention)]">{r.message}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
      )}
    </div>
  );
}


/**
 * Audit palier 1 (P1-02). Un contrôle déjà lancé laisse une reprise ouverte : après un rechargement, l'écran ne la
 * retrouvait plus et refusait d'en ouvrir une autre. Elle est maintenant annoncée, avec la date et la trésorerie
 * qu'elle porte, et peut être abandonnée. Un contrôle n'écrit rien dans les comptes : abandonner ne défait donc rien.
 */
function RepriseEnCours({ orgId, ouverte, onAbandon }: { orgId: string; ouverte: RepriseOuverte; onAbandon: () => void }) {
  const router = useRouter();
  const [enCours, lancer] = useTransition();
  const [erreur, setErreur] = useState<string | null>(null);
  return (
    <div data-reprise-en-cours className="rounded-lg border border-border bg-[var(--filet-leger)] p-3 text-sm">
      <p>
        <b className="font-semibold">Une reprise est en cours</b>
        {ouverte.dateBascule && <> : date de bascule du {formaterDate(ouverte.dateBascule)}</>}
        {ouverte.tresorerie !== null && <>, trésorerie annoncée {eur(ouverte.tresorerie)}</>}. Rien n’est encore écrit
        dans vos comptes. Pour la poursuivre, déposez de nouveau votre fichier et contrôlez la balance. Si vous changez
        la date ou la trésorerie, le contrôle repart d’une reprise neuve.
      </p>
      <div className="mt-2 flex flex-wrap items-center gap-3">
        <Button
          type="button"
          variant="outline"
          size="sm"
          disabled={enCours}
          onClick={() => lancer(async () => {
            setErreur(null);
            const resultat = await abandonnerReprise(orgId, ouverte.id);
            if (resultat.erreur) { setErreur(resultat.erreur); return; }
            onAbandon();
            router.refresh();
          })}
        >
          {enCours ? "Abandon…" : "Abandonner cette reprise"}
        </Button>
        {erreur && <p role="alert" className="text-sm text-destructive">{erreur}</p>}
      </div>
    </div>
  );
}
