"use client";
import { useActionFormulaire } from "@/lib/use-action-formulaire";

import Link from "next/link";
import { ageAu, type PersonneResume } from "@/lib/resume-location";
import { changerEtatLot } from "@/app/actions/parc";
import { createContext, useCallback, useContext, useEffect, useState, useRef, useId, type ReactNode } from "react";
import { useActionStateProtegee as useActionState } from "@/lib/use-action-state-protegee";
import {
  chargerFicheLot,
  chargerDocumentsDuLot,
  chargerComptabiliteDuLot,
  chargerEcheancierLocataire,
  chargerRelancesDuLot,
  chargerPlanApurementEnCours,
  chargerHistoriqueDuLot,
  envoyerRapportDuLot,
  type FicheLot,
  type DocumentDuLot,
  type TermeDuLot,
  type TermeLocataire,
  type RapportDuLot,
  type ComptabiliteDuLot,
  type EchelonRelance,
  type EvenementDuLot,
  type EtatEnvoiRapport,
} from "@/app/actions/fiche-lot";
import { ajouterEcriture, type EtatCompta } from "@/app/actions/compta";
import { encaisserReste } from "@/app/actions/quittancement";
import { ajouterEncaissement, ajouterRelance, type EtatLoyers } from "@/app/actions/loyers";
import { Modale } from "@/components/ui/modale";
import { LecteurDocument } from "@/components/lecteur-document";
import { BadgeStatut, type TonStatut } from "@/components/badge-statut";
import { BoutonEnvoi } from "@/components/ui/bouton-envoi";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { CleEnvoi } from "@/components/cle-envoi";
import { InputDateJour } from "@/components/input-date-jour";
import { estTaxeFonciere } from "@/lib/ventilation-teom";
import { ConfirmationEncaissement } from "@/components/confirmation-encaissement";
import { Spinner } from "@/components/ui/spinner";
import { buttonVariants } from "@/components/ui/button";
import { afficherToast } from "@/components/ui/toast";
import { ETATS_LOT, formaterSurface } from "@/lib/parc";
import { identiteLot } from "@/lib/identite-lot";
import { totalLoyerAffiche } from "@/lib/total-loyer-affiche";
import { LienDecompteDepartLocataire } from "@/components/lien-decompte-depart";
import { TYPES_BAIL, ETATS_BAIL, soldeDesTermesLocataire, STATUTS_APPEL_LOYER, termeLocataireARegler, termeLocataireEnRetard, termeSolidariteAVerifier } from "@/lib/baux";
import { TYPES_DOCUMENT, aujourdhuiParis, eur, formaterDate, moisEnFrancais } from "@/lib/ged";
import { regrouperDocumentsLot } from "@/lib/documents-lot";
import { habillerEvenement } from "@/lib/historique-lot";
import { CATEGORIES_INCIDENT } from "@/lib/incidents";
import { useBaseEspace } from "@/components/racine-espace-contexte";
import { mentionEtage } from "@/lib/etage";
import { RELANCES_SUSPENDUES_SOUS_PLAN } from "@/lib/paliers-reception-loyer";
import { jourDuMois } from "@/lib/jour-du-mois";
import { interlocuteurLocataire, type InterlocuteurLocataire } from "@/lib/interlocuteur-locataire";
import { MARQUE } from "@/lib/marque";

// LA FENÊTRE DU LOT — sur le gabarit remis par l'humain le 12/09.
//
// « Voilà exactement ce que je veux sur le bouton lot. » Le gabarit apporte
// quatre choses que la première version n'avait pas : un en-tête qui porte
// l'état du lot en pastilles, un BANDEAU D'ACTION en tête (l'impayé et les
// gestes qui le règlent, avant tout le reste), des ONGLETS à la place des deux
// volets, et un historique.
//
// DEUX ENDROITS OÙ LE GABARIT ALLAIT PLUS VITE QUE LE PRODUIT.
//
// 1. Il dessine QUATRE étapes de relance, dont « commandement de payer ». Le
//    produit en connaît trois, et c'est juste : le commandement est un acte
//    d'huissier, que ni l'agence ni la plateforme ne délivrent. Un bouton qui
//    ne peut rien déclencher promet un pouvoir qu'on n'a pas.
// 2. Il montre une vignette photographique du bien. Aucune photo de lot
//    n'existe dans le produit. Plutôt qu'une image d'illustration — qui ferait
//    croire que la photo est celle DU lot —, la vignette porte le monogramme
//    de l'adresse, comme l'espace locataire le fait déjà.
//
// LES COULEURS VIENNENT DES JETONS, jamais du gabarit (module 17, marque
// blanche) : une agence qui change ses couleurs doit voir cette fenêtre
// changer avec elle. Le gabarit donne la FORME, la charte donne le ton.
//
// LA PORTÉE VIENT DE LA BASE. `fiche_lot.portee` dit à quel titre on regarde
// ce lot ; un locataire n'a ni les mêmes onglets, ni les mêmes gestes, et il
// ne reçoit même pas les colonnes qui ne le regardent pas.

type Ouvrir = (lotId: string, libelle?: string) => void;
const ContexteFenetre = createContext<Ouvrir | null>(null);

/**
 * Le bouton qui ouvre la fenêtre. Il enveloppe le rang rendu côté serveur :
 * la liste reste un composant serveur, seule la poignée est cliente.
 *
 * Hors fournisseur, ou sans lot à ouvrir, il se comporte comme un lien vers la
 * fiche complète : mieux vaut une page qu'un bouton mort.
 */
export function BoutonLot({
  lotId,
  libelle,
  href,
  className,
  children,
  ...props
}: {
  lotId: string;
  /** Le nom du lot, pour que la fenêtre s'ouvre déjà titrée. */
  libelle?: string;
  href: string;
  className?: string;
  children: ReactNode;
} & Omit<React.ComponentProps<"button">, "children" | "className">) {
  const ouvrir = useContext(ContexteFenetre);
  if (!ouvrir || !lotId) {
    return (
      <Link href={href} className={className}>
        {children}
      </Link>
    );
  }
  return (
    <button
      type="button"
      className={className}
      onClick={() => ouvrir(lotId, libelle)}
      {...props}
    >
      {children}
    </button>
  );
}

export function FenetreLotProvider({
  orgId,
  lotInitial = null,
  estProprietaire = false,
  interlocuteur = interlocuteurLocataire(null),
  children,
}: {
  orgId: string;
  lotInitial?: string | null;
  /**
   * Espace d'un propriétaire qui gère en direct : il n'y a ni mandat ni
   * honoraires, les mentions « hors mandat » ne lui disent rien.
   */
  estProprietaire?: boolean;
  /**
   * Lot 47 : vu par le locataire, à qui il s'adresse — « gestionnaire » dans un espace d'agence, « bailleur » chez un
   * propriétaire (la page du locataire le passe ; sans lui, la règle commune donne « bailleur »).
   */
  interlocuteur?: InterlocuteurLocataire;
  children: ReactNode;
}) {
  const [ouvert, setOuvert] = useState<{ id: string; libelle?: string } | null>(
    lotInitial ? { id: lotInitial } : null
  );
  const ouvrir = useCallback<Ouvrir>((id, libelle) => setOuvert({ id, libelle }), []);
  return (
    <ContexteFenetre.Provider value={estProprietaire ? null : ouvrir}>
      {children}
      {ouvert && !estProprietaire && (
        <FenetreLot
          key={ouvert.id}
          orgId={orgId}
          lotId={ouvert.id}
          libelle={ouvert.libelle}
          estProprietaire={estProprietaire}
          interlocuteur={interlocuteur}
          fermer={() => setOuvert(null)}
        />
      )}
    </ContexteFenetre.Provider>
  );
}

/** Les outils propres au lot restent accessibles sans réintroduire une fenêtre.
 * Le premier dépliage charge la rubrique ; la fermer conserve les saisies.
 * En affichage direct, le contenu est disponible dès le montage de la section. */
export function SuiviLotProprietaire({ orgId, lotId, rubrique, lectureSeule = false, affichage = "repliable", documentsDejaAffiches, resume, limiteDocuments, saisieDepense = true }: {
  orgId: string; lotId: string; rubrique: "documents" | "compta" | "historique"; lectureSeule?: boolean;
  affichage?: "repliable" | "direct";
  documentsDejaAffiches?: string[];
  limiteDocuments?: number;
  saisieDepense?: boolean;
  resume?: ReactNode;
}) {
  const [charge, charger] = useState(false);
  const titreId = useId();
  const titre = rubrique === "documents" ? affichage === "direct" ? "Autres documents" : "Documents déposés" : rubrique === "compta" ? "Journal et dépenses" : "Historique du lot";
  const contenu = (affichage === "direct" || charge) && <div className="pt-4">
    {rubrique === "documents" ? <OngletDocuments orgId={orgId} fiche={{ lot_id: lotId, portee: "gerant" }} fermer={() => {}} estProprietaire lectureSeule={lectureSeule} documentsDejaAffiches={documentsDejaAffiches} limite={limiteDocuments} autresDocuments={affichage === "direct" && !limiteDocuments} apercuIntegre={affichage === "direct"} depotDansEntete={affichage === "direct" && !!limiteDocuments} /> : rubrique === "historique" ? <OngletHistorique lotId={lotId} /> : <OngletComptabilite orgId={orgId} fiche={{ lot_id: lotId, bail_id: null }} rafraichir={() => {}} estProprietaire lectureSeule={lectureSeule} saisieDepense={saisieDepense} />}
  </div>;
  if (affichage === "direct") return <section className="suivi-lot-proprietaire" aria-labelledby={titreId}>
    <h3 id={titreId} className={limiteDocuments ? "sr-only" : "text-base font-semibold"}>{titre}</h3>
    {contenu}
  </section>;
  return <details className="suivi-lot-proprietaire" onToggle={event => { if (event.currentTarget.open) charger(true); }}>
    <summary>{resume ?? titre}</summary>
    {contenu}
  </details>;
}

