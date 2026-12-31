"use client";

import { eur, formaterDate, formaterDateHeure } from "@/lib/ged";
import { lireDecimalFacultatif, lireMontant } from "@/lib/saisie-montant";
import { InputDateJour } from "@/components/input-date-jour";

import { useId, useRef, useState } from "react";
import { useActionStateProtegee as useActionState } from "@/lib/use-action-state-protegee";
import {
  demarrerRestitution,
  ajouterRetenue,
  supprimerRetenue,
  finaliserDecompte,
  justifierRetenue,
  marquerDecompteEnvoye,
  rafraichirMontantsRestitution,
  type EtatRestit,
} from "@/app/actions/restitution";
import { BoutonEnvoi } from "@/components/ui/bouton-envoi";
import { BoutonGenererDocument } from "@/components/bouton-generer-document";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Modale } from "@/components/ui/modale";
import { ChampFichier } from "@/components/champ-fichier";
import { useBaseEspace } from "@/components/racine-espace-contexte";
import { REGLE_ECART_EDL } from "@/lib/regle-ecart-edl";
import { depotPrevuNonEnregistre, type DepotManquant } from "@/lib/depot-prevu";
import { LienAssistance } from "@/components/bouton-assistance";
import { piecePurgee, retenueJustifiee, type JustificatifRetenue } from "@/lib/justificatif-retenue";
import { MARQUE } from "@/lib/marque";
import type { CreanceDecompte } from "@/lib/creance-decompte";

export type Restitution = {
  id: string;
  date_remise_cles: string;
  delai_mois: number;
  depot: number;
  impayes: number;
  // Créance du locataire arrêtée avec les montants (avance de loyers,
  // trop-perçu de régularisation) : restituée avec le dépôt (audit 27/09).
  trop_percu?: number | null;
  // Date à laquelle depot et impayes ont été lus dans la réalité : ce sont des
  // instantanés, pas des calculs permanents.
  montants_arretes_le: string;
  sans_edl_entree: boolean;
  statut: string;
  solde: number | null;
  date_emission: string | null;
  envoye_le: string | null;
};

// Dépôt encaissé et impayés tels qu'ils sont AUJOURD'HUI, pour les confronter à
// l'instantané du décompte. Absent si le bail sort du portefeuille de l'agent.
export type MontantsReels = { depot: number; impayes: number; trop_percu?: number | null };
export type Retenue = {
  id: string;
  libelle: string;
  cout: number;
  duree_vie_ans: number | null;
  age_ans: number | null;
  montant_retenu: number;
  sans_justificatif: boolean;
  justificatif_document: string | null;
  /** Seconde reprise du lot D3 : la fiche de la pièce, pour reconnaître une pièce purgée (lib/justificatif-retenue.ts). */
  piece?: JustificatifRetenue["piece"];
};

// Durées de vie indicatives — aide à la saisie, recopiée de la grille par
// défaut de wiki/regles-metier/Vétusté et décote.md (modifiable par l'agence
// au module 18, sans effet rétroactif — RM-2.4.9).
// Quatre des six postes divergeaient du wiki (robinetterie 10 au lieu de 15,
// électroménager 5 au lieu de 8, parquet 10 au lieu de 25) et « Moquette /
// sol souple » FUSIONNAIT deux postes distincts à 7 ans : la durée
// réglementaire d'un lino (10 ans) était inatteignable depuis la liste
// (relevé du 11/09). Trois postes manquaient.
const BAREME: { poste: string; ans: number }[] = [
  { poste: "Peinture / papier peint", ans: 7 },
  { poste: "Moquette", ans: 7 },
  { poste: "Revêtement de sol souple (lino, vinyle)", ans: 10 },
  { poste: "Parquet (hors ponçage)", ans: 25 },
  { poste: "Robinetterie", ans: 15 },
  { poste: "Appareils sanitaires", ans: 25 },
  { poste: "Électroménager (meublé)", ans: 8 },
  { poste: "Volets / stores", ans: 15 },
  { poste: "Serrurerie", ans: 20 },
  { poste: "Chaudière individuelle", ans: 15 },
];

// Un écart du comparatif d'état des lieux, tel que `comparatif_edl` le rend.
// La RPC ne porte NI le commentaire de sortie NI la nature des travaux : le
// report ne peut donc poser qu'un emplacement — « Séjour · Murs ». L'objet de
// la retenue reste à écrire.
export type EcartEdl = { piece: string | null; libelle: string };
const emplacement = (e: EcartEdl) => (e.piece ? `${e.piece} · ${e.libelle}` : e.libelle);

// Miroir du calcul d'`ajouter_retenue` (20260909190000:335-342) : sans durée de
// vie ou sans âge, le coût est retenu en entier ; élément amorti, la base
// REFUSE (RM-2.4.5). Le calcul client est en flottant là où la base calcule en
// `numeric` : c'est un APERÇU, le montant retenu au locataire est celui que la
// base arrête — l'interface ne dit jamais autre chose.
// Seul l'ORDRE diffère : la base refuse d'abord un coût invalide, ici
// l'amortissement se dit dès que l'âge et la durée sont saisis. Le refus ne
// dépend pas du coût, autant le dire tout de suite.
function apercuRetenue(
  cout: number,
  dureeVie: number | null,
  age: number | null
): { montant: number | null; amorti: boolean } {
  if (dureeVie != null && dureeVie > 0 && age != null && age >= dureeVie) {
    return { montant: null, amorti: true };
  }
  if (!Number.isFinite(cout) || cout <= 0) return { montant: null, amorti: false };
  if (dureeVie == null || dureeVie <= 0 || age == null) {
    return { montant: Math.round(cout * 100) / 100, amorti: false };
  }
  return { montant: Math.round(cout * ((dureeVie - age) / dureeVie) * 100) / 100, amorti: false };
}

