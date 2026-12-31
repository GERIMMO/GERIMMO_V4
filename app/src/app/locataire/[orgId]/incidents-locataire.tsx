"use client";

import { prochaineActionIncident } from "@/lib/prochaine-action-incident";
import { BandeauProchaineAction } from "@/components/prochaine-action-incident";

import Link from "next/link";
import { noteSignalementFerme } from "./types";
import type { InterlocuteurLocataire } from "@/lib/interlocuteur-locataire";
import { useId, useState, type ReactNode } from "react";
import { useActionStateProtegee as useActionState } from "@/lib/use-action-state-protegee";
import {
  contesterImputation,
  signalerProblemePersiste,
  type EtatIncidentAction,
} from "@/app/actions/incidents";
import { formaterDate } from "@/lib/ged";
import { libelleEtatLocataire, titreIncident } from "@/lib/incidents";
import { BoutonEnvoi } from "@/components/ui/bouton-envoi";
import { Label } from "@/components/ui/label";
import { LectureImpossible } from "./panne-lecture";
import { BORD_ETAT } from "./pastille-locataire";
import type { RendezVousLocataire } from "@/lib/rendez-vous-locataire";
import {
  SuiviInterventionLocataire,
  etapeCourte,
  type CreneauPropose,
  type SuiviIntervention,
} from "./demandes/suivi-intervention";

export type IncidentLocataire = {
  id: string;
  numero: string;
  categorie: string;
  piece: string | null;
  // Les mots du locataire, déjà rendus par mes_incidents_locataire : deux
  // demandes de même catégorie avaient le même titre, le même jour, la même
  // pièce — impossible de savoir laquelle était laquelle (24/09).
  description: string | null;
  urgence: string;
  etat: string;
  imputation: string | null;
  imputation_justification: string | null;
  imputation_contestee_le: string | null;
  clos_le: string | null;
  declare_le: string;
  nb_photos: number;
  /** Le dossier est le sien : il l'a déclaré, ou le gérant l'a ouvert sur son bail (FL-01). */
  est_declarant: boolean;
};

// « Qui prend en charge », dans les mots du locataire (maquette). Lot 47 : « votre gestionnaire » seulement dans un
// espace d'agence ; chez un propriétaire, « votre bailleur ».
function priseEnCharge(i: IncidentLocataire, qui: InterlocuteurLocataire): string | null {
  if (!i.imputation) return i.etat === "clos" ? null : `Votre ${qui} l’examine`;
  if (i.imputation === "proprietaire") return "Le propriétaire — vous n’avancez rien";
  return "Vous — réparation à votre charge";
}

function PetitFormulaire({
  action,
  nomChamp,
  libelle,
  placeholder,
  bouton,
  valeurInitiale,
}: {
  action: (formData: FormData) => void;
  nomChamp: string;
  // Ce que la zone attend, dit en toutes lettres : le placeholder n'est
  // qu'un exemple, et il s'efface à la première frappe.
  libelle: string;
  placeholder: string;
  bouton: string;
  // Saisie reposée après un refus (conservation des saisies, recette 22/08)
  valeurInitiale?: string;
}) {
  const idChamp = useId();
  return (
    <form data-saisie-confirmee action={action} className="mt-2 flex items-start gap-2">
      {/* Ligne compacte (zone + bouton) : libellé pour la seule synthèse vocale */}
      <Label htmlFor={idChamp} className="sr-only">
        {libelle}
      </Label>
      <textarea
        id={idChamp}
        name={nomChamp}
        required
        rows={2}
        placeholder={placeholder}
        defaultValue={valeurInitiale}
        className="w-full rounded-md border border-input bg-transparent px-2.5 py-1.5 text-sm"
      />
      <BoutonEnvoi enCoursTexte="…" variant="outline" size="sm">
        {bouton}
      </BoutonEnvoi>
    </form>
  );
}

