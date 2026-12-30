import "server-only";
import type { Pool, PoolClient } from "pg";
import { traiterUneLivraison } from "./evenements";
import { verifierBancVisites } from "./demande-visite";

type Type = "candidat.inscrit" | "candidature.actualisee";
type Fait = { id: string; organization_id: string; type: string; donnees: Record<string,string> };

// Une inscription est un accusé de réception, jamais une candidature.
export async function projeterCandidature(db: PoolClient, fait: Fait) {
  await verifierBancVisites(db);
  const { id, organization_id: org, donnees, type } = fait;
  const { rows: [source] } = await db.query(
    `select cle from socle.evenements where organization_id=$1 and id=$2 and type=$3
      and emetteur='12' and version=1 and donnees=$4`, [org,id,type,donnees]);
  if (!source) throw new Error("Émission inconnue.");
  if (type === "candidat.inscrit") return;
  const { offre_id, candidature_id, projection_id } = donnees;
  if (type !== "candidature.actualisee" || source.cle !== projection_id) throw new Error("Fait inattendu.");

  // Même verrou pour une révision, un retrait et le futur choix du bailleur.
  const offre = await db.query(
    "select id from socle.offres_location where organization_id=$1 and id=$2 for update",[org,offre_id]);
  const { rows: [p] } = await db.query(
    `select p.revision_source,p.etat,
         (p.purgee_le is not null or p.purger_le<=clock_timestamp()) expiree,
         exists(select from socle.projections_candidatures r
         where r.organization_id=p.organization_id and r.offre_id=p.offre_id
           and r.candidature_id=p.candidature_id and r.revision_source>p.revision_source) depassee
       from socle.projections_candidatures p where p.organization_id=$1 and p.offre_id=$2
         and p.candidature_id=$3 and p.id=$4 and p.evenement_id=$5`,
    [org,offre_id,candidature_id,projection_id,id]);
  if (!offre.rowCount || !p) throw new Error("Projection à reprendre.");
  if (p.depassee || p.expiree) return;

  // Le partage révoqué laisse le dossier visible à compléter. Le retrait
  // ne remplace jamais une personne déjà choisie par une autre.
  await db.query(
    `insert into socle.selections_location as s
       (organization_id,offre_id,candidature_id,revision_source,etat,numero)
     values ($1,$2,$3,$4,$5,1+(select coalesce(max(numero),0) from socle.selections_location
         where organization_id=$1 and offre_id=$2))
     on conflict (organization_id,candidature_id) do update
       set revision_source=excluded.revision_source,etat=excluded.etat
       where s.offre_id=excluded.offre_id and s.revision_source<excluded.revision_source and s.etat='active'`,
    [org,offre_id,candidature_id,p.revision_source,p.etat === "retiree" ? "retiree" : "active"]);
}

export async function livrerCandidature(pool: Pool, organisationId: string, type: Type, id?: string) {
  await verifierBancVisites(pool);
  return traiterUneLivraison(pool,organisationId,"03",type,projeterCandidature,id);
}