// L'aperçu lit la durée de vie et l'âge comme le serveur : « 7,5 » vaut 7,5. Un texte illisible n'est pas lu (l'aperçu
// attend), et l'action le refuse en le disant (D04 (1), VER-TS-02).
const decimalOuNull = (brut: string): number | null => {
  const lu = lireDecimalFacultatif(brut);
  return "valeur" in lu ? lu.valeur : null;
};

/**
 * L'aperçu de la retenue, calculé sur le TEXTE TAPÉ dans les trois champs, lu comme le serveur le lira : « 840,50 »
 * vaut 840,5 et « 7,5 » vaut 7,5 (D04 (1), VER-TS-02). Un coût illisible ne donne pas d'aperçu.
 */
export function apercuDepuisSaisie(saisie: { cout: string; duree_vie: string; age: string }): {
  montant: number | null;
  amorti: boolean;
} {
  const coutLu = lireMontant(saisie.cout);
  const cout = "montant" in coutLu ? coutLu.montant : Number.NaN;
  return apercuRetenue(cout, decimalOuNull(saisie.duree_vie), decimalOuNull(saisie.age));
}

export function FormulaireRestitution({
  orgId,
  bailId,
  restitution,
  retenues,
  montantsReels,
  ecarts,
  comparatifDisponible,
  depotPrevu = null,
  encaissementDepotPossible = false,
  creanceDecompte = null,
}: {
  orgId: string;
  bailId: string;
  restitution: Restitution | null;
  retenues: Retenue[];
  montantsReels: MontantsReels | null;
  // Les écarts du comparatif d'état des lieux, déjà calculés par la page.
  ecarts: EcartEdl[];
  // Le comparatif existe-t-il ? « Aucun écart » et « pas encore de sortie
  // signée » ne se disent pas de la même façon devant une case qui engage
  // un délai légal.
  comparatifDisponible: boolean;
  // Dépôt prévu au bail (null : montant contractuel non indiqué), et possibilité d'enregistrer encore un versement
  // (la base le refuse sur un bail terminé ou un décompte finalisé).
  depotPrevu?: number | null;
  encaissementDepotPossible?: boolean;
  /** Audit du 10/12 (FIN-03) : ce qui reste dû sur la créance d'un décompte finalisé (la page le calcule). */
  creanceDecompte?: CreanceDecompte | null;
}) {
  // Décision D27 : chez le propriétaire direct, les liens de cet espace vivent sous /espace/<id>.
  const base = useBaseEspace(orgId);
  if (!restitution)
    return (
      <FormDemarrer
        orgId={orgId}
        bailId={bailId}
        nbEcarts={ecarts.length}
        comparatifDisponible={comparatifDisponible}
      />
    );

  const totalRetenues = retenues.reduce((s, r) => s + Number(r.montant_retenu), 0);
  const tropPercu = Number(restitution.trop_percu ?? 0);
  const soldeProjete = Number(restitution.depot) - Number(restitution.impayes) + tropPercu - totalRetenues;
  const finalise = restitution.statut === "finalise";
  // Audit des écrans du 05/12 (P-46, bloquant) : le décompte part du dépôt réellement enregistré. Quand il est
  // inférieur au dépôt prévu au bail, on le dit avant de finaliser et on demande une confirmation explicite.
  const depotManquant = finalise ? null : depotPrevuNonEnregistre(depotPrevu, restitution.depot);
  // Le décompte travaille sur l'instantané, jamais sur la réalité du moment :
  // si le locataire règle son arriéré entre le démarrage et la finalisation, on
  // lui imputerait une dette soldée. On ne corrige pas dans son dos — on montre
  // l'écart, le gérant décide.
  const ecartMontants =
    montantsReels != null &&
    (Number(montantsReels.impayes) !== Number(restitution.impayes) ||
      Number(montantsReels.trop_percu ?? 0) !== tropPercu ||
      Number(montantsReels.depot) !== Number(restitution.depot));

  return (
    <div className="space-y-4">
      <dl className="grid grid-cols-2 gap-x-4 gap-y-1 text-sm sm:grid-cols-4">
        <div>
          {/* Le total réellement reçu, pas le montant prévu au bail */}
          <dt className="text-xs text-muted-foreground">Dépôt encaissé</dt>
          <dd className="font-medium">{eur(restitution.depot)}</dd>
        </div>
        <div>
          {/* Audit du 10/12 (FIN-08) : la somme couvre tous les termes jusqu'à la fin du bail, échus ou non à la date
              du décompte ; « impayés » les présentait tous comme des retards. */}
          <dt className="text-xs text-muted-foreground">Loyers et charges restant dus</dt>
          <dd className="font-medium">{eur(restitution.impayes)}</dd>
        </div>
        {tropPercu > 0 && (
          <div>
            {/* Avance de loyers ou trop-perçu de régularisation : dû au locataire */}
            <dt className="text-xs text-muted-foreground">Trop-perçu restitué</dt>
            <dd className="font-medium">{eur(tropPercu)}</dd>
          </div>
        )}
        <div>
          <dt className="text-xs text-muted-foreground">Retenues</dt>
          <dd className="font-medium">{eur(totalRetenues)}</dd>
        </div>
        <div>
          <dt className="text-xs text-muted-foreground">
            Délai légal ({restitution.delai_mois} mois)
          </dt>
          <dd className="font-medium">
            {finalise && restitution.solde != null ? eur(restitution.solde) : eur(soldeProjete)}
            <span className="ml-1 text-xs font-normal text-muted-foreground">
              {(finalise ? restitution.solde ?? 0 : soldeProjete) < 0 ? "créance locataire" : "à restituer"}
            </span>
          </dd>
        </div>
      </dl>

      {/* Un chiffre figé qu'on ne sait pas figé est un piège : la date d'arrêté
          se dit, toujours — y compris sur un décompte déjà finalisé. */}
      <p className="mono-discret">
        Dépôt et impayés arrêtés le {formaterDateHeure(restitution.montants_arretes_le)}
        {finalise ? "." : " — vérifiés à nouveau avant la clôture."}
      </p>

      {depotManquant && (
        <div data-depot-prevu-manquant className="space-y-1 border-l-[3px] border-l-warning bg-warning-soft px-3 py-2 text-sm text-warning-soft-foreground">
          <p>
            Le bail prévoit <span className="font-medium">{eur(depotManquant.prevu)}</span> de dépôt de garantie ;{" "}
            {depotManquant.enregistre === 0
              ? "aucun versement n’est enregistré"
              : <><span className="font-medium">{eur(depotManquant.enregistre)}</span> seulement sont enregistrés</>}.
            Le décompte part de ce montant.
          </p>
          <p>
            {encaissementDepotPossible
              ? <>Si le locataire l’a versé, enregistrez-le dans <a href="#depot" className="underline">Dépôt de garantie</a>, puis actualisez les montants avant de finaliser.</>
              : <>Le bail est terminé : {MARQUE.nom} ne permet plus d’enregistrer ce versement. S’il a été versé, ne finalisez pas et écrivez-nous depuis <LienAssistance nomVisible className="underline">Aide et retours</LienAssistance>.</>}
          </p>
        </div>
      )}

      {ecartMontants && montantsReels && !finalise && (
        <div className="space-y-2 border-l-[3px] border-l-warning bg-warning-soft px-3 py-2 text-sm text-warning-soft-foreground">
          <p>
            Les comptes ont bougé depuis cet arrêté : aujourd’hui{" "}
            <span className="font-medium">{eur(montantsReels.impayes)}</span> de loyers et charges restant dus
            {Number(montantsReels.trop_percu ?? 0) > 0 && (
              <> et <span className="font-medium">{eur(Number(montantsReels.trop_percu))}</span> de trop-perçu</>
            )}
            {Number(montantsReels.depot) !== Number(restitution.depot) && (
              <> et <span className="font-medium">{eur(montantsReels.depot)}</span> de dépôt encaissé</>
            )}
            . Actualisez les montants, puis vérifiez le nouveau solde avant de finaliser.
          </p>
          <FormRafraichirMontants
            orgId={orgId}
            bailId={bailId}
            restitutionId={restitution.id}
          />
        </div>
      )}

      {restitution.sans_edl_entree && (
        <div>
          <p className="text-sm">Sans état des lieux d’entrée signé, toute retenue doit être justifiée par une pièce.</p>
          <details className="text-sm">
            <summary className="min-h-11 cursor-pointer py-3 font-semibold">En savoir plus</summary>
            <p className="border-l-[3px] border-l-warning bg-warning-soft px-3 py-2 text-sm text-warning-soft-foreground">
            Sans état des lieux d’entrée signé, le locataire est présumé avoir reçu le
            logement en bon état (art. 1731 du Code civil) : une retenue reste possible, mais
            seulement justifiée (devis, facture, constat) — et la présomption tombe si le
            bailleur a fait obstacle à l’état des lieux. Le décompte le mentionne.
          </p>
          </details>
        </div>
      )}

      {retenues.length > 0 && (
        <ul className="divide-y divide-border border border-border">
          {retenues.map((r) => (
            <li key={r.id} className="flex flex-wrap items-center gap-2 px-3 py-2 text-sm">
              {/* Lot D3 (24/11/2026) : `w-0` — un libellé long, non coupé, imposait sa largeur à toute la rubrique sur
                  téléphone (défilement horizontal à 390 px) ; il se tronque maintenant dans la place disponible. */}
              {/* Reprise du lot D3 : sur téléphone, le libellé prend sa propre ligne (avec `w-0` seul, il se réduisait à une
                  lettre : on ne savait plus à quelle retenue joindre la pièce). Il reste tronqué, sans défilement de côté. */}
              <span className="w-full truncate sm:w-0 sm:min-w-0 sm:flex-1" title={r.libelle}>{r.libelle}</span>
              <span className="text-xs text-muted-foreground">
                {eur(r.cout)}
                {r.duree_vie_ans
                  ? ` · vétusté ${r.age_ans ?? 0}/${r.duree_vie_ans} ans`
                  : " · neuf/dégradation totale"}
              </span>
              <span className="w-24 text-right font-medium">{eur(r.montant_retenu)}</span>
              {!finalise && <BoutonSupprimerRetenue orgId={orgId} bailId={bailId} retenueId={r.id} />}
              {!retenueJustifiee(r) && (
                <FormJustifierRetenue orgId={orgId} bailId={bailId} retenue={r} />
              )}
            </li>
          ))}
        </ul>
      )}
      {/* Décision du 24/11/2026 (Q49) : chaque retenue a son justificatif ; sans lui, les deux décomptes sont bloqués. */}
      {retenues.some(r => !retenueJustifiee(r)) && (
        // Assemblage du 31/12 : l'avertissement et le délai qui court restent visibles ; seules les explications se replient.
        <div className="border-l-[3px] border-l-warning bg-warning-soft px-3 py-2 text-sm text-warning-soft-foreground" data-retenues-sans-justificatif>
          <p>Joignez une pièce justificative à chaque retenue avant de générer le décompte.{" "}
            {/* Reprise du lot D3 (M1) : le blocage du PDF n'arrête pas le délai. Aucun article ni délai chiffré ajouté ici :
                le délai de ce dossier est affiché plus haut (« Délai légal »). */}
            <span data-delai-court-toujours>Ce blocage n’arrête pas le délai de restitution du dépôt : il continue de
            courir depuis la remise des clés.</span></p>
          <details>
            <summary className="min-h-11 cursor-pointer py-3 font-semibold">En savoir plus</summary>
            <p>
            Chaque retenue demande un justificatif : un devis suffit, comme une facture, un état des lieux ou des photos.
            Tant qu’une retenue n’a pas le sien, ni le décompte de restitution ni le décompte des retenues ne
            peuvent être générés.{" "}
            {/* Reprise du lot D3 (B1) : un devis pour plusieurs réparations, ou l'état des lieux de sortie déjà rangé. */}
            <span data-meme-piece>Une même pièce peut justifier plusieurs retenues : choisissez de nouveau le même fichier,
            il est rattaché sans copie, même s’il est déjà rangé dans vos documents.</span>
          </p>
          </details>
        </div>
      )}

      {!finalise && (
        <FormRetenue
          orgId={orgId}
          bailId={bailId}
          restitutionId={restitution.id}
          nbRetenues={retenues.length}
          ecarts={ecarts}
          justificatifObligatoire={restitution.sans_edl_entree}
        />
      )}

      {finalise ? (
        <div className="space-y-2">
          <p className="text-sm text-success-soft-foreground">
            Décompte finalisé{restitution.date_emission ? ` le ${formaterDate(restitution.date_emission)}` : ""}.
            Solde de tout compte :{" "}
            <span className="font-semibold">{eur(restitution.solde ?? 0)}</span>.
          </p>
          {/* Audit du 10/12 (FIN-03) : le solde du décompte reste celui du document ; ce que le locataire doit encore se
              dit à côté, après ses règlements enregistrés dans « Loyers & paiements ». */}
          {creanceDecompte && creanceDecompte.creance > 0 && (
            <p className="text-sm" data-reste-creance>
              {creanceDecompte.reste > 0
                ? <>Reste dû par le locataire à ce jour : <span className="font-semibold">{eur(creanceDecompte.reste)}</span>
                  {creanceDecompte.recuDepuis > 0 ? ` (${eur(creanceDecompte.recuDepuis)} reçus depuis le décompte)` : ""}.
                  Son règlement s’enregistre dans « Loyers et paiements ».</>
                : <>Créance réglée : le locataire a versé les {eur(creanceDecompte.creance)} dus.</>}
            </p>
          )}
          {/* Reprise du lot D3 (M1) : un décompte finalisé avant que le justificatif soit exigé (il s'imprimait avec
              « Non fourni ») ne se génère plus tant qu'une pièce manque. On le dit là où se trouve le bouton. */}
          {retenues.some(r => !retenueJustifiee(r)) && (
            <div className="text-sm text-warning-soft-foreground" data-decompte-finalise-sans-piece>
              <p>Ce décompte est finalisé, mais une retenue n’a pas de justificatif : il ne peut plus être généré de
              nouveau tant que la pièce manque.</p>
              <p className="mt-1">Joignez-la ci-dessus (c’est encore possible après la finalisation).
              Les décomptes déjà générés restent rangés dans vos documents.</p>
            </div>
          )}
          {/* Le décompte PDF (art. 22 loi 89) : à générer puis envoyer au locataire */}
          <BoutonGenererDocument
            orgId={orgId}
            code="decompte_restitution"
            cibleId={bailId}
            cheminRetour={`${base}/baux/${bailId}`}
            libelle="Générer le décompte PDF"
          />
          {restitution.envoye_le ? (
            <p className="text-sm text-success-soft-foreground">
              Décompte envoyé au locataire le {formaterDate(restitution.envoye_le)}.
            </p>
          ) : (
            <FormDecompteEnvoye
              orgId={orgId}
              bailId={bailId}
              restitutionId={restitution.id}
              avecRetenues={retenues.length > 0}
            />
          )}
        </div>
      ) : (
        <>
          {/* Décision D35 (1) : tant que la restitution est « en cours », la remise des
              clés et le délai se corrigent (la base accepte déjà ce nouvel envoi). */}
          <details className="rounded-md border border-border px-3 py-2">
            <summary className="cursor-pointer text-sm font-medium">
              Corriger la remise des clés ou le délai
            </summary>
            <div className="mt-3">
              <FormDemarrer
                orgId={orgId}
                bailId={bailId}
                nbEcarts={ecarts.length}
                comparatifDisponible={comparatifDisponible}
                existante={{
                  dateRemiseCles: restitution.date_remise_cles,
                  delaiMois: restitution.delai_mois,
                  montantsArretesLe: restitution.montants_arretes_le,
                }}
              />
            </div>
          </details>
          {!ecartMontants && <BoutonFinaliser
            orgId={orgId}
            bailId={bailId}
            restitutionId={restitution.id}
            solde={soldeProjete}
            impayes={Number(restitution.impayes)}
            arretesLe={restitution.montants_arretes_le}
            nbRetenues={retenues.length}
            depotManquant={depotManquant}
            // Reprise du lot D3 (M1) : toutes les retenues sans pièce, quel que soit leur montant — le blocage des
            // décomptes vaut pour toutes (avant, celles de montant nul n'étaient pas listées).
            retenuesSansPiece={retenues.filter(r => !retenueJustifiee(r))}
          />}
        </>
      )}
    </div>
  );
}

