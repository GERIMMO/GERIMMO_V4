"use client";

import styles from "./compte-proprietaire.module.css";
import { CHARTE_GERIMMO } from "@/lib/charte-gerimmo";
import type { ReactNode } from "react";
import { MarqueOrganisation } from "@/components/marque-organisation";
import { couleurValide, logoAffichable, styleMarque } from "@/lib/marque-organisation";
import { useState } from "react";
import { CheckCircle2, CircleAlert } from "lucide-react";
import { useActionFormulaire } from "@/lib/use-action-formulaire";
import { estChampDeDonnees } from "@/lib/champ-de-donnees";
import { afficherToast } from "@/components/ui/toast";
import {
  modifierProfilOrganisation,
  type EtatProfilOrganisation,
} from "@/app/actions/organisation";
import { BoutonEnvoi } from "@/components/ui/bouton-envoi";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { ChampFichier } from "@/components/champ-fichier";
import { MARQUE } from "@/lib/marque";
import { LegendeChamps } from "@/components/titre-ecran";
import { montantPourSaisie } from "@/lib/saisie-montant";

type Organisation = {
  name: string;
  address_line1: string | null;
  postal_code: string | null;
  city: string | null;
  telephone: string | null;
  email_contact: string | null;
  siret: string | null;
  carte_pro: string | null;
  garantie_financiere: string | null;
  iban: string | null;
  tva_intracom: string | null;
  tva_franchise: boolean;
  quittances_envoi_auto: boolean;
  appels_envoi_auto: boolean;
  relances_envoi_auto: boolean;
  relance_1_jours: number;
  relance_2_jours: number;
  relance_seuil_montant?: number | null;
  logo_url: string | null;
  couleur_primaire: string | null;
  couleur_secondaire: string | null;
  domaine_personnalise: string | null;
  domaine_personnalise_verifie_le: string | null;
  email_expediteur_verifie_le: string | null;
  email_expediteur: string | null;
  nom_portail: string | null;
};

// Couleurs de la charte Gerimmo, reprises tant que l'organisation n'a pas
// choisi les siennes.
const COULEUR_PRINCIPALE = CHARTE_GERIMMO.marque;
const COULEUR_FONCEE = CHARTE_GERIMMO.encre;

// 24/09 : même accent sur toutes les cases du profil — deux couleurs
// (marque, encre) ne distinguaient rien.
const CASE = "size-5 shrink-0 accent-[var(--marque)]";

/**
 * Audit palier 1 (P1-08) : l'avis d'échéance et la relance automatique ne se proposent à un espace que si le
 * superviseur a ouvert l'envoi. Fermé (le défaut) : l'écran affiche « suspendu », comme avant, et ne demande rien.
 */
// Lot T3 (R24-A1) : l'e-mail à la caution suit la seconde relance, que ce réglage peut placer après le mois de l'article
// 2303 du code civil, et que d'autres attentes retardent (confirmation, plan d'apurement, seuil). L'écran le dit.
const CAUTION_ET_RELANCES =
  `Caution : ${MARQUE.nom} ne l’informe par e-mail qu’avec la seconde relance. Réglée au-delà de 30 jours, ou retardée (confirmation attendue, plan d’apurement, dette sous le seuil, e-mail inconnu), cette information part plus d’un mois après l’échéance. L’article 2303 du code civil demande au créancier professionnel d’informer la caution personne physique du premier loyer resté impayé un mois : informez-la vous-même dans ce délai ; les loyers du bail affichent la date.`;

// Relevé du 26/11 (plan de corrections, L4) : envoi fermé, la sous-section disait « Les courriers de relance automatiques
// sont suspendus », puis décrivait au présent les relances parties chaque matin. Fermé, la description passe au futur :
// les délais et le seuil enregistrés ne servent qu'une fois l'envoi proposé et activé ici. La phrase sur la caution
// (lot T3) ne change pas et reste affichée. Relecture du lot L4 : « Quand il vous sera proposé » promettait une
// ouverture que rien ne garantit ; la phrase dit « S'il vous est proposé ».
const RELANCES_QUAND_PROPOSEES =
  "Aucune relance ne part d’elle-même tant que l’envoi automatique est suspendu. S’il vous est proposé, vous pourrez l’activer ici : la première relance suivra alors le premier délai, puis la seconde le second, jamais deux le même jour, et une dette totale inférieure au seuil ne sera pas relancée.";

