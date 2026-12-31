import type { SupabaseClient } from "@supabase/supabase-js";
import { chargerAgendaGestion, type RendezVousGestion } from "@/app/actions/agenda-gestion";
import { jourParis } from "@/lib/agenda-gestion";
import { chargerEcheancesAgenda } from "@/lib/echeances-agenda-lecture";
import type { EcheanceAgenda, NatureEcheance } from "@/lib/echeances-agenda";
import type { PerimetreChoisi } from "@/lib/perimetre-detenteur";
import { premier } from "@/lib/postgrest";
import { chargerRappelsAgenda } from "@/lib/rappels-agenda";

type Mois = { premier: string; suivant: string };
export type SuiteAgenda = { echeances: EcheanceAgenda[]; rendezVous: RendezVousGestion[] };

/**
 * Le mois qui suit celui qu'on regarde : « À venir » ne s'arrête pas au 31 (maquette du 30/12/2026). Les mêmes lectures
 * que le calendrier. En échec, la suite se tait : « À venir » n'est qu'un raccourci, le mois suivant dira ce qui manque.
 */
export async function chargerSuiteAgenda(supabase: SupabaseClient, orgId: string, utilisateurId: string, debut: string, base: string, aujourdhui: string, choisi: PerimetreChoisi | null): Promise<SuiteAgenda> {
  const [annee, numero] = debut.split("-").map(Number);
  const mois: Mois = { premier: debut, suivant: new Date(Date.UTC(annee, numero, 1)).toISOString().slice(0, 10) };
  const [echeances, rappels, rendezVous] = await Promise.all([
    chargerEcheancesAgenda(supabase, orgId, mois, base, aujourdhui, choisi?.lots ?? null),
    chargerRappelsAgenda(supabase, orgId, utilisateurId, mois, base, aujourdhui, false, choisi),
    chargerAgendaGestion(orgId, { vue: "mois", mois: debut.slice(0, 7), ...(choisi ? { detenteur: choisi.id } : {}) }),
  ]);
  return { echeances: [...echeances.liste, ...rappels.liste],
    rendezVous: rendezVous.lignes };
}

export type LigneAVenir = { cle: string; jour: string; nature: NatureEcheance | "rendez-vous"; nombre: number; detail: string | null };

/** Une ligne par jour et par nature, les plus proches d'abord. Un loyer déjà reçu n'est plus « à venir ». Pure. */
export function listerAVenir(echeances: readonly EcheanceAgenda[], rendezVous: readonly RendezVousGestion[], apres: string, limite = 6): LigneAVenir[] {
  const lignes = new Map<string, LigneAVenir>();
  const ajouter = (jour: string, nature: LigneAVenir["nature"], detail: string | null) => {
    if (jour <= apres) return;
    const cle = `${jour}|${nature}`, ligne = lignes.get(cle);
    if (ligne) { ligne.nombre += 1; ligne.detail = null; } else lignes.set(cle, { cle, jour, nature, nombre: 1, detail });
  };
  for (const r of rendezVous) if (r.debut_prevu && r.statut !== "terminee") {
    const debut = new Date(r.debut_prevu);
    ajouter(jourParis(debut), "rendez-vous", [debut.toLocaleTimeString("fr-FR", { hour: "2-digit", minute: "2-digit", timeZone: "Europe/Paris" }), premier(r.artisan)?.raison_sociale, premier(premier(r.incident)?.lot)?.nom].filter(Boolean).join(", "));
  }
  for (const e of echeances) if (!(e.nature === "loyer" && e.etat === "Reçu")) ajouter(e.jour, e.nature, e.nature === "rappel" ? e.titre : e.detail);
  return [...lignes.values()].sort((a, b) => a.jour.localeCompare(b.jour)).slice(0, limite);
}