// Démarrage de la restitution, et — tant qu'elle est « en cours » (décision D35) —
// correction de la remise des clés et du délai : c'est le même geste côté base
// (demarrer_restitution accepte un nouvel envoi), sans effet sur les montants.
function FormDemarrer({
  orgId,
  bailId,
  nbEcarts,
  comparatifDisponible,
  existante,
}: {
  orgId: string;
  bailId: string;
  nbEcarts: number;
  comparatifDisponible: boolean;
  // Restitution déjà démarrée : la saisie repart de ses valeurs
  existante?: { dateRemiseCles: string; delaiMois: number; montantsArretesLe: string };
}) {
  const [etat, action] = useActionState<EtatRestit, FormData>(
    demarrerRestitution.bind(null, orgId, bailId),
    {}
  );
  const idDate = useId();
  return (
    <form data-saisie-confirmee action={action} className="space-y-3">
      {existante ? (
        <>
          <input type="hidden" name="correction" value="1" />
          <div className="text-sm text-muted-foreground">
            <p>Une date de remise des clés ou un délai mal saisi se corrige ici, tant que le décompte
            n’est pas finalisé.</p>
            <p className="mt-1">Ces deux réponses ne changent aucun montant : le dépôt et les
            impayés restent ceux arrêtés le {formaterDateHeure(existante.montantsArretesLe)}.</p>
          </div>
        </>
      ) : null}
      <p className="text-sm text-muted-foreground">
        Le délai de restitution court à compter de la remise des clés : 1 mois si
        l’état des lieux de sortie est conforme à l’entrée, 2 mois sinon.
      </p>
      {/* Ce que le comparatif a relevé, DIT AVANT la case — la carte qui le
          détaille vivait sous le formulaire qui la consomme (relevé du 11/09).
          On affiche, on ne coche pas : un délai d'un mois choisi par défaut
          alors que deux s'imposent est une exposition directe (majoration de
          retard, RM-2.4.10). `demarrer_restitution` accepte p_conforme sans
          jamais le vérifier : le délai reste une décision de l'agent. */}
      <p className="text-sm">
        {!comparatifDisponible
          ? "L’état des lieux de sortie n’est pas encore signé : aucun comparatif ne peut confirmer la conformité."
          : nbEcarts === 0
            ? "Le comparatif d’état des lieux ne relève aucun écart entre l’entrée et la sortie."
            : `Le comparatif d’état des lieux relève ${nbEcarts} écart${nbEcarts > 1 ? "s" : ""} entre l’entrée et la sortie — le délai est alors de 2 mois.` /* RM-2.4.2 */}
      </p>
      {/* Décision D35 (2), option C : la règle actuelle est dite telle qu'elle est */}
      {comparatifDisponible && nbEcarts > 0 && (
        <p className="text-sm text-muted-foreground">{REGLE_ECART_EDL}</p>
      )}
      <div className="flex flex-wrap items-end gap-3">
        <div className="space-y-1">
          <Label htmlFor={idDate} className="text-sm">Remise des clés</Label>
          {/* Décision D35 (1) : la remise des clés est un fait passé, jamais datée de demain
              (la base le refuse aussi). Une restitution déjà démarrée repart de sa date. */}
          <InputDateJour
            id={idDate}
            className="h-9"
            name="date_remise_cles"
            required
            pasDansLeFutur
            valeurSoumise={etat.valeurs?.date_remise_cles ?? existante?.dateRemiseCles}
          />
        </div>
        <label className="flex items-center gap-2 pb-2 text-sm">
          {/* En erreur, la case cochée est reposée via etat.valeurs (recette 22/08) */}
          <input
            type="checkbox"
            name="conforme"
            defaultChecked={etat.valeurs ? etat.valeurs.conforme === "on" : existante?.delaiMois === 1}
            className="size-4"
          />
          Sortie conforme à l’entrée (délai 1 mois)
        </label>
        <BoutonEnvoi size="sm" variant={existante ? "outline" : "default"}>
          {existante ? "Corriger" : "Démarrer la restitution"}
        </BoutonEnvoi>
      </div>
      {etat.erreur && <p className="text-sm text-destructive">{etat.erreur}</p>}
      {etat.succes && existante && <p className="text-sm text-success-soft-foreground">{etat.succes}</p>}
    </form>
  );
}