export type EnvoisProposesAuProfil = { avis: boolean; relances: boolean };
const RIEN_DE_PROPOSE: EnvoisProposesAuProfil = { avis: false, relances: false };

export function FormulaireProfilOrganisation({
  orgId,
  organisation,
  lectureSeule,
  estProprietaire,
  envoisProposes = RIEN_DE_PROPOSE,
}: {
  orgId: string;
  organisation: Organisation;
  lectureSeule: boolean;
  estProprietaire: boolean;
  envoisProposes?: EnvoisProposesAuProfil;
}) {
  // 24/09 : en lecture seule, une fiche à lire plutôt qu'un formulaire
  // désactivé — champs estompés à 50 %, sélecteur de fichier et couleurs
  // inutilisables, et des exemples qu'on prenait pour des valeurs.
  if (lectureSeule) {
    return <FicheProfil organisation={organisation} estProprietaire={estProprietaire} envoisProposes={envoisProposes} />;
  }
  return <Formulaire orgId={orgId} organisation={organisation} estProprietaire={estProprietaire} envoisProposes={envoisProposes} />;
}

// 24/09 : les quatre sous-blocs du formulaire sont des sous-sections sans
// cadre — un filet au-dessus, un sur-titre — et non plus des cadres emboîtés
// dans la carte, légende à cheval sur la bordure, qu'aucune autre page
// n'employait. Le filet est porté par le conteneur : posé sur le <fieldset>,
// il serait de nouveau interrompu par la légende.
function SousSection({ titre, id, children }: { titre: string; id?: string; children: ReactNode }) {
  return (
    <div id={id} className="sous-section">
      <fieldset className="space-y-3">
        <legend className="eyebrow">{titre}</legend>
        {children}
      </fieldset>
    </div>
  );
}

function Fonctionnement({ titre, children }: { titre: string; children: ReactNode }) {
  return <details className="text-sm text-muted-foreground">
    <summary className="min-h-11 cursor-pointer py-3 font-medium text-foreground" aria-label={`Fonctionnement : ${titre}`}>Fonctionnement</summary>
    <div className="pb-2">{children}</div>
  </details>;
}

/**
 * Les trois parties du profil. L'agence les lit à la suite, dans sa carte. Le propriétaire les a en cartes, toutes visibles
 * (maquette du 30/12/2026) : trois étapes obligeaient à passer par l'identité et l'IBAN pour régler un seul envoi.
 */
function Assemblage({ proprietaire, conclusion, contenus: [identite, paiement, envois] }: { proprietaire: boolean; conclusion: ReactNode; contenus: ReactNode[] }) {
  if (!proprietaire) return <>{identite}{paiement}{envois}<div className="flex min-w-0 flex-wrap items-center justify-end gap-3">{conclusion}</div></>;
  return <div className={styles.pile}>
    <div className={styles.colonnes}>
      <div className={styles.pile}>
        <section className={styles.carte} aria-labelledby="coordonnees"><h2 id="coordonnees">Vos coordonnées</h2><p>Elles figurent sur vos baux, quittances et états des lieux.</p><div>{identite}</div></section>
        <section className={styles.carte} aria-labelledby="paiement"><h2 id="paiement">Recevoir les loyers</h2><div>{paiement}</div></section>
      </div>
      <section className={styles.carte} aria-labelledby="envois-locataires"><h2 id="envois-locataires">E-mails à vos locataires</h2><p>Ce qui part tout seul, et ce qui attend votre accord.</p><div>{envois}</div></section>
    </div>
    <div className={styles.enregistrer}>{conclusion}</div>
  </div>;
}

