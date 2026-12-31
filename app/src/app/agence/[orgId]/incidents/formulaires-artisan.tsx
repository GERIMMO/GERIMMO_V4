"use client";

import { useEffect, useId, useRef, useState, type ReactNode } from "react";
import { useActionStateProtegee as useActionState } from "@/lib/use-action-state-protegee";
import {
  annulerMission,
  consignerRendezVousManque,
  deciderAvenant,
  demanderRevisionDevis,
  evaluerArtisan,
  fixerRendezVous,
  ouvrirConsultation,
  refuserDevis,
  retenirDevis,
  reviserImputation,
  solliciterArtisan,
  type EtatIncidentAction,
} from "@/app/actions/incidents";
import { CleEnvoi } from "@/components/cle-envoi";
import { MessageReseau, InteretReseau, VoieDeSortieReseau } from "@/components/disponibilite-reseau";
import { CarnetNonSollicitable } from "@/components/carnet-non-sollicitable";
import type { ArtisanCarnetBien } from "@/lib/invitations-artisan";
import { voieDeSortieAffichee, type DisponibiliteReseau } from "@/lib/reseau";
import { categorieIncident, IMPUTATIONS_INCIDENT, MOTIF_DECISION_DEVIS, titreIncident } from "@/lib/incidents";
import {
  decennaleRequise,
  METIERS_ARTISAN,
  NATURES_TRAVAUX,
} from "../artisans/referentiel";
import { BoutonEnvoi } from "@/components/ui/bouton-envoi";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Modale } from "@/components/ui/modale";
import { afficherToast } from "@/components/ui/toast";
import { eur } from "@/lib/ged";

// Les gestes d'affectation, côté agence. Chaque champ porte un libellé
// VISIBLE : le placeholder disparaît à la première frappe, ce n'est pas un nom
// accessible (e2e/a11y.spec.ts le vérifie).

const classeSelect =
  "h-9 w-full min-w-0 rounded-md border border-input bg-transparent px-2 text-sm";
const classeTextarea =
  "w-full rounded-md border border-input bg-transparent px-2.5 py-2 text-sm";

function Retour({ etat }: { etat: EtatIncidentAction }) {
  return (
    <>
      {etat.erreur && <p className="text-sm text-destructive">{etat.erreur}</p>}
      {etat.succes && <p className="text-sm text-success-soft-foreground">{etat.succes}</p>}
    </>
  );
}

export function FormulaireDecisionAvenant({ orgId, avenantId }: { orgId: string; avenantId: string }) {
  const [etatAccepte, accepter] = useActionState<EtatIncidentAction, FormData>(deciderAvenant.bind(null, orgId, avenantId, true), {});
  const [etatRefuse, refuser] = useActionState<EtatIncidentAction, FormData>(deciderAvenant.bind(null, orgId, avenantId, false), {});
  return (
    <div className="space-y-2">
      <form data-saisie-confirmee action={accepter} className="space-y-2">
        <Input name="motif_decision" aria-label="Précision sur la décision" placeholder="Précision facultative" />
        <BoutonEnvoi enCoursTexte="Acceptation…">Accepter l’avenant</BoutonEnvoi>
        <Retour etat={etatAccepte} />
      </form>
      <form data-saisie-confirmee action={refuser} className="space-y-2">
        <Input name="motif_decision" aria-label="Raison du refus" required minLength={10} maxLength={4000} placeholder="Expliquez le refus à l’artisan" />
        <BoutonEnvoi variant="outline" enCoursTexte="Refus…">Refuser et conserver le montant autorisé</BoutonEnvoi>
        <Retour etat={etatRefuse} />
      </form>
    </div>
  );
}

