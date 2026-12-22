import { randomUUID } from "node:crypto";
import type { Pool } from "pg";
import { session } from "./banc-intervention";
import { consultationTest } from "./banc-artisans";
import { missionTest } from "./banc-missions";
import { deposerDevis } from "@/socle/choix-artisan";
import { repondreMission } from "@/socle/missions";
import { livrerPlanning } from "@/socle/planning-missions";
import { deposerDisponibilites, consulterPlanning } from "@/socle/reservations";
import type { Mission } from "@/socle/confirmation-intervention";
import type { Proposition } from "@/domaines/09-rendez-vous/reservation";

export const jourFutur = (j: number) => new Date(Date.now() + j * 86400000).toISOString().slice(0,10);
export function plages(j = 15, debut = "10:00", fin = "11:00") {
  return { cle: randomUUID(), dates: [j,j+1,j+2].map(n => ({
    debut: jourFutur(n) + "T" + debut, fin: jourFutur(n) + "T" + fin,
  })) };
}

export async function ouvrirAgenda(pool: Pool, mission: Mission) {
  const org = mission.organisationId;
  for (const fait of ["incident.signale","incident.rattache","artisan.choisi","intervention.acceptee"] as const) {
    if (await livrerPlanning(pool, org, fait) !== "succes") throw new Error("Échec du planning pour " + fait);
  }
  const proposer = (p: Proposition = plages()) => deposerDisponibilites(pool, mission, "artisan", p);
  const deposer = (p: Proposition = plages()) => deposerDisponibilites(pool, mission, "locataire", p);
  const consulter = (artisan = false) => consulterPlanning(pool, mission, artisan ? "artisan" : "locataire");
  return { mission, org, proposer, deposer, consulter };
}

export async function planningTest(pool: Pool) {
  const t = await missionTest(pool);
  await t.repondre({ accepte: true });
  const a = await ouvrirAgenda(pool,t.mission);
  return { ...t,...a };
}

// Seconde organisation et autre locataire, avec le même artisan retenu.
export async function autreMission(pool: Pool, artisan: { artisanId: string; compte: string }) {
  const b = await consultationTest(pool);
  session.compte = b.bailleur;
  const demandeId = await b.demander(artisan.artisanId);
  session.compte = artisan.compte;
  const devisId = await deposerDevis(pool,b.dossier,demandeId,{ centimes: 12000, emisLe: b.jour, valableJusquAu: b.jour });
  session.compte = b.bailleur;
  const interventionId = await b.choisir({ artisanId: artisan.artisanId, devisId, confirme: true, centimes: 12000 });
  session.compte = artisan.compte;
  const mission = { organisationId: b.org, interventionId };
  await repondreMission(pool,mission,{ accepte: true });
  return { b,...await ouvrirAgenda(pool,mission) };
}