function Formulaire({
  orgId,
  organisation,
  estProprietaire,
  envoisProposes,
}: {
  orgId: string;
  organisation: Organisation;
  estProprietaire: boolean;
  envoisProposes: EnvoisProposesAuProfil;
}) {
  const [modifie, setModifie] = useState(false);
  const [heureEnregistrement, setHeureEnregistrement] = useState("");
  const { etat, enCours, soumettre } = useActionFormulaire<EtatProfilOrganisation>(async (precedent, donnees) => {
    const retour = await modifierProfilOrganisation(orgId, precedent, donnees);
    if (retour.succes) {
      setModifie(false);
      setHeureEnregistrement(new Date().toLocaleTimeString("fr-FR", { hour: "2-digit", minute: "2-digit" }));
      afficherToast("Votre profil a bien été enregistré.");
    }
    return retour;
  });
  const enregistre = Boolean(etat.succes) && !modifie;
  const retourEnregistrement = (
    <div aria-live="polite" aria-atomic="true" className="min-w-0 text-sm">
      {enCours ? <p role="status">Enregistrement en cours…</p>
        : etat.erreur ? <p role="alert" className="flex items-start gap-2 text-destructive"><CircleAlert size={18} className="mt-0.5 shrink-0" aria-hidden="true" /><span>{etat.erreur}</span></p>
        : enregistre ? <p role="status" className="flex items-start gap-2 rounded-lg border border-success/25 bg-success-soft px-3 py-2 text-success-soft-foreground"><CheckCircle2 size={20} className="mt-0.5 shrink-0" aria-hidden="true" /><span><strong className="block">Profil enregistré à {heureEnregistrement}</strong><span className="text-xs">Vos modifications ont bien été sauvegardées.</span></span></p>
        : modifie ? <p role="status" className="flex items-center gap-2 text-warning-soft-foreground"><CircleAlert size={16} className="shrink-0" aria-hidden="true" />Modifications non enregistrées</p>
        : null}
    </div>
  );
  // En erreur, la saisie est reposée via etat.valeurs (convention React 19)
  const valeur = (
    nom: Exclude<
      keyof Organisation,
      | "quittances_envoi_auto"
      | "appels_envoi_auto"
      | "relances_envoi_auto"
      | "relance_1_jours"
      | "relance_2_jours"
      | "relance_seuil_montant"
      | "tva_franchise"
    >
  ) =>
    etat.valeurs?.[nom] ?? organisation[nom] ?? "";

  // 24/09 : un exemple se dit exemple (« ex. … ») — « 12 rue des Lilas » ou
  // « Galian, 120 000 € » seuls passaient pour des valeurs déjà saisies.
  // Un seul marquage des champs obligatoires, l'astérisque, et sa légende.
  return (
    // Seule une saisie dans un champ du profil le marque modifié ; changer d'étape (sélecteur sans nom) ne compte pas.
    <form data-saisie-confirmee onSubmit={soumettre} onInput={(e) => { if (estChampDeDonnees(e.target)) setModifie(true); }} className="space-y-4" aria-busy={enCours}>
      <fieldset disabled={enCours} className="min-w-0">
      <Assemblage proprietaire={estProprietaire} conclusion={<>{retourEnregistrement}<BoutonEnvoi enCours={enCours} disabled={enregistre} enCoursTexte="Enregistrement…">{enregistre ? "Profil enregistré" : "Enregistrer mon profil"}</BoutonEnvoi></>} contenus={[
      <div key="identite" className={estProprietaire ? "space-y-4" : "champs-deux-colonnes space-y-4"}>
      <LegendeChamps />
      <div className="space-y-2">
        <Label htmlFor="pr-nom">{estProprietaire ? "Nom de votre espace *" : "Nom de l’agence *"}</Label>
        <Input id="pr-nom" name="name" required defaultValue={valeur("name")} />
      </div>
      <div className="space-y-2">
        <Label htmlFor="pr-adresse">Adresse *</Label>
        <Input
          id="pr-adresse"
          name="address_line1"
          required
          defaultValue={valeur("address_line1")}
          placeholder="ex. 12 rue des Lilas"
        />
      </div>
      <div className="grid gap-4 sm:grid-cols-2">
        <div className="space-y-2">
          <Label htmlFor="pr-cp">Code postal *</Label>
          <Input
            id="pr-cp"
            name="postal_code"
            required
            inputMode="numeric"
            autoComplete="postal-code"
            defaultValue={valeur("postal_code")}
          />
        </div>
        <div className="space-y-2">
          <Label htmlFor="pr-ville">Ville *</Label>
          <Input id="pr-ville" name="city" required defaultValue={valeur("city")} />
        </div>
      </div>
      <div className="grid gap-4 sm:grid-cols-2">
        <div className="space-y-2">
          <Label htmlFor="pr-tel">Téléphone</Label>
          {/* Au doigt, `tel` ouvre le pavé numérique plutôt que le clavier
              complet — acquis mobile du 10/09, les contrôles restent à 16 px */}
          <Input
            id="pr-tel"
            name="telephone"
            type="tel"
            autoComplete="tel"
            defaultValue={valeur("telephone")}
          />
        </div>
        <div className="space-y-2">
          <Label htmlFor="pr-email">E-mail de contact *</Label>
          <Input
            id="pr-email"
            name="email_contact"
            type="email"
            required
            defaultValue={valeur("email_contact")}
          />
        </div>
      </div>
      <div className="space-y-2">
        <Label htmlFor="pr-siret">SIRET{estProprietaire ? "" : " *"}</Label>
        <Input id="pr-siret" name="siret" required={!estProprietaire} defaultValue={valeur("siret")} />
      </div>
      {!estProprietaire && (
        <>
          <div className="space-y-2">
            <Label htmlFor="pr-carte-pro">Carte professionnelle (n° et CCI) *</Label>
            {/* La CCI passe dans l'aide (24/09) : au téléphone, l'exemple
                complet était coupé dans le champ (« … CCI de P »). */}
            <Input
              id="pr-carte-pro"
              name="carte_pro"
              required
              defaultValue={valeur("carte_pro")}
              placeholder="ex. CPI 7501 2026 000 000 000"
            />
            <p className="text-sm text-muted-foreground">
              Numéro suivi de la CCI de délivrance, par exemple « CCI de
              Paris ». Reportée sur le bail et le mandat de gestion.
            </p>
          </div>
          <div className="space-y-2">
            <Label htmlFor="pr-garantie">Garantie financière (nom et adresse du garant, montant) *</Label>
            <Input
              id="pr-garantie"
              name="garantie_financiere"
              required
              defaultValue={valeur("garantie_financiere")}
              placeholder="ex. nom du garant, son adresse, 120 000 €"
            />
            {/* Textes officiels, lot T2 (R08-A1) : le contrat type du bail demande le nom ET l'adresse du garant. */}
            <p className="text-sm text-muted-foreground">
              Reportée sur le bail (le contrat type demande le nom et l’adresse du garant) et sur le mandat de gestion.
            </p>
          </div>
          <div className="space-y-2">
            <Label htmlFor="pr-tva">N&deg; de TVA intracommunautaire</Label>
            <Input
              id="pr-tva"
              name="tva_intracom"
              defaultValue={valeur("tva_intracom")}
              placeholder="ex. FR 12 345678901"
            />
            <p className="text-sm text-muted-foreground">
              Mention obligatoire des factures d’honoraires. Sans elle,
              l’émission est refusée.
            </p>
          </div>
          <label
            htmlFor="pr-tva-franchise"
            className="flex min-h-12 items-center gap-3 text-sm"
          >
            <input
              id="pr-tva-franchise"
              type="checkbox"
              name="tva_franchise"
              defaultChecked={organisation.tva_franchise}
              className={CASE}
            />
            Franchise en base de TVA (article 293 B du CGI)
          </label>
          <p className="text-sm text-muted-foreground">
            Cochée, les factures d’honoraires ne portent aucune TVA et
            affichent la mention de franchise à la place.
          </p>
        </>
      )}
      </div>,
      <div key="paiement" className={estProprietaire ? "space-y-4" : "champs-deux-colonnes space-y-4"}>
      <div className="space-y-2">
        <Label htmlFor="pr-iban">IBAN (modalités de paiement des documents)</Label>
        <Input
          id="pr-iban"
          name="iban"
          defaultValue={valeur("iban")}
          placeholder="ex. FR76 …"
        />
        <p className="text-sm text-muted-foreground">
          Reporté sur les avis d’échéance, et affiché à vos locataires dans
          «&nbsp;Mes paiements&nbsp;».
        </p>
        {/* Sans IBAN, le locataire lisait « à régler par virement » sans
            coordonnées et devait écrire pour obtenir un RIB (audit du 27/09). */}
        {!valeur("iban") && (
          <p className="text-sm text-warning-soft-foreground">
            Non renseigné&nbsp;: vos locataires ne voient pas où virer leur loyer.
          </p>
        )}
      </div>
      {/* La marque suit l'identité légale (24/09) : sans cadre, placée entre
          SIRET et carte professionnelle, elle semblait englober ces champs. */}
      {!estProprietaire && (
        <SousSection titre={`Votre marque sur ${MARQUE.nom}`}>
          <p className="text-sm text-muted-foreground">Ces réglages habillent l’espace agence et le portail locataire avec votre identité.</p>
          <div className="space-y-2">
            <Label htmlFor="pr-nom-portail">Nom affiché (facultatif)</Label>
            <Input id="pr-nom-portail" name="nom_portail" defaultValue={valeur("nom_portail")} maxLength={100} />
            <p className="text-sm text-muted-foreground">Laissé vide, « {organisation.name} » est affiché.</p>
          </div>
          <div className="space-y-2">
            <Label htmlFor="pr-logo">Votre logo</Label>
            <ChampFichier id="pr-logo" name="logo_fichier" accept="image/png,image/jpeg,image/webp" />
            <p className="text-sm text-muted-foreground">PNG, JPEG ou WebP, 200 Ko maximum. Le logo sera repris dans le portail, les documents et les e-mails.</p>
            {organisation.logo_url && (
              <label className="flex min-h-12 items-center gap-3 text-sm">
                <input type="checkbox" name="retirer_logo" className={CASE} />
                Retirer le logo actuel
              </label>
            )}
          </div>
          <div className="rounded-lg border bg-white p-4" style={styleMarque(organisation)}><p className="mb-3 text-xs text-muted-foreground">Identité actuellement enregistrée</p><div className="max-w-[180px]"><MarqueOrganisation marque={organisation} /></div><div className="mt-3 rounded-lg bg-[var(--marque)] px-4 py-2 text-sm text-white">Votre espace de gestion</div></div>
          <div className="grid gap-3 sm:grid-cols-2">
            <div className="space-y-2"><Label htmlFor="pr-couleur-1">Couleur principale</Label><Input id="pr-couleur-1" name="couleur_primaire" type="color" defaultValue={valeur("couleur_primaire") || COULEUR_PRINCIPALE} className="h-12" /></div>
            <div className="space-y-2"><Label htmlFor="pr-couleur-2">Couleur foncée</Label><Input id="pr-couleur-2" name="couleur_secondaire" type="color" defaultValue={valeur("couleur_secondaire") || COULEUR_FONCEE} className="h-12" /></div>
          </div>
          <p className="text-sm text-muted-foreground">Les couleurs trop claires sont légèrement foncées à l’affichage pour conserver des textes lisibles.</p>
          <div className="space-y-2"><Label htmlFor="pr-domaine">Adresse personnalisée (facultatif)</Label><Input id="pr-domaine" name="domaine_personnalise" defaultValue={valeur("domaine_personnalise")} placeholder="ex. espace.votre-agence.fr" /><p className="text-sm text-muted-foreground">{organisation.domaine_personnalise_verifie_le ? "Adresse vérifiée. Toute modification demandera une nouvelle vérification." : organisation.domaine_personnalise ? `Enregistrée, à connecter : votre espace reste accessible à l’adresse habituelle de ${MARQUE.nom}.` : "Votre adresse sera vérifiée avant sa mise en service."}</p></div>
          <div className="space-y-2"><Label htmlFor="pr-expediteur">Adresse d’envoi des e-mails (facultatif)</Label><Input id="pr-expediteur" name="email_expediteur" type="email" defaultValue={valeur("email_expediteur")} placeholder="ex. gestion@votre-agence.fr" /><p className="text-sm text-muted-foreground">{organisation.email_expediteur_verifie_le ? "Expéditeur vérifié et utilisable. Toute modification demandera une nouvelle vérification." : organisation.email_expediteur ? `Enregistrée, à vérifier : les messages partent encore de ${MARQUE.nom} avec votre identité et votre adresse de réponse.` : "Les messages portent déjà votre nom ; l’adresse d’envoi personnalisée nécessite une vérification."}</p></div>
        </SousSection>
      )}
      </div>,
      <div key="preferences" id={estProprietaire ? "envois" : undefined} className="space-y-4 scroll-mt-24">

      <SousSection titre="Avis d’échéance">
        {envoisProposes.avis ? <>
          {/* Dit à l'enregistrement que la case a été proposée : décochée, elle est absente de l'envoi. Le serveur relit l'ouverture. */}
          <input type="hidden" name="avis_echeance_propose" value="1" />
          <label htmlFor="pr-avis-auto" className="flex min-h-12 items-center gap-3 text-sm">
            <input id="pr-avis-auto" type="checkbox" name="appels_envoi_auto" defaultChecked={organisation.appels_envoi_auto} className={CASE} />
            Annoncer chaque échéance au locataire par e-mail
          </label>
          <div>
            <p className="text-sm">L’avis indique le montant à payer, la date d’échéance et le solde éventuel.</p>
            <details className="text-sm">
              <summary className="min-h-11 cursor-pointer py-3 font-semibold">En savoir plus</summary>
              <p className="text-sm text-muted-foreground">
              Le locataire reçoit le montant et la date de chaque échéance, avec son solde antérieur s’il en a un. Une
              échéance déjà réglée n’est jamais réclamée, et cocher la case n’envoie pas l’historique : seuls les appels
              de moins de 45 jours partent. Vérifiez l’adresse e-mail de vos locataires avant de cocher. Décochée, rien
              ne part.
            </p>
            </details>
          </div>
        </> : <p className="text-sm text-muted-foreground">L’envoi automatique des avis est suspendu. Les échéances restent consultables dans Loyers.</p>}
      </SousSection>
      <SousSection titre="Envoi des quittances" id="quittances">
        <label
          htmlFor="pr-envoi-auto"
          className="flex min-h-12 items-center gap-3 text-sm"
        >
          <input
            id="pr-envoi-auto"
            type="checkbox"
            name="quittances_envoi_auto"
            defaultChecked={organisation.quittances_envoi_auto}
            className={CASE}
          />
          Envoyer automatiquement les quittances et reçus aux locataires
        </label>
        {estProprietaire ? <>
          <p className="text-sm text-muted-foreground">Les quittances et reçus non envoyés partent une fois par jour, sans nouvelle validation.</p>
          <Fonctionnement titre="quittances et reçus"><p>Seuls les documents émis depuis moins de 45 jours et jamais envoyés sont concernés. En désactivant l’option, vous gardez l’envoi manuel depuis Finances.</p></Fonctionnement>
        </> : <div>
          <p className="text-sm">Les quittances émises récemment peuvent être envoyées automatiquement au locataire.</p>
          <details className="text-sm">
            <summary className="min-h-11 cursor-pointer py-3 font-semibold">En savoir plus</summary>
            <p className="text-sm text-muted-foreground">
            Une fois par jour, les quittances émises depuis moins de 45 jours et
            jamais envoyées partent au locataire, sans qu’il y ait à cliquer.
            Cocher cette case vaut validation permanente de leur envoi. Décochée,
            rien ne part sans votre geste — l’envoi groupé reste disponible
            depuis « Loyers et charges ».
          </p>
          </details>
        </div>}
      </SousSection>
      <SousSection titre="Relances d’impayé" id="relances">
        {envoisProposes.relances ? <>
          <input type="hidden" name="relance_loyer_propose" value="1" />
          <label htmlFor="pr-relances-auto" className="flex min-h-12 items-center gap-3 text-sm">
            <input id="pr-relances-auto" type="checkbox" name="relances_envoi_auto" defaultChecked={organisation.relances_envoi_auto} className={CASE} />
            Relancer automatiquement les loyers impayés par e-mail
          </label>
          {estProprietaire && <div>
            <p className="text-sm">Vous confirmez chaque relance avant son envoi.</p>
            <details className="text-sm">
              <summary className="min-h-11 cursor-pointer py-3 font-semibold">En savoir plus</summary>
              <p className="text-sm text-muted-foreground">Rien ne part sans vous : votre confirmation « Pas encore reçu » est demandée avant chaque relance, et le paiement est revérifié juste avant l’envoi. Décochée, aucune relance ne part ; la relance en PDF reste disponible.</p>
            </details>
          </div>}
        </> : <p className="text-sm text-muted-foreground">Les courriers de relance automatiques sont suspendus. Vos seuils de suivi restent enregistrés.</p>}
        <div className="grid gap-3 sm:grid-cols-2">
          <label htmlFor="pr-relance-1" className="text-sm">
            <span className="block text-xs text-muted-foreground">Première relance, jours après l’échéance</span>
            <Input
              id="pr-relance-1"
              type="number"
              name="relance_1_jours"
              min={1}
              max={60}
              defaultValue={organisation.relance_1_jours}
              className="mt-1"
            />
          </label>
          <label htmlFor="pr-relance-2" className="text-sm">
            <span className="block text-xs text-muted-foreground">Seconde relance, jours après l’échéance</span>
            <Input
              id="pr-relance-2"
              type="number"
              name="relance_2_jours"
              min={2}
              max={90}
              defaultValue={organisation.relance_2_jours}
              className="mt-1"
            />
          </label>
          <label htmlFor="pr-relance-seuil" className="text-sm">
            <span className="block text-xs text-muted-foreground">Ne pas relancer une dette inférieure à (€)</span>
            <Input
              id="pr-relance-seuil"
              type="text"
              inputMode="decimal"
              name="relance_seuil_montant"
              defaultValue={montantPourSaisie(organisation.relance_seuil_montant ?? 5)}
              className="mt-1"
            />
          </label>
        </div>
        {estProprietaire ? <Fonctionnement titre="relances d’impayés">{envoisProposes.relances ? <div>
          <p className="text-sm">Les relances automatiques suivent le plus ancien loyer impayé de chaque bail.</p>
          <details className="text-sm">
            <summary className="min-h-11 cursor-pointer py-3 font-semibold">En savoir plus</summary>
            <p>Chaque matin, le loyer impayé le plus ancien de chaque bail est vérifié. La première relance suit le premier délai, puis la seconde le second : jamais deux le même jour. Les relances manuelles comptent aussi et chaque envoi est conservé dans le bail. Une dette totale inférieure au seuil n’est pas relancée.</p>
          </details>
        </div> : <p>{RELANCES_QUAND_PROPOSEES}</p>}<p data-caution-relance>{CAUTION_ET_RELANCES}</p></Fonctionnement> : <p className="text-sm text-muted-foreground">
          {envoisProposes.relances ? <>
          Chaque matin, le terme impayé le plus ancien de chaque bail reçoit sa
          première relance passé le premier délai, puis la seconde passé le
          second — jamais deux courriers le même jour, et une relance que vous
          avez saisie vous-même compte. La mise en demeure reste votre geste :
          c’est un recommandé. Chaque relance envoyée s’inscrit sur
          le bail, comme si vous l’aviez saisie. Une dette totale sous le
          seuil n’est pas relancée ; à la seconde relance, la caution du
          bail (si son e-mail est connu) est informée de l’incident.
          </> : RELANCES_QUAND_PROPOSEES}{" "}
          <span data-caution-relance>{CAUTION_ET_RELANCES}</span>
        </p>}
      </SousSection>
      </div>,
      ]} />
      </fieldset>
    </form>
  );
}