// La catégorie déclarée suggère un métier lorsqu'il est explicite. Le gestionnaire garde le choix du métier et de la nature.
export function FormulaireConsultation({
  orgId,
  incidentId,
  categorie,
  bienId,
  disponibilites,
  communeSeuleManquante = false,
  estProprietaire = false,
  carnetBien = null,
}: {
  orgId: string;
  incidentId: string;
  categorie: string;
  bienId: string | null;
  disponibilites: DisponibiliteReseau[] | null;
  /** L'adresse du bien est complète, seule sa commune reste à confirmer (voir `seuleLaCommuneManque`). */
  communeSeuleManquante?: boolean;
  /** Un propriétaire sans réseau ne peut pas ajouter d'artisan : l'écran lui montre la voie de sortie (D17). */
  estProprietaire?: boolean;
  /** Propriétaire seulement : son carnet vu pour ce bien (`carnet_artisans_bien`), pour dire qui ne peut pas être sollicité. */
  carnetBien?: ArtisanCarnetBien[] | null;
}) {
  const actionLiee = ouvrirConsultation.bind(null, orgId, incidentId);
  const [etat, action] = useActionState<EtatIncidentAction, FormData>(actionLiee, {});
  const ConteneurOptions = estProprietaire ? "details" : "div";
  const idMetier = useId();
  const idNature = useId();
  const idValidite = useId();
  const idUnique = useId();
  const categorieDeclaree = categorieIncident(categorie);
  const [metier, choisirMetier] = useState(categorieDeclaree?.metierSuggere ?? "");
  const [nature, choisirNature] = useState("");
  const d = disponibilites?.find(x => x.metier === metier && x.nature === nature);
  const autorisee = Boolean(d && (d.etat === "ouverte" || d.nb_contacts > 0));

  return (
    <div className="space-y-3"><form data-saisie-confirmee action={action} className="space-y-3">
      <div className="grid gap-3 sm:grid-cols-2">
        <div className="space-y-1.5">
          <Label htmlFor={idMetier}>{estProprietaire ? "Quel artisan ? *" : "Métier recherché *"}</Label>
          <select
            id={idMetier}
            name="metier"
            required
            value={metier}
            onChange={e => choisirMetier(e.target.value)}
            className={classeSelect}
          >
            <option value="" disabled>
              Choisir
            </option>
            {Object.entries(METIERS_ARTISAN).map(([valeur, libelle]) => (
              <option key={valeur} value={valeur}>
                {libelle}
              </option>
            ))}
          </select>
          {!estProprietaire && <p className="text-sm text-muted-foreground">
            Signalé comme « {categorieDeclaree?.libelle ?? titreIncident(categorie)} ».{" "}
            {categorieDeclaree?.metierSuggere ? "Vous pouvez modifier le métier proposé." : "Choisissez le métier qui doit intervenir."}
          </p>}
        </div>
        <div className="space-y-1.5">
          <Label htmlFor={idNature}>{estProprietaire ? "Pour quels travaux ? *" : "Nature des travaux *"}</Label>
          <select
            id={idNature}
            name="nature"
            required
            value={nature}
            onChange={e => choisirNature(e.target.value)}
            className={classeSelect}
          >
            <option value="" disabled>
              Choisir
            </option>
            {Object.entries(NATURES_TRAVAUX).map(([valeur, libelle]) => (
              <option key={valeur} value={valeur}>
                {estProprietaire && valeur === "clos_et_couvert" ? "Toiture, façade ou étanchéité" : estProprietaire && valeur === "reseaux_encastres" ? "Canalisations ou câbles encastrés" : libelle}
                {!estProprietaire && (decennaleRequise(valeur) ? " — décennale exigée" : " — sans décennale")}
              </option>
            ))}
          </select>
          {!estProprietaire && <p className="text-sm text-muted-foreground">
            C’est la nature, pas le métier, qui décide si l’attestation
            décennale est exigée. Le filtre ne se désactive pas.
          </p>}
        </div>
      </div>

      <ConteneurOptions className={estProprietaire ? "incident-options-recherche" : undefined} open={estProprietaire && etat.erreur ? true : undefined}>
      {estProprietaire && <summary>Options du devis</summary>}
      <div className="space-y-1.5">
        <Label htmlFor={idValidite}>Validité demandée aux devis (jours)</Label>
        <Input
          id={idValidite}
          name="validite"
          type="number"
          min={1}
          max={365}
          defaultValue={etat.valeurs?.validite ?? "30"}
          className="max-w-[10rem]"
        />
      </div>

      {/* Tranché le 2026-07-25 : le devis unique EST autorisé, mais il porte un
          drapeau VISIBLE disant qu'il n'y a pas eu de mise en concurrence —
          l'interrupteur caché du code V1 devient un signal affiché. */}
      <label htmlFor={idUnique} className="flex items-start gap-2.5 py-2 text-sm">
        <input
          id={idUnique}
          type="checkbox"
          name="devis_unique"
          defaultChecked={etat.valeurs?.devis_unique === "on"}
          className="mt-0.5 size-4 shrink-0 accent-[var(--encre)]"
        />
        <span>
          {estProprietaire ? "Demander un seul devis" : <>J’assume un devis unique</>}
          <span className="block text-xs text-muted-foreground">
            Un seul artisan sollicité, donc pas de mise en concurrence. Le dossier
            conservera cette décision.
          </span>
        </span>
      </label>

      {estProprietaire && <p className="text-xs text-muted-foreground">Les assurances des artisans sont vérifiées selon la nature des travaux choisie.</p>}
      </ConteneurOptions>
      {disponibilites === null && <p role="alert" className="text-sm text-destructive">La disponibilité des artisans ne peut pas être vérifiée. Rechargez la page avant d’ouvrir une demande.</p>}
      {d && bienId && <MessageReseau orgId={orgId} bienId={bienId} disponibilite={d} communeSeuleManquante={communeSeuleManquante} artisanPropose={d.nb_contacts > 0} />}
      {d && voieDeSortieAffichee(d, estProprietaire) && <VoieDeSortieReseau orgId={orgId} interetEnregistre={d.interet_enregistre} />}
      {d && d.etat !== "ouverte" && d.nb_contacts > 0 && <p className="text-sm">Vous pouvez continuer avec {d.nb_contacts} artisan{d.nb_contacts > 1 ? "s" : ""} de votre carnet personnel correspondant à ces travaux.</p>}
      {/* Seconde relecture du 15/10 : pour ce bien et ces travaux, qui, dans le carnet du propriétaire, ne peut pas être
          sollicité, et pourquoi (zone, décennale, validation) — plutôt qu'un artisan validé qui disparaît sans mot. */}
      {estProprietaire && carnetBien && metier && nature && <CarnetNonSollicitable artisans={carnetBien} metier={metier} decennaleExigee={decennaleRequise(nature)} />}
      <Retour etat={etat} />
      <BoutonEnvoi disabled={!autorisee} enCoursTexte="Ouverture…">{d && d.etat !== "ouverte" && d.nb_contacts > 0 ? "Ouvrir avec mon carnet" : estProprietaire ? "Chercher un artisan" : "Ouvrir la mise en concurrence"}</BoutonEnvoi>
    </form>
    {d && bienId && <InteretReseau key={`${bienId}-${metier}-${nature}`} orgId={orgId} bienId={bienId} disponibilite={d} />}
    </div>
  );
}