type Onglet = "resume" | "documents" | "compta" | "historique";

export function impayesFenetreLocataire(termes: readonly TermeLocataire[], jour: string) {
  const retards = termes.filter(terme => termeLocataireEnRetard(terme, jour));
  return { montant: soldeDesTermesLocataire(retards), nombre: retards.length };
}

function FenetreLot({
  orgId,
  lotId,
  libelle,
  estProprietaire,
  interlocuteur,
  fermer,
}: {
  orgId: string;
  lotId: string;
  libelle?: string;
  estProprietaire: boolean;
  interlocuteur: InterlocuteurLocataire;
  fermer: () => void;
}) {
  // Décision D27 : chez le propriétaire direct, les liens de cet espace vivent sous /espace/<id>.
  const base = useBaseEspace(orgId);
  const [fiche, setFiche] = useState<FicheLot | null>(null);
  const [erreur, setErreur] = useState<string | null>(null);
  const [echeancier, setEcheancier] = useState<Awaited<ReturnType<typeof chargerEcheancierLocataire>> | null>(null);
  const [onglet, setOnglet] = useState<Onglet>("resume");
  const [confirmerRetrait, setConfirmerRetrait] = useState(false);
  const retrait = useActionFormulaire(async (_etat: { erreur?: string; succes?: string }, donnees: FormData) => {
    if (!fiche || fiche.portee === "locataire") return { erreur: "Accès refusé." };
    const resultat = await changerEtatLot(orgId, fiche.bien_id, fiche.lot_id, {}, donnees);
    if (resultat.succes) {
      afficherToast("Lot retiré du parc. Son historique est conservé.");
      fermer();
    }
    return resultat;
  });
  // Le rechargement de la fiche après un geste qui change les chiffres : un
  // encaissement doit faire tomber l'impayé de l'en-tête, pas seulement du
  // tableau où l'on a cliqué.
  const [tour, setTour] = useState(0);
  const rafraichir = useCallback(() => setTour((t) => t + 1), []);

  useEffect(() => {
    let vivant = true;
    chargerFicheLot(lotId).then(async (r) => {
      if (!vivant) return;
      if (r.erreur) setErreur(r.erreur);
      else setFiche(r.donnees ?? null);
      if (r.donnees?.portee === "locataire") {
        const lecture = await chargerEcheancierLocataire(orgId);
        if (vivant) setEcheancier(lecture);
      }
    });
    return () => {
      vivant = false;
    };
  }, [lotId, orgId, tour]);

  const locataire = fiche?.portee === "locataire";
  const termesLocataire = echeancier?.donnees ?? null;
  const soldeAVerifier = termesLocataire ? soldeDesTermesLocataire(termesLocataire, termeSolidariteAVerifier) : 0;
  const retardsLocataire = termesLocataire ? impayesFenetreLocataire(termesLocataire, aujourdhuiParis()) : null;
  const impaye = locataire
    ? retardsLocataire?.montant ?? null
    : Number(fiche?.impaye_echu ?? 0);
  const termesImpayes = locataire ? retardsLocataire?.nombre ?? 0 : fiche?.termes_impayes ?? 0;
  const ficheComplete = !fiche
    ? null
    : locataire
      ? `/locataire/${orgId}/logement#bail`
      : `${base}/parc/${fiche.bien_id}/lots/${fiche.lot_id}`;

  const onglets: { cle: Onglet; libelle: string }[] = [
    { cle: "resume", libelle: "Résumé" },
    { cle: "documents", libelle: "Documents" },
    { cle: "compta", libelle: locataire ? "Mes loyers" : "Comptabilité" },
    { cle: "historique", libelle: "Historique" },
  ];

  return (
    <Modale
      tresLarge
      titre={fiche?.lot_nom ?? libelle ?? (locataire ? "Logement" : "Lot")}
      entete={<EnteteLot fiche={fiche} libelle={libelle} estProprietaire={estProprietaire} impaye={impaye} soldeAVerifier={soldeAVerifier} />}
      fermer={fermer}
      pied={
        ficheComplete && fiche ? (
          <div className="flex flex-wrap items-center justify-end gap-2">
            {confirmerRetrait ? <>
              <button type="button" disabled={retrait.enCours} onClick={() => setConfirmerRetrait(false)} className={buttonVariants({ variant: "outline", size: "sm" })}>Annuler</button>
              <button type="submit" form="retrait-lot" disabled={retrait.enCours} className={buttonVariants({ variant: "destructive", size: "sm" })}>{retrait.enCours ? "Retrait en cours…" : "Confirmer le retrait"}</button>
            </> : <>
            {!locataire && fiche.lot_etat !== "archive" && <button type="button" onClick={() => setConfirmerRetrait(true)} className="mr-auto min-h-11 text-sm text-destructive underline-offset-4 hover:underline">Supprimer le lot</button>}
            {!locataire && (
              <button type="button" onClick={fermer} className={buttonVariants({ variant: "outline", size: "sm" })}>Fermer</button>
            )}
            <Link href={ficheComplete} onClick={fermer} className={buttonVariants({ size: "sm" })}>
              {locataire ? "Voir les détails de mon bail" : "Ouvrir la fiche complète"}
            </Link>
            </>}
          </div>
        ) : null
      }
    >
      {erreur && (
        <p className="err mb-0" role="alert">
          {erreur}
        </p>
      )}
      {!fiche && !erreur && (
        <p className="flex items-center gap-2 text-sm text-muted-foreground">
          <Spinner /> {locataire ? "Lecture du logement…" : "Lecture du lot…"}
        </p>
      )}

      {fiche && (confirmerRetrait ? (
        <form data-saisie-confirmee id="retrait-lot" onSubmit={retrait.soumettre} className="space-y-4 text-left">
          <input type="hidden" name="etat" value="archive" />
          <h4 className="text-lg font-semibold">Retirer ce lot du parc ?</h4>
          <p className="text-sm">« {fiche.lot_nom} » sera archivé et retiré des lots actifs. Ses documents et son historique seront conservés. Le responsable pourra le réactiver depuis la fiche du bien.</p>
          <p className="text-sm text-muted-foreground">Le bien restera dans votre parc et dans le calcul de votre abonnement. Pour retirer également le bien, utilisez sa fiche.</p>
          {(fiche.lot_etat === "loue" || fiche.lot_etat === "preavis") && <p role="status" className="text-sm text-destructive">Ce lot est occupé : clôturez le bail avant de le retirer. Les contrôles existants empêcheront son archivage.</p>}
          {retrait.etat.erreur && <p role="alert" className="text-sm text-destructive">{retrait.etat.erreur}</p>}
        </form>
      ) : (
        <>
          <BandeauAction orgId={orgId} fiche={fiche} rafraichir={rafraichir} impaye={impaye} termesImpayes={termesImpayes} />

          {/* Les onglets : une seule question à la fois. Les deux volets de la
              première version obligeaient à faire défiler la fenêtre entière
              pour atteindre la comptabilité. */}
          <div
            role="tablist"
            aria-label={locataire ? "Sections du logement" : "Sections du lot"}
            className="-mx-5 flex gap-1 overflow-x-auto border-b border-border px-5"
          >
            {onglets.map((o) => (
              <button
                key={o.cle}
                role="tab"
                type="button"
                aria-selected={onglet === o.cle}
                onClick={() => setOnglet(o.cle)}
                className={`min-h-11 shrink-0 border-b-2 px-3 text-[length:var(--pas-appui)] transition-colors ${
                  onglet === o.cle
                    ? "border-b-[var(--or)] font-semibold text-[var(--encre)]"
                    : "border-b-transparent text-muted-foreground hover:text-foreground"
                }`}
              >
                {o.libelle}
              </button>
            ))}
          </div>

          {onglet === "resume" && (
            <OngletResume orgId={orgId} fiche={fiche} allerA={setOnglet} estProprietaire={estProprietaire} interlocuteur={interlocuteur} />
          )}
          {onglet === "documents" && <OngletDocuments orgId={orgId} fiche={fiche} fermer={fermer} />}
          {onglet === "compta" &&
            (locataire ? (
              <OngletMesLoyers orgId={orgId} termes={termesLocataire} erreur={echeancier?.erreur} soldeAVerifier={soldeAVerifier} />
            ) : (
              <OngletComptabilite orgId={orgId} fiche={fiche} rafraichir={rafraichir} estProprietaire={estProprietaire} />
            ))}
          {onglet === "historique" && <OngletHistorique lotId={fiche.lot_id} />}
        </>
      ))}
    </Modale>
  );
}

/* ── L'en-tête ────────────────────────────────────────────────────────── */

