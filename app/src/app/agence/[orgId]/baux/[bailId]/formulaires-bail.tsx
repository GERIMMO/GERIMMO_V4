"use client";

import Link from "next/link";
import { useActionFormulaire } from "@/lib/use-action-formulaire";
import { useEffect, useId, useState } from "react";
import { useActionStateProtegee as useActionState } from "@/lib/use-action-state-protegee";
import {
  deposerBailSigne,
  deposerReglementCopropriete,
  enregistrerConge,
  annulerConge,
  terminerBail,
  type EtatBail,
} from "@/app/actions/baux";
import { deposerNoticeBail } from "@/app/actions/annexe-bail";
import { creerEdl, type EtatEdl } from "@/app/actions/edl";
import { buttonVariants } from "@/components/ui/button";
import { BoutonEnvoi } from "@/components/ui/bouton-envoi";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { ChampFichier } from "@/components/champ-fichier";
import { InputDateJour } from "@/components/input-date-jour";
import { MotifsPreavisReduit } from "@/components/motifs-preavis-reduit";
import { clotureAnticipee, confirmationAAfficher } from "@/lib/cloture-bail";
import { aujourdhuiParis, formaterDate } from "@/lib/ged";
import { MARQUE } from "@/lib/marque";

// Une pièce PDF du bail : champ fichier + bouton, même gabarit pour le bail
// signé et le règlement de copropriété.
function FormulairePieceBail({
  id,
  libelle,
  bouton,
  action,
}: {
  id: string;
  libelle: string;
  bouton: string;
  action: (etat: EtatBail, formData: FormData) => Promise<EtatBail>;
}) {
  const {etat, soumettre:formAction, enCours, version} = useActionFormulaire<EtatBail>(action, true);
  return (
    <form data-saisie-confirmee key={version} onSubmit={formAction} className="flex flex-wrap items-end gap-2">
      <div className="space-y-1.5">
        <Label htmlFor={id} className="text-sm">
          {libelle}
        </Label>
        {/* Recette 03/10 (testeur sur iPhone) : avec la seule extension
            « .pdf », iOS grise les PDF dans le sélecteur de fichiers — le
            dépôt n'a jamais atteint le serveur. Le type MIME, lui, est
            honoré ; le contrôle réel du contenu reste côté serveur. */}
        <ChampFichier depotDirect id={id} name="fichier" accept=".pdf,application/pdf" required />
      </div>
      {/* Lot C du visuel (17/12) : déposer est l’action finale du bloc, en principal ; « Choisir un fichier »
          reste le secondaire à côté. */}
      <BoutonEnvoi enCours={enCours} enCoursTexte="Dépôt…" size="sm">
        {bouton}
      </BoutonEnvoi>
      {etat.erreur && <p className="w-full text-sm text-destructive">{etat.erreur}</p>}
      {etat.blocages && etat.blocages.length > 0 && (
        <ul className="w-full space-y-1.5">
          {etat.blocages.map((b) => (
            <li
              key={b.message}
              className="flex items-center justify-between gap-2 rounded-md bg-muted px-3 py-2 text-sm"
            >
              <span className="min-w-0 flex-1 text-muted-foreground">{b.message}</span>
              <Link href={b.href} className={buttonVariants({ variant: "outline", size: "sm" })}>
                {b.libelle} →
              </Link>
            </li>
          ))}
        </ul>
      )}
      {etat.succes && <p className="w-full text-sm text-success-soft-foreground">{etat.succes}</p>}
    </form>
  );
}

export function FormulaireBailSigne({ orgId, bailId }: { orgId: string; bailId: string }) {
  return (
    <FormulairePieceBail
      id="depot-bail-signe"
      libelle="Bail signé (PDF uniquement) — son dépôt active le bail et loue le lot"
      bouton="Déposer le bail signé"
      action={deposerBailSigne.bind(null, orgId, bailId)}
    />
  );
}

export function FormulaireReglementCopropriete({ orgId, bailId }: { orgId: string; bailId: string }) {
  return (
    <FormulairePieceBail
      id="depot-reglement-copro"
      libelle="Extrait du règlement de copropriété (PDF)"
      bouton="Déposer le règlement"
      action={deposerReglementCopropriete.bind(null, orgId, bailId)}
    />
  );
}