// --- Lecture seule --------------------------------------------------------

/** Une rangée libellé → valeur ; « — » quand rien n'est renseigné. */
function Ligne({ libelle, children }: { libelle: string; children: ReactNode }) {
  return (
    <div className="ligne-info">
      <dt className="shrink-0 text-muted-foreground">{libelle}</dt>
      <dd className="min-w-0 text-right [overflow-wrap:anywhere]">{children}</dd>
    </div>
  );
}

function texte(v: string | null) {
  return v?.trim() ? v : <span className="text-muted-foreground">—</span>;
}

function Pastille({ couleur, parDefaut }: { couleur: string | null; parDefaut: string }) {
  const choisie = couleurValide(couleur);
  const affichee = choisie ? couleur : parDefaut;
  return (
    <span className="inline-flex items-center gap-2">
      <span
        aria-hidden
        className="inline-block size-4 shrink-0 rounded-full border"
        style={{ backgroundColor: affichee }}
      />
      {/* Lot E du visuel (17/12) : le code « #14304F » n'avait de sens que pour un graphiste ; la couleur
          d'origine se dit en mots, une couleur choisie garde son code (c'est celui que l'agence a saisi). */}
      {choisie ? <span className="montant">{affichee.toUpperCase()}</span> : <span className="text-muted-foreground">Couleur par défaut</span>}
    </span>
  );
}