// Exporté pour tests/fenetre-lot-plan-apurement.test.ts (portée locataire, période de solidarité à vérifier).
export function EnteteLot({
  fiche,
  libelle,
  estProprietaire,
  impaye,
  soldeAVerifier,
}: {
  fiche: FicheLot | null;
  libelle?: string;
  estProprietaire: boolean;
  impaye: number | null;
  soldeAVerifier: number;
}) {
  const locataire = fiche?.portee === "locataire";
  const identite = fiche ? identiteLot(fiche) : null;
  return (
    <div className="flex min-w-0 flex-1 items-center gap-4">
      {/* LA VIGNETTE PORTE UN MONOGRAMME, PAS UNE PHOTO. Le gabarit montre une
          image du bien ; le produit n'en stocke aucune, et une image
          d'illustration ferait croire que c'est celle de ce lot-là. */}
      <span
        aria-hidden
        className="lot-monogramme hidden size-14 shrink-0 items-center justify-center rounded-xl border border-[var(--or-filet)] bg-[var(--or-clair)] font-heading text-2xl text-[var(--or-texte)] sm:flex"
      >
        {(fiche?.ville?.[0] ?? fiche?.lot_nom?.[0] ?? "G").toUpperCase()}
      </span>
      <div className="min-w-0">
        <p className="mono-discret text-[var(--texte-secondaire)]">
          {identite ? identite.repere : locataire ? "Logement" : "Lot"}
        </p>
        <h3 className="mt-0.5 break-words text-[var(--encre)]">
          {identite?.titre ?? libelle ?? "Chargement…"}
        </h3>
        {fiche && (
          <>
            <p className="text-[length:var(--pas-mention)] text-[var(--texte-secondaire)]">
              {[
                fiche.surface_m2 !== null ? formaterSurface(fiche.surface_m2) : null,
                fiche.pieces !== null ? `${fiche.pieces} pièce${fiche.pieces > 1 ? "s" : ""}` : null,
                mentionEtage(fiche.etage, identite?.titre),
                fiche.meuble ? "meublé" : null,
              ]
                .filter(Boolean)
                .join(" · ")}
            </p>
            <div className="mt-1.5 flex flex-wrap gap-1.5">
              {/* L'état du lot (vacant, loué…) est un vocabulaire de gestion :
                  le locataire sait qu'il y habite. */}
              {!locataire && (
                <Pastille ton="neutre">{ETATS_LOT[fiche.lot_etat] ?? "État à vérifier"}</Pastille>
              )}
              {impaye !== null && (impaye > 0 ? (
                <Pastille ton="alerte">Impayé {eur(impaye)}</Pastille>
              ) : soldeAVerifier === 0 && (
                (locataire || (fiche.bail_id && (fiche.bail_etat === "actif" || fiche.bail_etat === "preavis"))) &&
                <Pastille ton="ok">Aucun impayé échu</Pastille>
              ))}
              {soldeAVerifier > 0 && <Pastille ton="neutre">Période de solidarité à vérifier</Pastille>}
              {!locataire &&
                !estProprietaire &&
                (fiche.mandat_id ? (
                  <Pastille ton="neutre">Sous mandat · {Number(fiche.taux_honoraires ?? 0)} %</Pastille>
                ) : (
                  <Pastille ton="neutre">Hors mandat de gestion</Pastille>
                ))}
            </div>
          </>
        )}
      </div>
    </div>
  );
}

/** Pastille de l'en-tête, posée sur le fond clair de la modale. */
function Pastille({ ton, children }: { ton: "ok" | "alerte" | "neutre"; children: ReactNode }) {
  const tons = {
    ok: "bg-[var(--success-soft)] text-[var(--success-soft-foreground)]",
    alerte: "bg-[var(--destructive-soft)] text-[var(--destructive-soft-foreground)]",
    neutre: "bg-[var(--filet-leger)] text-[var(--texte-secondaire)]",
  };
  return (
    <span className={`rounded-full px-2.5 py-0.5 text-xs font-semibold ${tons[ton]}`}>
      {children}
    </span>
  );
}

/* ── Le bandeau d'action ──────────────────────────────────────────────── */

/**
 * Ce qui appelle un geste, EN TÊTE, avec les gestes à côté.
 *
 * C'est le cœur du gabarit : on n'ouvre pas un lot pour le lire, on l'ouvre
 * parce que quelque chose s'y passe. L'impayé, l'échelle de relance là où on
 * en est, et les trois boutons qui la font avancer — encaisser, encaisser une
 * partie, monter d'un cran.
 */
function BandeauAction({
  orgId,
  fiche,
  rafraichir,
  impaye,
  termesImpayes,
}: {
  orgId: string;
  fiche: FicheLot;
  rafraichir: () => void;
  impaye: number | null;
  termesImpayes: number;
}) {
  const locataire = fiche.portee === "locataire";
  const [echelle, setEchelle] = useState<EchelonRelance[] | null>(null);
  // Phase 3, lot 44 (C65) : null tant que le plan n'est pas lu — aucune relance n'est proposée avant de savoir.
  const [plan, setPlan] = useState<EtatPlanDuBail | null>(null);
  const bailId = fiche.bail_id;

  useEffect(() => {
    if (locataire || impaye === null || impaye <= 0) return;
    let vivant = true;
    chargerRelancesDuLot(fiche.lot_id).then((r) => {
      if (vivant && !r.erreur) setEchelle(r.donnees ?? []);
    });
    if (bailId) chargerPlanApurementEnCours(orgId, bailId).then((r) => {
      if (vivant) setPlan(r.erreur ? "illisible" : r.donnees ? "en_cours" : "aucun");
    });
    return () => {
      vivant = false;
    };
  }, [locataire, impaye, fiche.lot_id, orgId, bailId]);

  if (impaye === null || impaye <= 0) {
    // Rien à régler : on le dit une fois, sobrement. Un bandeau vert
    // permanent sur chaque lot apprend à ne plus regarder le bandeau.
    const blocages = fiche.blocages ?? [];
    if (blocages.length === 0 && fiche.incidents_ouverts === 0) return null;
    return (
      <section
        aria-label="Ce qui attend un geste"
        className="-mx-5 border-l-[3px] border-l-warning bg-warning-soft px-5 py-3 text-sm text-warning-soft-foreground"
      >
        <ul className="space-y-1">
          {fiche.incidents_ouverts > 0 && (
            <li>
              {fiche.incidents_ouverts}{" "}
              {locataire
                ? `signalement${fiche.incidents_ouverts > 1 ? "s" : ""} en cours de traitement.`
                : `incident${fiche.incidents_ouverts > 1 ? "s" : ""} encore ouvert${fiche.incidents_ouverts > 1 ? "s" : ""}.`}
            </li>
          )}
          {blocages.map((b) => (
            <li key={b}>{b}</li>
          ))}
        </ul>
      </section>
    );
  }

  return (
    <section
      aria-label="Impayé à traiter"
      className="-mx-5 border-l-[3px] border-l-destructive bg-destructive-soft px-5 py-4"
    >
      <div className="flex flex-wrap items-start gap-x-5 gap-y-3">
        <span className="font-heading text-2xl leading-none font-semibold text-destructive">
          {eur(impaye)}
        </span>
        <div className="min-w-[200px] flex-1 text-[length:var(--pas-mention)] text-muted-foreground">
          <b className="text-foreground">
            {termesImpayes} terme{termesImpayes > 1 ? "s" : ""}{" "}
            {locataire ? "à régler" : termesImpayes > 1 ? "échus" : "échu"}
          </b>
          {locataire
            ? " — le montant qu’il vous reste à régler."
            : " — le propriétaire est informé à chaque étape."}
          {!locataire && echelle && echelle.length > 0 && (
            <EchelleRelance echelons={echelle} />
          )}
        </div>
        {!locataire && fiche.bail_id && (
          <GestesImpaye
            orgId={orgId}
            bailId={fiche.bail_id}
            echelle={echelle}
            plan={plan}
            rafraichir={rafraichir}
          />
        )}
      </div>
    </section>
  );
}

/**
 * L'échelle de relance, entière — franchie, courante, à venir.
 *
 * Le produit en compte TROIS (`relances.niveau`). Le gabarit en dessinait
 * quatre, la dernière étant le commandement de payer : c'est un acte
 * d'huissier, que la plateforme ne délivre pas, et un bouton qui ne peut rien
 * déclencher promet un pouvoir qu'on n'a pas.
 */
function EchelleRelance({ echelons }: { echelons: EchelonRelance[] }) {
  return (
    <div className="mt-2 flex flex-wrap gap-1.5">
      {echelons.map((e) => {
        const franchi = Boolean(e.envoye_le);
        return (
          <span
            key={e.niveau}
            title={
              e.envoye_le
                ? `Envoyée le ${formaterDate(e.envoye_le)}${e.recommande ? ` · recommandé ${e.recommande}` : ""}`
                : "Pas encore envoyée"
            }
            className={`rounded-full border px-2.5 py-0.5 text-xs ${
              franchi
                ? "border-destructive bg-destructive text-[var(--ivoire)]"
                : "border-border bg-background text-muted-foreground"
            }`}
          >
            {e.libelle}
            {e.envoye_le ? ` · ${formaterDate(e.envoye_le)}` : ""}
          </span>
        );
      })}
    </div>
  );
}

/** Le plan d'apurement du bail, vu de la fenêtre : « en_cours » (actif ou en défaut), « aucun », ou « illisible ». */
export type EtatPlanDuBail = "en_cours" | "aucun" | "illisible";

/** Les trois gestes du gabarit : encaisser, encaisser une partie, monter d'un cran. */
export function GestesImpaye({
  orgId,
  bailId,
  echelle,
  plan,
  rafraichir,
}: {
  orgId: string;
  bailId: string;
  echelle: EchelonRelance[] | null;
  /** null : pas encore lu. */
  plan: EtatPlanDuBail | null;
  rafraichir: () => void;
}) {
  const base = useBaseEspace(orgId);
  const [partiel, setPartiel] = useState(false);
  // Le prochain barreau NON franchi : « étape suivante » ne redemande pas une
  // relance déjà envoyée, et disparaît une fois la mise en demeure partie.
  // Phase 3, lot 44 (C65) : seulement quand le bail n'a AUCUN plan d'apurement en cours. Sous plan, les relances sont
  // suspendues jusqu'à sa fin (la base, la préparation des courriers et ajouterRelance le refusent) ; plan illisible ou pas
  // encore lu : rien n'est proposé.
  const prochain = plan === "aucun" ? (echelle ?? []).find((e) => !e.envoye_le) ?? null : null;

  const [etatRelance, actionRelance] = useActionState<EtatLoyers, FormData>(
    async (etat, formData) => {
      const r = await ajouterRelance(orgId, bailId, etat, formData);
      if (r.succes) {
        afficherToast(`${prochain?.libelle ?? "Relance"} enregistrée — trace écrite au dossier.`);
        rafraichir();
      }
      return r;
    },
    {}
  );

  return (
    <div className="flex flex-col gap-2">
      <div className="flex flex-wrap gap-2">
        <button
          type="button"
          onClick={() => setPartiel((p) => !p)}
          aria-expanded={partiel}
          className={buttonVariants({ variant: "outline", size: "sm" })}
        >
          Règlement partiel
        </button>
        {prochain && (
          <form data-saisie-confirmee action={actionRelance}>
            <input type="hidden" name="niveau" value={prochain.niveau} />
            <BoutonEnvoi size="sm" variant="outline" enCoursTexte="Enregistrement…">
              {prochain.rang === 1 ? "Relancer" : prochain.libelle}
            </BoutonEnvoi>
          </form>
        )}
      </div>
      {etatRelance.erreur && (
        <p className="text-xs text-destructive" role="alert">
          {etatRelance.erreur}
        </p>
      )}
      {prochain?.niveau === "mise_en_demeure" && (
        <p className="max-w-xs text-xs text-muted-foreground">
          La mise en demeure part en recommandé, hors de la plateforme : le
          numéro et la date de première présentation se saisissent depuis le bail.
        </p>
      )}
      {plan === "en_cours" && (
        <p className="max-w-xs text-xs text-muted-foreground">
          {RELANCES_SUSPENDUES_SOUS_PLAN}{" "}
          <Link href={`${base}/baux/${bailId}#plan-apurement`} className="lien-discret">
            Suivre le plan d’apurement dans le bail
          </Link>
        </p>
      )}
      {plan === "illisible" && (
        <p className="max-w-xs text-xs text-muted-foreground">
          Impossible de vérifier le plan d’apurement de ce bail : aucune relance n’est proposée ici.
        </p>
      )}
      {partiel && (
        <FormulairePartiel orgId={orgId} bailId={bailId} rafraichir={rafraichir} />
      )}
    </div>
  );
}

