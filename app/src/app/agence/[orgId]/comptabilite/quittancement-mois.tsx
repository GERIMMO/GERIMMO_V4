"use client";

import { MontantsDuLoyer } from "@/components/montants-loyer";
import { estReprisAuDecompte, ventilerLoyers, ventilerLoyersMensuels } from "@/lib/loyers-parc-mois";
import { deElide } from "@/lib/elision";
import Link from "next/link";
import { useRef } from "react";
import { useActionStateProtegee as useActionState } from "@/lib/use-action-state-protegee";
import {
  encaisserReste,
  type EtatEncaissementReste,
  emettreQuittanceBail,
  envoyerQuittancesMois,
  type EtatEnvoiGroupe,
} from "@/app/actions/quittancement";
import type { EtatLoyers } from "@/app/actions/loyers";
import { ApercuEnvoiQuittances } from "./apercu-envoi-quittances";
import { BoutonEnvoi } from "@/components/ui/bouton-envoi";
import { CardAction, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { eur, moisEnFrancais } from "@/lib/ged";
import { COULEURS_STATUT_APPEL_LOYER, STATUTS_APPEL_LOYER } from "@/lib/baux";
import { LienDecompteDepart } from "@/components/lien-decompte-depart";
import { useBaseEspace } from "@/components/racine-espace-contexte";
import { gesteImpayeSelonPlan, type PlanApurementLigne } from "@/lib/paliers-reception-loyer";

// Carte « Quittancement du mois » (maquette v3) : le mois d'un coup d'œil,
// l'encaissement en un clic, l'envoi groupé des quittances.
//
// Le composant rend l'EN-TÊTE et le CORPS d'une carte (CardHeader +
// CardContent) : l'appelant le pose directement dans <Card>, comme les cartes
// voisines — il n'y a plus de titre logé dans un CardContent, ni la bande vide
// de 50 px qu'il laissait au-dessus (24/09).

export type LigneQuittancement = {
  bail_id: string;
  decompte_document_id?: string;
  appel_id: string;
  lot_id: string;
  lot_nom: string;
  locataire: string | null;
  montant_du: number;
  montant_couvert: number;
  statut: string;
  quittance_id: string | null;
  est_quittance: boolean | null;
  email_envoye_at: string | null;
  // Dette du bail ANTÉRIEURE à ce terme (RM-3.3.2) : l'argent y ira d'abord.
  // Nulle quand ce terme est bien le plus ancien encore dû.
  dette_anterieure_periode: string | null;
  dette_anterieure_reste: number | null;
  // Phase 3, lot 44 (reprise, C65) : l'état du plan d'apurement du bail, posé sur les termes non couverts par
  // marquerPlansApurement (lib/quittancement-du-mois). Sous plan en cours, aucune relance n'est proposée (gesteImpayeSelonPlan).
  plan_apurement?: PlanApurementLigne;
  // Terme payé en partie dont l'échéance est passée (posé par marquerRetards, lib/quittancement-du-mois) : il se relance
  // comme un impayé, pour ce qui reste dû.
  en_retard?: boolean;
};

// Baux clôturés (30/11/2026) : le tableau du mois porte aussi les termes d'un bail clôturé. Deux statuts ne portent AUCUN
// geste — ni encaissement, ni relance, ni émission ou envoi de document :
//  - « au_decompte » : terme resté dû d'un bail dont le décompte de départ est finalisé. Il n'est plus réclamé comme
//    loyer, et la base refuse d'ailleurs de l'encaisser d'ici (`encaisser_reste_atomique` répond « au_decompte ») ;
//  - « non_du » : terme d'un mois qui suit la fin du bail, ramené à zéro — il n'y a rien à encaisser.
const sansGeste = (l: LigneQuittancement) => estReprisAuDecompte(l) || l.statut === "non_du";

// Statut et actions d'une ligne (encaisser, relancer, quittance) — partagés
// entre le tableau (≥ sm) et les cartes empilées du mobile.
//
// Chaque cible (bouton, lien) porte `relative z-10` : le rang entier est un
// lien vers le bail (le `::after` du nom du locataire le couvre), et ces
// gestes doivent rester des cibles à part au-dessus de lui (24/09).
//
// Les deux actions tiennent leur état ICI, pas dans les boutons : un
// encaissement réussi fait basculer la ligne en « payé » et retire le bouton
// de l'arbre. Son compte rendu disparaîtrait avec lui — soit exactement le
// défaut qu'on répare. Porté par la ligne, il survit au basculement.
// `ventilationAffichee` : la ligne montre déjà ses montants (`VentilationTerme`, chez le propriétaire), dont la part
// « Repris au décompte de départ ». La pastille du même nom ferait doublon (deuxième relecture de la M5, 03/12/2026) :
// elle n'est alors pas répétée, et le lien vers le décompte reste.
function ActionsLigne({ orgId, ligne: l, ventilationAffichee = false }: { orgId: string; ligne: LigneQuittancement; ventilationAffichee?: boolean }) {
  // Décision D27 : chez le propriétaire direct, les liens de cet espace vivent sous /espace/<id>.
  const base = useBaseEspace(orgId);
  const commande = useRef<string | null>(null);
  const [etatEnc, actionEnc] = useActionState<EtatEncaissementReste, FormData>(
    async () => {
      commande.current ??= crypto.randomUUID();
      const resultat = await encaisserReste(orgId, l.bail_id, l.appel_id, {
        commande: commande.current,
        reste: Number(l.montant_du) - Number(l.montant_couvert),
        detteAnterieure: Number(l.dette_anterieure_reste ?? 0),
      });
      if (resultat.commandeTerminee) commande.current = null;
      return resultat;
    },
    {}
  );
  const [etatEmi, actionEmi] = useActionState<EtatLoyers, FormData>(
    async () => emettreQuittanceBail(orgId, l.bail_id),
    {}
  );
  const reste = Number(l.montant_du) - Number(l.montant_couvert);
  // Le bouton verse le reste de CE terme, mais la base l'impute au plus ancien
  // impayé (RM-3.3.2). Quand c'est ailleurs, le libellé le dit : promettre ce
  // terme puis ne pas le solder, c'est ce qui faisait recliquer l'agent.
  const detteAnterieure = Number(l.dette_anterieure_reste ?? 0);
  const termeServiDAbord = detteAnterieure > 0 ? l.dette_anterieure_periode : null;
  const compteRendu = etatEnc.succes ?? etatEmi.succes;
  const erreur = etatEnc.erreur ?? etatEmi.erreur;

  return (
    <>
      {!(ventilationAffichee && l.statut === "au_decompte" && reste > 0) && (
        <span className={COULEURS_STATUT_APPEL_LOYER[l.statut] ?? "puce puce-grise"}>
          {STATUTS_APPEL_LOYER[l.statut] ?? "État du paiement à vérifier"}
        </span>
      )}
      {l.statut === "au_decompte" && <LienDecompteDepart base={base} documentId={l.decompte_document_id} />}
      {sansGeste(l) ? null : l.statut === "paye" ? (
        l.quittance_id ? (
          <>
            {/* .lien-discret EST ce lien bleu 12 px : il était refait à la
                main à côté de deux autres recettes de lien dans la zone. */}
            <Link
              href={`/quittance/${l.quittance_id}`}
              target="_blank"
              className="lien-discret relative z-10"
            >
              {l.est_quittance ? "quittance" : "reçu"}
            </Link>
            {l.email_envoye_at && (
              <span className="text-xs text-muted-foreground">✉ envoyée</span>
            )}
          </>
        ) : (
          <form data-saisie-confirmee action={actionEmi} className="relative z-10 inline-flex flex-wrap items-center gap-1.5">
            <BoutonEnvoi size="sm" variant="ghost">
              Émettre la quittance
            </BoutonEnvoi>
          </form>
        )
      ) : (
        <>
          <form data-saisie-confirmee action={actionEnc} className="relative z-10 inline-flex flex-wrap items-center gap-1.5">
            <BoutonEnvoi size="sm" variant="outline">
              {termeServiDAbord
                ? `Encaisser ${eur(reste)} (${moisEnFrancais(termeServiDAbord)} d’abord)`
                : `Encaisser ${eur(reste)}`}
            </BoutonEnvoi>
          </form>
          {termeServiDAbord && (
            <span className="montant text-xs text-muted-foreground">
              {eur(detteAnterieure)} de dette antérieure
            </span>
          )}
          {/* Même geste, même cible et même libellé que la carte « Impayés à
              relancer » de la page : la relance se consigne dans la section
              des loyers du bail (24/09). Phase 3, lot 44 (reprise, C65) : sous
              plan d'apurement en cours, les relances sont suspendues — le lien
              mène au plan au lieu d'inviter à relancer. */}
          {(l.statut === "impaye" || l.en_retard) && (() => {
            const geste = gesteImpayeSelonPlan(l.plan_apurement);
            return (
              <>
                {geste.detail && <span className="text-xs text-muted-foreground">{geste.detail}</span>}
                <Link
                  href={`${base}/baux/${l.bail_id}${geste.ancre}`}
                  className="lien-discret relative z-10"
                >
                  {geste.libelle}
                </Link>
              </>
            );
          })()}
        </>
      )}
      {erreur && <span className="block w-full text-left text-xs text-destructive">{erreur}</span>}
      {!erreur && compteRendu && (
        <span className="block w-full text-left text-xs text-success-soft-foreground">{compteRendu}</span>
      )}
    </>
  );
}

export function QuittancementMois({
  orgId,
  mois,
  moisLabel,
  lignes,
  proprietaire = false,
  envoiGroupe = true,
}: {
  orgId: string;
  // « YYYY-MM » du mois affiché (celui de l'envoi groupé)
  mois: string;
  moisLabel: string;
  lignes: LigneQuittancement[];
  // Propriétaire direct : pas de mandat, donc jamais d'honoraires
  proprietaire?: boolean;
  envoiGroupe?: boolean;
}) {
  // Décision D27 : chez le propriétaire direct, les liens de cet espace vivent sous /espace/<id>.
  const base = useBaseEspace(orgId);
  const [etatEnvoi, actionEnvoi, envoiEnCours] = useActionState<EtatEnvoiGroupe, FormData>(
    async (_, donnees) => {
      if (donnees.has("annuler")) return {};
      const empreinte = donnees.get("empreinte");
      return envoyerQuittancesMois(orgId, mois, typeof empreinte === "string" ? empreinte : undefined);
    },
    {}
  );
  const payees = lignes.filter((l) => l.statut === "paye").length;
  // L'envoi groupé part pour les quittances ET les reçus d'un paiement
  // partiel : le bouton nomme ce qu'il envoie. « Envoyer les quittances (1) »
  // pour un seul reçu faisait croire qu'on quittançait un loyer non soldé
  // (24/09). Même accord que libelleEmission (lib/quittances).
  // Un terme repris au décompte ne porte aucun geste : son reçu partiel n'appelle pas l'envoi groupé (il reste
  // consultable et envoyable depuis les loyers du bail).
  const nonEnvoyes = lignes.filter((l) => l.quittance_id && l.est_quittance !== null && !l.email_envoye_at && !sansGeste(l));
  const quittancesAEnvoyer = nonEnvoyes.filter((l) => l.est_quittance).length;
  const recusAEnvoyer = nonEnvoyes.length - quittancesAEnvoyer;
  const libelleEnvoi = `Préparer l’envoi · ${[
    quittancesAEnvoyer > 0 && `${quittancesAEnvoyer} quittance${quittancesAEnvoyer > 1 ? "s" : ""}`,
    recusAEnvoyer > 0 && `${recusAEnvoyer} reçu${recusAEnvoyer > 1 ? "s" : ""}`,
  ]
    .filter(Boolean)
    .join(" et ")}`;

  return (
    <>
      <CardHeader>
        {/* Niveau 2 : la page ne porte qu'un h1 — un h3 y sautait un niveau. */}
        <CardTitle role="heading" aria-level={2}>
          Quittancement {deElide(moisLabel)}
        </CardTitle>
        {/* Le mot du métier garde sa place ; une phrase le dit en clair (refonte du 20/11). */}
        {!proprietaire && (
          <CardDescription className="col-start-1">
            Quittancer, c’est encaisser le loyer puis remettre au locataire sa quittance, la preuve du paiement.
          </CardDescription>
        )}
        {/* « réglé en entier » : la formule de la tuile Encaissé de la page.
            « 0 / 1 encaissée », au féminin et collé au bouton d'envoi,
            semblait compter des quittances (24/09). Sur téléphone, le bloc
            passe sous le titre au lieu de le comprimer. */}
        <CardAction className={`flex flex-wrap items-center justify-end gap-3 max-sm:col-start-1 max-sm:row-span-1 ${proprietaire ? "max-sm:row-start-2" : "max-sm:row-start-3"} max-sm:justify-self-start max-sm:justify-start`}>
          {envoiGroupe && nonEnvoyes.length > 0 && !etatEnvoi.apercu && (
            <form data-saisie-confirmee action={actionEnvoi}>
              <BoutonEnvoi enCoursTexte="Vérification…" size="sm" variant="outline" className="min-h-11">
                {libelleEnvoi}
              </BoutonEnvoi>
            </form>
          )}
          <span className="mono-discret">
            {payees} / {lignes.length} réglé{payees > 1 ? "s" : ""} en entier
          </span>
        </CardAction>
      </CardHeader>
      <CardContent className="space-y-3">
        {/* Dit une fois pour toute la liste (30/12/2026) : répété sous chaque impayé, il doublait la hauteur du tableau. */}
        {lignes.some((l) => !sansGeste(l) && l.statut !== "paye") && (
          <p className="text-xs text-muted-foreground">Le bouton de chaque ligne enregistre un virement. Pour la CAF ou la MSA, indiquez le mois concerné dans les loyers du bail.</p>
        )}
        {!envoiGroupe && nonEnvoyes.length > 0 && <p className="text-xs text-muted-foreground">L’envoi groupé est disponible dans la vue de tout le patrimoine, sans filtre.</p>}
        {(etatEnvoi.succes || etatEnvoi.erreur) && (
          <p role={etatEnvoi.erreur ? "alert" : "status"} className={`text-sm ${etatEnvoi.erreur ? "text-destructive" : "text-success-soft-foreground"}`}>
            {etatEnvoi.succes ?? etatEnvoi.erreur}
          </p>
        )}
        {etatEnvoi.apercu && <ApercuEnvoiQuittances apercu={etatEnvoi.apercu} action={actionEnvoi} enCours={envoiEnCours} />}
        {/* Sous sm, le tableau devient des cartes empilées : « Encaisser » reste
            atteignable sans défilement horizontal. */}
        {/* TOUT LE RANG MÈNE AU BAIL (24/09, « je veux que tout le carré soit
            cliquable ») : seul le nom du locataire était un lien, noir et sans
            signe. Le lien du nom s'étend au rang par son `::after` ; les gestes
            (encaisser, relancer, quittance) restent des cibles à part au-dessus
            de lui. Même comportement que la liste « Impayés à relancer ». */}
        <ul className="space-y-1 sm:hidden">
          {lignes.map((l) => (
            <li
              key={l.appel_id}
              className="relative -mx-2 space-y-1.5 rounded-lg border-b border-border px-2 py-2 last:border-0 hover:bg-[var(--survol)]"
            >
              <div className="flex flex-wrap items-baseline justify-between gap-x-3">
                <Link
                  href={`${base}/baux/${l.bail_id}#loyers`}
                  className="font-medium after:absolute after:inset-0 after:rounded-lg after:content-[''] pointer-coarse:py-3"
                >
                  {l.locataire ?? "—"}
                </Link>
                <span className="montant whitespace-nowrap">
                  {!proprietaire && eur(l.montant_du)}
                  {!proprietaire && regleEnPartie(l) && (
                    <span className="ml-2 text-xs text-muted-foreground">
                      réglé {eur(l.montant_couvert)}
                    </span>
                  )}
                </span>
              </div>
              <p className="text-xs text-muted-foreground">{l.lot_nom}</p>
              {proprietaire && <VentilationTerme ligne={l} />}
              <div className="flex flex-wrap items-center gap-2">
                <ActionsLigne orgId={orgId} ligne={l} ventilationAffichee={proprietaire} />
              </div>
            </li>
          ))}
        </ul>
        {/* .tableau : une seule mise en forme de tableau dans toute la zone, et
            des montants en chiffres de même chasse (.nombre) — sans quoi une
            colonne d'euros ne se compare pas d'un rang à l'autre. */}
        <div className="tableau-defilant hidden sm:block">
          <table className="tableau">
            <thead>
              <tr>
                <th>Locataire</th>
                <th>Lot</th>
                <th className="nombre">{proprietaire ? "Montants de l’échéance" : "Montant"}</th>
                <th>
                  <span className="sr-only">Statut et actions</span>
                </th>
              </tr>
            </thead>
            <tbody>
              {lignes.map((l) => (
                <tr key={l.appel_id} className="relative hover:bg-[var(--survol)]">
                  <td>
                    <Link
                      href={`${base}/baux/${l.bail_id}#loyers`}
                      className="font-medium after:absolute after:inset-0 after:content-['']"
                    >
                      {l.locataire ?? "—"}
                    </Link>
                  </td>
                  <td className="text-muted-foreground">{l.lot_nom}</td>
                  <td className="nombre montant">
                    {proprietaire ? <VentilationTerme ligne={l} /> : <>
                      {eur(l.montant_du)}
                      {regleEnPartie(l) && <span className="block text-xs text-muted-foreground">réglé {eur(l.montant_couvert)}</span>}
                    </>}
                  </td>
                  <td className="text-right">
                    <span className="inline-flex flex-wrap items-center justify-end gap-2">
                      <ActionsLigne orgId={orgId} ligne={l} ventilationAffichee={proprietaire} />
                    </span>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        {/* Une phrase, le détail replié (24/09) : cinq lignes de mode d'emploi
            en 12 px gris sous le tableau — neuf sur téléphone, en partie sous
            la bulle d'aide — faisaient lire l'écran comme une notice.
            Imputation du plus ancien au plus récent : RM-3.3.2. */}
        <p className="text-xs text-muted-foreground">
          Un encaissement émet le reçu ou la quittance et passe l’écriture —
          corrigeable depuis le bail.
        </p>
        <details className="information-depliable text-xs text-muted-foreground">
          <summary className="justify-start gap-1.5 text-sm">
            Comment ça marche
            <span aria-hidden className="information-chevron">⌄</span>
          </summary>
          <ul className="mt-1 list-disc space-y-1 pl-4">
            <li>
              Un paiement partiel produit un reçu, promu en quittance au solde ;
              l’écriture de recette
              {proprietaire
                ? " s’inscrit au livre — sans honoraires, jamais."
                : " s’accompagne des honoraires au taux du mandat."}
            </li>
            <li>
              Le premier loyer d’un bail est quittancé au prorata de la date
              d’entrée.
            </li>
            <li>
              L’argent s’impute toujours du terme le plus ancien au plus
              récent : quand une dette antérieure existe, le bouton dit sur quel
              terme il ira, et le compte rendu dit où il est allé.
            </li>
            <li>
              L’encaissement en un clic vaut virement du jour ; un autre mode ou
              une autre date se saisit sur le bail.
            </li>
          </ul>
        </details>
      </CardContent>
    </>
  );
}

// « réglé 300,00 € » sous le montant : un terme payé en partie, y compris quand son reste a été repris au décompte de
// départ (le statut « partiel » devient alors « au_decompte », la part réglée ne disparaît pas).
function regleEnPartie(l: LigneQuittancement) {
  return l.statut === "partiel" || (estReprisAuDecompte(l) && Number(l.montant_couvert) > 0);
}

function VentilationTerme({ ligne }: { ligne: LigneQuittancement }) {
  const montants = estReprisAuDecompte(ligne) ? ventilerLoyersMensuels([ligne]) : ventilerLoyers([ligne]);
  return montants ? <div className="min-w-64"><MontantsDuLoyer montants={montants} /></div> : <span>Montants à vérifier.</span>;
}
