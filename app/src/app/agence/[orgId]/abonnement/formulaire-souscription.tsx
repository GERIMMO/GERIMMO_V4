"use client";

// Le récapitulatif AVANT paiement (grille du 28/09/2026). Ce que le client lit
// ici est recalculé par l'action serveur avec le même module (lib/tarifs.ts) :
// un montant qui aurait changé entre l'affichage et la validation est refusé.

import { useId, useState, useTransition } from "react";
import { useActionStateProtegee as useActionState } from "@/lib/use-action-state-protegee";
import Link from "next/link";
import { Check, LockKeyhole, MessageCircle } from "lucide-react";
import styles from "./abonnement.module.css";
import { accepterConditionsGenerales, demarrerAbonnement, type EtatAbonnementAction } from "@/app/actions/abonnement";
import { BoutonEnvoi } from "@/components/ui/bouton-envoi";
import { CONDITIONS_DATE, CONDITIONS_VERSION } from "@/lib/editeur";
import { ERREUR_ACCEPTATION_CONDITIONS } from "@/lib/garde-souscription";
import { messageApresEchec } from "@/lib/session-expiree";
import { AIDE_BOUTON_EN_ATTENTE, useHydrate } from "@/lib/use-hydrate";
import {
  etiquetteTaxes,
  euros,
  offreAbonnementUnique,
  montantsOffre,
  offreAgence,
  offreFormule,
  parPeriode,
  type Offre,
  type Periodicite,
  type RegimeTva,
} from "@/lib/tarifs";
import { useBaseEspace, useRacineEspace } from "@/components/racine-espace-contexte";
import { MARQUE } from "@/lib/marque";

export function DetailMontants({ offre, regime, indicatif = false }: { offre: Offre; regime: RegimeTva | null; indicatif?: boolean }) {
  const m = montantsOffre(offre, regime);
  const periode = parPeriode(offre.periodicite);
  // Plan du 23/10 (R55) : en franchise de TVA, ni « TTC » ni « HT » (aucune TVA facturée) ; la mention de franchise
  // s'affiche sous le total.
  const ttc = etiquetteTaxes("ttc", regime);
  // Audit du 01/12/2026 : souscription fermée, le total n'est pas « à payer » — c'est un tarif indicatif.
  const total = indicatif ? "Total indicatif" : "Total à payer";
  return (
    <div>
      {offre.lignes.map((l) => (
        <div key={l.produit} className="ligne-info">
          <span>
            {l.libelle}
            {l.quantite > 1 && (
              <small className="block">
                {l.quantite} × {euros(l.prixUnitaireCents)}
              </small>
            )}
          </span>
          <span className="montant">{euros(l.totalCents)}</span>
        </div>
      ))}
      {offre.public === "agence" && !etiquetteTaxes("ht", regime) ? (
        // Relecture transverse du 24/10 (M2, agences hors V1) : en franchise, aucune TVA ne s'ajoute ; ni « HT », ni
        // ligne de TVA à zéro, ni « TTC » : un seul total, comme pour un particulier, la mention de franchise dessous.
        <div className="ligne-info font-medium">
          <span className="!text-foreground">{total}</span>
          <span className="montant font-heading text-lg">{euros(offre.montantCents)} {periode}</span>
        </div>
      ) : offre.public === "agence" ? (
        <>
          <div className="ligne-info">
            <span>Total HT</span>
            <span className="montant">{euros(offre.montantCents)} {periode}</span>
          </div>
          {m.connu ? (
            <>
              <div className="ligne-info">
                <span>TVA</span>
                <span className="montant">{euros(m.tvaCents)}</span>
              </div>
              <div className="ligne-info font-medium">
                <span className="!text-foreground">{total} TTC</span>
                <span className="montant font-heading text-lg">{euros(m.ttcCents)} {periode}</span>
              </div>
            </>
          ) : null}
        </>
      ) : (
        <div className="ligne-info font-medium">
          <span className="!text-foreground">{total}{ttc ? ` ${ttc}` : ""}</span>
          <span className="montant font-heading text-lg">{euros(offre.montantCents)} {periode}</span>
        </div>
      )}
      <p className="mt-1 text-xs text-muted-foreground">
        {m.connu && offre.public === "particulier" && m.tvaCents > 0
          ? `Dont TVA : ${euros(m.tvaCents)}.`
          : m.mention}
      </p>
    </div>
  );
}

