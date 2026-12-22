import "server-only";
import { createHash } from "node:crypto";
import type { PoolClient } from "pg";
import { verifierBail } from "./droits-bail";

export type Cible = { organisationId: string; bailId: string };
export type Partie = { compte: string; personne: string; nom: string; role: "bailleur" | "locataire" };
export type Preuve = Cible & {
  compteId: string;
  preuveId: string;
  empreinte: string;
  consentement: boolean;
  identiteVerifiee: boolean;
  integriteVerifiee: boolean;
  horodatage: string;
  attestation: Uint8Array;
};

export const parametres = (c: Cible) => [c.organisationId, c.bailId];
export const empreinte = (texte: string) => createHash("sha256").update(texte).digest("hex");

// Périmètre du banc, bailleur en nom propre et locataires rattachés.
// La ligne de bail sérialise les signatures concurrentes et les reprises.
export async function logement(db: PoolClient, c: Cible) {
  const { rows: [b] } = await db.query(
    `select b.lot_id, b.locataire_principal, b.etat, b.date_debut::text as debut,
            i.address_line1, i.postal_code, i.city
       from public.baux b join public.organizations o on o.id=b.organization_id
       join public.lots l on l.organization_id=b.organization_id and l.id=b.lot_id
       join public.biens i on i.organization_id=l.organization_id and i.id=l.bien_id
      where b.organization_id=$1 and b.id=$2 and o.type='proprietaire_direct'
        and public.org_ecriture_ouverte(o.id) and b.etat in ('actif','preavis','termine')
      for update of b for share of o,l,i`, parametres(c));
  if (!b) throw new Error("Accès refusé.");
  const { rows: [heure] } = await db.query(
    "select instant, (instant at time zone 'Europe/Paris')::date::text as jour from clock_timestamp() as instant");
  return { ...b, jour: heure.jour as string, instant: heure.instant as Date };
}

export async function parties(db: PoolClient, c: Cible, principal: string, auteur: string) {
  await verifierBail(db, auteur, c);
  const { rows: autres } = await db.query(
    `select person_id from public.bail_personnes where organization_id=$1 and bail_id=$2
      and role='colocataire' and date_depart is null order by person_id for share`, parametres(c));
  const resultats: Partie[] = [];
  for (const personne of [null, principal, ...autres.map(r => r.person_id)]) {
    const role = personne ? "locataire" : "bailleur";
    const { rows } = await db.query(
      `select p.id as personne, a.id as compte, trim(concat_ws(' ',p.prenom,p.nom)) as nom
         from public.persons p join public.accounts a on a.id=p.account_id
         join public.memberships m on m.account_id=a.id and m.organization_id=p.organization_id
        where p.organization_id=$1 and p.archived_at is null and a.efface_le is null and m.status='active'
          and (($2::uuid is not null and p.id=$2 and m.role='locataire')
            or ($2 is null and a.id=$3 and m.role='proprietaire_direct' and exists (
              select 1 from public.detentions d join public.baux b
                on b.organization_id=d.organization_id and b.lot_id=d.lot_id
               where d.person_id=p.id and d.organization_id=p.organization_id and b.id=$4 and d.quote_part=100
                 and d.date_debut <= public.aujourdhui_paris()
                 and (d.date_fin is null or d.date_fin>=public.aujourdhui_paris()) for share of d)))
        for share of p,a,m`, [c.organisationId, personne, auteur, c.bailId]);
    if (rows.length !== 1 || !rows[0].nom || resultats.some(p => p.compte === rows[0].compte)) {
      throw new Error("Parties à vérifier.");
    }
    resultats.push({ ...rows[0], role });
  }
  return resultats;
}

export function verifierPreuve(
  p: Preuve | null, c: Cible, compte: string, preuveId: string, sha: string, creation: Date, instant: Date,
): asserts p is Preuve {
  if (!p || p.preuveId !== preuveId || p.compteId !== compte || p.organisationId !== c.organisationId
    || p.bailId !== c.bailId || p.empreinte !== sha || p.identiteVerifiee !== true
    || p.integriteVerifiee !== true || p.consentement !== true || !p.attestation?.length
    || !Number.isFinite(Date.parse(p.horodatage)) || new Date(p.horodatage) < creation
    || new Date(p.horodatage) > instant) throw new Error("Preuve invalide.");
}