function FormRetenue({
  orgId,
  bailId,
  restitutionId,
  nbRetenues,
  ecarts,
  justificatifObligatoire = false,
}: {
  orgId: string;
  bailId: string;
  restitutionId: string;
  nbRetenues: number;
  ecarts: EcartEdl[];
  /** Sans EDL d'entrée (audit 29/09) : la retenue n'est admise que justifiée. */
  justificatifObligatoire?: boolean;
}) {
  const [etat, action] = useActionState<EtatRestit, FormData>(
    ajouterRetenue.bind(null, orgId, bailId, restitutionId),
    {}
  );
  return (
    <form data-saisie-confirmee action={action} className="space-y-2 border border-dashed border-border p-3">
      <p className="text-sm font-medium">Ajouter une retenue (décote de vétusté)</p>
      {/* La clé remonte les CHAMPS — pas le formulaire — dès qu'une retenue est
          enregistrée : React remet alors les champs non contrôlés à leur
          défaut, l'aperçu de décote doit repartir avec eux. L'état de l'action
          (erreur, succès, avertissement) vit au-dessus et survit au remontage. */}
      <ChampsRetenue
        key={`retenue-${nbRetenues}`}
        valeurs={etat.valeurs}
        ecarts={ecarts}
        justificatifObligatoire={justificatifObligatoire}
      />
      {etat.erreur && <p className="text-sm text-destructive">{etat.erreur}</p>}
      {/* L'action rend un avertissement AVEC son succès (« ce fichier est en
          réalité un PDF malgré son extension ») : il était jeté, seul l'échec
          s'affichait (relevé du 11/09). */}
      {etat.succes && <p className="text-sm text-success-soft-foreground">{etat.succes}</p>}
    </form>
  );
}

