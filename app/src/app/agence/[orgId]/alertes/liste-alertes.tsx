"use client";
import { titreAlerteLisible } from "@/lib/reperes-intervention";

import Link from "next/link";
import { BellCheck } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { cheminFicheAlerte as cheminFiche } from "@/lib/chemin-alerte";
import { estConfieeAMoi } from "@/lib/alertes";
import { afficherEcheance, dateDeReference, echeanceDeTache, trierTachesParRetard } from "@/lib/echeances";
import { CRITICITES, formaterDateHeure } from "@/lib/ged";
import { Button, buttonVariants } from "@/components/ui/button";
import { IndicateurLien } from "@/components/ui/indicateur-lien";
import {
  ModaleAlerte,
  confierPossible,
  nomAssignation,
  type AlerteRang,
  type Membre,
} from "./modale-alerte";
import { racineEspace } from "@/lib/racine-espace";
import { MARQUE, nomActuel } from "@/lib/marque";
import { relanceVerificationPiece } from "@/lib/relance-verification-piece";
import { GroupeActions, type RangDuJour } from "./groupe-actions";

export type { AlerteRang } from "./modale-alerte";

// Liste des alertes ouvertes (revue recette 08/08) : les miennes (nominatives
// ou « tout le monde ») actives en haut ; celles confiées à quelqu'un d'autre
// grisées en bas — on ne peut rien faire dessus. Le responsable garde la main
// partout. Le traitement passe par la modale (maquette) — SAUF les alertes
// incident : un incident se traite dans l'onglet Incidents, « Traiter » y
// emmène, positionné sur le dossier (recette 24/08).

/**
 * Ce qui arrive si personne ne fait rien — QUAND il y a quelque chose à dire.
 *
 * LE GABARIT DU 12/09 écrit une conséquence MÉTIER sous chaque alerte (« sans
 * attestation, le bail peut être résilié »). Il y faudrait une phrase juste par
 * type d'alerte — il y en a vingt-trois, et plusieurs portent des effets de
 * droit. Écrites à la va-vite, elles deviendraient des affirmations fausses sur
 * un écran que des professionnels croient. Elles viendront quand on les aura
 * écrites une par une, avec l'humain.
 *
 * EN ATTENDANT, LA LIGNE NE S'AFFICHE QUE SI ELLE PARLE DE CETTE ALERTE-LÀ.
 * Premier essai : y mettre la règle d'escalade. Au navigateur, elle donnait
 * seize fois « Non traitée sous 15 jours, elle remonte au responsable » — soit
 * exactement le défaut qu'on venait de corriger en retirant le « NORMALE ·
 * CONFIÉE À TOUT LE MONDE » répété. Une phrase identique sur tous les rangs
 * n'informe pas : elle allonge. La règle générale est donc redescendue en note
 * de bas de page, et cette ligne ne sert plus qu'à l'échéance, qui, elle,
 * distingue un rang d'un autre.
 */
function consequence(a: AlerteRang, reference: Date): string | null {
  const echeance = afficherEcheance(a.echeance, reference);
  if (!echeance) return null;
  if (echeance.depassee) {
    return a.criticite === "informative"
      ? `${echeance.texte} — pour information, elle ne remonte jamais.`
      : `${echeance.texte} — elle remonte au responsable de l’agence si elle reste ouverte.`;
  }
  return `${echeance.texte} pour la traiter.`;
}

