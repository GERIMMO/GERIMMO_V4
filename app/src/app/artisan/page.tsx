import { InfoContextuelle } from "@/components/info-contextuelle";
import Link from "next/link";
import { CalendarDays, ClipboardCheck, FileText, Wrench } from "lucide-react";
import styles from "./portail-artisan.module.css";
import {
  chargerAgenda,
  chargerCreneauxMission,
  chargerDemandesRdv,
  chargerEchangesNonLus,
  chargerPieces,
  chargerSollicitations,
  verifierAccesArtisan,
  type LigneAgenda,
} from "./acces";
import { CarteMission } from "./carte-mission";
import { CarteSollicitation } from "./carte-sollicitation";
import { creneauTexte, degreEcheance, demandeAChiffrer, jourLong, PIECES_ARTISAN, texteEcheance, libelle } from "./libelles";
import { CONSIGNE_PLUS_DE_DATE, consigneDatesProposees, datesAGarder } from "./agenda/dates-a-garder";
import { Avertissement, Carte, CLASSE_BOUTON_SECONDAIRE, EnteteSousPage, Erreur, TitreSection } from "./ui";
import { ValeurVivante } from "@/components/valeur-vivante";
import { presenceReseau, rappelPresenceReseau } from "@/lib/reseau";
import { exclusionLue } from "@/lib/artisan-prive-exclusion";
import { nonLusPar } from "@/lib/echanges-intervention";
import { MARQUE } from "@/lib/marque";

export const metadata = { title: `Aujourd’hui — ${MARQUE.nom}` };

/**
 * L'écran d'arrivée : CE QUI M'ATTEND, dans l'ordre où il faut s'en occuper.
 *
 * Pas un tableau de bord : une file. L'artisan ouvre ce portail entre deux
 * chantiers, souvent d'une main — il n'a pas à chercher ce qui bloque. Trois
 * choses le bloquent vraiment, dans cet ordre :
 *   1. une attestation tombée — elle le retire des listes d'affectation pour
 *      les travaux qui l'exigent (RM-8.2.2), donc elle passe avant tout ;
 *   2. un compte rendu non déposé — sans lui, pas de fin d'intervention, donc
 *      PAS DE FACTURE (RM-7.5.2). C'est l'argent qui attend ;
 *   3. une mission non acceptée — l'agence, elle, attend.
 */