/**
 * Un règlement partiel.
 *
 * RM-3.4.2 : une quittance atteste un terme SOLDÉ. Tant qu'il ne l'est pas,
 * l'argent reçu ne produit qu'un reçu — et l'écran le dit avant le clic, parce
 * que c'est la question que le locataire posera.
 */
function FormulairePartiel({
  orgId,
  bailId,
  rafraichir,
}: {
  orgId: string;
  bailId: string;
  rafraichir: () => void;
}) {
  const [etat, action] = useActionState<EtatLoyers, FormData>(
    async (e, formData) => {
      const r = await ajouterEncaissement(orgId, bailId, e, formData);
      if (r.succes) {
        afficherToast(r.succes);
        rafraichir();
      }
      return r;
    },
    {}
  );
  return (
    <form data-saisie-confirmee action={action} className="flex flex-wrap items-end gap-2 border-t border-border pt-2">
      {/* D05 : la clé de CET envoi, rejouée telle quelle tant que le serveur n'a pas confirmé l'enregistrement. */}
      <CleEnvoi etat={etat} />
      <div className="space-y-1">
        <Label htmlFor={`part-${bailId}`} className="text-xs">
          Montant reçu (€)
        </Label>
        <Input
          id={`part-${bailId}`}
          name="montant"
          type="text"
          inputMode="decimal"
          defaultValue={etat.valeurs?.montant}
          className="h-9 w-32"
        />
      </div>
      <BoutonEnvoi size="sm" enCoursTexte="Enregistrement…">
        Enregistrer
      </BoutonEnvoi>
      {/* D04 (2) : un montant très supérieur au dû n'est pas enregistré tant qu'il n'est pas confirmé. */}
      <ConfirmationEncaissement confirmation={etat.confirmation} idChampMontant={`part-${bailId}`} />
      <p className="w-full text-xs text-muted-foreground">
        Tant que le terme n’est pas soldé, le locataire reçoit un <b>reçu</b>, pas une
        quittance.
      </p>
      <p className="w-full text-xs text-muted-foreground">Ce raccourci n’indique pas le mode de règlement. Pour une aide CAF ou MSA, saisissez le versement et son mois dans le bail.</p>
      {etat.erreur && (
        <p className="w-full text-xs text-destructive" role="alert">
          {etat.erreur}
        </p>
      )}
    </form>
  );
}

/* ── Onglet « Résumé » ────────────────────────────────────────────────── */

function OngletResume({
  orgId,
  fiche,
  allerA,
  estProprietaire,
  interlocuteur,
}: {
  orgId: string;
  fiche: FicheLot;
  allerA: (o: Onglet) => void;
  estProprietaire: boolean;
  interlocuteur: InterlocuteurLocataire;
}) {
  // Décision D27 : chez le propriétaire direct, les liens de cet espace vivent sous /espace/<id>.
  const base = useBaseEspace(orgId);
  const locataire = fiche.portee === "locataire";
  const multiple = (fiche.contrats?.length ?? 0) > 1;
  const loyer = totalLoyerAffiche(fiche.loyer_hc, fiche.charges);
  const impaye = Number(fiche.impaye_echu);

  return (
    <div className="space-y-5">
      {fiche.erreur_resume && <p role="alert" className="text-sm text-destructive">{fiche.erreur_resume}</p>}
      <div className="columns-1 gap-3 sm:columns-2">
        {!locataire && <Carte titre="Informations du bien">
          <Ligne libelle="Adresse" valeur={`${fiche.adresse}, ${fiche.code_postal} ${fiche.ville}`} />
          <Ligne libelle="Surface" valeur={fiche.surface_m2 !== null ? formaterSurface(fiche.surface_m2) : "Non renseignée"} />
          <Ligne libelle="Étage" valeur={fiche.etage || "Non renseigné"} />
          <Ligne libelle="Nombre de pièces" valeur={fiche.pieces ?? "Non renseigné"} />
          <Ligne libelle="DPE" valeur={fiche.erreur_resume ? "Lecture indisponible" : fiche.details_resume?.dpe ? `Classe ${fiche.details_resume.dpe.classe_dpe ?? "non renseignée"}` : "Non renseigné"} />
          {fiche.details_resume?.dpe && <>
            <Ligne libelle="Réalisé le" valeur={formaterDate(fiche.details_resume.dpe.date_realisation)} />
            <Ligne libelle="Validité" valeur={fiche.details_resume.dpe.date_expiration ? `${fiche.details_resume.dpe.date_expiration < fiche.details_resume.aujourdHui ? "Expiré le" : "Jusqu’au"} ${formaterDate(fiche.details_resume.dpe.date_expiration)}` : "Date non renseignée"} />
          </>}
        </Carte>}
        <Carte titre="Locataires">
          {!locataire && fiche.details_resume ? <PersonnesDuResume personnes={fiche.details_resume.locataires} fiche={fiche} orgId={orgId} vide="Aucun locataire rattaché." /> : multiple ? fiche.contrats?.map(c => (
            <Personne key={c.id} nom={c.locataire ?? "Locataire non désigné"} lignes={[c.chambre]} />
          )) : fiche.bail_id ? (
            <>
              <Personne nom={fiche.locataire ?? "Locataire non désigné"} lignes={[fiche.locataire_email, fiche.locataire_telephone]} />
              {!locataire && <div className="mt-3 flex flex-wrap gap-2">
                {fiche.locataire_email && <a href={`mailto:${fiche.locataire_email}`} className={buttonVariants({ variant: "outline", size: "sm" })}>Écrire</a>}
                {fiche.locataire_telephone && <a href={`tel:${fiche.locataire_telephone}`} className={buttonVariants({ variant: "outline", size: "sm" })}>Appeler</a>}
                <button type="button" onClick={() => allerA("documents")} className={buttonVariants({ variant: "outline", size: "sm" })}>Documents</button>
              </div>}
            </>
          ) : <p className="text-sm text-muted-foreground">Aucun locataire rattaché.</p>}
        </Carte>

        {!locataire && <Carte titre="Garants">
          {fiche.details_resume ? <PersonnesDuResume personnes={fiche.details_resume.garants} fiche={fiche} orgId={orgId} vide="Aucun garant rattaché." /> : <p className="text-sm text-muted-foreground">Informations indisponibles.</p>}
        </Carte>}

        {locataire ? (
          <Carte titre="Mon logement" badge={`mon ${interlocuteur}`} ton="neutre">
            <Ligne libelle="Immeuble" valeur={fiche.bien_nom} />
            <Ligne libelle="Adresse" valeur={`${fiche.adresse}, ${fiche.code_postal} ${fiche.ville}`} />
            <p className="mt-3 text-sm text-muted-foreground">
              Une question, une panne ? Votre {interlocuteur} répond depuis{" "}
              <Link href={`/locataire/${orgId}/contact`} className="lien-discret">
                Mon {interlocuteur}
              </Link>
              .
            </p>
          </Carte>
        ) : estProprietaire ? (
          // Propriétaire en direct : pas de mandat, pas d'honoraires — la
          // carte dit seulement à qui appartient le lot.
          <Carte titre="Propriétaires">
            <Personne nom={fiche.mandant ?? fiche.proprietaires ?? "Propriétaire non renseigné"} lignes={[fiche.mandant_email]} or />
            {fiche.mandant && fiche.proprietaires !== fiche.mandant && <Ligne libelle="Détention" valeur={fiche.proprietaires} />}
          </Carte>
        ) : (
          <Carte
            titre="Propriétaire"
            badge={fiche.mandat_id ? "sous mandat" : "hors mandat"}
            ton={fiche.mandat_id ? "ok" : "attente"}
          >
            <Personne nom={fiche.mandant ?? fiche.proprietaires ?? "Propriétaire non renseigné"} lignes={[fiche.mandant_email]} or />
            {fiche.mandant && fiche.proprietaires !== fiche.mandant && <Ligne libelle="Détention" valeur={fiche.proprietaires} />}
            {fiche.mandat_id ? (
              <>
                <Ligne libelle="Honoraires" valeur={fiche.taux_honoraires !== null ? `${Number(fiche.taux_honoraires)} %` : null} />
                {/* Reprise du lot 43 : « le 1er du mois », comme l'échéance et le mandat imprimé (plus « le 1 du mois »). */}
                <Ligne libelle="Rapport" valeur={fiche.jour_rapport ? `le ${jourDuMois(fiche.jour_rapport)} du mois` : null} />
                <div className="mt-3">
                  <button type="button" onClick={() => allerA("compta")} className={buttonVariants({ size: "sm" })}>
                    Envoyer le rapport
                  </button>
                </div>
              </>
            ) : (
              <>
                <p className="mt-1 text-[length:var(--pas-mention)] text-muted-foreground">
                  Aucun mandat de gestion sur ce lot :{" "}
                  <b className="text-foreground">ni honoraires, ni rapport de gestion</b> pour
                  votre agence. Le suivi reste visible, les mouvements ne passent pas par un
                  compte mandant.
                </p>
                {fiche.proprietaire_id && (
                  <div className="mt-3">
                    <Link
                      href={`${base}/personnes/${fiche.proprietaire_id}#mandats`}
                      className={buttonVariants({ size: "sm" })}
                    >
                      Proposer un mandat
                    </Link>
                  </div>
                )}
              </>
            )}
          </Carte>
        )}
        <Carte titre={locataire ? "Mon bail" : multiple ? "Contrats de location" : "Contrat de location"}
          badge={!multiple && fiche.bail_etat ? ETATS_BAIL[fiche.bail_etat] : undefined}>
          {multiple ? <div className="space-y-3">{fiche.contrats?.map(c => (
            <div key={c.id} className="border-b border-[var(--filet)] pb-3 last:border-0">
              <Link className="lien-discret font-medium" href={`${base}/baux/${c.id}`}>{c.chambre} →</Link>
              <p className="text-sm">{ETATS_BAIL[c.etat] ?? "État à vérifier"}</p>
              <Ligne libelle="Début" valeur={fiche.details_resume?.baux.find(b => b.id === c.id)?.date_debut ? formaterDate(fiche.details_resume.baux.find(b => b.id === c.id)!.date_debut!) : "Non renseigné"} />
              <Ligne libelle="Loyer hors charges" valeur={c.loyer_hc !== null ? eur(c.loyer_hc) : "Non renseigné"} />
              <Ligne libelle="Charges" valeur={c.charges !== null ? eur(c.charges) : "Non renseignées"} />
              <Ligne libelle="Loyer + charges" valeur={totalLoyerAffiche(c.loyer_hc, c.charges) === null ? "À compléter" : eur(totalLoyerAffiche(c.loyer_hc, c.charges)!)} />
              <Ligne libelle="Fin" valeur={c.date_fin ? formaterDate(c.date_fin) : "Non renseignée"} />
              {!locataire && Number(c.impaye_echu) > 0 && <p className="text-sm text-destructive">{eur(Number(c.impaye_echu))} restant dû</p>}
            </div>
          ))}</div> : fiche.bail_id ? <>
            <p className="mb-3 text-sm font-medium">{TYPES_BAIL[fiche.bail_type ?? ""] ?? fiche.bail_type}</p>
            <Ligne libelle="Début" valeur={fiche.date_debut ? formaterDate(fiche.date_debut) : "Non renseignée"} />
            <Ligne libelle="Fin" valeur={fiche.date_fin ? formaterDate(fiche.date_fin) : "Non renseignée"} />
            <Ligne libelle="Loyer hors charges" valeur={fiche.loyer_hc !== null ? eur(fiche.loyer_hc) : "Non renseigné"} />
            <Ligne libelle="Charges" valeur={fiche.charges !== null ? eur(fiche.charges) : "Non renseignées"} />
            <Ligne libelle="Total mensuel" valeur={loyer === null ? "À compléter" : eur(loyer)} />
            <Ligne libelle="Dépôt de garantie" valeur={fiche.depot_garantie !== null ? eur(fiche.depot_garantie) : null} />
            <Ligne libelle="Échéance" valeur={fiche.jour_echeance ? `Le ${jourDuMois(fiche.jour_echeance)} du mois` : null} />
            {!locataire && impaye > 0 && <p className="mt-2 text-sm text-destructive">{eur(impaye)} restant dû</p>}
            <Link href={locataire ? `/locataire/${orgId}/logement#bail` : `${base}/baux/${fiche.bail_id}`} className="lien-discret mt-3 inline-flex min-h-11 items-center">Ouvrir le bail →</Link>
          </> : <>
            <p className="text-sm text-muted-foreground">Aucun contrat en cours ni en préparation.</p>
            {fiche.portee === "gerant" && fiche.lot_etat !== "archive" && (
              <Link
                href={`${base}/parc/${fiche.bien_id}/lots/${fiche.lot_id}#baux`}
                className="lien-discret mt-3 inline-flex min-h-11 items-center"
              >
                Préparer le bail →
              </Link>
            )}
          </>}
        </Carte>
      </div>

      <ActionsRapides orgId={orgId} fiche={fiche} allerA={allerA} />
    </div>
  );
}