export function BoutonSolliciter({
  orgId,
  consultationId,
  artisanId,
  raisonSociale,
}: {
  orgId: string;
  consultationId: string;
  artisanId: string;
  raisonSociale: string;
}) {
  const actionLiee = solliciterArtisan.bind(null, orgId, consultationId, artisanId);
  const [etat, action] = useActionState<EtatIncidentAction, FormData>(actionLiee, {});

  return (
    <form data-saisie-confirmee action={action} className="space-y-1.5">
      <BoutonEnvoi variant="outline" size="sm" enCoursTexte="Envoi…">
        {/* Le nom de l'artisan COMPLÈTE le libellé visible, il ne le remplace
            pas : dans une liste de cinq artisans, « Demander un devis » seul ne
            dit pas lequel — mais un nom accessible qui ne contient pas le texte
            affiché casse la commande vocale (WCAG 2.5.3). */}
        Demander un devis
        <span className="sr-only"> à {raisonSociale}</span>
      </BoutonEnvoi>
      <Retour etat={etat} />
    </form>
  );
}

/** Qui paie, dit à celui qui retient le devis : le propriétaire lit « vous », l'agence lit « le propriétaire ». */
export function payeurDuDevis(imputation: string | null | undefined, estProprietaire: boolean): string | null {
  if (!imputation) return null;
  if (imputation === "proprietaire") return estProprietaire ? "Vous (charge propriétaire)" : "Le propriétaire (charge propriétaire)";
  return IMPUTATIONS_INCIDENT[imputation] ?? null;
}

/**
 * Retenir un devis engage la dépense et confie la mission (audit des écrans du 05/12/2026, P-42 ; accord du dirigeant
 * le 05/12 : « Oui, commence pendant que je transmets à Codex »). Un seul clic engageait 203,50 € sans rien rappeler,
 * alors que refuser demande deux temps. Le bouton ouvre maintenant une fenêtre qui redit l'artisan, le montant et qui
 * paie ; la sélection ne part qu'au clic sur « Confirmer ». Le succès s'annonce dans un message qui survit au
 * rafraîchissement : la carte du devis, elle, disparaît de la liste des devis à décider.
 */