/** Décision du 24/11/2026 (Q46) : dépôt, par le bailleur, de la notice d'information officielle de ce bail. */
export function FormulaireNoticeBail({ orgId, bailId, dejaDeposee }: { orgId: string; bailId: string; dejaDeposee: boolean }) {
  return (
    <FormulairePieceBail
      id="depot-notice-information"
      libelle="Notice d’information officielle (PDF)"
      bouton={dejaDeposee ? "Déposer une autre version" : "Déposer la notice"}
      action={deposerNoticeBail.bind(null, orgId, bailId)}
    />
  );
}

export function FormulaireConge({
  orgId,
  bailId,
  type,
  meubleLot = false,
  zoneTendue = false,
}: {
  orgId: string;
  bailId: string;
  type: string;
  // Colocation à bail unique : le meublé du logement fait foi (même règle
  // que le serveur — audit de vérification 06/09)
  meubleLot?: boolean;
  /** null = zone tendue non vérifiée (audit gestion du 29/09). */
  zoneTendue?: boolean | null;
}) {
  const action = enregistrerConge.bind(null, orgId, bailId);
  const zoneInconnue = zoneTendue === null;
  const [etat, formAction] = useActionState<EtatBail, FormData>(action, {});
  const [par, setPar] = useState<"locataire" | "bailleur">("locataire");
  const [reduit, setReduit] = useState(false);
  const idJustificatifPreavis = useId();
  const meuble = type === "meuble" || (type === "colocation" && meubleLot);
  // Audit Thira du 10/12 (ADM-18) : un congé déjà reçu ne se date pas de demain. Le sélecteur s'arrête à aujourd'hui,
  // posé après l'hydratation (minuit peut tomber entre le rendu serveur et le client) ; le champ reste vide, la date se
  // relève sur l'avis de réception. L'action serveur refuse aussi une date future.
  const [plafondDate, setPlafondDate] = useState<string | undefined>(undefined);
  useEffect(() => {
    const minuterie = setTimeout(() => setPlafondDate(aujourdhuiParis()), 0);
    return () => clearTimeout(minuterie);
  }, []);

  // Préavis légal dérivé — MÊME règle que enregistrer_conge (la base fait
  // autorité) : meublé 1 mois ; nu 3 mois, ramené à 1 mois quand la lettre du
  // locataire précise un motif de préavis réduit et le justifie. Bailleur : 3 (meublé) / 6 (nu).
  // Textes officiels, lot T1 (R02-A5) : la zone tendue est l'un de ces motifs ; elle ne donne plus un mois d'office
  // (article 15 I de la loi du 6 juillet 1989 : « A défaut, le délai de préavis applicable à ce congé est de trois mois »).
  const preavis =
    par === "bailleur" ? (meuble ? 3 : 6) : meuble || reduit ? 1 : 3;

  return (
    <form data-saisie-confirmee action={formAction} className="space-y-3">
      <input type="hidden" name="preavis_mois" value={preavis} />
      <div className="grid gap-3 sm:grid-cols-2">
        <div className="space-y-1.5">
          <Label htmlFor="conge-par" className="text-sm">
            Donné par
          </Label>
          <select
            id="conge-par"
            name="par"
            value={par}
            onChange={(e) => setPar(e.target.value as "locataire" | "bailleur")}
            className="h-9 w-full rounded-md border border-input bg-transparent px-2 text-sm"
          >
            <option value="locataire">Locataire</option>
            <option value="bailleur">Bailleur</option>
          </select>
        </div>
        <div className="space-y-1.5">
          <Label htmlFor="conge-date" className="text-sm">
            Date de réception du congé
          </Label>
          {/* Le préavis dépend de cette date : elle doit être relevée sur
              l’avis de réception, jamais déduite du jour de la saisie. */}
          <Input id="conge-date" type="date" required name="date_presentation" max={plafondDate} defaultValue={etat.valeurs?.date_presentation} />
        </div>
      </div>

      {par === "bailleur" ? (
        <div className="space-y-1.5">
          <Label htmlFor="conge-motif" className="text-sm">
            Motif (obligatoire — sinon le congé est nul)
          </Label>
          {/* En erreur, la saisie est reposée via etat.valeurs (recette 22/08) */}
          <select
            id="conge-motif"
            name="motif"
            defaultValue={etat.valeurs?.motif ?? ""}
            required
            className="h-9 w-full rounded-md border border-input bg-transparent px-2 text-sm"
          >
            <option value="" disabled>
              Choisir un motif
            </option>
            <option value="Reprise (bénéficiaire familial)">Reprise</option>
            <option value="Vente du logement">Vente</option>
            <option value="Motif légitime et sérieux">Motif légitime et sérieux</option>
          </select>
          {/* Wiki « Bail » § 1.11 (audit du 27/09) : la vente porte son prix —
              le congé vaut offre —, la reprise son bénéficiaire. */}
          <div className="grid gap-3 sm:grid-cols-2">
            <div className="space-y-1.5">
              <Label htmlFor="conge-prix" className="text-sm">
                Prix de vente proposé (obligatoire pour une vente en location nue)
              </Label>
              <Input id="conge-prix" name="prix_vente" inputMode="decimal" placeholder="ex. 250000" defaultValue={etat.valeurs?.prix_vente} />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="conge-beneficiaire" className="text-sm">
                Bénéficiaire de la reprise (reprise)
              </Label>
              <Input id="conge-beneficiaire" name="beneficiaire" placeholder="nom et lien avec le bailleur" defaultValue={etat.valeurs?.beneficiaire} />
            </div>
          </div>
          <p className="text-sm text-muted-foreground">
            Le congé du bailleur prend effet au terme du bail ; il est refusé s’il
            est reçu par le locataire moins de {meuble ? "3" : "6"} mois avant ce terme.
            {!meuble && ` Reprise : refusée quand le bailleur est une société qui n’est pas une SCI familiale. Logement acheté alors qu’il était déjà loué : la loi limite le congé pour vendre et repousse l’effet du congé pour reprise ; ${MARQUE.nom} ne le vérifie pas à l’enregistrement.`}
          </p>
        </div>
      ) : (
        !meuble && (
          <div className="space-y-1.5">
            <label className="flex items-center gap-2 text-sm">
              <input
                type="checkbox"
                checked={reduit}
                onChange={(e) => setReduit(e.target.checked)}
                className="size-4"
              />
              Préavis réduit à 1 mois : la lettre de congé précise l’un des motifs prévus par la loi et le justifie
            </label>
            {/* Audit Codex du 02/12/2026 (LA-01) : la case finissait par une liste partielle « (…mutation, santé, perte
                d'emploi, RSA/AAH…) ». Les six cas de l'article 15 I, la même liste que dans l'espace du locataire, à la
                troisième personne (lib/rappels-droit-locataire). */}
            <details className="text-sm text-muted-foreground" data-motifs-preavis-gestion>
              <summary className="min-h-11 cursor-pointer content-center font-medium text-foreground">
                Les six motifs prévus par la loi (article 15 I)
              </summary>
              <MotifsPreavisReduit
                destinataire="gestion"
                className="mt-1"
                noteZoneTendue={zoneTendue ? "c’est le cas de ce logement" : zoneInconnue ? "zone non renseignée pour ce bail" : null}
              />
            </details>
            {zoneTendue ? (
              <div className="text-sm text-muted-foreground" data-conge-zone-tendue>
                <p>Logement en zone tendue : le préavis est d’un mois seulement si le locataire le demande dans
                sa lettre de congé, en précisant ce motif et en le justifiant. Sinon, le préavis est de trois mois.</p>
                <p className="mt-1">Cochez la case après l’avoir vérifié sur la lettre ; vous pouvez joindre le justificatif.</p>
              </div>
            ) : zoneInconnue ? (
              <div>
                <p className="text-sm">La zone tendue reste à vérifier. Renseignez-la sur la fiche du bien.</p>
                <details className="text-sm">
                  <summary className="min-h-11 cursor-pointer py-3 font-semibold">En savoir plus</summary>
                  <p className="border-l-[3px] border-l-warning bg-warning-soft px-3 py-2 text-sm text-warning-soft-foreground">
                  Zone tendue non renseignée pour ce bail : un congé à 1 mois est accepté
                  sans justificatif, puis signalé à vérifier (en zone tendue, le locataire y a
                  droit s’il le précise et le justifie dans sa lettre). Renseignez la zone sur la fiche du bien.
                </p>
                </details>
              </div>
            ) : (
              <p className="text-sm text-muted-foreground">
                Hors zone tendue (zone figée au bail à sa signature), le préavis d’un mois demande un
                justificatif. À défaut de motif précisé et justifié dans la lettre, le préavis est de trois mois.
              </p>
            )}
            {reduit && (
              <div>
                <Label htmlFor={idJustificatifPreavis} className="text-sm">
                  Justificatif du préavis réduit{zoneTendue ? " (facultatif en zone tendue)" : zoneInconnue ? " (facultatif tant que la zone n’est pas vérifiée)" : ""}
                </Label>
                <ChampFichier depotDirect id={idJustificatifPreavis} name="justificatif" accept=".pdf,.jpg,.jpeg,.png" required={!zoneInconnue && !zoneTendue} />
              </div>
            )}
          </div>
        )
      )}

      <div className="text-sm text-muted-foreground">
        <p>Préavis appliqué : <span className="font-medium">{preavis} mois</span>
        {par === "bailleur"
          ? meuble
            ? " (bailleur, meublé)"
            : " (bailleur, nu)"
          : meuble
            ? " (locataire, meublé)"
            : reduit
              ? " (locataire, réduit : motif précisé et justifié dans la lettre)"
              : " (locataire, nu)"}
        .</p>
        <p className="mt-1">Le préavis commence le jour où le destinataire reçoit officiellement le congé.</p>
        <details>
          <summary className="min-h-11 cursor-pointer py-3 font-semibold">En savoir plus</summary>
          <ul className="list-disc space-y-1 pl-5">
            <li>Pour un recommandé, retenez la date à laquelle le destinataire reçoit la lettre. Un recommandé non retiré ne fait pas courir le délai.</li>
            <li>Pour un acte de commissaire de justice, retenez la date de signification.</li>
            <li>Pour une remise en main propre, retenez la date de remise.</li>
          </ul>
        </details>
      </div>

      <BoutonEnvoi enCoursTexte="Enregistrement…" size="sm" variant="outline">
        Enregistrer le congé
      </BoutonEnvoi>
      {etat.erreur && <p className="text-sm text-destructive">{etat.erreur}</p>}
      {etat.succes && <p className="text-sm text-success-soft-foreground">{etat.succes}</p>}
    </form>
  );
}