function PersonnesDuResume({ personnes, fiche, orgId, vide }: { personnes: PersonneResume[]; fiche: FicheLot; orgId: string; vide: string }) {
  // Décision D27 : chez le propriétaire direct, les liens de cet espace vivent sous /espace/<id>.
  const base = useBaseEspace(orgId);
  if (!personnes.length) return <p className="text-sm text-muted-foreground">{vide}</p>;
  return <div className="space-y-3">{personnes.map((lien) => {
    const p = lien.personne;
    const age = ageAu(p?.date_naissance ?? null, fiche.details_resume!.aujourdHui);
    const contrat = fiche.contrats?.find(c => c.id === lien.bail_id);
    const garanti = fiche.details_resume?.locataires.find(l => l.bail_id === lien.bail_id && l.person_id === lien.garant_de)?.personne;
    return <div key={`${lien.bail_id}:${lien.person_id}`} className="border-b border-border pb-3 last:border-0 last:pb-0">
      {!p ? <p className="text-sm text-muted-foreground">Identité non accessible.</p> : <>
        <Ligne libelle="Nom" valeur={p.nom} />
        <Ligne libelle="Prénoms" valeur={p.prenom || "Non renseignés"} />
        <Ligne libelle="Date de naissance" valeur={p.date_naissance ? formaterDate(p.date_naissance) : "Non renseignée"} />
        <Ligne libelle="Âge" valeur={age !== null ? `${age} ans` : "Non renseigné"} />
        <Ligne libelle="Sexe" valeur={p.sexe ?? "Non renseigné"} />
        <Ligne libelle="Téléphone" valeur={p.telephone ? <a className="lien-discret break-all" href={`tel:${p.telephone}`}>{p.telephone}</a> : "Non renseigné"} />
        <Link href={`${base}/personnes/${p.id}`} className="lien-discret mt-2 inline-flex min-h-11 items-center text-sm">Voir la personne →</Link>
      </>}
      {lien.depart && <Ligne libelle="Départ" valeur={formaterDate(lien.depart)} />}
      {lien.garant_de && <Ligne libelle="Garant de" valeur={garanti ? `${garanti.prenom ?? ""} ${garanti.nom}`.trim() : "Locataire non renseigné"} />}
      {(fiche.contrats?.length ?? 0) > 1 && <Link href={`${base}/baux/${lien.bail_id}`} className="lien-discret text-sm">{contrat?.chambre ?? "Voir le contrat"} →</Link>}
    </div>;
  })}</div>;
}

function ActionsRapides({
  orgId,
  fiche,
  allerA,
}: {
  orgId: string;
  fiche: FicheLot;
  allerA: (o: Onglet) => void;
}) {
  // Décision D27 : chez le propriétaire direct, les liens de cet espace vivent sous /espace/<id>.
  const base = useBaseEspace(orgId);
  const locataire = fiche.portee === "locataire";
  return (
    <div>
      <p className="eyebrow mb-2">Actions rapides</p>
      <div className="flex flex-wrap gap-2">
        {locataire ? (
          <>
            <Link href={`/locataire/${orgId}/incident`} className={buttonVariants({ variant: "outline", size: "sm" })}>
              Signaler un problème
            </Link>
            <Link href={`/locataire/${orgId}/loyers`} className={buttonVariants({ variant: "outline", size: "sm" })}>
              Mes quittances
            </Link>
            <Link href={`/locataire/${orgId}/documents`} className={buttonVariants({ variant: "outline", size: "sm" })}>
              Déposer mon assurance
            </Link>
          </>
        ) : (
          <>
            {/* Reprise du lot 38 : l'avis d'échéance se prépare pour UN terme (appel de loyer), la lettre de révision pour UNE
                révision enregistrée. Ces deux boutons leur passaient l'identifiant du bail et échouaient toujours (« Appel de loyer
                introuvable. », « Révision introuvable. ») : ils mènent désormais à la rubrique des loyers du bail, où chaque terme
                restant à régler et chaque révision ont leur bouton.
                Phase 3, lot 44 : « Préparer un avis ou une révision » promettait deux documents que la rubrique n'offre pas toujours
                (avis : seulement pour un terme non soldé ; révision : seulement si le bail prévoit la révision IRL), ce que la
                fenêtre ne sait pas. Le lien dit où il mène. */}
            {fiche.bail_id && (
              <>
                <Link
                  href={`${base}/baux/${fiche.bail_id}#loyers`}
                  className={buttonVariants({ variant: "outline", size: "sm" })}
                >
                  Loyers du bail
                </Link>
                <Link
                  href={`${base}/baux/${fiche.bail_id}#edl`}
                  className={buttonVariants({ variant: "outline", size: "sm" })}
                >
                  Préparer un état des lieux
                </Link>
              </>
            )}
            <Link
              href={`${base}/incidents/nouveau?lot=${fiche.lot_id}`}
              className={buttonVariants({ variant: "outline", size: "sm" })}
            >
              Signaler un incident
            </Link>
            <button type="button" onClick={() => allerA("historique")} className={buttonVariants({ variant: "outline", size: "sm" })}>
              Voir l’historique
            </button>
          </>
        )}
      </div>
    </div>
  );
}

/* ── Briques communes ─────────────────────────────────────────────────── */

