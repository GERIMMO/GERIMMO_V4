import { dossierLisible } from "@/lib/reperes-intervention";
import Link from "next/link";
import { titreIncident } from "@/lib/incidents";
import { mentionEtage } from "@/lib/etage";
import type { LigneAgenda } from "./acces";
import { creneauTexte, STATUTS_MISSION, libelle } from "./libelles";
import { Etiquette, MarqueAgence } from "./ui";
import { etiquetteNouveauxMessages } from "@/lib/echanges-intervention";

/**
 * Une intervention, telle qu'elle se lit d'un coup d'œil sur un chantier.
 *
 * L'ordre de lecture est celui de la question qu'on se pose en marchant :
 * POUR QUI (la marque de l'agence, RM-19.3.3 — son agenda mélange les agences,
 * et il doit savoir pour qui il travaille à 14 h), QUAND, QUOI, OÙ. L'état
 * vient en dernier : il se déduit déjà du reste.
 *
 * La carte entière est le lien — viser un « Ouvrir » de 14 px avec des gants
 * ne marche pas.
 */
export function CarteMission({
  ligne,
  aFaire,
  origine,
  badgeRdv,
  nouveauxMessages = 0,
  datesAGarder = [],
  plusDeDate = false,
}: {
  /** Reprise du lot 60 (R6) : plus aucune date proposée ne peut être retenue — c'est de nouveau à l'artisan d'agir. */
  plusDeDate?: boolean;
  ligne: LigneAgenda;
  /** Ce que la mission attend de lui, en toutes lettres. Rien si elle n'attend rien. */
  aFaire?: string;
  badgeRdv?: string | null;
  /** Lot 60 (E006, E116) : les dates proposées au locataire, en toutes lettres — l'agenda ne donnait que leur nombre. */
  datesAGarder?: string[];
  /** Audit palier 1 (P1-05) : messages de la discussion de cette mission qu'il n'a pas encore lus. */
  nouveauxMessages?: number;
  /**
   * L'écran d'où la carte s'ouvre, quand ce n'est pas l'agenda : la fiche de
   * mission y renvoie par son lien retour au lieu de l'agenda (tour du 24/09).
   */
  origine?: "aujourdhui";
}) {
  const planifiee = Boolean(ligne.debut_prevu);
  // Phase 3, reprise du lot 49 : l'étage suit la règle commune (lib/etage.ts) : « 1er » s'affiche « 1er étage », et n'est pas
  // redit après un nom de lot qui le nomme déjà (« Studio — 1er étage · 1er étage » à l'écran).
  const etage = mentionEtage(ligne.etage, ligne.lot_nom);
  // Des dates sont chez le locataire : l'artisan n'a RIEN à faire. Lui dire
  // « à fixer » l'enverrait reproposer, ce qui annule les dates en cours
  // (RM-10.4.1). L'étiquette, la ligne de créneau et la consigne le disent
  // donc toutes trois, sans flèche ni couleur d'action (tour du 24/09).
  const attendLocataire = ligne.statut === "acceptee" && ligne.creneaux_en_attente > 0 && !plusDeDate;
  // Audit 27/09 : le locataire a contre-proposé — c'est l'artisan qui répond.
  const repondre = ligne.statut === "acceptee" && ligne.dates_locataire_en_attente > 0;
  const ton = repondre
    ? "alerte"
    : attendLocataire
    ? "attente"
    : ligne.statut === "proposee"
      ? "alerte"
      : ligne.statut === "en_cours"
        ? "attente"
        : ligne.statut === "terminee"
          ? "ok"
          : "encre";

  return (
    <Link
      href={`/artisan/missions/${ligne.intervention_id}${origine ? `?de=${origine}` : ""}`}
      className="artisan-mission block rounded-[var(--rayon-carte)] border border-[var(--filet)] bg-[var(--carte)] p-3.5"
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <MarqueAgence nom={ligne.agence_nom} />
        <Etiquette ton={ton}>
          {repondre
            ? "Dates du locataire à confirmer"
            : attendLocataire
              ? "En attente du locataire"
              : libelle(STATUTS_MISSION, ligne.statut)}
        </Etiquette>
      </div>

      {badgeRdv && <div className="mt-3"><Etiquette ton="attente">{badgeRdv}</Etiquette></div>}
      {nouveauxMessages > 0 && <div className="mt-3" data-nouveaux-messages><Etiquette ton="alerte">{etiquetteNouveauxMessages(nouveauxMessages)}</Etiquette></div>}

      {/* 25/09 (A2) : quand les dates sont chez le locataire, l'étiquette le
          dit déjà — la carte ne le répète plus en titre, elle s'ouvre sur les
          travaux et l'adresse. */}
      {!attendLocataire && (
        <p
          className={`mt-3 text-[length:var(--pas-sous-titre)] font-medium ${
            planifiee ? "text-[var(--encre)]" : "text-[var(--texte-secondaire)]"
          }`}
        >
          {creneauTexte(ligne.debut_prevu, ligne.fin_prevue)}
        </p>
      )}

      {/* La référence du dossier : c'est le mot commun entre l'artisan et
          l'agence quand il appelle depuis le chantier. Elle n'était que sur la
          fiche de mission, un écran plus loin. Nommée et à 15 px (24/09) : nue
          et en 11 px, c'était le plus petit texte de la carte. */}
      <p className={`${attendLocataire ? "mt-3" : "mt-2"} text-[length:var(--pas-corps)] tabular-nums text-[var(--texte-secondaire)]`}>
        {dossierLisible(ligne.incident_numero)}
      </p>

      <p className="mt-1 text-base font-medium text-[var(--corps)]">
        {titreIncident(ligne.categorie)}
        {ligne.urgence === "urgente" && (
          <span className="ml-2 align-middle">
            <Etiquette ton="alerte">Urgent</Etiquette>
          </span>
        )}
      </p>

      <p className="mt-1 text-[length:var(--pas-corps)] break-words text-[var(--texte-secondaire)]">
        {[ligne.adresse, [ligne.code_postal, ligne.ville].filter(Boolean).join(" ")]
          .filter(Boolean)
          .join(" — ") || "Adresse communiquée par votre interlocuteur"}
        {ligne.lot_nom ? ` · ${ligne.lot_nom}` : ""}
        {etage ? ` · ${etage}` : ""}
      </p>

      {/* 25/09 (A1) : la carte entière est le lien, mais une carte sans flèche
          se lisait comme un simple constat. Le signe reste discret (encre, pas
          la couleur d'action) : il dit « s'ouvre », pas « à faire ». */}
      {aFaire &&
        (attendLocataire ? (
          <p className="mt-2.5 flex items-center justify-between gap-3 text-[length:var(--pas-corps)] text-[var(--texte-secondaire)]">
            <span>{aFaire}</span>
            <span className="flex shrink-0 items-center gap-1 font-medium text-[var(--encre)]">
              Voir
              <svg viewBox="0 0 24 24" aria-hidden className="size-4 shrink-0 fill-none stroke-current stroke-2">
                <path d="M9 5l7 7-7 7" strokeLinecap="round" strokeLinejoin="round" />
              </svg>
            </span>
          </p>
        ) : (
          <p className="mt-2.5 flex items-center gap-1.5 text-[length:var(--pas-corps)] font-medium text-[var(--or-texte)]">
            <svg viewBox="0 0 24 24" aria-hidden className="size-4 shrink-0 fill-none stroke-current stroke-2">
              <path d="M5 12h13M13 6l6 6-6 6" strokeLinecap="round" strokeLinejoin="round" />
            </svg>
            {aFaire}
          </p>
        ))}

      {datesAGarder.length > 0 && (
        <div data-dates-a-garder className="mt-1.5 text-[length:var(--pas-corps)] text-[var(--corps)]">
          <p className="text-[var(--texte-secondaire)]">À garder libre{datesAGarder.length > 1 ? "s" : ""} jusqu’à sa réponse :</p>
          <ul className="mt-0.5 space-y-0.5 font-medium">
            {datesAGarder.map((d) => (
              <li key={d}>{d}</li>
            ))}
          </ul>
        </div>
      )}
    </Link>
  );
}