// Les champs de la retenue et l'aperçu de sa décote. Champs laissés NON
// contrôlés — c'est ce qui fait marcher la repose de etat.valeurs (React remet
// le formulaire à ses valeurs par défaut après l'action) ; l'aperçu se nourrit
// donc d'une copie tenue à jour à la frappe.
function ChampsRetenue({
  valeurs,
  ecarts,
  justificatifObligatoire,
}: {
  valeurs?: Record<string, string>;
  ecarts: EcartEdl[];
  justificatifObligatoire: boolean;
}) {
  const idLibelle = useId();
  const idJustificatif = useId();
  const champLibelle = useRef<HTMLInputElement>(null);
  const [saisie, setSaisie] = useState({
    cout: valeurs?.cout ?? "",
    duree_vie: valeurs?.duree_vie ?? "",
    age: valeurs?.age ?? "",
  });
  // L'événement `input` remonte : un seul écouteur pour les trois champs.
  const relire = (e: React.FormEvent<HTMLDivElement>) => {
    const champ = e.target as HTMLInputElement;
    const nom = champ?.name;
    if (nom !== "cout" && nom !== "duree_vie" && nom !== "age") return;
    setSaisie((p) => ({ ...p, [nom]: champ.value }));
  };

  const dureeVie = decimalOuNull(saisie.duree_vie);
  const age = decimalOuNull(saisie.age);
  const { montant: apercu, amorti } = apercuDepuisSaisie(saisie);

  // Le report ne crée RIEN et ne décide RIEN : il pose l'emplacement dans
  // l'objet, curseur en fin de champ, pour que l'agent écrive la nature des
  // travaux derrière. L'imputabilité, le coût, la vétusté et le justificatif
  // restent entiers — « le module 1 constate, il ne juge pas » (RM-1.13.3) ;
  // l'imputabilité se juge ici, à la main (parcours 2.4, étape 3).
  const reporter = (texte: string) => {
    const champ = champLibelle.current;
    if (!champ) return;
    champ.value = texte;
    champ.focus();
    champ.setSelectionRange(texte.length, texte.length);
  };

  return (
    <div className="space-y-2" onInput={relire}>
      {ecarts.length > 0 && (
        // Sans ce report, l'agent descendait lire « Séjour · Murs » dans le
        // comparatif, remontait, et le retapait de mémoire dans l'objet : un
        // aller-retour de défilement et une saisie par écart (relevé 11/09).
        <div className="space-y-1">
          <p className="text-sm text-muted-foreground">
            Préparer une retenue depuis un écart du comparatif — le bouton reporte
            l’emplacement dans l’objet ci-dessous ; la nature des travaux
            reste à écrire.
          </p>
          <div className="flex flex-wrap gap-1.5">
            {ecarts.map((e, i) => (
              <Button
                key={`${emplacement(e)}-${i}`}
                type="button"
                size="xs"
                variant="outline"
                onClick={() => reporter(emplacement(e))}
              >
                {emplacement(e)}
              </Button>
            ))}
          </div>
        </div>
      )}
      {/* En erreur, la saisie est reposée via etat.valeurs (recette 22/08) */}
      <div className="flex flex-wrap items-end gap-2">
        <div className="space-y-1">
          <Label htmlFor={idLibelle} className="text-sm">Objet de la retenue</Label>
          <Input ref={champLibelle} id={idLibelle} name="libelle" placeholder="Ex. remise en peinture séjour" defaultValue={valeurs?.libelle} className="h-9 w-56" />
        </div>
        <div className="space-y-1">
          <Label htmlFor="ret-cout" className="text-sm">Coût (€)</Label>
          <Input id="ret-cout" name="cout" type="text" inputMode="decimal" defaultValue={valeurs?.cout} className="h-9 w-24" />
        </div>
        <div className="space-y-1">
          <Label htmlFor="ret-duree" className="text-sm">Durée de vie (ans)</Label>
          <Input id="ret-duree" name="duree_vie" type="text" inputMode="decimal" list="bareme-vetuste" defaultValue={valeurs?.duree_vie} className="h-9 w-28" />
        </div>
        <div className="space-y-1">
          <Label htmlFor="ret-age" className="text-sm">Âge (ans)</Label>
          <Input id="ret-age" name="age" type="text" inputMode="decimal" defaultValue={valeurs?.age} className="h-9 w-20" />
        </div>
      </div>
      <datalist id="bareme-vetuste">
        {BAREME.map((b) => (
          <option key={b.poste} value={b.ans}>{b.poste}</option>
        ))}
      </datalist>

      {/* Le refus doit se lire AVANT le geste : la base refuse l'élément amorti
          (RM-2.4.5) et refusait jusqu'ici au RETOUR de l'envoi — le justificatif
          était déjà monté au Storage, puis purgé. Le montant, lui, n'apparaissait
          nulle part avant l'enregistrement : la formule était écrite, le nombre
          jamais (relevé du 11/09). */}
      {amorti && dureeVie != null && age != null && (
        <p className="border-l-[3px] border-l-warning bg-warning-soft px-3 py-2 text-sm text-warning-soft-foreground">
          {/* RM-2.4.5 */}
          Élément entièrement amorti ({age} ans sur {dureeVie} ans) : aucune retenue
          possible. Corrigez l’âge ou la durée de vie.
        </p>
      )}
      {!amorti && apercu != null && (
        <p className="text-sm">
          Aperçu de la retenue : <span className="font-semibold">{eur(apercu)}</span>
          {dureeVie != null && age != null
            ? ` — vétusté ${age}/${dureeVie} ans déduite.`
            : " — coût intégral, aucune vétusté déduite."}{" "}
          <span className="text-muted-foreground">
            Le montant retenu au locataire est celui que la base arrête à
            l’enregistrement.
          </span>
        </p>
      )}

      <div className="flex flex-wrap items-center gap-2">
        {/* Champ et bouton sur la même ligne : le libellé ne s'adresse qu'à la
            synthèse vocale, pour ne pas décaler le bouton. */}
        <Label htmlFor={idJustificatif} className="sr-only">
          Justificatif de la retenue
        </Label>
        <ChampFichier depotDirect id={idJustificatif} name="justificatif" accept=".pdf,.jpg,.jpeg,.png" required={justificatifObligatoire} />
        <BoutonEnvoi size="sm" variant="outline" disabled={amorti}>
          Ajouter la retenue
        </BoutonEnvoi>
      </div>
      {/* Décision du 24/11/2026 (Q49) : le justificatif peut être joint plus tard, mais les décomptes l'attendent. */}
      <p className="text-sm text-muted-foreground" data-justificatif-attendu>
        Joignez le justificatif de la retenue : un devis suffit, comme une facture, un état des lieux ou des photos.
        Sans lui, les décomptes ne peuvent pas être générés.
      </p>
      <p className="text-sm text-muted-foreground">
        Retenue = coût × (durée de vie − âge) / durée de vie. Laisser durée de vie
        vide pour retenir le coût intégral (dégradation, non-vétusté).
      </p>
      {/* Audit palier 1 du 22/11/2026, P1-12 (relevé B2) : les durées proposées sont une aide à la saisie, pas une
          grille de vétusté convenue avec le locataire — Gerimmo n'en annexe aucune au bail. */}
      <p className="text-sm text-muted-foreground" data-bareme-indicatif>
        Les durées de vie proposées dans la liste sont indicatives : c’est vous qui les retenez. Elles ne viennent
        d’aucune grille de vétusté convenue avec le locataire.
      </p>
    </div>
  );
}