/**
 * La case « J’ai lu et j’accepte la version du … des conditions générales »
 * (lot B3, 19/10/2026). Affichée seulement quand le compte n'a pas
 * d'acceptation pour la version en vigueur. La cocher enregistre
 * l'acceptation (accepterConditionsGenerales → RPC `accepter_cgu`, source
 * 'compte', heure du serveur, ajout seul), puis le bouton de paiement se
 * débloque ; le serveur revérifie de son côté (demarrerAbonnement).
 *
 * Pas de formulaire imbriqué (le récapitulatif vit déjà dans celui du
 * paiement) : l'action est appelée directement, dans une transition. Comme le
 * bouton d'envoi (décision D30 B), la case reste inerte tant que la page n'est
 * pas hydratée : un geste refusé visiblement plutôt qu'avalé en silence.
 */
function AcceptationConditions({ estAgence, onAcceptee }: { estAgence: boolean; onAcceptee: () => void }) {
  const id = useId();
  const pret = useHydrate();
  const [enCours, demarrer] = useTransition();
  const [erreur, setErreur] = useState<string | null>(null);
  return (
    <div className={estAgence ? "space-y-2 rounded-lg border border-border p-3 text-sm" : styles.conditionsAAccepter}>
      <p className={estAgence ? "mesure-lecture text-muted-foreground" : undefined}>
        La version du {CONDITIONS_DATE} des conditions générales n’a pas encore été acceptée depuis votre compte.
        Lisez-la, puis acceptez-la pour continuer vers le paiement.
      </p>
      <label htmlFor={id} className="flex items-start gap-2 text-sm">
        <input
          id={id}
          type="checkbox"
          checked={enCours}
          disabled={!pret || enCours}
          title={pret ? undefined : AIDE_BOUTON_EN_ATTENTE}
          onChange={(e) => {
            if (!e.target.checked) return;
            setErreur(null);
            demarrer(async () => {
              const fd = new FormData();
              fd.set("cgu", "oui");
              fd.set("cgu_version", CONDITIONS_VERSION);
              try {
                const r = await accepterConditionsGenerales({}, fd);
                if (r.erreur) setErreur(r.erreur);
                else onAcceptee();
              } catch {
                setErreur(await messageApresEchec(ERREUR_ACCEPTATION_CONDITIONS));
              }
            });
          }}
          className="mt-1"
        />
        <span>
          J’ai lu et j’accepte la{" "}
          {/* Nouvel onglet, comme à l'inscription et à l'ouverture d'un espace :
              dans le même onglet, lire les conditions coûtait la saisie en cours. */}
          <Link href="/conditions" target="_blank" rel="noopener" className="underline underline-offset-4">
            version du {CONDITIONS_DATE} des conditions générales
            <span className="sr-only"> (nouvel onglet)</span>
          </Link>
        </span>
      </label>
      {enCours && (
        <p role="status" className="text-xs text-muted-foreground">
          Enregistrement de votre acceptation…
        </p>
      )}
      {erreur && (
        <p role="alert" className="text-sm text-destructive">
          {erreur}
        </p>
      )}
    </div>
  );
}

/**
 * Ouverture de la vente du 27/11/2026 : un espace de particulier sans bien n'a rien à facturer, donc pas de bouton de
 * paiement. Le dirigeant, en essayant la souscription, n'a pas trouvé quoi faire : on propose le geste qui débloque
 * (ajouter le premier bien). Pas de bouton si l'écriture est fermée (essai terminé, compte suspendu) : l'ajout serait
 * refusé.
 */