export function FormulaireCreerEdl({
  orgId,
  bailId,
  bailEtat,
  typesExistants = [],
}: {
  orgId: string;
  bailId: string;
  // L'EDL de sortie se prépare pendant le préavis (audit vie du bail 09/09) :
  // hors préavis, l'option n'est pas proposée. Sans la prop, comportement
  // d'avant (les deux options) — le serveur revérifie de toute façon.
  bailEtat?: string;
  typesExistants?: string[];
}) {
  const action = creerEdl.bind(null, orgId, bailId);
  const [etat, formAction] = useActionState<EtatEdl, FormData>(action, {});
  const entreePossible = bailEtat !== "termine" && !typesExistants.includes("entree");
  const sortiePossible = (bailEtat === undefined || bailEtat === "preavis") && !typesExistants.includes("sortie");
  if (!entreePossible && !sortiePossible) return null;
  return (
    <form data-saisie-confirmee action={formAction} className="flex flex-wrap items-end gap-2">
      <div className="space-y-1.5">
        <Label htmlFor="edl-type" className="text-sm">
          Nouvel état des lieux
        </Label>
        <select
          id="edl-type"
          name="type"
          defaultValue={entreePossible ? "entree" : "sortie"}
          className="h-9 rounded-md border border-input bg-transparent px-2 text-sm"
        >
          {entreePossible && <option value="entree">Entrée</option>}
          {sortiePossible && <option value="sortie">Sortie</option>}
        </select>
      </div>
      <BoutonEnvoi enCoursTexte="Création…" size="sm" variant="outline">
        Préparer cet état des lieux
      </BoutonEnvoi>
      {etat.erreur && <p className="w-full text-sm text-destructive">{etat.erreur}</p>}
    </form>
  );
}