export function BoutonRetenirDevis({
  orgId,
  devisId,
  raisonSociale,
  montantTtcCents = null,
  imputation = null,
  estProprietaire = false,
}: {
  orgId: string;
  devisId: string;
  raisonSociale: string;
  montantTtcCents?: number | null;
  imputation?: string | null;
  estProprietaire?: boolean;
}) {
  const [etat, action, enCours] = useActionState<EtatIncidentAction, FormData>(async (avant, formData) => {
    const retour = await retenirDevis(orgId, devisId, avant, formData);
    if (retour.succes) afficherToast(retour.avertissement ? `${retour.succes} ${retour.avertissement}` : retour.succes);
    return retour;
  }, {});
  const [confirme, setConfirme] = useState(false);
  const envoyer = useRef<HTMLButtonElement>(null);
  const montant = montantTtcCents != null ? eur(montantTtcCents / 100) : null;
  const payeur = payeurDuDevis(imputation, estProprietaire);

  return (
    <form data-saisie-confirmee action={action} className="space-y-1.5">
      <Button type="button" disabled={enCours} onClick={() => setConfirme(true)}>
        {enCours ? "Sélection…" : "Retenir ce devis"}
        <span className="sr-only"> — celui de {raisonSociale}</span>
      </Button>
      <button type="submit" ref={envoyer} hidden tabIndex={-1} aria-hidden="true" />
      <Retour etat={etat} />
      {confirme && (
        <Modale
          titre={`Retenir le devis de ${raisonSociale} ?`}
          surtitre="Engagement de dépense"
          fermer={() => setConfirme(false)}
          pied={
            <div className="flex flex-wrap justify-end gap-2">
              <Button type="button" variant="outline" onClick={() => setConfirme(false)}>
                Annuler
              </Button>
              <Button
                type="button"
                data-confirmer-devis
                onClick={() => {
                  setConfirme(false);
                  envoyer.current?.click();
                }}
              >
                Confirmer
              </Button>
            </div>
          }
        >
          <dl className="space-y-2 text-sm">
            {montant && (
              <div className="ligne-info">
                <dt>Montant</dt>
                <dd className="font-semibold">{montant} TTC</dd>
              </div>
            )}
            {payeur && (
              <div className="ligne-info">
                <dt>Qui paie</dt>
                <dd>{payeur}</dd>
              </div>
            )}
          </dl>
          <p className="mt-3 text-sm">
            La mission est confiée à {raisonSociale}, prévenu par e-mail. Les autres devis de cet incident seront écartés.
            {" "}Votre accord est daté et conservé dans l’historique de l’incident.
          </p>
        </Modale>
      )}
    </form>
  );
}

/**
 * Refuser un devis reçu (décision D18 du 14/10, livraison 1 ; fiches ART-13, PRO2-12).
 *
 * Deux temps, comme la fiche le demande : le bouton « Refuser » ouvre le formulaire ; le refus ne part qu'au clic
 * sur « Confirmer le refus », après un motif de dix caractères au moins. Le formulaire DIT que le motif est transmis
 * à l'artisan (réponse A.15-4, même précaution que PRO2-14) : rien d'interne n'a sa place ici. La clé d'envoi
 * (`CleEnvoi`) rend le renvoi sûr après une réponse perdue : la base reconnaît le même envoi et ne refait rien.
 */
export function BoutonRefuserDevis({
  orgId,
  devisId,
  raisonSociale,
}: {
  orgId: string;
  devisId: string;
  raisonSociale: string;
}) {
  return (
    <DecisionMotivee
      action={refuserDevis.bind(null, orgId, devisId)}
      marque="data-devis-refuse"
      ouvrir={<>Refuser<span className="sr-only"> le devis de {raisonSociale}</span></>}
      titre={`Refuser le devis de ${raisonSociale}`}
      libelle={<>Motif du refus (transmis à l’artisan) *</>}
      exemple="Le montant dépasse le budget prévu pour cette réparation."
      aide={
        <>
          Dix caractères au moins. L’artisan lira ce motif tel quel ; sa demande sera close et la place
          libérée pour solliciter un autre artisan. Ce refus est définitif.
        </>
      }
      confirmer={<>Confirmer le refus<span className="sr-only"> du devis de {raisonSociale}</span></>}
      enCours="Refus…"
    />
  );
}

