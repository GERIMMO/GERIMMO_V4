import "server-only";
import type { PoolClient } from "pg";

export type Logement = { organisationId: string; lotId: string; bailId: string | null };

// Le socle vérifie la détention effective, y compris pour un lot sans bail.
export async function verifierBailleurLot(db: PoolClient, compte: string, c: Omit<Logement, "bailId">) {
  const acces = await db.query(
    `select 1 from public.accounts a
       join public.memberships m on m.account_id=a.id
       join public.organizations o on o.id=m.organization_id
       join public.persons p on p.organization_id=o.id and p.account_id=a.id
       join public.detentions d on d.organization_id=o.id and d.person_id=p.id
       join public.lots l on l.organization_id=o.id and l.id=d.lot_id
       join public.biens i on i.organization_id=o.id and i.id=l.bien_id
      where a.id=$1 and o.id=$2 and l.id=$3 and a.efface_le is null
        and o.type='proprietaire_direct' and public.org_ecriture_ouverte(o.id)
        and m.status='active' and m.role='proprietaire_direct'
        and p.archived_at is null and i.archived_at is null
        and d.date_debut<=public.aujourdhui_paris()
        and (d.date_fin is null or d.date_fin>=public.aujourdhui_paris())
      for update of l for share of a,m,o,p,d,i`, [compte, c.organisationId, c.lotId]);
  if (!acces.rowCount) throw new Error("Accès refusé.");
}

export async function verifierHabitant(db: PoolClient, compte: string, c: Logement) {
  if (!await habitantActuel(db,compte,c)) throw new Error("Accès refusé.");
}

export async function habitantActuel(db: PoolClient, compte: string, c: Logement) {
  if (!c.bailId) return false;
  const acces = await db.query(
    `select 1 from public.accounts a
       join public.memberships m on m.account_id=a.id
       join public.organizations o on o.id=m.organization_id
       join public.persons p on p.organization_id=o.id and p.account_id=a.id
       join public.baux b on b.organization_id=o.id
       join public.lots l on l.organization_id=o.id and l.id=b.lot_id
       join public.biens i on i.organization_id=o.id and i.id=l.bien_id
      where a.id=$1 and o.id=$2 and l.id=$3 and b.id=$4 and a.efface_le is null
        and o.type='proprietaire_direct' and public.org_ecriture_ouverte(o.id)
        and m.status='active' and m.role='locataire'
        and p.archived_at is null and i.archived_at is null
        and b.etat in ('actif','preavis') and b.date_debut<=public.aujourdhui_paris()
        and (p.id=b.locataire_principal or exists (
          select 1 from public.bail_personnes bp where bp.organization_id=o.id and bp.bail_id=b.id
            and bp.person_id=p.id and bp.role='colocataire' and bp.date_depart is null for share))
      for share of a,m,o,p,b,l,i`, [compte, c.organisationId, c.lotId, c.bailId]);
  return !!acces.rowCount;
}

// Une ambiguïté ne doit jamais partager le dossier avec un occupant au hasard.
export async function bailDuLot(db: PoolClient, c: Logement): Promise<string | null> {
  const { rows } = await db.query<{ id: string }>(
    `select id from public.baux where organization_id=$1 and lot_id=$2
      and etat in ('actif','preavis') and date_debut<=public.aujourdhui_paris() for share`,
    [c.organisationId, c.lotId]);
  if (c.bailId && !rows.some(b => b.id === c.bailId)) throw new Error("Accès refusé.");
  return c.bailId ?? (rows.length === 1 ? rows[0].id : null);
}