// Le locataire se rétracte. L'annulation n'est possible que tant que le départ
// n'a pas eu lieu — la base refuse sinon, avec la raison.
export function FormulaireAnnulerConge({ orgId, bailId }: { orgId: string; bailId: string }) {
  const action = annulerConge.bind(null, orgId, bailId);
  const [etat, formAction] = useActionState<EtatBail, FormData>(action, {});
  return (
    <form data-saisie-confirmee action={formAction} className="space-y-2">
      <div className="flex flex-wrap items-end gap-2">
        <div className="space-y-1.5">
          <Label htmlFor="annulation-motif" className="text-sm">
            Pourquoi le congé s’annule (facultatif)
          </Label>
          {/* En erreur, la saisie est reposée via etat.valeurs (recette 22/08) */}
          <Input
            id="annulation-motif"
            name="motif"
            maxLength={200}
            placeholder="Le locataire reste finalement…"
            className="w-64"
            defaultValue={etat.valeurs?.motif}
          />
        </div>
        <BoutonEnvoi size="sm" variant="outline">
          Annuler le congé
        </BoutonEnvoi>
      </div>
      <p className="text-sm text-muted-foreground">
        Le bail redevient actif, le lot reste loué, et le congé annulé reste au
        dossier. Impossible une fois l’état des lieux de sortie signé.
      </p>
      {etat.erreur && <p className="text-sm text-destructive">{etat.erreur}</p>}
      {etat.succes && <p className="text-sm text-success-soft-foreground">{etat.succes}</p>}
    </form>
  );
}