export function ListeAlertes({
  orgId,
  alertes,
  membres,
  monCompte,
  estResponsable,
  estProprietaire = false,
  lectureSeule = false,
  ouvrirAlerteId,
  aujourdhui,
  actionsAuDessus = 0,
  listeIncomplete = false,
  groupes,
}: {
  orgId: string;
  alertes: AlerteRang[];
  /** Date de Paris du serveur (« AAAA-MM-JJ ») : voir `dateDeReference`. */
  aujourdhui?: string;
  membres: Membre[];
  monCompte: string;
  estResponsable: boolean;
  estProprietaire?: boolean;
  lectureSeule?: boolean;
  // « Traiter » une alerte générique depuis un lien : la pop-up s'ouvre
  // d'emblée sur cette alerte.
  ouvrirAlerteId?: string;
  // Les rangs que la page affiche AU-DESSUS de cette table (baux à débloquer,
  // rapports à valider — 24/09) : sans alerte, on ne dit pas « journée
  // dégagée » sous une liste de choses à faire.
  actionsAuDessus?: number;
  listeIncomplete?: boolean;
  // Audit visuel du 15/12 : « 1 critique — à faire en premier » et la pastille
  // « Alertes 4 » au-dessus de « Critiques 0 » et « Toutes les alertes 1 ». La
  // pastille et l'en-tête comptent le plan du jour (baux à débloquer, rapports
  // à valider, mes alertes) ; les filtres ne comptaient que la table. Chez
  // l'agence, ces rangs passent SOUS les filtres : le même décompte partout,
  // et un filtre de niveau trie aussi les baux et les rapports.
  groupes?: { titre: string; actions: RangDuJour[] }[];
}) {
  const reference = dateDeReference(aujourdhui);
  const router = useRouter();
  const [filtre, setFiltre] = useState<string>("toutes");
  const [ouverte, setOuverte] = useState<AlerteRang | null>(null);
  // Les incidents étaient résolus ICI, à la main, en doublon de la même règle
  // recopiée dans la synthèse de connexion. `cheminFicheAlerte` les couvre
  // depuis le 19/09, avec les diagnostics et les attestations d'assurance.
  // Décision D27 : les fiches du propriétaire direct vivent sous /espace/<id>.
  const racine = racineEspace(estProprietaire);
  const ficheDe = (a: AlerteRang) => cheminFiche(a, orgId, racine);
  // L'auto-ouverture se consomme UNE fois, puis le paramètre est retiré de
  // l'URL : sans cela, la revalidation qui suit le traitement remontait le
  // composant avec ?traiter= encore présent et rouvrait une modale périmée
  // (recette 23/08, constaté en production). Réinitialisation pilotée par
  // l'URL, pas un état dérivé du rendu — même idiome que l'assistant personnes.
  /* eslint-disable react-hooks/set-state-in-effect */
  const consomme = useRef<string | null>(null);
  useEffect(() => {
    if (lectureSeule) return;
    if (!ouvrirAlerteId) {
      consomme.current = null;
      return;
    }
    if (consomme.current === ouvrirAlerteId) return;
    consomme.current = ouvrirAlerteId;
    const cible = alertes.find((a) => a.id === ouvrirAlerteId);
    window.history.replaceState(null, "", window.location.pathname);
    if (!cible) return;
    // Une alerte qui a un lieu de traitement (incident, fiche, bail) y emmène
    // — sinon le lien profond depuis « Mes espaces » ne faisait plus rien
    // (audit de vérification 06/09) ; les autres ouvrent la modale.
    const fiche = cheminFiche(cible, orgId, racine);
    if (fiche) {
      router.push(fiche);
      return;
    }
    if (estConfieeAMoi(cible, monCompte) || estResponsable) {
      setOuverte(cible);
    }
  }, [ouvrirAlerteId, alertes, monCompte, estResponsable, orgId, racine, router, lectureSeule]);
  // Le geste abouti solde l'alerte en base et la revalidation arrive dans le
  // MÊME commit React que le succès : la règle sûre est qu'une alerte qui a
  // quitté la liste ferme sa modale (recette 23/08, constaté en production).
  useEffect(() => {
    if (ouverte && !alertes.some((a) => a.id === ouverte.id)) setOuverte(null);
  }, [alertes, ouverte]);
  /* eslint-enable react-hooks/set-state-in-effect */

  // Chez le propriétaire, les retards d'abord, du plus ancien au plus récent (audit des écrans du 05/12, P-30). L'agence
  // garde l'ordre du serveur (niveau, puis échéance).
  const referenceParis = aujourdhui ? new Date(`${aujourdhui}T12:00:00Z`) : reference;
  const relances = new Map(alertes.map((a) => [a.id, relanceVerificationPiece(a, referenceParis)]));
  const ordonnees = estProprietaire
    ? trierTachesParRetard(alertes.map((alerte) => ({
      alerte,
      criticite: alerte.criticite,
      echeance: relances.get(alerte.id)?.echeance ?? alerte.echeance,
    })), reference).map(({ alerte }) => alerte)
    : alertes;
  const filtrees =
    filtre === "toutes" ? ordonnees : ordonnees.filter((a) => a.criticite === filtre);
  const miennes = lectureSeule ? filtrees : filtrees.filter((a) => estConfieeAMoi(a, monCompte));
  const autres = lectureSeule ? [] : filtrees.filter((a) => !estConfieeAMoi(a, monCompte));
  const plusieursNiveaux = new Set(alertes.map(a => a.criticite)).size > 1;
  const auNiveau = <T extends { criticite: string }>(liste: T[], cle: string) =>
    cle === "toutes" ? liste : liste.filter((a) => a.criticite === cle);
  const rangsGroupes = (groupes ?? []).flatMap((g) => g.actions);
  const groupesFiltres = (groupes ?? []).map((g) => ({ ...g, actions: auNiveau(g.actions, filtre) }));
  const groupesVisibles = groupesFiltres.reduce((n, g) => n + g.actions.length, 0);
  // Avec les rangs du plan du jour, les pastilles comptent ce qui m'attend,
  // comme l'en-tête et la pastille du menu : les alertes confiées à d'autres
  // ont leur propre compte, en bas de la liste.
  const comptees = groupes && !lectureSeule ? alertes.filter((a) => estConfieeAMoi(a, monCompte)) : alertes;

  // Le compte vit sur la pastille : on n'ouvre pas un filtre pour découvrir
  // qu'il ne contient rien.
  const pastille = (cle: string, libelle: string) => {
    const nb = auNiveau(rangsGroupes, cle).length + auNiveau(comptees, cle).length;
    return (
      <button
        type="button"
        className={`filtre inline-flex min-h-11 items-center justify-center gap-1.5 ${filtre === cle ? "actif" : ""}`}
        aria-pressed={filtre === cle}
        onClick={() => setFiltre(cle)}
      >
        {libelle} <span className="mono-discret">{nb}</span>
      </button>
    );
  };

  // TOUT LE RANG EST CLIQUABLE (24/09, « je veux que tout le carré soit
  // cliquable ») : le rang s'éclairait au survol mais seul le petit bouton
  // menait quelque part. Le geste principal du rang — « Traiter », ou
  // « Confier / traiter » pour le responsable sur une alerte grisée — étend
  // sa zone de clic au rang entier par une surcouche (`after:inset-0`, le rang
  // est `relative`) ; le bouton secondaire passe au-dessus (`relative z-10`).
  // `translate-none` n'est pas décoratif : l'enfoncement de 1 px des boutons
  // ferait du bouton le repère de sa propre surcouche pendant l'appui — elle
  // se rétracterait sous le pointeur et le clic, relâché ailleurs, se perdrait.
  const surcouche = "after:absolute after:inset-0 active:not-aria-[haspopup]:translate-none";

  const rang = (a: AlerteRang, grisee: boolean) => {
    const fiche = ficheDe(a);
    const peutConfier = confierPossible(membres, a);
    const libelleCloture = peutConfier ? "Confier ou clore l’alerte" : "Clore l’alerte";
    // Le nom lu par un lecteur d'écran commence par le texte visible du bouton (WCAG 2.5.3, axe
    // « label-content-name-mismatch », CI de la PR #413) : « Confier / clore l’alerte : … ».
    const texteBoutonCloture = peutConfier ? "Confier / clore" : "Clore";
    // P-30 (05/12) : chez le propriétaire, « En retard de 39 jours » ou « À faire avant le 31/12/2026 » ; le retard se
    // lit dans les mots, la couleur ne fait que le redire (`en-retard`, rouge foncé lisible à 13 px).
    const tache = estProprietaire ? echeanceDeTache(a.echeance, reference) : null;
    const relance = relances.get(a.id);
    const echeance = relance?.texte ?? (estProprietaire ? tache?.texte : consequence(a, reference));
    const enRetard = Boolean(relance) || (estProprietaire ? Boolean(tache?.enRetard) : Boolean(afficherEcheance(a.echeance, reference)?.depassee));
    const niveauUtile = !estProprietaire || a.criticite !== "normale";
    // Le contexte (`details.libelle`) est souvent déjà dans le titre — « État
    // des lieux d'entrée — Lot · Locataire » puis « Lot · Locataire » : il ne
    // s'affiche que s'il apprend quelque chose (24/09).
    const libelle =
      typeof a.details?.libelle === "string" && !a.titre.includes(a.details.libelle)
        ? nomActuel(a.details.libelle) // texte écrit par la base, parfois avant Thira (audit du 10/12, ESP-07)
        : null;
    return (
      <div
        key={a.id}
        className={`rang-alerte relative flex-wrap gap-y-2 ${grisee ? "grisee" : a.criticite === "critique" ? "critique" : a.criticite === "normale" ? "normale" : ""}`}
      >
        {/* Sous 640 px, le texte prend toute la largeur et les boutons passent
            dessous : à côté d'eux, il s'écrasait sur 150 px (24/09). */}
        <div className="min-w-0 flex-1 basis-full sm:basis-0">
          {/* Le niveau en ÉTIQUETTE, et l'objet de l'alerte en premier poids.
              Avant le 12/09, « NORMALE · CONFIÉE À TOUT LE MONDE » s'affichait
              au même poids que le titre, à l'identique sur chaque rang : la
              seule chose qui distinguait deux alertes était la plus discrète. */}
          {niveauUtile && <span className="etiquette-alerte">
            {CRITICITES[a.criticite] ?? a.criticite}
          </span>}
          <div className={`${niveauUtile ? "mt-1.5 " : ""}text-[length:var(--pas-appui)] font-semibold`}>{titreAlerteLisible(a.titre)}</div>
          {/* Le contexte que l'alerte transporte (recette 21/08 : treize
              « État des lieux à réaliser » identiques, illisibles).
              Deux lignes plutôt qu'une coupe nette : sur un téléphone,
              `truncate` réduisait « Doublon possible : un incident du même
              type… » à « Doublon possible : un i… », qui n'apprend rien. */}
          {libelle && (
            <div className="line-clamp-2 text-[length:var(--pas-mention)] text-muted-foreground">
              {libelle}
            </div>
          )}
          {a.rattachementRappel && <Link href={a.rattachementRappel.href} className="lien-discret relative z-10 text-sm">
            {a.rattachementRappel.libelle}
          </Link>}
          {echeance && (
            <div className={`consequence-alerte${enRetard ? " en-retard" : ""}`}>{echeance}</div>
          )}
          {!estProprietaire && <div className="mt-1 text-xs text-muted-foreground">
            créée le {formaterDateHeure(a.created_at)} · confiée à{" "}
            {nomAssignation(a, membres)}
          </div>}
          {estProprietaire && grisee && <p className="mt-1 text-xs text-muted-foreground">Confiée à {nomAssignation(a, membres)}</p>}
          {/* Une rangée grisée sans bouton laissait croire à une panne : on
              dit pourquoi elle est intouchable, et qui peut agir. */}
          {grisee && (
            <p className="mt-1 text-xs text-muted-foreground">
              {estResponsable
                ? peutConfier
                  ? "Confiée à un collègue : en tant que responsable, vous pouvez la confier à quelqu’un d’autre ou la traiter à sa place."
                  : "Confiée à un collègue : en tant que responsable, vous pouvez la traiter à sa place."
                : "Confiée à un collègue : lui seul la traite. Un responsable peut la confier à quelqu’un d’autre si besoin."}
            </p>
          )}
        </div>
        {/* Une alerte grisée est intouchable — seul le responsable peut la
            rouvrir pour la confier à un autre ou la traiter à la place d'un absent.
            Une alerte incident emmène au dossier, dans l'onglet Incidents. */}
        {lectureSeule ? (fiche ? (
          <Link href={fiche} className="lien-discret" aria-label={`Consulter le dossier : ${titreAlerteLisible(a.titre)}`}>Consulter le dossier →</Link>
        ) : <span className="text-xs text-muted-foreground">Suivi par le gestionnaire</span>) : (!grisee || estResponsable) &&
          (fiche && !grisee ? (
            <span className="flex shrink-0 items-center gap-2.5">
              <Link
                href={fiche}
                // Le nom accessible dit QUELLE alerte : le lien couvre le rang.
                aria-label={`Traiter : ${titreAlerteLisible(a.titre)}`}
                className={buttonVariants({
                  variant: a.criticite === "critique" ? "destructive" : "outline",
                  size: "sm",
                  // 44 px au doigt, comme le bouton voisin (--cible-tactile) :
                  // min-h-10 écrasait la règle tactile de la charte (24/09).
                  className: `pointer-coarse:min-h-11 ${surcouche}`,
                })}
              >
                Traiter
                <IndicateurLien />
              </Link>
              {/* La modale reste atteignable : confier à quelqu'un, ou clore
                  une alerte dont le geste n'aura jamais lieu (LRAR jamais
                  envoyée, pièce vérifiée hors ligne…) — audit 06/09.
                  Libellé visible : le title ne se découvre pas au tactile.
                  « Confier », le verbe de la modale et du rang (24/09) —
                  « Assigner » en était un second, et taisait « clore ». */}
              <Button
                type="button"
                variant="ghost"
                size="sm"
                className="relative z-10"
                aria-label={`${texteBoutonCloture} l’alerte : ${titreAlerteLisible(a.titre)}`}
                title={libelleCloture}
                onClick={() => setOuverte(a)}
              >
                {texteBoutonCloture}
              </Button>
            </span>
          ) : (
            <Button
              type="button"
              variant={!grisee && a.criticite === "critique" ? "destructive" : "outline"}
              size="sm"
              className={surcouche}
              onClick={() => setOuverte(a)}
            >
              {grisee && peutConfier ? "Confier / traiter" : "Traiter"}
            </Button>
          ))}
      </div>
    );
  };

  if (alertes.length === 0 && rangsGroupes.length === 0 && (listeIncomplete || (estProprietaire && actionsAuDessus > 0))) return null;
  // L'état vide parle de la table des alertes : il se tait quand une lecture a
  // échoué, ou quand le filtre de niveau montre déjà des baux ou des rapports.
  const videAffiche = !(alertes.length === 0 && listeIncomplete) && !(filtre !== "toutes" && groupesVisibles > 0);

  return (
    <div>
      {/* Pas de filtres au-dessus d'une liste vide : quatre pastilles à zéro
          ne filtraient rien et menaient à un second état vide (24/09).
          Deux par rangée sous 640 px : en flux, « Informatives » restait
          seule sur sa ligne — même motif que les filtres d'Incidents. */}
      {/* Audit 27/09 : l'en-tête compte AUSSI les blocages de bail et les
          rapports (« 4 à traiter », « 1 critique »). Une légende disait que
          les pastilles ne les comptaient pas ; l'audit du 15/12 lisait
          toujours deux chiffres sous un même mot. Les rangs du plan du jour
          sont désormais sous les filtres, et comptés par eux. */}
      {(alertes.length > 0 || rangsGroupes.length > 0) && (!estProprietaire || plusieursNiveaux) && (
        <div className="mb-4 grid grid-cols-2 gap-1.5 sm:flex sm:flex-wrap sm:gap-2">
          {pastille("toutes", rangsGroupes.length > 0 ? "Tous les niveaux" : "Toutes les alertes")}
          {pastille("critique", "Critiques")}
          {pastille("normale", "Normales")}
          {pastille("informative", "Informatives")}
        </div>
      )}

      {groupesVisibles > 0 && (
        <div className="colonne-liste mb-4">
          {groupesFiltres.map((g) => (
            <GroupeActions key={g.titre} titre={g.titre} actions={g.actions} total={g.actions.length} reference={reference} ouvert />
          ))}
        </div>
      )}

      {miennes.length === 0 && autres.length === 0 ? (
        videAffiche && <div className="vide-guide" data-ton={filtre === "toutes" && actionsAuDessus === 0 ? "vert" : "bleu"}>
          <BellCheck className="vide-icone" size={27} aria-hidden="true" />
          <p className="titre">
            {filtre !== "toutes"
              ? "Aucune alerte à ce niveau"
              : actionsAuDessus > 0
                ? "Aucune alerte ouverte"
                : lectureSeule ? "Aucune alerte ouverte" : estProprietaire ? "Aucune action en attente" : "Votre journée est dégagée"}
          </p>
          <p className="explication">
            {filtre !== "toutes"
              ? "Consultez tous les niveaux pour retrouver les autres alertes."
              : actionsAuDessus > 0
                ? estProprietaire ? "Vos actions en cours sont listées au-dessus." : `Ce qui vous attend est listé au-dessus ; ${MARQUE.nom} posera ici les alertes dès qu’il y aura autre chose à faire.`
              : /* Les exemples (« diagnostic périmé, état des lieux… ») et
                   « ce qui ne rentre pas dans ces cases » sont dits par la
                   carte « Créer une alerte », juste à côté (24/09). */
                "Les prochaines alertes apparaîtront ici automatiquement."}
          </p>
          {filtre !== "toutes" && (
            <span className="geste">
              <Button type="button" variant="outline" size="sm" onClick={() => setFiltre("toutes")}>
                Voir toutes les alertes
              </Button>
            </span>
          )}
          {/* Le propriétaire lisait « 2 points à régler » sur son accueil et
              « journée dégagée » ici (25/09, D03) : ce qui bloque une mise en
              location (DPE, ERP…) n'est pas une alerte, il vit dans Mes lots.
              On le dit, et on y mène. */}
          {filtre === "toutes" && estProprietaire && (
            <p className="explication">
              Diagnostics et pièces à compléter :{" "}
              <Link href={`${racine}/${orgId}/parc`} className="lien-discret">
                Mes lots
              </Link>
              .
            </p>
          )}
        </div>
      ) : (
        <div className="colonne-liste">
          {miennes.map((a) => rang(a, false))}
          {autres.length > 0 && (
            <div className="tete-groupe">
              <span className="libelle-champ">Confiées à d’autres</span>
              <span className="libelle-champ">{autres.length}</span>
            </div>
          )}
          {autres.map((a) => rang(a, true))}
        </div>
      )}

      {!estProprietaire && <p className="mt-3.5 text-xs text-muted-foreground">
        Une alerte critique non traitée sous 7 jours remonte au responsable de
        l’agence, une normale sous 15 jours. Les informatives ne remontent
        jamais.
      </p>}

      {!lectureSeule && ouverte && (
        <ModaleAlerte
          orgId={orgId}
          alerte={ouverte}
          membres={membres}
          estResponsable={estResponsable}
          aujourdhui={aujourdhui}
          fermer={() => setOuverte(null)}
        />
      )}
    </div>
  );
}