function Carte({
  titre,
  badge,
  ton = "neutre",
  children,
}: {
  titre: string;
  badge?: string;
  ton?: TonStatut;
  children: ReactNode;
}) {
  return (
    <div data-ton={titre.includes("location") ? "vert" : titre === "Locataires" || titre === "Garants" ? "violet" : titre === "Propriétaires" ? "or" : "bleu"} className="lot-resume-carte mb-3 min-w-0 break-inside-avoid rounded-xl border border-[var(--filet)] bg-[var(--carte)] p-3">
      <div className="mb-2 flex items-center justify-between gap-3">
        <h4 className="text-[length:var(--pas-corps)] font-semibold text-[var(--encre)]">{titre}</h4>
        {badge && <BadgeStatut ton={ton}>{badge}</BadgeStatut>}
      </div>
      {children}
    </div>
  );
}

function Personne({
  nom,
  lignes,
  or = false,
}: {
  nom: string;
  lignes: (string | null)[];
  or?: boolean;
}) {
  const initiales = nom
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((m) => m[0]?.toUpperCase() ?? "")
    .join("");
  return (
    <div className="flex items-center gap-2">
      <span
        aria-hidden
        className={`flex size-10 shrink-0 items-center justify-center rounded-full text-[length:var(--pas-mention)] font-semibold text-[var(--sur-encre)] ${
          or ? "bg-[var(--or-texte)]" : "bg-[var(--encre)]"
        }`}
      >
        {initiales || "?"}
      </span>
      <span className="min-w-0">
        <b className="block break-words font-semibold">{nom}</b>
        {lignes.filter(Boolean).map((l) => (
          <span key={l} className="block text-[length:var(--pas-mention)] break-words text-muted-foreground">
            {l}
          </span>
        ))}
      </span>
    </div>
  );
}

/** Une ligne de fiche — absente quand elle n'a rien à dire (charte des fiches). */
function Ligne({ libelle, valeur }: { libelle: string; valeur: ReactNode }) {
  if (valeur === null || valeur === undefined || valeur === "") return null;
  return (
    <div className="flex items-start justify-between gap-3 border-b border-border/50 py-1 text-[length:var(--pas-mention)] last:border-0">
      <span className="shrink-0 text-muted-foreground">{libelle}</span>
      <span className="min-w-0 text-right break-words">{valeur}</span>
    </div>
  );
}

/** Le squelette d'un onglet qui va chercher son contenu. */
function EnAttente({ quoi }: { quoi: string }) {
  return (
    <p className="flex items-center gap-2 text-sm text-muted-foreground">
      <Spinner /> {quoi}
    </p>
  );
}

/* ── Onglet « Documents » ─────────────────────────────────────────────── */

function OngletDocuments({ orgId, fiche, fermer, depotDansEntete = false, estProprietaire = false, lectureSeule = false, documentsDejaAffiches = [], autresDocuments = false, apercuIntegre = false, limite }: { orgId: string; fiche: Pick<FicheLot, "lot_id" | "portee">; fermer: () => void; estProprietaire?: boolean; lectureSeule?: boolean; documentsDejaAffiches?: string[]; autresDocuments?: boolean; apercuIntegre?: boolean; limite?: number; depotDansEntete?: boolean }) {
  // Décision D27 : chez le propriétaire direct, les liens de cet espace vivent sous /espace/<id>.
  const base = useBaseEspace(orgId);
  const locataire = fiche.portee === "locataire";
  const [tentative, reessayer] = useState(0);
  const [docs, setDocs] = useState<DocumentDuLot[] | null>(null);
  const [erreur, setErreur] = useState<string | null>(null);
  const [apercu, setApercu] = useState<Pick<DocumentDuLot, "document_id" | "titre"> | null>(null);

  useEffect(() => {
    let vivant = true;
    const echec = () => { if (vivant) setErreur("Impossible de lire les documents du logement."); };
    chargerDocumentsDuLot(fiche.lot_id).then((r) => {
      if (!vivant) return;
      if (r.erreur) setErreur(r.erreur);
      else setDocs(regrouperDocumentsLot(r.donnees ?? []));
    }).catch(echec);
    return () => {
      vivant = false;
    };
  }, [fiche.lot_id, tentative]);

  // Filtre de présentation uniquement : les identifiants transmis par la page
  // peuvent évoluer sans relancer la lecture des documents du lot.
  const identifiantsAffiches = new Set(documentsDejaAffiches);
  const documentsFiltres = docs?.filter(document => !identifiantsAffiches.has(document.document_id)) ?? null;
  const documentsVisibles = limite && documentsFiltres ? [...documentsFiltres].sort((a, b) => b.depose_le.localeCompare(a.depose_le)).slice(0, limite) : documentsFiltres;

  return (
    <div className="space-y-3">
      {erreur && (
        <p className="err mb-0" role="alert">
          {erreur} <button type="button" onClick={() => { setErreur(null); reessayer(n => n + 1); }}>Réessayer</button>
        </p>
      )}
      {!docs && !erreur && <EnAttente quoi="Lecture des documents…" />}
      {documentsVisibles && documentsVisibles.length === 0 && !limite && (
        <p className="text-sm text-muted-foreground">
          {autresDocuments ? "Aucun autre document pour ce lot." : locataire
            ? "Aucun document partagé avec vous pour l’instant."
            : estProprietaire ? "Aucun document rattaché." : "Aucun document sur ce lot, son bail ou son mandat."}
        </p>
      )}
      {documentsVisibles && documentsVisibles.length > 0 && (
        <ul className="divide-y divide-border">
          {documentsVisibles.map((d) => {
            const expire = d.expire_le ? new Date(d.expire_le) < new Date() : false;
            return (
              <li key={d.document_id} className="flex flex-wrap items-center gap-x-3 gap-y-1 py-2.5">
                <span className="min-w-0 flex-1">
                  {apercuIntegre ? <button
                    type="button"
                    aria-haspopup="dialog"
                    onClick={() => setApercu({ document_id: d.document_id, titre: d.titre })}
                    className="block min-h-11 w-full truncate text-left text-[length:var(--pas-appui)] font-semibold lien-discret"
                  >
                    {d.titre}
                  </button> : <Link
                    href={locataire ? `/locataire/${orgId}/documents` : `${base}/documents?sel=${d.document_id}`}
                    onNavigate={fermer}
                    className="block truncate text-[length:var(--pas-appui)] font-semibold lien-discret"
                  >
                    {d.titre}
                  </Link>}
                  <span className="block truncate text-xs text-muted-foreground">
                    {TYPES_DOCUMENT[d.type] ?? "Document"} · {d.rattachement} · déposé le{" "}
                    {formaterDate(d.depose_le)}
                  </span>
                </span>
                {d.expire_le && (
                  <BadgeStatut ton={expire ? "retard" : "attente"}>
                    {expire ? "expiré" : "expire"} le {formaterDate(d.expire_le)}
                  </BadgeStatut>
                )}
              </li>
            );
          })}
        </ul>
      )}
      {!lectureSeule && !depotDansEntete && <Link
        href={locataire ? `/locataire/${orgId}/documents` : `${base}/documents?sel=depot&lot=${encodeURIComponent(fiche.lot_id)}`}
        onNavigate={fermer}
        className={buttonVariants({ variant: "outline", size: "sm" })}
      >
        {locataire ? "Déposer mon attestation d’assurance" : "Déposer un document"}
      </Link>}
      {!estProprietaire && <p className="text-xs text-muted-foreground">
        Le type d’une pièce pilote ses droits d’accès, ses relances et sa durée de
        conservation.
      </p>}
      {apercuIntegre && apercu && <Modale titre={apercu.titre} tresLarge fermer={() => setApercu(null)}>
        <LecteurDocument fichier={`${base}/documents/${apercu.document_id}/fichier`} titre={apercu.titre} mime={null} presentation="fiche" />
      </Modale>}
    </div>
  );
}

/* ── Onglet « Comptabilité » (gérant) ─────────────────────────────────── */

function OngletComptabilite({
  orgId,
  fiche,
  rafraichir,
  estProprietaire,
  lectureSeule = false,
  saisieDepense = true,
}: {
  orgId: string;
  fiche: Pick<FicheLot, "lot_id" | "bail_id">;
  rafraichir: () => void;
  estProprietaire: boolean;
  lectureSeule?: boolean;
  saisieDepense?: boolean;
}) {
  const bailId = fiche.bail_id;
  const [donnees, setDonnees] = useState<ComptabiliteDuLot | null>(null);
  const [erreur, setErreur] = useState<string | null>(null);
  const [tour, setTour] = useState(0);

  useEffect(() => {
    let vivant = true;
    chargerComptabiliteDuLot(fiche.lot_id, bailId).then((r) => {
      if (!vivant) return;
      if (r.erreur) setErreur(r.erreur);
      else setDonnees(r.donnees ?? null);
    });
    return () => {
      vivant = false;
    };
  }, [fiche.lot_id, bailId, tour]);

  const relire = () => {
    setTour((t) => t + 1);
    rafraichir();
  };
  return (
    <div className="space-y-5">
      {erreur && (
        <p className="err mb-0" role="alert">
          {erreur}
        </p>
      )}
      {!donnees && !erreur && <EnAttente quoi="Lecture de la comptabilité…" />}

      {donnees && (
        <ContenuComptabiliteLot
          orgId={orgId}
          lotId={fiche.lot_id}
          bailId={bailId}
          donnees={donnees}
          estProprietaire={estProprietaire}
          lectureSeule={lectureSeule}
          saisieDepense={saisieDepense}
          relire={relire}
        />
      )}
    </div>
  );
}

/**
 * Le contenu du volet Comptabilité, une fois lu : les termes du bail, le journal du lot, la saisie, le rapport.
 * Séparé du chargement pour se rendre tel quel (tests côté serveur).
 */