function BoutonSupprimerRetenue({
  orgId,
  bailId,
  retenueId,
}: {
  orgId: string;
  bailId: string;
  retenueId: string;
}) {
  const [etat, action] = useActionState<EtatRestit, FormData>(
    async () => supprimerRetenue(orgId, bailId, retenueId),
    {}
  );
  return (
    <form data-saisie-confirmee action={action}>
      <BoutonEnvoi size="sm" className="btn-retirer" variant="outline">
        Retirer
      </BoutonEnvoi>
      {etat.erreur && <span className="block text-sm text-destructive">{etat.erreur}</span>}
    </form>
  );
}

// Réarrêter le dépôt et les impayés sur la réalité du jour. Geste explicite du
// gérant : à quelle date les impayés doivent être arrêtés n'est tranché par
// aucune règle, l'application ne le décide donc pas toute seule.
function FormRafraichirMontants({
  orgId,
  bailId,
  restitutionId,
}: {
  orgId: string;
  bailId: string;
  restitutionId: string;
}) {
  const [etat, action] = useActionState<EtatRestit, FormData>(
    async () => rafraichirMontantsRestitution(orgId, bailId, restitutionId),
    {}
  );
  return (
    <form data-saisie-confirmee action={action} className="flex flex-wrap items-center gap-2">
      <BoutonEnvoi size="sm" variant="outline" enCoursTexte="Mise à jour…">
        Actualiser les montants
      </BoutonEnvoi>
      {etat.erreur && <span className="w-full text-sm text-destructive">{etat.erreur}</span>}
      {etat.succes && <span className="w-full text-sm">{etat.succes}</span>}
    </form>
  );
}

