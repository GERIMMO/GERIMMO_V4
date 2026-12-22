import "server-only";
import type { PoolClient } from "pg";
import { habitantActuel } from "./droits-intervention";
import type { Dossier } from "./signalements";

// Ne pas déduire le silence d’une personne qui n’a pas accès à la demande.
// En cas de bail ambigu ou incomplet, aucune validation au nom de l’occupant.
export async function occupantsDuDossier(db: PoolClient, d: Dossier) {
  const { rows } = await db.query<{ compte: string | null; bail: string; lot: string }>(
    `select p.account_id compte, b.id bail, s.lot_id lot
     from socle.signalements s join public.baux b on b.organization_id=s.organization_id and b.id=s.bail_id
     join public.persons p on p.organization_id=b.organization_id and (p.id=b.locataire_principal or exists (
       select from public.bail_personnes l where l.organization_id=b.organization_id and l.bail_id=b.id
         and l.person_id=p.id and l.role='colocataire' and l.date_depart is null))
     where s.organization_id=$1 and s.id=$2 and b.locataire_principal is not null
     order by p.account_id for share of p,b`,[d.organisationId,d.incidentId]);
  const comptes = new Set<string>();
  for (const { compte, lot, bail } of rows) {
    if (!compte || !await habitantActuel(db,compte,{ organisationId: d.organisationId, lotId: lot, bailId: bail })) return [];
    comptes.add(compte);
  }
  return [...comptes];
}

// Mise à disposition dans 07, dans la transaction de première réception.
// Un doublon garde l’échéance initiale, y compris au changement d’heure.
export async function inviterOccupants(db: PoolClient, d: Dossier, id: string) {
  const comptes = await occupantsDuDossier(db,d);
  if (!comptes.length) return;
  await db.query(
    `insert into socle.reponses_travaux(organization_id,compte_rendu_id,occupant_id,echeance)
      select r.organization_id,r.evenement_id,unnest($3::uuid[]),r.recu_le + interval '168 hours'
      from socle.receptions_incidents r where r.organization_id=$1 and r.evenement_id=$2 and r.nature='compte_rendu'
      on conflict do nothing`,[d.organisationId,id,comptes]);
}