export function ContenuComptabiliteLot({
  orgId,
  lotId,
  bailId,
  donnees,
  estProprietaire,
  lectureSeule = false,
  saisieDepense = true,
  relire,
}: {
  orgId: string;
  lotId: string;
  bailId: string | null;
  donnees: ComptabiliteDuLot;
  estProprietaire: boolean;
  lectureSeule?: boolean;
  saisieDepense?: boolean;
  relire: () => void;
}) {
  const dus = donnees.termes.filter(
    (t) => Number(t.montant_du) > Number(t.montant_couvert)
  );
  return (
    <>
      {bailId && (
        <div>
          <p className="eyebrow mb-1">Termes de loyer</p>
          {donnees.termesIllisibles ? (
            // PA-ERREUR-08 : une lecture en échec ne conclut pas au solde. Le montant d'impayé de l'en-tête vient
            // d'une autre lecture ; ici, on dit seulement qu'on ne sait pas.
            <div className="err mb-0" role="alert">
              <p>
                Les termes de loyer n’ont pas pu être lus : impossible de dire ce qui reste dû sur ce bail. Ce n’est
                pas un bail soldé, c’est la lecture qui a échoué.
              </p>
              <button type="button" className="mt-1 inline-flex min-h-11 items-center font-semibold underline underline-offset-4" onClick={relire}>
                Réessayer
              </button>
            </div>
          ) : dus.length === 0 ? (
            <p className="text-sm text-success-soft-foreground">
              Tous les termes appelés sont soldés.
            </p>
          ) : (
            <ul className="divide-y divide-border">
              {dus.map((t) => (
                <LigneTerme key={t.appel_id} orgId={orgId} bailId={bailId} terme={t} detteAnterieure={donnees.termes.filter(x => x.periode < t.periode).reduce((total, x) => total + Number(x.montant_du) - Number(x.montant_couvert), 0)} relire={relire} />
              ))}
            </ul>
          )}
        </div>
      )}

      <div>
        {saisieDepense && <p className="eyebrow mb-1">Journal du lot</p>}
        {donnees.ecritures.length === 0 ? (
          <p className="text-sm text-muted-foreground">
            Aucune écriture sur ce lot pour l’instant.
          </p>
        ) : (
          <ul className="divide-y divide-border">
            {(estProprietaire ? donnees.ecritures : donnees.ecritures.slice(0, 12)).map((e) => (
              <li key={e.ecriture_id} className="flex flex-wrap items-baseline gap-x-3 py-2 text-sm">
                <span className="shrink-0 text-xs text-muted-foreground">
                  {formaterDate(e.date_piece)}
                </span>
                <span className="min-w-0 flex-1 truncate">
                  {e.libelle || e.categorie}
                  {e.contre_passee && (
                    <span className="ml-2 text-xs text-muted-foreground">annulée</span>
                  )}
                </span>
                <span
                  className={`montant shrink-0 tabular-nums ${
                    e.contre_passee
                      ? "text-muted-foreground line-through"
                      : Number(e.montant_signe) < 0
                        ? "text-destructive"
                        : ""
                  }`}
                >
                  {eur(e.montant_signe)}
                </span>
              </li>
            ))}
          </ul>
        )}
        {!estProprietaire && donnees.ecritures.length > 12 && (
          <p className="mt-1 text-xs text-muted-foreground">
            Les {donnees.ecritures.length - 12} écritures plus anciennes sont dans la
            fiche complète du lot.
          </p>
        )}
      </div>

      {!lectureSeule && saisieDepense && <FormulaireDepense orgId={orgId} lotId={lotId} relire={relire} estProprietaire={estProprietaire} />}
      {/* Le rapport de gestion va au mandant : un propriétaire en direct
          n'a personne à qui l'adresser. */}
      {!estProprietaire && <BlocRapport lotId={lotId} rapport={donnees.rapport} illisible={donnees.rapportIllisible} relire={relire} />}
    </>
  );
}

/**
 * Un terme encore dû, et le geste qui compte : l'encaisser.
 *
 * Le bouton verse le RESTE de ce terme, mais la base l'impute au plus ancien
 * impayé du bail (RM-3.3.2). Le compte rendu vient de l'action, pas d'une
 * promesse de l'écran.
 */
function LigneTerme({
  orgId,
  bailId,
  terme,
  detteAnterieure,
  relire,
}: {
  orgId: string;
  bailId: string;
  terme: TermeDuLot;
  detteAnterieure: number;
  relire: () => void;
}) {
  const commande = useRef<string | null>(null);
  const [etat, action] = useActionState<EtatLoyers, FormData>(async () => {
    commande.current ??= crypto.randomUUID();
    const r = await encaisserReste(orgId, bailId, terme.appel_id, {
      commande: commande.current,
      reste: Number(terme.montant_du) - Number(terme.montant_couvert),
      detteAnterieure,
    });
    if (r.commandeTerminee) { commande.current = null; relire(); }
    if (r.succes) {
      afficherToast(r.succes);
      relire();
    }
    return r;
  }, {});
  const reste = Number(terme.montant_du) - Number(terme.montant_couvert);
  return (
    <li className="flex flex-wrap items-center gap-x-3 gap-y-1 py-2 text-sm">
      <span className="min-w-0 flex-1">
        {moisEnFrancais(String(terme.periode).slice(0, 7))}
        <span className="mono-discret ml-2 normal-case">
          {STATUTS_APPEL_LOYER[terme.statut] ?? "État du paiement à vérifier"}
        </span>
      </span>
      <span className="montant shrink-0 tabular-nums">{eur(reste)}</span>
      <form data-saisie-confirmee action={action} className="shrink-0">
        <BoutonEnvoi size="sm" enCoursTexte="Encaissement…">
          Encaisser
        </BoutonEnvoi>
      </form>
      <p className="w-full text-xs text-muted-foreground">Virement uniquement. Pour une aide CAF ou MSA, saisissez le versement et son mois dans le bail.</p>
      {etat.erreur && (
        <p className="w-full text-xs text-destructive" role="alert">
          {etat.erreur}
        </p>
      )}
    </li>
  );
}

/** Saisir une dépense sur ce lot — ce que la page « Loyers & charges » portait.
 * Mêmes champs utiles que l'écriture de la comptabilité : la date de la pièce fixe
 * l'exercice fiscal, et la part de TEOM se sépare d'une taxe foncière (audit #264, FL-03). */
function FormulaireDepense({
  orgId,
  lotId,
  relire,
  estProprietaire = false,
}: {
  orgId: string;
  lotId: string;
  relire: () => void;
  estProprietaire?: boolean;
}) {
  const [categorie, setCategorie] = useState("");
  const [etat, action] = useActionState<EtatCompta, FormData>(async (e, formData) => {
    const r = await ajouterEcriture(orgId, e, formData);
    if (r.succes) {
      afficherToast(r.succes);
      setCategorie("");
      relire();
    }
    return r;
  }, {});
  return (
    <form data-saisie-confirmee action={action} className="flex flex-wrap items-end gap-2 border-t border-border pt-4">
      {/* D05 : la clé de CET envoi, rejouée telle quelle tant que le serveur n'a pas confirmé l'enregistrement. */}
      <CleEnvoi etat={etat} />
      <input type="hidden" name="lot_id" value={lotId} />
      <input type="hidden" name="sens" value="depense" />
      <p className="w-full text-sm font-medium">Ajouter une dépense sur ce lot</p>
      <div className="w-full space-y-1 sm:w-auto">
        <Label htmlFor={`dep-cat-${lotId}`} className="text-xs">
          Catégorie
        </Label>
        <Input
          id={`dep-cat-${lotId}`}
          name="categorie"
          placeholder="travaux, taxe foncière…"
          defaultValue={etat.valeurs?.categorie}
          onChange={(e) => setCategorie(e.target.value)}
          className="h-9 w-full sm:w-40"
        />
      </div>
      <div className="w-full space-y-1 sm:w-auto">
        <Label htmlFor={`dep-montant-${lotId}`} className="text-xs">
          Montant (€)
        </Label>
        <Input
          id={`dep-montant-${lotId}`}
          name="montant"
          type="text"
          inputMode="decimal"
          defaultValue={etat.valeurs?.montant}
          className="h-9 w-full sm:w-28"
        />
      </div>
      <div className="w-full space-y-1 sm:w-auto">
        <Label htmlFor={`dep-piece-${lotId}`} className="text-xs">
          Date de la pièce
        </Label>
        <InputDateJour id={`dep-piece-${lotId}`} name="date_piece" valeurSoumise={etat.valeurs?.date_piece} className="h-9 w-full sm:w-auto" />
      </div>
      {estProprietaire && estTaxeFonciere(categorie) && <div className="w-full space-y-1">
        <Label htmlFor={`dep-teom-${lotId}`} className="text-xs">
          Taxe foncière : dont enlèvement des ordures ménagères (€)
        </Label>
        <Input
          id={`dep-teom-${lotId}`}
          name="teom"
          type="text"
          inputMode="decimal"
          defaultValue={etat.valeurs?.teom ?? "0"}
          aria-describedby={`dep-teom-aide-${lotId}`}
          className="h-9 w-full sm:max-w-48"
        />
        <p id={`dep-teom-aide-${lotId}`} className="text-xs text-muted-foreground">
          Saisissez le total de l’avis dans « Montant », puis la part de TEOM ici : les deux parts seront enregistrées séparément.
        </p>
      </div>}
      <div className="w-full space-y-1 sm:w-auto">
        <Label htmlFor={`dep-libelle-${lotId}`} className="text-xs">
          Libellé (facultatif)
        </Label>
        <Input
          id={`dep-libelle-${lotId}`}
          name="libelle"
          defaultValue={etat.valeurs?.libelle}
          className="h-9 w-full sm:w-40"
        />
      </div>
      <BoutonEnvoi size="sm" variant="outline" enCoursTexte="Enregistrement…">
        Enregistrer
      </BoutonEnvoi>
      {etat.erreur && (
        <p className="w-full text-sm text-destructive" role="alert">
          {etat.erreur}
        </p>
      )}
    </form>
  );
}

/**
 * Envoyer le rapport de gestion au propriétaire, par mail.
 *
 * LE RAPPORT PORTE SUR LE MANDAT. Il couvre tous les lots que le mandant a
 * confiés, pas seulement celui-ci : l'écran le dit AVANT le clic, sinon l'agent
 * croit envoyer le compte d'un lot.
 */
