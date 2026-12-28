import "server-only";
import type { Pool, PoolClient } from "pg";
import { verifierDevis, verifierChoix, type Devis, type Choix, type Proposition } from "@/domaines/08-artisans/choix";
import { artisanEligible, consultation, cible, type Consultation } from "./consultations-artisans";
import { compteConnecte } from "./droits-bail";
import { dansTransaction } from "./transaction";
import { consultationAvecSeuil } from "./seuil-delegation";

type Offre = Proposition & { versionSeuil?: number; seuilCentimes?: number };
type Decision = Choix & { versionSeuil?: number; depassementAccepte?: number };

export async function deposerDevis(pool: Pool, dossier: Consultation, demandeId: string, offre: Devis) {
  const c = { ...dossier }, d = { ...offre };
  const compte = await compteConnecte();
  return dansTransaction(pool, async db => {
    const fiche = await consultation(db, c);
    const { rows: [demande] } = await db.query(
      `select d.artisan_id,d.demande_le::text from socle.devis_artisans d
        join public.artisans a on a.id=d.artisan_id
       where d.organization_id=$1 and d.incident_id=$2 and d.demande_id=$3 and a.account_id=$4
       for update of d`, [...cible(c), demandeId, compte]);
    if (!demande || (await artisanEligible(db, c, demande.artisan_id))?.compte !== compte) throw new Error("Accès refusé.");
    verifierDevis(d, demande.demande_le, fiche.jour);
    const valeurs = [...cible(c),demandeId,compte,d.centimes,d.emisLe,d.valableJusquAu];
    const existant = await db.query(
      `select devis_id from socle.devis_artisans where organization_id=$1 and incident_id=$2 and demande_id=$3
        and depose_par=$4 and montant_centimes=$5 and emis_le=$6 and valable_jusqu_au=$7`, valeurs);
    if (existant.rowCount) return String(existant.rows[0].devis_id);
    const ajout = await db.query(
      `update socle.devis_artisans set devis_id=gen_random_uuid(),depose_par=$4,montant_centimes=$5,
        emis_le=$6,valable_jusqu_au=$7 where organization_id=$1 and incident_id=$2 and demande_id=$3
        and devis_id is null and not exists (select 1 from socle.missions_artisans
          where organization_id=$1 and incident_id=$2 and reponse is distinct from 'refusee')
        returning devis_id`, valeurs);
    if (!ajout.rowCount) throw new Error("Devis déjà déposé ou mission attribuée.");
    const devisId = String(ajout.rows[0].devis_id);
    await db.query("select socle.emettre($1,'devis.envoye',$2,$3)", [c.organisationId,devisId,
      { incident_id: c.incidentId, qualification_id: fiche.qualificationId, devis_id: devisId }]);
    return devisId;
  });
}

async function propositions(
  db: PoolClient, c: Consultation, { jour, seuil }: Awaited<ReturnType<typeof consultationAvecSeuil>>,
): Promise<Offre[]> {
  const { rows } = await db.query(
    `select d.devis_id,d.artisan_id,d.depose_par,d.montant_centimes,d.emis_le::text,d.valable_jusqu_au::text
       from socle.devis_artisans d where d.organization_id=$1 and d.incident_id=$2 and d.devis_id is not null
        and not exists (select 1 from socle.missions_artisans m
         where m.organization_id=d.organization_id and m.devis_id=d.devis_id)
      order by d.demande_id`, cible(c));
  const resultats: Offre[] = [];
  for (const d of rows) {
    const artisan = await artisanEligible(db, c, d.artisan_id);
    const autorise = artisan?.compte === d.depose_par;
    resultats.push({
      ...(seuil.centimes !== null ? { versionSeuil: seuil.version, seuilCentimes: seuil.centimes } : {}),
      artisanId: d.artisan_id, devisId: d.devis_id, centimes: Number(d.montant_centimes),
      entreprise: autorise ? artisan.entreprise : "Artisan indisponible",
      emisLe: d.emis_le, valableJusquAu: d.valable_jusqu_au,
      disponible: autorise && d.valable_jusqu_au >= jour && d.emis_le <= jour,
    });
  }
  return resultats;
}

async function attribution(db: PoolClient, c: Consultation) {
  const { rows: [mission] } = await db.query(
    `select m.id,m.devis_id,m.artisan_id,m.choisi_par,d.montant_centimes,m.version_seuil,
            case when m.accord_depassement then s.centimes end as depassement
       from socle.missions_artisans m
       left join socle.seuils_delegation s on s.organization_id=m.organization_id
         and s.incident_id=m.incident_id and s.version=m.version_seuil
       join socle.devis_artisans d on d.organization_id=m.organization_id and d.devis_id=m.devis_id
      where m.organization_id=$1 and m.incident_id=$2 and m.reponse is distinct from 'refusee'`, cible(c));
  return mission;
}

export async function comparerDevis(pool: Pool, dossier: Consultation) {
  const c = { ...dossier };
  const compte = await compteConnecte();
  return dansTransaction(pool, async db => {
    const fiche = await consultationAvecSeuil(db, c, compte);
    if (await attribution(db, c)) return [];
    return propositions(db, c, fiche);
  });
}

export async function choisirArtisan(pool: Pool, dossier: Consultation, decision: Decision) {
  const c = { ...dossier }, choix = { ...decision };
  const compte = await compteConnecte();
  return dansTransaction(pool, async db => {
    const fiche = await consultationAvecSeuil(db, c, compte);
    const deja = await attribution(db, c);
    if (deja) {
      if (choix.confirme !== true || deja.choisi_par !== compte
        || choix.versionSeuil !== (deja.version_seuil ?? undefined)
        || choix.depassementAccepte !== (deja.depassement === null ? undefined : Number(deja.depassement))
        || deja.devis_id !== choix.devisId || deja.artisan_id !== choix.artisanId
        || Number(deja.montant_centimes) !== choix.centimes) throw new Error("Mission déjà attribuée.");
      return String(deja.id);
    }
    const devis = (await propositions(db, c, fiche)).find(d => d.devisId === choix.devisId);
    if (!devis) throw new Error("Devis indisponible.");
    // Le montant et le seuil viennent de la relecture sous verrou. Au-delà
    // du seuil, l'accord sur le dépassement est distinct du choix de la personne.
    const depassement = devis.seuilCentimes !== undefined && devis.centimes > devis.seuilCentimes;
    if (choix.versionSeuil !== devis.versionSeuil
      || choix.depassementAccepte !== (depassement ? devis.seuilCentimes : undefined)) {
      throw new Error("Relisez le seuil et confirmez tout dépassement.");
    }
    verifierChoix(choix, devis);
    const { rows: [mission] } = await db.query(
      `insert into socle.missions_artisans(organization_id,incident_id,devis_id,artisan_id,choisi_par,
         version_seuil,accord_depassement)
       values ($1,$2,$3,$4,$5,$6,$7) returning id`,
      [...cible(c),devis.devisId,devis.artisanId,compte,devis.versionSeuil ?? null,depassement]);
    await db.query("select socle.emettre($1,'artisan.choisi',$2,$3)", [c.organisationId, mission.id, {
      incident_id: c.incidentId, qualification_id: fiche.qualificationId, devis_id: devis.devisId,
      artisan_id: devis.artisanId, intervention_id: mission.id,
    }]);
    return String(mission.id);
  });
}