function CarteIncident({
  orgId,
  incident,
  suivi,
  creneaux,
  peutAgir,
  rendezVous,
  rappelPromis = false,
  interlocuteur,
}: {
  orgId: string;
  incident: IncidentLocataire;
  // Le suivi de l'intervention, quand il y en a une : l'état de l'incident
  // seul ne dit pas si l'on cherche encore un artisan ou si le rendez-vous
  // est pris (voir demandes/suivi-intervention.tsx).
  suivi?: SuiviIntervention;
  creneaux: CreneauPropose[];
  peutAgir: boolean;
  /** Décision D22 : le rendez-vous de l'intervention et la dernière demande du locataire. */
  rendezVous?: RendezVousLocataire;
  /** P1-08 : le rappel de la veille n'est promis que si le superviseur a ouvert cet envoi. */
  rappelPromis?: boolean;
  /** Lot 47 : « gestionnaire » dans un espace d'agence, « bailleur » chez un propriétaire. */
  interlocuteur: InterlocuteurLocataire;
}) {
  const [ouvert, setOuvert] = useState<"contester" | "persiste" | null>(null);
  const [etatContestation, actionContestation] = useActionState<
    EtatIncidentAction,
    FormData
  >(contesterImputation.bind(null, orgId, incident.id), {});
  const [etatPersiste, actionPersiste] = useActionState<
    EtatIncidentAction,
    FormData
  >(signalerProblemePersiste.bind(null, orgId, incident.id), {});

  const charge = priseEnCharge(incident, interlocuteur);
  const suiviHistorique = suivi?.etape === "terminee" && ["rouvert", "qualifie"].includes(incident.etat);
  // Contestation et réouverture : réservées au titulaire du dossier — le
  // déclarant, ou le locataire du bail que le gérant a rattaché à l'incident
  // (`est_declarant`, FL-01). Les colocataires sont informés mais les fonctions
  // en base n'acceptent que lui.
  const peutContester =
    peutAgir && incident.est_declarant &&
    (incident.imputation === "locataire" || incident.imputation === "degradation_fautive") &&
    !incident.imputation_contestee_le &&
    incident.etat !== "clos";
  const peutRouvrir = peutAgir && incident.est_declarant && incident.etat === "clos";

  // Bord gauche d'état (maquette pLocIncidents, revu le 20/11) : ambre quand
  // une décision ou une action est attendue du locataire (à sa charge,
  // intervention terminée, créneau à choisir). Les autres cartes n'en ont pas.
  const actionAttendue =
    (incident.etat === "qualifie" && incident.imputation !== "proprietaire") ||
    incident.etat === "termine" ||
    // Un créneau attend son choix : c'est la seule chose qu'on lui
    // demande de tout le cycle, elle mérite le liseré d'action.
    (suivi?.etape === "creneau_a_choisir" && peutAgir);
  // 20/11 : le bord vert (clos) et le bord encre (dossier en cours) étaient du
  // décor — la pastille dit déjà l'étape. Seul le geste attendu garde un bord.
  const liser = incident.etat !== "clos" && actionAttendue ? BORD_ETAT.attention : "";
  // La pastille suit le liseré (24/09) : la table d'état partagée donnait
  // l'ambre à « Pris en charge par le propriétaire », où rien n'est attendu,
  // et le bleu à la seule carte qui attendait un geste.
  const pastille =
    incident.etat === "clos" ? "loc-tag vert" : actionAttendue ? "loc-tag ambre" : "loc-tag bleu";
  // LA PASTILLE DIT L'ÉTAPE (25/09, D43) : deux cartes côte à côte lisaient
  // « Un artisan s'en occupe » (une étape) et « Pris en charge par le
  // propriétaire » (qui paie) au même emplacement, alors que la seconde en
  // était à « nous cherchons un artisan ». Dès qu'une intervention existe,
  // la pastille suit son étape ; la prise en charge reste dans sa rangée.
  const etapePastille = suivi && !suiviHistorique && !["clos", "rouvert"].includes(incident.etat) ? etapeCourte(suivi.etape) : null;
  const textePastille =
    etapePastille ?? libelleEtatLocataire(incident.etat, incident.imputation, interlocuteur);
  // Ce que la pastille dit déjà, la rangée « Qui prend en charge » ne le
  // répète pas mot pour mot.
  const priseEnChargeAnnoncee =
    etapePastille === null &&
    incident.etat === "qualifie" &&
    incident.imputation === "proprietaire";

  const statutsSuivi: Record<string, string> = {
    artisan_retenu: "proposee", creneau_a_choisir: "acceptee", ma_proposition: "acceptee",
    creneaux_attendus: "acceptee", planifiee: "planifiee", en_cours: "en_cours", terminee: "terminee",
    reaffectation: "refusee", reaffectation_agence: "annulee",
  };
  const action = prochaineActionIncident(incident.etat, suivi && !suiviHistorique ? {
    statut: statutsSuivi[suivi.etape],
    date: suivi.rdv_debut,
    attendLocataire: peutAgir && suivi.etape === "creneau_a_choisir",
    arbitrage: suivi.arbitrage || (!peutAgir && suivi.etape === "creneau_a_choisir"),
    devis: suivi.etape === "devis_recus" ? "recu" : suivi.etape === "recherche" && suivi.nb_artisans_consultes > 0 ? "attendu" : undefined,
  } : undefined, interlocuteur === "bailleur" ? "Propriétaire" : "Gestionnaire");

  return (
    <div
      id={`demande-${incident.id}`}
      className={`loc-carte scroll-mt-24 space-y-1.5 text-sm ${liser}`}
    >
      <div className="entete-carte !mb-0">
        <h2 className="titre-carte text-base font-medium">{titreIncident(incident.categorie)}</h2>
        <span className={pastille}>{textePastille}</span>
      </div>
      <BandeauProchaineAction action={action} lecteur="Locataire" />
      {incident.description && (
        incident.description.length > 180 ? (
          <details className="rounded-xl bg-muted/40 p-3 text-sm">
            <summary className="min-h-11 cursor-pointer content-center py-1 font-medium focus-visible:outline-2 focus-visible:outline-offset-2">
              Lire la description complète
            </summary>
            <p className="mt-2 whitespace-pre-wrap break-words leading-relaxed">{incident.description}</p>
          </details>
        ) : <p className="whitespace-pre-wrap break-words text-sm leading-relaxed">{incident.description}</p>
      )}
      {/* Plus de « INC-2026-0001 » (25/09, D41) : aucun code interne à
          l'écran — la date, la pièce et les photos suffisent à reconnaître
          sa demande. */}
      <p className="text-[length:var(--pas-mention)] text-muted-foreground">
        Déclaré le {formaterDate(incident.declare_le)}
        {incident.piece ? ` · ${incident.piece}` : ""}
        {incident.nb_photos > 0
          ? ` · ${incident.nb_photos} photo${incident.nb_photos > 1 ? "s" : ""}`
          : ""}
      </p>

      {/* Une phrase, pas un chiffre : le libellé au-dessus, la valeur
          dessous, alignée à gauche. En couple libellé ↔ valeur, le libellé
          s'écrasait sur quatre lignes à 390 px en face d'une phrase en
          drapeau (24/09). */}
      {charge &&
        (priseEnChargeAnnoncee ? (
          <p className="text-[length:var(--pas-mention)] text-muted-foreground">
            Vous n’avancez rien.
            {incident.imputation_justification
              ? ` Motif : ${incident.imputation_justification}`
              : ""}
          </p>
        ) : (
          <div className="border-t border-[var(--filet-leger)] pt-2">
            <p className="text-xs text-muted-foreground">Qui prend en charge</p>
            <p>
              {charge}
              {incident.imputation_justification
                ? ` (${incident.imputation_justification})`
                : ""}
            </p>
          </div>
        ))}

      {incident.etat === "rouvert" && (
        <p role="status">Votre demande est rouverte. Votre {interlocuteur} examine le problème persistant ; l’intervention précédente reste dans l’historique.</p>
      )}
      {suiviHistorique && suivi && (
        <details className="border-t pt-2"><summary className="cursor-pointer">Consulter l’intervention précédente</summary>
          <SuiviInterventionLocataire orgId={orgId} suivi={suivi} creneaux={[]} peutAgir={false} rappelPromis={rappelPromis} interlocuteur={interlocuteur} />
        </details>
      )}
      {suivi && !suiviHistorique && incident.etat !== "rouvert" && (
        <SuiviInterventionLocataire
          orgId={orgId}
          suivi={suivi}
          creneaux={creneaux}
          peutAgir={peutAgir}
          rendezVous={rendezVous}
          rappelPromis={rappelPromis}
          interlocuteur={interlocuteur}
        />
      )}

      {incident.imputation_contestee_le && (
        <p className="text-[length:var(--pas-mention)] text-muted-foreground">
          Votre contestation du {formaterDate(incident.imputation_contestee_le)} est
          transmise — elle ne suspend pas la réparation.
        </p>
      )}

      <div className="flex flex-wrap gap-3">
        {peutContester &&
          !etatContestation.succes &&
          (ouvert === "contester" ? null : (
            <button
              type="button"
              onClick={() => setOuvert("contester")}
              className="lien-discret"
            >
              Contester qui paie
            </button>
          ))}
        {peutRouvrir &&
          !etatPersiste.succes &&
          (ouvert === "persiste" ? null : (
            <button
              type="button"
              onClick={() => setOuvert("persiste")}
              className="lien-discret"
            >
              Le problème persiste
            </button>
          ))}
      </div>

      {ouvert === "contester" && peutContester && !etatContestation.succes && (
        <PetitFormulaire
          action={actionContestation}
          nomChamp="message"
          libelle="Motif de votre contestation"
          placeholder={`Expliquez pourquoi — votre message est transmis à votre ${interlocuteur}.`}
          bouton="Envoyer"
          valeurInitiale={etatContestation.valeurs?.message}
        />
      )}
      {/* Le retour s'affiche sous le formulaire qui l'a provoqué */}
      {etatContestation.erreur && (
        <p className="err !mb-0" role="alert">
          {etatContestation.erreur}
        </p>
      )}
      {etatContestation.succes && (
        <p className="text-success-soft-foreground">{etatContestation.succes}</p>
      )}
      {ouvert === "persiste" && peutRouvrir && !etatPersiste.succes && (
        <PetitFormulaire
          action={actionPersiste}
          nomChamp="motif"
          libelle="Précisions sur le problème"
          placeholder="Qu’est-ce qui ne va toujours pas ?"
          bouton="Rouvrir"
          valeurInitiale={etatPersiste.valeurs?.motif}
        />
      )}
      {etatPersiste.erreur && (
        <p className="err !mb-0" role="alert">
          {etatPersiste.erreur}
        </p>
      )}
      {etatPersiste.succes && (
        <p className="text-success-soft-foreground">{etatPersiste.succes}</p>
      )}
    </div>
  );
}