/** Un état en appui, sous la valeur (vérifiée, à connecter…). */
function Precision({ children }: { children: ReactNode }) {
  return <span className="block text-xs text-muted-foreground">{children}</span>;
}

function FicheProfil({
  organisation: o,
  estProprietaire,
  envoisProposes,
}: {
  organisation: Organisation;
  estProprietaire: boolean;
  envoisProposes: EnvoisProposesAuProfil;
}) {
  return (
    <div className="space-y-5">
      <dl>
        <Ligne libelle={estProprietaire ? "Nom de votre espace" : "Nom de l’agence"}>{texte(o.name)}</Ligne>
        <Ligne libelle="Adresse">{texte(o.address_line1)}</Ligne>
        <Ligne libelle="Code postal">{texte(o.postal_code)}</Ligne>
        <Ligne libelle="Ville">{texte(o.city)}</Ligne>
        <Ligne libelle="Téléphone">{texte(o.telephone)}</Ligne>
        <Ligne libelle="E-mail de contact">{texte(o.email_contact)}</Ligne>
        <Ligne libelle="SIRET">{texte(o.siret)}</Ligne>
        {!estProprietaire && (
          <>
            <Ligne libelle="Carte professionnelle">{texte(o.carte_pro)}</Ligne>
            <Ligne libelle="Garantie financière">{texte(o.garantie_financiere)}</Ligne>
            <Ligne libelle="N° de TVA intracommunautaire">{texte(o.tva_intracom)}</Ligne>
            <Ligne libelle="Franchise en base de TVA">{o.tva_franchise ? "Oui" : "Non"}</Ligne>
          </>
        )}
        <Ligne libelle="IBAN">
          {o.iban?.trim() ? texte(o.iban) : "— non renseigné : vos locataires ne voient pas où virer leur loyer"}
        </Ligne>
      </dl>

      {!estProprietaire && (
        <div>
          <h3 className="eyebrow sm:!text-[length:var(--pas-mention)]">Votre marque sur {MARQUE.nom}</h3>
          <dl>
            <Ligne libelle="Nom affiché">{texte(o.nom_portail)}</Ligne>
            <Ligne libelle="Logo">
              {logoAffichable(o.logo_url) ? (
                <span className="inline-block max-w-[180px]">
                  <MarqueOrganisation marque={o} />
                </span>
              ) : (
                <span className="text-muted-foreground">Aucun logo enregistré</span>
              )}
            </Ligne>
            <Ligne libelle="Couleur principale">
              <Pastille couleur={o.couleur_primaire} parDefaut={COULEUR_PRINCIPALE} />
            </Ligne>
            <Ligne libelle="Couleur foncée">
              <Pastille couleur={o.couleur_secondaire} parDefaut={COULEUR_FONCEE} />
            </Ligne>
            <Ligne libelle="Adresse personnalisée">
              {texte(o.domaine_personnalise)}
              {o.domaine_personnalise && (
                <Precision>{o.domaine_personnalise_verifie_le ? "vérifiée" : "à connecter"}</Precision>
              )}
            </Ligne>
            <Ligne libelle="Adresse d’envoi des e-mails">
              {texte(o.email_expediteur)}
              {o.email_expediteur && (
                <Precision>{o.email_expediteur_verifie_le ? "vérifiée" : "à vérifier"}</Precision>
              )}
            </Ligne>
          </dl>
        </div>
      )}

      <div id="relances">
        <h3 className="eyebrow sm:!text-[length:var(--pas-mention)]">Envois automatiques</h3>
        <dl>
          <Ligne libelle="Avis d’échéance par e-mail">
            {!envoisProposes.avis ? "Envoi suspendu" : o.appels_envoi_auto ? "Automatique" : "Manuel"}
          </Ligne>
          <Ligne libelle="Envoi des quittances">
            {o.quittances_envoi_auto ? "Automatique" : "Manuel"}
          </Ligne>
          <Ligne libelle="Relances d’impayé par e-mail">
            {!envoisProposes.relances ? "Envoi suspendu" : o.relances_envoi_auto ? "Automatique" : "Manuel"}
            {/* Envoi fermé : « Envoi suspendu », sans les délais d'une ancienne préférence restée en base. */}
            {envoisProposes.relances && o.relances_envoi_auto && (
              <Precision>
                à {o.relance_1_jours} puis {o.relance_2_jours} jours après
                l’échéance
              </Precision>
            )}
          </Ligne>
        </dl>
      </div>
    </div>
  );
}