/**
 * Demander une révision d'un devis reçu (décision D18 du 14/10, livraison 2). Deux temps comme le refus : le bouton
 * ouvre le formulaire, la demande ne part qu'au clic de confirmation. Le champ « Ce que vous demandez » est transmis
 * à l'artisan ; l'échéance (sept jours, jour de Paris) est fixée par la base et annoncée ici.
 */
export function BoutonDemanderRevision({
  orgId,
  devisId,
  raisonSociale,
  version,
  echeance,
}: {
  orgId: string;
  devisId: string;
  raisonSociale: string;
  /** La version du devis affiché : la demande produira la version suivante. */
  version: number;
  /** Le dernier jour de réponse de l'artisan si la demande part aujourd'hui (jour de Paris), en « jj/mm/aaaa ». */
  echeance: string;
}) {
  return (
    <DecisionMotivee
      action={demanderRevisionDevis.bind(null, orgId, devisId)}
      marque="data-devis-revision"
      ouvrir={<>Demander une révision<span className="sr-only"> du devis de {raisonSociale}</span></>}
      titre={`Demander une révision du devis de ${raisonSociale}`}
      libelle={<>Ce que vous demandez (transmis à l’artisan) *</>}
      exemple="Merci de détailler la main-d'œuvre et de revoir le prix du joint."
      aide={
        <>
          Dix caractères au moins. L’artisan a jusqu’au {echeance} (sept jours) pour envoyer la version{" "}
          {version + 1} de son devis en disant ce qui change, ou renoncer. Cette version {version} ne pourra plus
          être retenue ; elle reste consultable. Sans réponse à l’échéance, la demande sera close et vous serez
          alerté.
        </>
      }
      confirmer={<>Confirmer la demande de révision<span className="sr-only"> du devis de {raisonSociale}</span></>}
      enCours="Envoi…"
    />
  );
}

/**
 * Le gabarit commun aux deux décisions motivées sur un devis (refus, demande de révision). Relecture du 15/10
 * (accessibilité) : à l'ouverture, le focus va dans la zone de texte ; « Annuler » le rend au bouton qui avait ouvert le
 * formulaire ; l'aide et l'erreur sont reliées à la zone de texte (`aria-describedby`), marquée invalide en cas d'erreur ;
 * l'erreur est annoncée (`role="alert"`) ; après l'envoi réussi, le message remplace le formulaire, il est annoncé
 * (`role="status"`) et reçoit le focus, qui ne retombe donc pas sur la page. Le bouton d'ouverture disparaît une fois le
 * formulaire ouvert : il ne porte pas d'`aria-expanded`, qui ne décrirait jamais qu'un seul état.
 */