// Clôture du bail (module 3.11) — visible quand le bail est en préavis et que
// l'EDL de sortie est signé (le RPC revérifie). Le locataire sorti garde son
// espace en lecture : quittances, décompte, justificatifs.
//
// Décision D34 : la clôture enregistre le jour où le locataire a réellement
// quitté le logement (aujourd'hui par défaut). Avant la date d'effet du préavis,
// elle demande une confirmation ; la date de fin du bail et les montants ne
// changent pas.
export function BoutonTerminerBail({
  orgId,
  bailId,
  dateEffet,
}: {
  orgId: string;
  bailId: string;
  // Date d'effet du préavis (AAAA-MM-JJ) : la date de fin du bail en préavis
  dateEffet: string | null;
}) {
  const action = terminerBail.bind(null, orgId, bailId);
  const [etat, formAction] = useActionState<EtatBail, FormData>(action, {});
  const [dateSortie, setDateSortie] = useState(etat.valeurs?.date_sortie ?? "");
  // Le calcul de l'écran prévient avant l'envoi ; la base reste juge (GRC01) : si elle a
  // réclamé la confirmation, la case s'affiche pour la date qu'elle a refusée, même quand
  // l'écran croyait le préavis échu.
  const anticipee = confirmationAAfficher({
    dateSortie,
    dateEffet,
    confirmationRequise: etat.confirmationRequise,
    dateRefusee: etat.valeurs?.date_sortie,
  });
  const ecartVuParLEcran = clotureAnticipee(dateSortie, dateEffet);
  const idDate = useId();
  return (
    <form data-saisie-confirmee action={formAction} className="space-y-3">
      <div className="space-y-1">
        <Label htmlFor={idDate} className="text-sm">
          Date de sortie réelle du locataire
        </Label>
        <InputDateJour
          id={idDate}
          name="date_sortie"
          className="h-9 w-44"
          required
          pasDansLeFutur
          valeurSoumise={etat.valeurs?.date_sortie}
          surChangement={setDateSortie}
        />
        <p className="text-sm text-muted-foreground">
          Le jour où le locataire a réellement quitté le logement. Le bail suivant
          de ce lot ne pourra pas commencer avant cette date.
        </p>
      </div>
      {anticipee && (
        <div className="space-y-2 border-l-[3px] border-l-warning bg-warning-soft px-3 py-2 text-sm text-warning-soft-foreground">
          <p>
            {dateEffet && ecartVuParLEcran ? (
              <>
                Le préavis court jusqu’au <b>{formaterDate(dateEffet)}</b> : cette
                sortie est antérieure.
              </>
            ) : (
              <>Cette sortie est antérieure à la fin du préavis.</>
            )}{" "}
            La clôture ne change ni la date de fin du bail ni les montants appelés. Si un
            départ anticipé a été convenu avec le locataire, gardez-en la trace au dossier.
          </p>
          <label className="flex items-start gap-2">
            <input type="checkbox" name="confirmer_anticipee" required className="mt-0.5 size-4" />
            <span>Je confirme la clôture avant la fin du préavis.</span>
          </label>
        </div>
      )}
      <BoutonEnvoi enCoursTexte="Clôture…" size="sm" variant="outline">
        Clôturer le bail
      </BoutonEnvoi>
      <p className="text-sm text-muted-foreground">
        État des lieux de sortie signé : le bail passe à « terminé », le lot
        redevient disponible et l’espace du locataire reste consultable
        (quittances, décompte de restitution).
      </p>
      {etat.erreur && <p className="text-sm text-destructive">{etat.erreur}</p>}
      {etat.succes && <p className="text-sm text-success-soft-foreground">{etat.succes}</p>}
    </form>
  );
}
