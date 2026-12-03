import type { ActiviteArtisanPrivee, ChantierExterne } from "@/lib/artisan-prive";
import { jourCivil } from "../libelles";

/**
 * Les chantiers des clients externes dans l'agenda (audit Codex du 02/12/2026, LA-03).
 *
 * L'agenda ne comptait que les missions Gerimmo (`mon_agenda_artisan`) : un rendez-vous retenu avec un client externe
 * paraissait dans sa carte, mais pas dans « Mes 7 prochains jours » ni dans la journée ; un chantier accepté sans date
 * disparaissait du filtre « À organiser ». Ces deux listes alimentent désormais les mêmes cases, journées et filtres
 * que les missions.
 *
 * Mêmes règles que la base : un rendez-vous compte s'il est retenu et que son chantier est planifié ou en cours (celles
 * du contrôle des chevauchements, `conflit_planning_artisan`) ; un chantier attend une date quand son devis est accepté
 * (« Fixer le rendez-vous », étape suivante de la fiche du chantier).
 */
export type RendezVousExterne = { chantier: ChantierExterne; client: string | null; debut: string; fin: string };
export type ChantierAOrganiser = { chantier: ChantierExterne; client: string | null };

const EN_AGENDA = new Set(["planifie", "en_cours"]);

export function chantiersExternesDansAgenda(activite: ActiviteArtisanPrivee | null | undefined): {
  rendezVous: RendezVousExterne[];
  aOrganiser: ChantierAOrganiser[];
} {
  if (!activite) return { rendezVous: [], aOrganiser: [] };
  const client = (id: string) => activite.clients.find((c) => c.id === id)?.nom ?? null;
  const rendezVous = activite.rendez_vous
    .filter((r) => r.statut === "retenu")
    .flatMap((r) => {
      const chantier = activite.chantiers.find((h) => h.id === r.chantier_id && EN_AGENDA.has(h.statut));
      return chantier ? [{ chantier, client: client(chantier.client_id), debut: r.debut, fin: r.fin }] : [];
    })
    .sort((a, b) => a.debut.localeCompare(b.debut));
  const aOrganiser = activite.chantiers
    .filter((h) => h.statut === "accepte")
    .map((chantier) => ({ chantier, client: client(chantier.client_id) }));
  return { rendezVous, aOrganiser };
}

/** Les rendez-vous externes rangés par jour civil de Paris (AAAA-MM-JJ), à partir d'aujourd'hui. */
export function rendezVousExternesParJour(rendezVous: RendezVousExterne[], aujourdhui: string): Map<string, RendezVousExterne[]> {
  const jours = new Map<string, RendezVousExterne[]>();
  for (const r of rendezVous) {
    const cle = jourCivil(r.debut);
    if (cle < aujourdhui) continue;
    jours.set(cle, [...(jours.get(cle) ?? []), r]);
  }
  return jours;
}