function DecisionMotivee({
  action: actionLiee,
  marque,
  ouvrir: libelleOuvrir,
  titre,
  libelle,
  exemple,
  aide,
  confirmer,
  enCours,
}: {
  action: (etat: EtatIncidentAction, donnees: FormData) => Promise<EtatIncidentAction>;
  marque: "data-devis-refuse" | "data-devis-revision";
  ouvrir: ReactNode;
  titre: string;
  libelle: ReactNode;
  exemple: string;
  aide: ReactNode;
  confirmer: ReactNode;
  enCours: string;
}) {
  const [etat, action] = useActionState<EtatIncidentAction, FormData>(actionLiee, {});
  const [ouvert, ouvrir] = useState(false);
  const idMotif = useId();
  const idAide = useId();
  const idErreur = useId();
  const bouton = useRef<HTMLButtonElement>(null);
  const zone = useRef<HTMLTextAreaElement>(null);
  const message = useRef<HTMLDivElement>(null);
  const rendreAuBouton = useRef(false);
  const reussi = Boolean(etat.succes);

  useEffect(() => {
    if (reussi) message.current?.focus();
    else if (ouvert) zone.current?.focus();
    else if (rendreAuBouton.current) {
      rendreAuBouton.current = false;
      bouton.current?.focus();
    }
  }, [ouvert, reussi]);

  if (reussi) {
    return (
      <div ref={message} tabIndex={-1} role="status" className="space-y-1.5 outline-none" {...{ [marque]: "" }}>
        <p className="text-sm text-success-soft-foreground">{etat.succes}</p>
        {etat.avertissement && <p className="text-sm text-muted-foreground">{etat.avertissement}</p>}
      </div>
    );
  }
  if (!ouvert) {
    return (
      <Button ref={bouton} type="button" variant="outline" size="sm" onClick={() => ouvrir(true)}>
        {libelleOuvrir}
      </Button>
    );
  }
  return (
    <form data-saisie-confirmee action={action} className="space-y-2 rounded-lg border border-border p-3" aria-label={titre}>
      <CleEnvoi etat={etat} />
      <div className="space-y-1.5">
        <Label htmlFor={idMotif}>{libelle}</Label>
        <textarea
          ref={zone}
          id={idMotif}
          name="motif"
          required
          minLength={MOTIF_DECISION_DEVIS.min}
          maxLength={MOTIF_DECISION_DEVIS.max}
          rows={3}
          defaultValue={etat.valeurs?.motif}
          placeholder={exemple}
          aria-describedby={etat.erreur ? `${idAide} ${idErreur}` : idAide}
          aria-invalid={etat.erreur ? true : undefined}
          className={classeTextarea}
        />
        <p id={idAide} className="text-xs text-muted-foreground">
          {aide}
        </p>
      </div>
      {etat.erreur && (
        <p id={idErreur} role="alert" className="text-sm text-destructive">
          {etat.erreur}
        </p>
      )}
      <div className="flex flex-wrap gap-2">
        <BoutonEnvoi variant="outline" size="sm" enCoursTexte={enCours}>
          {confirmer}
        </BoutonEnvoi>
        <Button
          type="button"
          variant="ghost"
          size="sm"
          onClick={() => {
            rendreAuBouton.current = true;
            ouvrir(false);
          }}
        >
          Annuler
        </Button>
      </div>
    </form>
  );
}

// P2-04 (RM-10.5.3) : le rendez-vous confirmé n'a pas eu lieu. On dit QUI était absent ; la date tombe et un nouveau
// rendez-vous est à convenir. Proposé seulement une fois l'heure du rendez-vous passée (la base le revérifie).
export function FormulaireRendezVousManque({
  orgId,
  interventionId,
}: {
  orgId: string;
  interventionId: string;
}) {
  const actionLiee = consignerRendezVousManque.bind(null, orgId, interventionId);
  const [etat, action] = useActionState<EtatIncidentAction, FormData>(actionLiee, {});
  const idNote = useId();
  return (
    <form data-saisie-confirmee action={action} className="space-y-3" data-rdv-manque-gestionnaire>
      <fieldset className="space-y-2">
        <legend className="text-sm font-medium">Qui était absent ? *</legend>
        <label className="flex min-h-11 items-center gap-3 text-sm">
          <input type="radio" name="absent" value="locataire" required defaultChecked={etat.valeurs?.absent === "locataire"} />
          Le locataire
        </label>
        <label className="flex min-h-11 items-center gap-3 text-sm">
          <input type="radio" name="absent" value="artisan" required defaultChecked={etat.valeurs?.absent === "artisan"} />
          L’artisan
        </label>
      </fieldset>
      <div className="space-y-1.5">
        <Label htmlFor={idNote}>Précision (facultative)</Label>
        <Input id={idNote} name="note" maxLength={500} defaultValue={etat.valeurs?.note} placeholder="Ex. : personne à l’adresse à 9 h 30." />
      </div>
      <Retour etat={etat} />
      <BoutonEnvoi variant="outline" enCoursTexte="Enregistrement…">
        Consigner le rendez-vous manqué
      </BoutonEnvoi>
      <div>
        <p className="text-sm">Déclarez l’absence pour convenir d’un nouveau rendez-vous.</p>
        <details className="text-sm">
          <summary className="min-h-11 cursor-pointer py-3 font-semibold">En savoir plus</summary>
          <p className="text-sm text-muted-foreground">
          Le rendez-vous tombe : un nouveau est à convenir. L’absence reste au dossier. La personne dite absente le lit
          dans son espace ; votre précision n’est lue que par vous. Un artisan dit absent le voit compté dans ses
          rendez-vous manqués, un repère visible de lui seul, qui n’entre pas dans sa note.
        </p>
        </details>
      </div>
    </form>
  );
}