function BlocRapport({ lotId, rapport, illisible = false, relire }: {
  lotId: string;
  rapport: RapportDuLot | null;
  /** La lecture du rapport a échoué : ni « pas de mandat », ni geste d'envoi (PA-ERREUR-08). */
  illisible?: boolean;
  relire?: () => void;
}) {
  const { etat, soumettre, enCours } = useActionFormulaire<EtatEnvoiRapport>(
    async (e, formData) => {
      const r = await envoyerRapportDuLot(lotId, e, formData);
      if (r.succes) afficherToast(r.succes);
      return r;
    }
  );
  if (illisible) {
    return (
      <div className="border-t border-border pt-4">
        <div className="err mb-0" role="alert">
          <p>
            Le rapport de gestion n’a pas pu être lu : impossible de vérifier pour l’instant le mandat de ce lot et le
            rapport du mois. Aucun envoi n’est proposé tant que la lecture n’a pas abouti.
          </p>
          {relire && (
            <button type="button" className="mt-1 inline-flex min-h-11 items-center font-semibold underline underline-offset-4" onClick={relire}>
              Réessayer
            </button>
          )}
        </div>
      </div>
    );
  }
  if (!rapport) {
    return (
      <p className="border-t border-border pt-4 text-sm text-muted-foreground">
        Aucun mandat de gestion en cours : il n’y a pas de propriétaire à qui adresser un
        rapport.
      </p>
    );
  }
  const mois = moisEnFrancais(String(rapport.mois).slice(0, 7));
  return (
    <form data-saisie-confirmee onSubmit={soumettre} aria-busy={enCours} className="space-y-2 border-t border-border pt-4">
      <p className="eyebrow">Rapport de gestion · {mois}</p>
      <p className="text-sm text-muted-foreground">
        Adressé à {rapport.mandant}
        {rapport.mandant_email ? ` (${rapport.mandant_email})` : " — sans adresse e-mail"}.
        {rapport.lots_du_mandat > 1
          ? ` Il couvre les ${rapport.lots_du_mandat} lots de son mandat, pas seulement celui-ci.`
          : ""}
        {rapport.net !== null ? ` Net à reverser : ${eur(rapport.net)}.` : ""}
      </p>
      {rapport.envoye_le ? (
        <p className="text-sm text-success-soft-foreground">
          Validé le {formaterDate(rapport.envoye_le)}. La réception de l’e-mail n’est pas confirmée ici.
        </p>
      ) : (
        <>
          <div className="space-y-1">
            <Label htmlFor={`rap-com-${lotId}`} className="text-xs">
              Mot d’accompagnement (facultatif)
            </Label>
            <Input id={`rap-com-${lotId}`} name="commentaire" className="h-9 w-full" />
          </div>
        </>
      )}
      <p className="text-xs text-muted-foreground">Le compte rendu complet est joint en PDF. Le propriétaire n’a pas besoin de compte {MARQUE.nom}.</p>
      <BoutonEnvoi size="sm" enCours={enCours} enCoursTexte="Envoi…">
        {rapport.envoye_le ? "Renvoyer le compte rendu" : "Envoyer le compte rendu en PDF"}
      </BoutonEnvoi>
      {etat.erreur && (
        <p className="text-sm text-destructive" role="alert">
          {etat.erreur}
        </p>
      )}
      {etat.succes && (
        <p className="text-sm text-success-soft-foreground" role="status">
          {etat.succes}
        </p>
      )}
    </form>
  );
}

/* ── Onglet « Mes loyers » (locataire) ────────────────────────────────── */

function OngletMesLoyers({ orgId, termes, erreur, soldeAVerifier }: { orgId: string; termes: TermeLocataire[] | null; erreur?: string; soldeAVerifier: number }) {
  const dus = (termes ?? []).filter(termeLocataireARegler);
  const derniers = (termes ?? []).slice(-8).reverse();

  return (
    <div className="space-y-3">
      {erreur && (
        <p className="err mb-0" role="alert">
          {erreur}
        </p>
      )}
      {!termes && !erreur && <EnAttente quoi="Lecture de vos loyers…" />}
      {termes && termes.length === 0 && (
        <p className="text-sm text-muted-foreground">Aucun terme appelé pour l’instant.</p>
      )}
      {termes && termes.length > 0 && (
        <>
          {dus.length === 0 ? (
            <p className="text-sm text-muted-foreground">Aucun reste dû dans les échéances à régler.</p>
          ) : (
            <p className="text-sm text-warning-soft-foreground">
              {eur(soldeDesTermesLocataire(dus))}{" "}
              restent dus sur {dus.length} terme{dus.length > 1 ? "s" : ""}.
            </p>
          )}
          {soldeAVerifier > 0 && <p className="text-sm">{eur(soldeAVerifier)} à vérifier pour les périodes à cheval sur la fin de solidarité.</p>}
          <ul className="divide-y divide-border">
            {derniers.map((t, rang) => {
              const reste = Number(t.montant_du) - Number(t.montant_couvert);
              return (
                <li key={`${t.periode}-${rang}`} className="flex flex-wrap items-center gap-x-3 py-2 text-sm">
                  <span className="min-w-0 flex-1">
                    {moisEnFrancais(String(t.periode).slice(0, 7))}
                  </span>
                  <BadgeStatut className="max-w-full !whitespace-normal" ton={reste <= 0 ? "ok" : t.statut === "impaye" ? "retard" : "attente"}>
                    {STATUTS_APPEL_LOYER[t.statut] ?? "État du paiement à vérifier"}
                  </BadgeStatut>
                  <span className="montant shrink-0 tabular-nums">
                    {reste > 0 ? eur(reste) : eur(t.montant_du)}
                  </span>
                  <LienDecompteDepartLocataire orgId={orgId} documentId={t.decompte_document_id} />
                </li>
              );
            })}
          </ul>
        </>
      )}
      <Link href={`/locataire/${orgId}/loyers`} className={buttonVariants({ variant: "outline", size: "sm" })}>
        Voir tous mes paiements et mes quittances
      </Link>
    </div>
  );
}

/* ── Onglet « Historique » ────────────────────────────────────────────── */

// La couleur de la pastille de la frise dit la nature de l'événement : c'est
// elle qui porte l'information, pas une étiquette « INCIDENT » répétée à
// chaque rang — le titre le dit déjà (constat au navigateur, 12/09).
const COULEURS_NATURE: Record<string, string> = {
  encaissement: "bg-[var(--success)]",
  quittance: "bg-[var(--success)]",
  relance: "bg-[var(--destructive)]",
  incident: "bg-[var(--warning)]",
  appel: "bg-[var(--or)]",
  bail: "bg-[var(--encre)]",
  edl: "bg-[var(--bleu)]",
};

/** Les mots français d'un code métier, pris là où ils vivent déjà. */
function libelleCode(code: string | null): string | null {
  if (!code) return null;
  return CATEGORIES_INCIDENT.find((c) => c.slug === code)?.court ?? "Autre";
}

/**
 * L'historique, ASSEMBLÉ depuis les faits.
 *
 * Il n'existe pas de journal d'événements dans le produit (`audit_log` ne
 * consigne que les consultations d'organisation). En créer un aujourd'hui ne
 * dirait rien du passé : il démarrerait vide sur un lot géré depuis deux ans.
 * La base recompose donc la chronologie à partir de ce qui est déjà enregistré
 * — bail, termes, encaissements, quittances, relances, états des lieux,
 * incidents — et l'historique est complet dès la première ouverture.
 */
function OngletHistorique({ lotId }: { lotId: string }) {
  const [evenements, setEvenements] = useState<EvenementDuLot[] | null>(null);
  const [erreur, setErreur] = useState<string | null>(null);

  useEffect(() => {
    let vivant = true;
    chargerHistoriqueDuLot(lotId).then((r) => {
      if (!vivant) return;
      if (r.erreur) setErreur(r.erreur);
      else setEvenements(r.donnees ?? []);
    });
    return () => {
      vivant = false;
    };
  }, [lotId]);

  return (
    <div className="space-y-3">
      {erreur && (
        <p className="err mb-0" role="alert">
          {erreur}
        </p>
      )}
      {!evenements && !erreur && <EnAttente quoi="Reconstitution de l’historique…" />}
      {evenements && evenements.length === 0 && (
        <p className="text-sm text-muted-foreground">
          Rien ne s’est encore passé sur ce lot.
        </p>
      )}
      {evenements && evenements.length > 0 && (
        <ol className="border-l border-border pl-4">
          {evenements.map((brut, i) => ({ ...brut, ...habillerEvenement(brut), cle: `${brut.survenu_le}-${brut.titre}-${i}` })).map((e) => (
            <li key={e.cle} className="relative py-2.5">
              <span
                aria-hidden
                className={`absolute top-4 -left-[21px] size-2 rounded-full ${COULEURS_NATURE[e.nature] ?? "bg-[var(--or)]"}`}
              />
              <div className="flex flex-wrap items-baseline gap-x-3">
                <span className="mono-discret shrink-0 normal-case">
                  {formaterDate(e.survenu_le)}
                </span>
                <span className="min-w-0 flex-1 text-sm font-medium">
                  {e.titre}
                  {libelleCode(e.code) && (
                    <span className="font-normal text-muted-foreground">
                      {" "}
                      — {libelleCode(e.code)}
                    </span>
                  )}
                </span>
                {e.montant !== null && (
                  <span className="montant shrink-0 text-sm tabular-nums">
                    {eur(e.montant)}
                  </span>
                )}
              </div>
              {e.detail && (
                <p className="mt-0.5 text-[length:var(--pas-mention)] text-muted-foreground">{e.detail}</p>
              )}
            </li>
          ))}
        </ol>
      )}
      {evenements && evenements.length > 0 && <p className="text-xs text-muted-foreground">Les 40 événements les plus récents.</p>}
    </div>
  );
}