export default async function PageArtisanAccueil() {
  const { supabase, fiche } = await verifierAccesArtisan();
  // Décision du 23/10/2026 : le réseau propose l'artisan dans sa zone dès qu'il est validé et public. Ce qui manque se
  // dit dès l'arrivée, plutôt qu'un artisan validé mais privé qui attend des demandes qui ne viendront pas. Rester
  // privé est un choix : le rappel est alors informatif (relecture produit du 23/10, M-1).
  const { data: exclusion } = await supabase.rpc("artisan_exclusion_plateforme");
  const rappelReseau = rappelPresenceReseau(presenceReseau(fiche, exclusionLue(exclusion) === "liste_noire"));

  const [agenda, sollicitations, pieces, demandesRdv, echanges] = await Promise.all([
    chargerAgenda(),
    chargerSollicitations(),
    chargerPieces(),
    chargerDemandesRdv(),
    chargerEchangesNonLus(),
  ]);

  // Audit palier 1 (P1-05) : un message du client ou du locataire attend dans la discussion d'une mission. Il passe
  // en tête : c'est souvent un accès, un code, un horaire — ce qui décide de la suite de la journée.
  const aLire = nonLusPar(echanges.lignes, "intervention_id");
  const messagesALire = agenda.lignes.filter((l) => aLire.has(l.intervention_id));

  const reports = agenda.lignes.filter(l => l.statut === "planifiee" && demandesRdv.lignes.some(d => d.intervention_id === l.intervention_id && d.type === "report" && d.statut === "en_attente"));
  const aAccepter = agenda.lignes.filter((l) => l.statut === "proposee");
  const aRendreCompte = agenda.lignes.filter(
    (l) => l.statut === "en_cours" && !l.compte_rendu_depose
  );
  // Relevé du 26/11 (plan de corrections, L4 ; reprise du lot 60, R6, comme sur l'agenda) : la carte « Dates proposées »
  // ne donnait que le compteur `creneaux_en_attente`, qui compte aussi les dates déjà passées. Les dates se lisent comme
  // sur la fiche de mission (`mes_creneaux_artisan`, qui ne rend que celles encore à venir) ; une lecture en échec ne se
  // rend pas comme « aucune date » (`null` : le compteur reste, avec le renvoi à la fiche).
  const avecDatesProposees = agenda.lignes.filter((l) => l.statut === "acceptee" && l.creneaux_en_attente > 0);
  const lecturesDates = await Promise.all(avecDatesProposees.map((l) => chargerCreneauxMission(l.intervention_id)));
  const proposees = new Map(
    avecDatesProposees.map((l, i) => [l.intervention_id, lecturesDates[i].erreur ? null : datesAGarder(lecturesDates[i].lignes)])
  );
  // Toutes les dates proposées sont passées : rien n'attend plus le locataire, c'est à l'artisan d'en proposer d'autres.
  const plusDeDate = (l: LigneAgenda) => proposees.get(l.intervention_id)?.length === 0;

  // « À fixer » = ce sur quoi l'artisan doit agir. Une mission dont les dates
  // sont posées attend le LOCATAIRE : la ranger ici enverrait l'artisan
  // reproposer, ce qui rend caduques les dates en cours et fait repartir le
  // ping-pong (RM-10.4.1). Sauf si plus aucune de ces dates ne peut être retenue.
  const aPlanifier = agenda.lignes.filter(
    (l) => l.statut === "acceptee" && (l.creneaux_en_attente === 0 || plusDeDate(l))
  );
  const enAttenteDuLocataire = avecDatesProposees.filter((l) => !plusDeDate(l));
  // D18 (livraison 2) : une demande en révision est de nouveau à chiffrer.
  const aChiffrer = sollicitations.lignes.filter((l) => demandeAChiffrer(l.statut));

  // Les prochaines interventions calées, l'aujourd'hui en tête.
  const debutDuJour = new Date();
  debutDuJour.setHours(0, 0, 0, 0);
  const aVenir = agenda.lignes
    .filter(
      (l) =>
        l.debut_prevu &&
        new Date(l.debut_prevu).getTime() >= debutDuJour.getTime() &&
        (l.statut === "planifiee" || l.statut === "en_cours")
    )
    .slice(0, 3);

  // RM-8.2.5 échelonne les seuils J-60/J-30/J-7/J+0. Le portail ne les
  // « alerte » pas au sens de la table `alerts` (org-scopée par construction,
  // et l'artisan n'appartient à aucune agence) : il les dit à celui qui doit
  // agir, sur son écran d'arrivée.
  // RM-8.2.5 pose QUATRE seuils : J-60, J-30, J-7, J+0. Le premier manquait
  // ici — il n'existait que sur « Mes attestations », où il fallait aller le
  // chercher. Or J-60 est précisément celui qui laisse le temps de demander un
  // renouvellement à son assureur sans urgence.
  const piecesTendues = pieces.lignes
    .map((p) => ({ piece: p, degre: degreEcheance(p.jours_avant_echeance, p.expiree) }))
    .filter((p) => ["expiree", "critique", "proche", "a_venir"].includes(p.degre));

  // « Rien ne vous attend » se dit quand l'écran n'a RIEN à montrer — pas
  // seulement quand il n'y a rien à faire. Une mission dont les dates sont
  // parties chez le locataire n'appelle aucun geste, mais la cacher derrière
  // un écran vide donnerait à l'artisan l'impression de l'avoir perdue.
  const rienAFaire =
    messagesALire.length === 0 &&
    reports.length === 0 &&
    aAccepter.length === 0 &&
    aRendreCompte.length === 0 &&
    aPlanifier.length === 0 &&
    enAttenteDuLocataire.length === 0 &&
    aChiffrer.length === 0;
  const lectureIncertaine = Boolean(agenda.erreur || sollicitations.erreur || pieces.erreur || demandesRdv.erreur || echanges.erreur);

  return (
    <div className="space-y-6">
      {/* Même en-tête que les autres écrans de l'espace : repère de rubrique, titre, date du jour dessous. */}
      <EnteteSousPage rubrique="aujourdhui" titre="Aujourd'hui" mention={jourLong(new Date().toISOString())} />

      {rappelReseau?.ton === "avertissement" && (
        <Avertissement>
          {rappelReseau.texte}{" "}
          <Link href="/artisan/entreprise" className="inline-flex min-h-11 items-center underline underline-offset-4">Voir le détail</Link>
        </Avertissement>
      )}


      {lectureIncertaine && (
        <Erreur>
          Connexion instable : cette page peut être incomplète. Ne concluez pas
          d’une liste vide qu’il n’y a rien — rechargez dans un instant.
        </Erreur>
      )}

      {!agenda.erreur && !sollicitations.erreur && !demandesRdv.erreur && (
        <nav className={styles.overview} aria-label="Résumé de mon activité">
          {[
            { href: aRendreCompte.length ? "#comptes-rendus" : "/artisan/agenda", valeur: aRendreCompte.length, libelle: "Comptes rendus à déposer", icone: ClipboardCheck, ton: "or" },
            { href: aAccepter.length ? "#missions-a-accepter" : "/artisan/agenda", valeur: aAccepter.length, libelle: "Missions à accepter", icone: Wrench, ton: "bleu" },
            { href: "/artisan/devis", valeur: aChiffrer.length, libelle: "Devis à chiffrer", icone: FileText, ton: "vert" },
            { href: reports.length ? "#reports-a-traiter" : aPlanifier.length ? "#rendez-vous-a-fixer" : "/artisan/agenda", valeur: aPlanifier.length + reports.length, libelle: "Rendez-vous à traiter", icone: CalendarDays, ton: "violet" },
          ].map((indicateur) => (
            <Link key={indicateur.libelle} href={indicateur.href} className={styles.metric} data-a-faire={indicateur.valeur > 0}>
              <span className={styles.icon} data-tone={indicateur.ton}><indicateur.icone size={20} aria-hidden /></span>
              <span><strong><ValeurVivante valeur={indicateur.valeur}>{indicateur.valeur}</ValeurVivante></strong><small>{indicateur.libelle}</small></span>
            </Link>
          ))}
        </nav>
      )}

      {/* Maquette du 30/12/2026 : ce qui attend un geste à gauche, les attestations et la suite à droite. */}
      <div className="loc-accueil">
      <div className="min-w-0">
      {rienAFaire && !lectureIncertaine ? (
        <Carte ton="vert">
          <div className="flex items-center gap-2">
            <TitreSection>Aucune mission à traiter maintenant</TitreSection>
            <InfoContextuelle libelle="Où trouver mes nouvelles demandes ?">
              Les nouvelles missions et demandes de devis apparaissent sur cet accueil.
            </InfoContextuelle>
          </div>
          <div className="mt-4 flex flex-wrap gap-2">
            <Link href="/artisan/agenda" className={`${CLASSE_BOUTON_SECONDAIRE} sm:w-auto`}>
              Voir mon agenda
            </Link>
            <Link href="/artisan/attestations" className={`${CLASSE_BOUTON_SECONDAIRE} sm:w-auto`}>
              Mes attestations
            </Link>
          </div>
        </Carte>
      ) : rienAFaire ? null : (
        <div className="space-y-6">
          {messagesALire.length > 0 && (
            <section id="messages-a-lire" className="scroll-mt-28">
              <TitreSection>Messages à lire ({messagesALire.length})</TitreSection>
              <div className="artisan-liste">
                {messagesALire.map((l) => (
                  <CarteMission key={l.intervention_id} ligne={l} origine="aujourdhui" nouveauxMessages={aLire.get(l.intervention_id)} aFaire="Lire la discussion de la mission" />
                ))}
              </div>
            </section>
          )}
          {reports.length > 0 && <section id="reports-a-traiter" className="scroll-mt-28"><TitreSection>Reports de rendez-vous à traiter ({reports.length})</TitreSection><div className="artisan-liste">{reports.map(l => <CarteMission key={l.intervention_id} ligne={l} origine="aujourdhui" aFaire="Répondre à la demande de report" />)}</div></section>}
          {aRendreCompte.length > 0 && (
            <section id="comptes-rendus" className="scroll-mt-28">
              <TitreSection>
                Rendre compte ({aRendreCompte.length}) — sans cela, pas de facture
              </TitreSection>
              <div className="artisan-liste">
                {aRendreCompte.map((l) => (
                  <CarteMission
                    key={l.intervention_id}
                    ligne={l}
                    origine="aujourdhui"
                    aFaire="Photo du travail réalisé, puis compte rendu"
                  />
                ))}
              </div>
            </section>
          )}

          {aAccepter.length > 0 && (
            <section id="missions-a-accepter" className="scroll-mt-28">
              <TitreSection>Missions à accepter ({aAccepter.length})</TitreSection>
              <div className="artisan-liste">
                {aAccepter.map((l) => (
                  <CarteMission
                    key={l.intervention_id}
                    ligne={l}
                    origine="aujourdhui"
                    aFaire="Accepter ou refuser"
                  />
                ))}
              </div>
            </section>
          )}

          {aPlanifier.length > 0 && (
            <section id="rendez-vous-a-fixer" className="scroll-mt-28">
              <TitreSection>Rendez-vous à fixer ({aPlanifier.length})</TitreSection>
              <div className="artisan-liste">
                {aPlanifier.map((l) => (
                  <CarteMission
                    key={l.intervention_id}
                    ligne={l}
                    origine="aujourdhui"
                    plusDeDate={plusDeDate(l)}
                    aFaire={
                      l.dates_locataire_en_attente > 0
                        ? `Le locataire propose ${l.dates_locataire_en_attente} date${l.dates_locataire_en_attente > 1 ? "s" : ""} : à confirmer`
                        : plusDeDate(l)
                          ? CONSIGNE_PLUS_DE_DATE
                          : "Proposer trois créneaux au locataire"
                    }
                  />
                ))}
              </div>
            </section>
          )}

          {aChiffrer.length > 0 && (
            <section>
              <TitreSection>Devis à chiffrer ({aChiffrer.length})</TitreSection>
              <div className="artisan-liste">
                {aChiffrer.map((l) => (
                  <CarteSollicitation key={l.sollicitation_id} ligne={l} />
                ))}
              </div>
            </section>
          )}
          {enAttenteDuLocataire.length > 0 && (
            <section>
              <TitreSection>
                Dates proposées, réponse attendue ({enAttenteDuLocataire.length})
              </TitreSection>
              <div className="artisan-liste">
                {enAttenteDuLocataire.map((l) => (
                  <CarteMission
                    key={l.intervention_id}
                    ligne={l}
                    origine="aujourdhui"
                    aFaire={consigneDatesProposees(l.creneaux_en_attente, proposees.get(l.intervention_id) ?? null)}
                    datesAGarder={(proposees.get(l.intervention_id) ?? []).map((c) => creneauTexte(c.debut, c.fin))}
                  />
                ))}
              </div>
            </section>
          )}
        </div>
      )}

      </div>
      <div className="loc-accueil-cote">
      {piecesTendues.length > 0 && (
        <Carte className="border-l-4 border-l-[var(--warning)]">
          <TitreSection>Vos attestations</TitreSection>
          <ul className="space-y-1.5">
            {piecesTendues.map(({ piece, degre }) => (
              <li key={piece.piece_id} className="text-[length:var(--pas-corps)] text-[var(--corps)]">
                <span className="font-medium">{libelle(PIECES_ARTISAN, piece.type)}</span> —{" "}
                {texteEcheance(piece.jours_avant_echeance, piece.expiree)}
                {piece.type === "decennale" && degre === "expiree" && (
                  <span className="block text-[var(--destructive-soft-foreground)]">
                    Vous n’êtes plus proposé pour les travaux qui l’exigent.
                    Vos interventions en cours, elles, ne sont pas interrompues.
                  </span>
                )}
              </li>
            ))}
          </ul>
          <Link
            href="/artisan/attestations"
            className="mt-3 inline-flex min-h-11 items-center text-[length:var(--pas-corps)] font-medium text-[var(--encre)] underline underline-offset-4"
          >
            Déposer une attestation à jour
          </Link>
        </Carte>
      )}

      {aVenir.length > 0 && (
        <section>
          <TitreSection>Prochaines interventions</TitreSection>
          <div className="artisan-liste">
            {aVenir.map((l) => (
              <CarteMission key={l.intervention_id} ligne={l} origine="aujourdhui" aFaire={reports.some(r => r.intervention_id === l.intervention_id) ? "Demande de report à traiter" : undefined} />
            ))}
          </div>
          <Link
            href="/artisan/agenda"
            className="mt-3 inline-flex min-h-11 items-center text-[length:var(--pas-corps)] font-medium text-[var(--encre)] underline underline-offset-4"
          >
            Voir tout mon agenda
          </Link>
        </section>
      )}
      </div>
      </div>
      {rappelReseau?.ton === "information" && (
        <details className={styles.networkNote}>
          <summary>Votre profil est privé</summary>
          <p>{rappelReseau.texte}</p>
          <Link href="/artisan/entreprise#entreprise-reseau" className="inline-flex min-h-11 items-center underline underline-offset-4">
            Choisir la visibilité de mon profil
          </Link>
        </details>
      )}
    </div>
  );
}