// RM-10.4.1 : l'arbitrage du gérant. Le rendez-vous a été réglé au téléphone ;
// il ne reste qu'à l'inscrire. Les heures sont lues à l'heure de Paris côté
// serveur (voir instantParis) — le serveur, lui, tourne en UTC.
export function FormulaireRendezVous({
  orgId,
  interventionId,
}: {
  orgId: string;
  interventionId: string;
}) {
  const actionLiee = fixerRendezVous.bind(null, orgId, interventionId);
  const [etat, action] = useActionState<EtatIncidentAction, FormData>(actionLiee, {});
  const idDebut = useId();
  const idFin = useId();
  const idMotif = useId();

  return (
    <form data-saisie-confirmee action={action} className="space-y-3">
      <div className="grid gap-3 sm:grid-cols-2">
        <div className="space-y-1.5">
          <Label htmlFor={idDebut}>Début du rendez-vous *</Label>
          <Input
            id={idDebut}
            name="debut"
            type="datetime-local"
            required
            defaultValue={etat.valeurs?.debut}
          />
        </div>
        <div className="space-y-1.5">
          <Label htmlFor={idFin}>Fin *</Label>
          <Input
            id={idFin}
            name="fin"
            type="datetime-local"
            required
            defaultValue={etat.valeurs?.fin}
          />
        </div>
      </div>
      <div className="space-y-1.5">
        <Label htmlFor={idMotif}>Ce qui a été convenu</Label>
        <Input
          id={idMotif}
          name="motif"
          defaultValue={etat.valeurs?.motif}
          placeholder="Accord téléphonique du 12/09 avec Mme Dupont et l’artisan."
        />
      </div>
      <details className="space-y-3 rounded-lg border p-3">
        <summary className="min-h-11 cursor-pointer text-sm font-medium">
          Maintenir un rendez-vous malgré un chevauchement
        </summary>
        <p className="text-sm text-muted-foreground">
          Les rendez-vous confirmés de l’artisan sont vérifiés à l’enregistrement,
          y compris ses chantiers privés. Vérifiez avec lui qu’il peut honorer les
          deux rendez-vous, par exemple avec deux équipes. La justification reste au dossier.
        </p>
        <label className="flex min-h-11 items-center gap-3 text-sm">
          <input type="checkbox" name="maintenir_conflit" defaultChecked={etat.valeurs?.maintenir_conflit === "on"} />
          Je confirme le maintien après vérification avec l’artisan
        </label>
        <label className="block space-y-1.5 text-sm">
          <span>Justification du maintien (10 à 1000 caractères)</span>
          <textarea name="conflit_motif" maxLength={1000} rows={3}
            defaultValue={etat.valeurs?.conflit_motif}
            className="w-full rounded-md border bg-background p-3 text-base" />
        </label>
      </details>
      <Retour etat={etat} />
      <BoutonEnvoi variant="outline" enCoursTexte="Enregistrement…">
        Inscrire le rendez-vous
      </BoutonEnvoi>
      <p className="text-sm text-muted-foreground">
        Heure de Paris. Les créneaux encore en attente deviennent caducs ; ceux
        déjà refusés restent au dossier — un refus persistant est opposable.
      </p>
    </form>
  );
}

// RM-7.5.3 : l'artisan SIGNALE une cause différente, l'agent RÉVISE. Le
// formulaire propose l'imputation suggérée par l'artisan mais ne la coche pas :
// il signale, il ne requalifie pas.
export function FormulaireRevisionImputation({
  orgId,
  incidentId,
}: {
  orgId: string;
  incidentId: string;
}) {
  const actionLiee = reviserImputation.bind(null, orgId, incidentId);
  const [etat, action] = useActionState<EtatIncidentAction, FormData>(actionLiee, {});
  const idJustification = useId();

  return (
    <form data-saisie-confirmee action={action} className="space-y-3">
      <fieldset className="space-y-1.5">
        <legend className="libelle-champ">Qui prend en charge, après diagnostic *</legend>
        {Object.entries(IMPUTATIONS_INCIDENT).map(([valeur, libelle]) => (
          <label key={valeur} className="flex items-center gap-2.5 py-2 text-sm">
            <input
              type="radio"
              name="imputation"
              value={valeur}
              required
              defaultChecked={etat.valeurs?.imputation === valeur}
              className="size-4 shrink-0 accent-[var(--encre)]"
            />
            {libelle}
          </label>
        ))}
      </fieldset>
      <div className="space-y-1.5">
        <Label htmlFor={idJustification}>Justification *</Label>
        <textarea
          id={idJustification}
          name="justification"
          required
          rows={2}
          defaultValue={etat.valeurs?.justification}
          placeholder="Ce que le diagnostic de l’artisan a établi, et ce que vous en concluez."
          className={classeTextarea}
        />
      </div>
      <Retour etat={etat} />
      <BoutonEnvoi enCoursTexte="Révision…">Réviser l’imputation</BoutonEnvoi>
      <p className="text-sm text-muted-foreground">
        À faire avant la facturation : c’est cette décision qui dira qui paie.
        Le locataire en est informé, et peut la contester sans que cela suspende
        quoi que ce soit.
      </p>
    </form>
  );
}