function AucunBienAFacturer({ orgId, ferme }: { orgId: string; ferme: boolean }) {
  // La base de l'espace vient du contexte (« /espace » chez le propriétaire direct, décision D27).
  const base = useBaseEspace(orgId);
  return (
    <div className="space-y-3">
      <p>Aucun bien actif à facturer. Le montant sera indiqué dès l’ajout de votre premier logement.</p>
      {!ferme && (
        <p>
          <Link href={`${base}/parc/nouveau`} className="btn-or">Ajouter mon premier bien</Link>
        </p>
      )}
    </div>
  );
}

export function FormulaireSouscription({
  orgId,
  publicTarif,
  nomEspace,
  unites,
  regime,
  premierPrelevement,
  ferme,
  motifIndisponible,
  conditionsAAccepter,
  dateLimiteRetractation,
}: {
  orgId: string;
  publicTarif: "agence" | "proprietaire_direct";
  nomEspace: string;
  /** Biens ou lots sous mandat actuellement en gestion. */
  unites: number;
  regime: RegimeTva | null;
  /** Date (AAAA-MM-JJ) du premier prélèvement si l'essai est préservé, sinon null. */
  premierPrelevement: string | null;
  ferme: boolean;
  /** Pourquoi la souscription en ligne n'est pas possible (configuration), sinon null. */
  motifIndisponible: string | null;
  /** Lot B3 : vrai si le compte n'a pas d'acceptation enregistrée pour la version en vigueur des conditions. */
  conditionsAAccepter: boolean;
  /** Plan du 23/10 (R02) : le dernier jour du délai de rétractation si la souscription a lieu aujourd'hui, en lettres. */
  dateLimiteRetractation: string;
}) {
  // Décision D27 : chez le propriétaire direct, les liens de cet espace vivent sous /espace/<id>.
  const racine = useRacineEspace();
  const base = `${racine}/${orgId}`;
  const [etat, action] = useActionState<EtatAbonnementAction, FormData>(
    demarrerAbonnement.bind(null, orgId),
    {}
  );
  // L'acceptation porte sur le texte des conditions, pas sur le montant : elle
  // n'est pas remise en cause par un changement de formule ou de périodicité.
  const [conditionsAcceptees, setConditionsAcceptees] = useState(!conditionsAAccepter);
  const estAgence = publicTarif === "agence";
  const [periodicite, setPeriodicite] = useState<Periodicite>("mensuel");
  const choisie = estAgence ? offreAgence(unites) : offreAbonnementUnique(unites, periodicite);
  const idConfirmation = useId();
  const [confirme, setConfirme] = useState(false);
  const dateDebit = premierPrelevement
    ? new Date(`${premierPrelevement}T12:00:00`).toLocaleDateString("fr-FR", { day: "numeric", month: "long", year: "numeric" })
    : null;
  const montantAffiche =
    estAgence && regime ? montantsOffre(choisie, regime) : null;
  // Plan du 23/10 (R55) : l'étiquette de taxe seulement s'il y a une taxe (franchise : le montant seul).
  const ttc = etiquetteTaxes("ttc", regime);
  const ht = etiquetteTaxes("ht", regime);
  const totalLu =
    estAgence
      ? montantAffiche?.connu && ttc
        ? `${euros(montantAffiche.ttcCents)} TTC`
        : `${euros(choisie.montantCents)}${ht ? " HT" : ""}`
      : `${euros(choisie.montantCents)}${ttc ? ` ${ttc}` : ""}`;
  const periodeEnLettres = choisie.periodicite === "annuel" ? "par an" : "par mois";

  // Vue de consultation uniquement : aucune commande ni consentement de paiement quand la garde ferme les ventes.
  // Les prix utilisent exactement la grille existante ; aucune échéance ni prolongation n'est déduite ici.
  if (!estAgence && motifIndisponible) return (
    <div className={styles.formulaire}>
      <div className={styles.indisponible} role="status">
        <MessageCircle size={20} aria-hidden="true" />
        <p>{motifIndisponible}</p>
        <Link href={`/assistance?ecran=${encodeURIComponent(`${racine}/[dossier]/abonnement`)}&action=lien&retour=${encodeURIComponent(`${base}/abonnement`)}`}>Contacter {MARQUE.nom}</Link>
      </div>
      {unites > 0 ? <div className="loc-carte space-y-3">
        <h3 className="font-semibold">Tarifs à titre d’information</h3>
        <p className="text-sm">Abonnement {MARQUE.nom} · {unites} bien{unites > 1 ? "s" : ""} en gestion dans cet espace, en nom propre ou en SCI.</p>
        <dl className="grid gap-4 sm:grid-cols-2">
          {(["mensuel", "annuel"] as const).map(periode => <div key={periode}>
            <dt className="text-sm text-muted-foreground">{periode === "mensuel" ? "Mensuel" : "Annuel"}</dt>
            <dd className="montant text-xl font-semibold">{euros(offreAbonnementUnique(unites, periode).montantCents)}{ttc ? ` ${ttc}` : ""}<span className="text-sm font-normal"> {parPeriode(periode)}</span></dd>
          </div>)}
        </dl>
        <p className="text-sm text-muted-foreground">{montantsOffre(choisie, regime).mention} Aucun abonnement ni prélèvement ne démarre automatiquement.</p>
      </div> : <AucunBienAFacturer orgId={orgId} ferme={ferme} />}
      <details className={styles.precisions}>
        <summary>Conditions et détails du contrat</summary>
        <p>Ces tarifs ne constituent pas une commande. Vous pourrez choisir volontairement votre abonnement lorsque la souscription sera disponible.</p>
        <p><Link href="/conditions" target="_blank" rel="noopener" className="underline underline-offset-4">Conditions générales d’utilisation et de vente, version du {CONDITIONS_DATE}<span className="sr-only"> (nouvel onglet)</span></Link></p>
      </details>
    </div>
  );

  // Audit « concurrent hostile » du 01/12/2026 : pour une agence, souscription fermée, l'écran présentait le
  // récapitulatif de paiement complet (« Total à payer », « Premier prélèvement », « Paiement par carte bancaire ») et ne
  // disait le motif qu'en bas, à la place du bouton. Vue de consultation, comme chez le particulier : aucune commande,
  // aucun consentement de paiement, un montant présenté comme indicatif. Le motif est dit en tête de page, pas ici.
  if (estAgence && motifIndisponible) return (
    <div className="space-y-3" data-tarif-indicatif>
      <p className="mesure-lecture text-sm">
        {unites > 0
          ? `Montant indicatif pour ${unites} lot${unites > 1 ? "s" : ""} sous mandat, selon la grille en vigueur :`
          : "Montant indicatif sans lot sous mandat (le socle de la grille en vigueur) :"}
      </p>
      <div className="rounded-lg border border-border p-3">
        <DetailMontants offre={choisie} regime={regime} indicatif />
      </div>
      <p className="mesure-lecture text-sm text-muted-foreground">
        Ce tarif ne constitue pas une commande : aucun abonnement ni prélèvement ne démarre. Le montant exact et ses
        conditions vous seront présentés avant toute souscription, lorsqu’elle sera ouverte.
      </p>
      <p className="text-xs text-muted-foreground">
        <Link href="/conditions" target="_blank" rel="noopener" className="underline underline-offset-4">
          Conditions générales d&apos;utilisation et de vente, version du {CONDITIONS_DATE}
          <span className="sr-only"> (nouvel onglet)</span>
        </Link>
      </p>
    </div>
  );

  if (!estAgence && unites === 0) return <AucunBienAFacturer orgId={orgId} ferme={ferme} />;
  // G-25 (recette du 11/11/2026) : l'envoi quitte Gerimmo pour la page de paiement (redirection serveur) avant que
  // l'envoi puisse être « confirmé » ; la périodicité choisie déclenchait alors « Quitter le site ? » et « Rester »
  // bloquait la souscription. Rien n'est perdu en partant (deux choix, aucune saisie libre) : formulaire non suivi.
  return (
    <form data-saisie-libre action={action} className={estAgence ? "space-y-4" : styles.formulaire}>
      {!estAgence && (
        <fieldset className={styles.periodicite}>
          <legend>Choisir la périodicité</legend>
          <div className={styles.periodiciteOptions}>
            {(["mensuel", "annuel"] as const).map((p) => (
              <label key={p} className={styles.periode} data-actif={periodicite === p}>
                <input
                  type="radio"
                  name="periodicite"
                  value={p}
                  checked={periodicite === p}
                  onChange={() => {
                    setPeriodicite(p);
                    setConfirme(false);
                  }}
                  className="sr-only"
                />
                {p === "mensuel" ? <>Mensuel <small>Sans engagement</small></> : <>Annuel <small>2 mois offerts</small></>}
              </label>
            ))}
          </div>
        </fieldset>
      )}
      {estAgence && <input type="hidden" name="periodicite" value="mensuel" />}

      {!estAgence && (
        <div>
          <input type="hidden" name="formule" value="gerimmo" />
          <strong>Abonnement de l’espace {nomEspace}</strong> · {unites} bien{unites > 1 ? "s" : ""} en gestion
        </div>
      )}

      <div role="region" aria-label="Récapitulatif avant paiement" className={estAgence ? "rounded-lg border border-border p-3" : styles.recapitulatif}>
        <div className={estAgence ? undefined : styles.total}>
          <p className={estAgence ? "libelle-champ mb-2" : styles.recapTitre}><LockKeyhole size={17} aria-hidden="true" /> Récapitulatif avant paiement</p>
          <DetailMontants offre={choisie} regime={regime} />
          {!estAgence && <p>Les logements en nom propre et en SCI gérés dans cet espace sont comptés ensemble.</p>}
        </div>
        <ul className={estAgence ? "mesure-lecture mt-3 list-disc space-y-1 pl-5 text-sm text-muted-foreground" : styles.conditions}>
          {choisie.public === "particulier" && choisie.periodicite === "annuel" && (
            <li>
              {euros(choisie.montantCents)} prélevés en une fois pour douze mois — soit{" "}
              {euros(
                (offreFormule(choisie.formule, unites, "mensuel")?.montantCents ?? 0) * 12 - choisie.montantCents
              )}{" "}
              de moins que douze mensualités.
            </li>
          )}
          <li>
            {dateDebit
              ? `Premier prélèvement le ${dateDebit}, à la fin de votre essai : les jours restants vous sont conservés.`
              : ferme
                ? "Premier prélèvement à la validation du paiement ; votre compte rouvre aussitôt."
                : "Premier prélèvement à la validation du paiement."}
          </li>
          <li>
            {choisie.periodicite === "annuel"
              ? "Renouvelé chaque année à la même date pour douze mois, au tarif alors en vigueur. Résiliable à tout moment pour la prochaine échéance annuelle : l'accès payé reste ouvert jusqu'à son terme."
              : "Sans engagement : renouvelé chaque mois, résiliable à tout moment pour la prochaine échéance mensuelle. L'accès payé reste ouvert jusqu'au bout du mois en cours."}
          </li>
          {/* Plan du 23/10 (R02), texte du plan : le droit de rétractation et le moyen de paiement, rappelés avant de payer.
              Relecture adverse du 24/10 (M3) : l'article 8.10 (« Rétractation », avec son formulaire) existe avec ce sens
              dans la version en vigueur ; il est donc cité. L'ancre #retractation n'est pas posée (page des conditions
              hors de ce lot) : le lien mène aux conditions. */}
          <li>
            Droit de rétractation : vous pouvez renoncer à cet abonnement, sans motif, pendant 14 jours après la
            souscription (jusqu&apos;au {dateLimiteRetractation} inclus si vous validez aujourd&apos;hui), depuis « Mon
            abonnement » (bouton « Renoncer au contrat ici ») ou avec le formulaire de l&apos;article 8.10 des{" "}
            <Link href="/conditions" target="_blank" rel="noopener" className="underline underline-offset-4">
              conditions générales
              <span className="sr-only"> (nouvel onglet)</span>
            </Link>
            . Vous êtes alors remboursé intégralement, sous 14 jours, sur la carte utilisée.
          </li>
          <li>Paiement par carte bancaire, sur la page sécurisée de notre prestataire de paiement.</li>
          <li>
            Au-delà de la capacité de votre {estAgence ? "abonnement" : "formule"}, toute augmentation vous sera présentée
            (nouveau montant, date d&apos;effet, prorata) et ne s&apos;appliquera qu&apos;après votre accord.
          </li>
        </ul>
      </div>

      {motifIndisponible ? (
        <div className={estAgence ? "mesure-lecture text-sm text-muted-foreground" : styles.indisponible}>
          <MessageCircle size={20} aria-hidden="true" />
          <p>{motifIndisponible}</p>
          {!estAgence && <Link href={`/assistance?ecran=${encodeURIComponent(`${racine}/[dossier]/abonnement`)}&action=lien&retour=${encodeURIComponent(`${base}/abonnement`)}`}>Contacter {MARQUE.nom}</Link>}
        </div>
      ) : (
        <>
          {!conditionsAcceptees && (
            <AcceptationConditions estAgence={estAgence} onAcceptee={() => setConditionsAcceptees(true)} />
          )}
          {conditionsAAccepter && conditionsAcceptees && (
            <p role="status" className="flex items-start gap-2 text-sm text-muted-foreground">
              <Check size={17} aria-hidden="true" className="mt-0.5 shrink-0" />
              <span>Votre acceptation de la version du {CONDITIONS_DATE} des conditions générales est enregistrée.</span>
            </p>
          )}
          <input type="hidden" name="montant_attendu_cents" value={choisie.montantCents} />
          <input type="hidden" name="confirmation" value={confirme ? "oui" : "non"} />
          <label htmlFor={idConfirmation} className="flex items-start gap-2 text-sm">
            <input
              id={idConfirmation}
              type="checkbox"
              checked={confirme}
              onChange={(e) => setConfirme(e.target.checked)}
              className="mt-1"
            />
            {/* Plan du 23/10 (R16), mot pour mot : la case vaut demande expresse d'un abonnement payant qui commence
                pendant le délai de rétractation ; son horodatage est consigné par l'action serveur. */}
            <span>
              J&apos;ai vérifié le montant de {totalLu} {periodeEnLettres} et j&apos;accepte qu&apos;il soit prélevé
              {dateDebit ? ` à partir du ${dateDebit}` : " dès la validation du paiement"}, selon les conditions ci-dessus.
              Je demande que mon abonnement payant commence à cette date, même pendant mon délai de rétractation, que je
              conserve : si je l&apos;exerce, je suis remboursé intégralement.
            </span>
          </label>
          <BoutonEnvoi
            enCoursTexte="Ouverture du paiement sécurisé…"
            disabled={!confirme || !conditionsAcceptees}
            title={conditionsAcceptees ? undefined : "Acceptez d’abord la version en vigueur des conditions générales."}
          >
            Continuer vers le paiement sécurisé
          </BoutonEnvoi>
        </>
      )}
      {/* Plan du 23/10 (R02) : le lien vers la version en vigueur, toujours là, même une fois les conditions acceptées. */}
      <p className="text-xs text-muted-foreground">
        <Link href="/conditions" target="_blank" rel="noopener" className="underline underline-offset-4">
          Conditions générales d&apos;utilisation et de vente, version du {CONDITIONS_DATE}
          <span className="sr-only"> (nouvel onglet)</span>
        </Link>
      </p>
      {etat.erreur && (
        <p role="alert" className="text-sm text-destructive">
          {etat.erreur}
        </p>
      )}
    </form>
  );
}