// Liste « Mes demandes » (onglet dédié depuis la recette 22/08) : le statut de
// chaque signalement, dans les mots du locataire (RM-19.2.3). Le CTA
// « Signaler un problème » vit dans l'en-tête de la page.
export function IncidentsLocataire({
  orgId,
  incidents,
  suivis = [],
  creneaux = [],
  rendezVous = [],
  peutAgir = true,
  peutSignaler = true,
  logementQuitte = false,
  noteSansSignalement,
  lectureEnEchec = false,
  rappelPromis = false,
  interlocuteur,
  discussions = {},
}: {
  orgId: string;
  incidents: IncidentLocataire[];
  /** Une ligne par incident parvenu au stade de l'artisan (sprint 7). */
  suivis?: SuiviIntervention[];
  /** Les créneaux que l'artisan propose, toutes demandes confondues. */
  creneaux?: CreneauPropose[];
  /** Décision D22 : les rendez-vous du locataire et leur dernière demande (report, annulation). */
  rendezVous?: RendezVousLocataire[];
  /** Adhésion active : bail terminé, la lecture reste, les gestes non. */
  peutAgir?: boolean;
  /** Bail actif : sans lui, la déclaration est refusée (recette 03/10). */
  peutSignaler?: boolean;
  /** Audit du 01/12/2026 : le logement est quitté — la page le dit ; l'état vide ne propose plus de signaler. */
  logementQuitte?: boolean;
  /** Ce qui se lit à la place du bouton sans bail actif ; par défaut, l'attente du bail en préparation. */
  noteSansSignalement?: string;
  // La lecture a échoué : « Rien en cours » serait un mensonge rassurant
  lectureEnEchec?: boolean;
  /** P1-08 : vrai seulement si le superviseur a ouvert le rappel de rendez-vous. */
  rappelPromis?: boolean;
  /** Lot 47 : « gestionnaire » dans un espace d'agence, « bailleur » chez un propriétaire. */
  interlocuteur: InterlocuteurLocataire;
  /** Lot 61 : la discussion de l'intervention de chaque demande (clé : identifiant de la demande), rendue par la page
   *  et posée ici juste sous la carte de SA demande. */
  discussions?: Record<string, ReactNode>;
}) {
  if (lectureEnEchec) {
    return (
      <div className="loc-carte">
        <LectureImpossible quoi="vos demandes" />
      </div>
    );
  }
  // Audit du 01/12/2026 : logement quitté, ni « Un problème dans le logement ? Signalez-le » ni promesse d'ouverture.
  if (incidents.length === 0 && logementQuitte) {
    return (
      <div className="vide-guide">
        <p className="titre max-sm:pr-14">Aucune demande dans votre historique.</p>
      </div>
    );
  }
  if (incidents.length === 0) {
    return (
      <div className="vide-guide">
        <p className="titre max-sm:pr-14">Rien en cours.</p>
        <p className="explication">
          Un problème dans le logement ? Signalez-le : vous saurez qui prend la
          réparation en charge avant toute intervention, et vous suivrez chaque
          étape ici.
        </p>
        {peutSignaler ? (
          <span className="geste">
            <Link href={`/locataire/${orgId}/incident`} className="btn-or">
              Signaler un problème
            </Link>
          </span>
        ) : (
          <p className="explication">{noteSansSignalement ?? noteSignalementFerme(interlocuteur)}</p>
        )}
      </div>
    );
  }
  const suiviDe = new Map(suivis.map((s) => [s.incident_id, s]));
  // Le rendez-vous à choisir d'abord (24/09) : le seul geste qu'on attend du
  // locataire se trouvait sous une demande où il n'y avait rien à faire.
  // Tri stable : pour le reste, l'ordre de la RPC (en cours, puis récents).
  const aChoisir = (i: IncidentLocataire) =>
    peutAgir && suiviDe.get(i.id)?.etape === "creneau_a_choisir" ? 0 : 1;
  const ordonnes = [...incidents].sort((a, b) => aChoisir(a) - aChoisir(b));
  return (
    <div className="space-y-3">
      {ordonnes.map((i) => {
        const suivi = suiviDe.get(i.id);
        const carte = (
          <CarteIncident
            key={i.id}
            orgId={orgId}
            incident={i}
            suivi={suivi}
            creneaux={creneaux.filter((c) => c.intervention_id === suivi?.intervention_id)}
            rendezVous={rendezVous.find((r) => r.intervention_id === suivi?.intervention_id)}
            peutAgir={peutAgir}
            rappelPromis={rappelPromis}
            interlocuteur={interlocuteur}
          />
        );
        // Lot 61 (E014) : la discussion suit sa demande, plus serrée contre elle que deux demandes entre elles.
        return discussions[i.id] ? (
          <div key={i.id} className="space-y-1.5" data-demande-et-discussion={i.id}>
            {carte}
            {discussions[i.id]}
          </div>
        ) : (
          carte
        );
      })}
    </div>
  );
}