export function FormulaireAnnulationMission({
  orgId,
  interventionId,
}: {
  orgId: string;
  interventionId: string;
}) {
  const actionLiee = annulerMission.bind(null, orgId, interventionId);
  const [etat, action] = useActionState<EtatIncidentAction, FormData>(actionLiee, {});
  const idMotif = useId();

  return (
    <form data-saisie-confirmee action={action} className="space-y-2">
      <div className="space-y-1.5">
        <Label htmlFor={idMotif}>Motif d’annulation *</Label>
        <Input
          id={idMotif}
          name="motif"
          required
          defaultValue={etat.valeurs?.motif}
          placeholder="Le propriétaire fait réaliser les travaux par son propre artisan."
        />
      </div>
      <Retour etat={etat} />
      <BoutonEnvoi variant="outline" size="sm" enCoursTexte="Annulation…">
        Annuler la mission
      </BoutonEnvoi>
      <p className="text-sm text-muted-foreground">
        L’incident revient en attente d’affectation ; les créneaux
        deviennent caducs. Impossible sur une mission déjà terminée.
      </p>
    </form>
  );
}

const CRITERES: { cle: string; libelle: string }[] = [
  { cle: "qualite", libelle: "Qualité du travail" },
  { cle: "delai", libelle: "Respect du délai" },
  { cle: "prix", libelle: "Rapport qualité-prix" },
];

// Module 11 : trois critères, parce que le gérant est « le seul à voir
// l'ensemble » — le locataire, lui, ne juge ni le prix ni la technique.
export function FormulaireEvaluation({
  orgId,
  interventionId,
  estProprietaire = false,
}: {
  orgId: string;
  interventionId: string;
  // Propriétaire direct : il n'a pas d'« agence » (PRO2-22, même famille que PROP-09).
  estProprietaire?: boolean;
}) {
  const actionLiee = evaluerArtisan.bind(null, orgId, interventionId);
  const [etat, action] = useActionState<EtatIncidentAction, FormData>(actionLiee, {});
  const idCommentaire = useId();

  return (
    <form data-saisie-confirmee action={action} className="space-y-3">
      {CRITERES.map((c) => (
        <fieldset key={c.cle} className="space-y-1">
          <legend className="libelle-champ">{c.libelle} *</legend>
          <div className="flex flex-wrap gap-x-4 gap-y-1">
            {[1, 2, 3, 4, 5].map((n) => (
              // Rangée large, cible au pouce : une radio native fait 13 px
              <label key={n} className="flex items-center gap-1.5 py-1.5 text-sm">
                <input
                  type="radio"
                  name={c.cle}
                  value={n}
                  required
                  defaultChecked={etat.valeurs?.[c.cle] === String(n)}
                  className="size-4 shrink-0 accent-[var(--encre)]"
                />
                {n}
              </label>
            ))}
          </div>
        </fieldset>
      ))}
      <div className="space-y-1.5">
        <Label htmlFor={idCommentaire}>{estProprietaire ? "Commentaire — privé à votre espace" : "Commentaire — privé à votre agence"}</Label>
        <textarea
          id={idCommentaire}
          name="commentaire"
          rows={2}
          defaultValue={etat.valeurs?.commentaire}
          placeholder="« Ponctuel, a nettoyé derrière lui, a prévenu du retard de livraison. »"
          className={classeTextarea}
        />
      </div>
      <Retour etat={etat} />
      <BoutonEnvoi enCoursTexte="Envoi…">Noter l’artisan</BoutonEnvoi>
      <p className="text-sm text-muted-foreground">
        Votre note pèse la moitié de son score ; le locataire en apporte un quart.
        L’artisan verra sa moyenne, jamais votre commentaire ni le détail de
        qui a noté quoi. Une seule note par intervention.
      </p>
    </form>
  );
}