// Sans justificatif, la retenue est difficilement défendable : on peut en
// joindre un après coup — l'alerte liée se ferme d'elle-même.
function FormJustifierRetenue({
  orgId,
  bailId,
  retenue,
}: {
  orgId: string;
  bailId: string;
  retenue: Retenue;
}) {
  const [etat, action] = useActionState<EtatRestit, FormData>(
    justifierRetenue.bind(null, orgId, bailId, retenue.id),
    {}
  );
  return (
    <form data-saisie-confirmee action={action} className="flex w-full flex-wrap items-center gap-2 pl-1">
      {/* Seconde reprise du lot D3 : la pièce existait, une règle de conservation l'a supprimée ; elle se remplace ici. */}
      <span className="text-sm text-destructive" data-piece-purgee={piecePurgee(retenue) || undefined}>
        {piecePurgee(retenue) ? "Justificatif supprimé (règle de conservation) : joignez-en un autre" : "Sans justificatif"}
      </span>
      <ChampFichier depotDirect id={`just-retenue-${retenue.id}`} name="justificatif" accept=".pdf,image/*" required aria-label={`Justificatif pour ${retenue.libelle}`} />
      <BoutonEnvoi size="sm" variant="outline">
        Joindre le devis / la facture
      </BoutonEnvoi>
      {etat.erreur && <span className="w-full text-sm text-destructive">{etat.erreur}</span>}
      {etat.succes && <span className="w-full text-sm text-success-soft-foreground">{etat.succes}</span>}
    </form>
  );
}

// L'envoi du décompte est l'événement qui ferme l'alerte « décompte à envoyer »
function FormDecompteEnvoye({
  orgId,
  bailId,
  restitutionId,
  avecRetenues,
}: {
  orgId: string;
  bailId: string;
  restitutionId: string;
  avecRetenues: boolean;
}) {
  const [etat, action] = useActionState<EtatRestit, FormData>(
    marquerDecompteEnvoye.bind(null, orgId, bailId, restitutionId),
    {}
  );
  return (
    <>
      {/* Le canal dépend des retenues et se décidait hors de l'écran : décision
          du 25/07 (wiki/processus/Restitution du dépôt de garantie.md, « Canal
          du décompte — tranché »). Dit ici, à l'instant où l'on déclare
          l'envoi, plutôt que nulle part. */}
      {avecRetenues && (
        <div className="mb-2 border-l-[3px] border-l-warning bg-warning-soft px-3 py-2 text-sm text-warning-soft-foreground">
          <p>Décompte AVEC retenues : il part en lettre recommandée avec accusé de
          réception, hors plateforme.</p>
          <p className="mt-1">Déposez le justificatif LRAR en GED,
          rattaché au bail, avec sa date de première présentation — l’e-mail et
          l’espace locataire restent en parallèle pour la consultation.</p>
        </div>
      )}
    <form data-saisie-confirmee action={action} className="flex flex-wrap items-end gap-2">
      <div className="space-y-1.5">
        <Label htmlFor="decompte-envoye-date" className="text-sm">
          Envoyé au locataire le
        </Label>
        <InputDateJour id="decompte-envoye-date" name="date" required />
      </div>
      <BoutonEnvoi size="sm" variant="outline">
        Décompte envoyé
      </BoutonEnvoi>
      {etat.erreur && <span className="w-full text-sm text-destructive">{etat.erreur}</span>}
      {etat.succes && <span className="w-full text-sm text-success-soft-foreground">{etat.succes}</span>}
    </form>
    </>
  );
}

// Finaliser FIGE le décompte : plus aucune retenue ne s'ajoute ni ne se retire.
// Le cahier prévoit un décompte rectificatif (RM-2.7.3) ; il n'existe pas dans l'application, et la modale le dit.
// Un geste irréversible se confirme — même patron que la signature d'un EDL de
// sortie ou la suppression d'une détention : le bouton ouvre une modale qui
// annonce ce qui va être figé, puis déclenche l'envoi réel.
function BoutonFinaliser({
  orgId,
  bailId,
  restitutionId,
  solde,
  impayes,
  arretesLe,
  nbRetenues,
  retenuesSansPiece,
  depotManquant,
}: {
  orgId: string;
  bailId: string;
  restitutionId: string;
  solde: number;
  impayes: number;
  arretesLe: string;
  nbRetenues: number;
  retenuesSansPiece: Retenue[];
  depotManquant: DepotManquant | null;
}) {
  // La case cochée est lue au moment de l'envoi (le bouton caché part après la fermeture de la modale).
  const depotConfirmeLu = useRef(false);
  const [etat, action] = useActionState<EtatRestit, FormData>(
    async () => finaliserDecompte(orgId, bailId, restitutionId, { depotConfirme: depotConfirmeLu.current }),
    {}
  );
  const [confirme, setConfirme] = useState(false);
  const [depotConfirme, setDepotConfirme] = useState(false);
  const confirmerDepot = (oui: boolean) => { depotConfirmeLu.current = oui; setDepotConfirme(oui); };
  const boutonEnvoyer = useRef<HTMLButtonElement>(null);
  return (
    <form data-saisie-confirmee action={action} className="flex flex-wrap items-center gap-2">
      <Button type="button" size="sm" onClick={() => { confirmerDepot(false); setConfirme(true); }}>
        Finaliser le décompte
      </Button>
      <button type="submit" ref={boutonEnvoyer} hidden />
      {retenuesSansPiece.length > 0 && (
        <p className="w-full text-sm text-warning-soft-foreground">
          Justificatif manquant pour {retenuesSansPiece.map(r => r.libelle + " (" + eur(r.montant_retenu) + ")").join(", ")}.
          Vérifiez ces retenues avant de figer le solde.
        </p>
      )}
      <span className="text-xs text-muted-foreground">
        Fige le solde de tout compte et crée l’alerte d’envoi.
      </span>
      {etat.erreur && <span className="text-sm text-destructive">{etat.erreur}</span>}
      {etat.succes && <span className="text-sm text-success-soft-foreground">{etat.succes}</span>}

      {confirme && (
        <Modale
          titre="Finaliser le décompte de restitution"
          surtitre="Solde de tout compte"
          fermer={() => setConfirme(false)}
          pied={
            <div className="flex justify-end gap-2">
              <Button type="button" variant="outline" size="sm" onClick={() => setConfirme(false)}>
                Annuler
              </Button>
              <Button
                type="button"
                size="sm"
                disabled={Boolean(depotManquant) && !depotConfirme}
                onClick={() => {
                  setConfirme(false);
                  boutonEnvoyer.current?.click();
                }}
              >
                Finaliser
              </Button>
            </div>
          }
        >
          <p className="text-sm">
            Solde arrêté :{" "}
            <span className="font-semibold">{eur(solde)}</span>{" "}
            {solde < 0 ? "de créance sur le locataire" : "à restituer au locataire"}, après
            imputation de {eur(impayes)} de loyers et charges restant dus, arrêtés le{" "}
            {formaterDateHeure(arretesLe)}
            {nbRetenues > 0
              ? `, et ${nbRetenues} retenue${nbRetenues > 1 ? "s" : ""} pour dégradation.`
              : ", sans aucune retenue pour dégradation."}
          </p>
          {depotManquant && (
            <div data-confirmation-depot className="space-y-2 border-l-[3px] border-warning bg-warning-soft px-3 py-2 text-sm">
              <strong>
                Dépôt de garantie : {eur(depotManquant.prevu)} prévus au bail, {eur(depotManquant.enregistre)} enregistrés
              </strong>
              <p>
                Ce solde part de {eur(depotManquant.enregistre)} de dépôt. Si le locataire a versé davantage, le décompte
                figé serait faux : choisissez « Annuler » et vérifiez d’abord.
              </p>
              <label className="flex items-start gap-2">
                <input
                  type="checkbox"
                  checked={depotConfirme}
                  onChange={(e) => confirmerDepot(e.target.checked)}
                  className="mt-0.5 size-5 shrink-0"
                />
                <span>
                  Je confirme que le locataire{" "}
                  {depotManquant.enregistre === 0
                    ? "n’a versé aucun dépôt de garantie"
                    : `n’a versé que ${eur(depotManquant.enregistre)} de dépôt de garantie`}.
                </span>
              </label>
            </div>
          )}
          {retenuesSansPiece.length > 0 && (
            <div className="border-l-[3px] border-warning bg-warning-soft px-3 py-2 text-sm">
              <strong>Retenues sans justificatif au dossier</strong>
              <ul>{retenuesSansPiece.map(r => <li key={r.id}>{r.libelle} · {eur(r.montant_retenu)}</li>)}</ul>
              <p>Choisissez « Annuler » pour joindre une pièce ou corriger les retenues avant de figer le solde.</p>
              {/* Décision du 24/11/2026 (Q49) */}
              <p>Sans justificatif pour chaque retenue (un devis suffit), le décompte ne pourra pas être généré ; vous pourrez encore joindre la pièce après la finalisation.</p>
            </div>
          )}
          {/* Audit palier 1 du 22/11/2026, P1-09 : l'écran promettait « un décompte rectificatif envoyé au
              locataire ». Aucun geste de Gerimmo n'en produit (une seule restitution par bail). On dit ce qui est. */}
          <div className="text-sm" data-decompte-fige>
            <p>Une fois finalisé, le décompte est figé : aucune retenue ne peut plus
            être ajoutée ni retirée. {MARQUE.nom} ne produit pas de décompte rectificatif :</p>
            <p className="mt-1">relisez les montants avant de finaliser. Une correction ultérieure se
            ferait par un écrit au locataire, hors de {MARQUE.nom}.</p>
          </div>
        </Modale>
      )}
    </form>
  );
}
